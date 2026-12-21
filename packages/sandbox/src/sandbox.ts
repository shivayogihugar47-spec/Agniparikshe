import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDockerAvailable, runDocker } from './docker';
import { detectStart } from './detect';
import { generateDockerfile } from './dockerfile';
import { SandboxError } from './errors';
import { assertSafeName, nameFor, newId, SANDBOX_LABEL } from './names';
import { runProbeRequest } from './probe';
import { copyProject } from './project-copy';
import type { Sandbox, SandboxOptions, SandboxRequest, SandboxResponse } from './types';

const DEFAULT_PORT = 3000;
const DEFAULT_START_TIMEOUT_MS = 60_000;
const DEFAULT_MAX_LIFETIME_MS = 10 * 60_000;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Builds an app in Docker and runs it in an isolated sandbox, then hands back an
 * object that can talk to it, read its logs and destroy everything.
 *
 * Isolation: an internal network with no internet, no mounted host folders, no
 * published ports, no privileged mode, dropped capabilities, a read-only root
 * filesystem, and CPU/memory/pid limits. Real secrets and .env files are never
 * copied in.
 */
export async function createSandbox(
  projectDir: string,
  options: SandboxOptions = {},
): Promise<Sandbox> {
  const port = options.port ?? DEFAULT_PORT;
  const healthPath = options.healthPath ?? '/';
  const startTimeoutMs = options.startTimeoutMs ?? DEFAULT_START_TIMEOUT_MS;
  const maxLifetimeMs = options.maxLifetimeMs ?? DEFAULT_MAX_LIFETIME_MS;

  if (!(await isDockerAvailable())) {
    throw new SandboxError('Docker is not available. Start Docker Desktop and try again.');
  }

  const id = newId();
  const appName = nameFor('app', id);
  const probeName = nameFor('probe', id);
  const netName = nameFor('net', id);
  const imgName = nameFor('img', id);
  // Belt and braces: every name we hand to docker is checked first.
  for (const name of [appName, probeName, netName, imgName]) assertSafeName(name);

  const info = await detectStart(projectDir, { port });
  const tempRoot = await mkdtemp(join(tmpdir(), 'agni-sandbox-'));
  const appDir = join(tempRoot, 'app');

  let imageCreated = false;
  let networkCreated = false;
  let appCreated = false;
  let probeCreated = false;
  let destroyed = false;
  let watchdog: NodeJS.Timeout | undefined;

  const destroy = async (): Promise<void> => {
    if (destroyed) return;
    destroyed = true;
    if (watchdog) clearTimeout(watchdog);
    if (appCreated) await runDocker(['rm', '-f', appName], { timeoutMs: 30_000 });
    if (probeCreated) await runDocker(['rm', '-f', probeName], { timeoutMs: 30_000 });
    if (networkCreated) await runDocker(['network', 'rm', netName], { timeoutMs: 30_000 });
    if (imageCreated) await runDocker(['rmi', '-f', imgName], { timeoutMs: 30_000 });
    await rm(tempRoot, { recursive: true, force: true }).catch(() => undefined);
  };

  const request = (req: SandboxRequest): Promise<SandboxResponse> =>
    runProbeRequest(probeName, port, req);

  const appRunning = async (): Promise<boolean> => {
    const result = await runDocker(['inspect', '-f', '{{.State.Running}}', appName], {
      timeoutMs: 15_000,
    });
    return result.code === 0 && result.stdout.trim() === 'true';
  };

  try {
    await copyProject(projectDir, appDir);
    await writeFile(join(appDir, 'Dockerfile'), generateDockerfile(info), 'utf8');

    // The build may use the network because it has to download packages; the
    // running container never gets internet (the network below is internal).
    const build = await runDocker(['build', '-t', imgName, '--label', SANDBOX_LABEL, appDir], {
      timeoutMs: 5 * 60_000,
    });
    if (build.code !== 0) {
      throw new SandboxError('The app image could not be built.', { details: build.stderr.trim() });
    }
    imageCreated = true;

    const network = await runDocker(
      ['network', 'create', '--internal', '--label', SANDBOX_LABEL, netName],
      { timeoutMs: 30_000 },
    );
    if (network.code !== 0) {
      throw new SandboxError('The sandbox network could not be created.', {
        details: network.stderr.trim(),
      });
    }
    networkCreated = true;

    const appRun = await runDocker(
      [
        'run', '-d', '--name', appName,
        '--network', netName, '--network-alias', 'target',
        '--read-only',
        '--tmpfs', '/tmp',
        '--tmpfs', '/home/node:rw,uid=1000,gid=1000,size=64m',
        '-e', 'HOME=/home/node',
        '-e', `PORT=${port}`,
        '-e', 'NODE_ENV=test',
        '--cap-drop', 'ALL',
        '--security-opt', 'no-new-privileges',
        '--pids-limit', '256',
        '--memory', '512m',
        '--cpus', '1',
        '--label', SANDBOX_LABEL,
        imgName,
      ],
      { timeoutMs: 60_000 },
    );
    if (appRun.code !== 0) {
      throw new SandboxError('The app container could not be started.', {
        details: appRun.stderr.trim(),
      });
    }
    appCreated = true;

    const probeRun = await runDocker(
      [
        'run', '-d', '--name', probeName,
        '--network', netName,
        '--read-only',
        '--tmpfs', '/tmp',
        '--cap-drop', 'ALL',
        '--security-opt', 'no-new-privileges',
        '--pids-limit', '64',
        '--memory', '128m',
        '--label', SANDBOX_LABEL,
        'node:22-alpine', 'tail', '-f', '/dev/null',
      ],
      { timeoutMs: 60_000 },
    );
    if (probeRun.code !== 0) {
      throw new SandboxError('The probe container could not be started.', {
        details: probeRun.stderr.trim(),
      });
    }
    probeCreated = true;

    // Poll through the probe until any HTTP response arrives, or give up.
    const deadline = Date.now() + startTimeoutMs;
    for (;;) {
      if (Date.now() >= deadline) throw new SandboxError('The app did not start in time.');
      let response: SandboxResponse | undefined;
      try {
        response = await request({ method: 'GET', path: healthPath, timeoutMs: 5_000 });
      } catch {
        response = undefined;
      }
      if (response && response.status > 0) break;
      if (!(await appRunning())) throw new SandboxError('The app stopped right after starting.');
      await delay(500);
    }

    watchdog = setTimeout(() => {
      void destroy();
    }, maxLifetimeMs);
    watchdog.unref();

    return {
      id,
      request,
      logs: async (): Promise<string> => {
        const result = await runDocker(['logs', '--tail', '200', appName], { timeoutMs: 30_000 });
        return (result.stdout + result.stderr).trim();
      },
      destroy,
    };
  } catch (error) {
    let details: string | undefined;
    if (appCreated) {
      const result = await runDocker(['logs', '--tail', '200', appName], { timeoutMs: 30_000 });
      const combined = (result.stdout + result.stderr).trim();
      if (combined.length > 0) details = combined;
    }
    await destroy();
    if (error instanceof SandboxError) {
      if (!error.details && details) error.details = details;
      throw error;
    }
    throw new SandboxError('The sandbox could not be started.', { details: details ?? String(error) });
  }
}
