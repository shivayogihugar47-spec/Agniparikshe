import { isDockerAvailable, runDocker } from './docker';
import { SandboxError } from './errors';
import { SANDBOX_LABEL } from './names';
import type { CleanupReport } from './types';

/** Creation time of a container, network or image, in milliseconds. */
async function createdTime(ref: string): Promise<number | undefined> {
  const result = await runDocker(['inspect', '-f', '{{.Created}}', ref], { timeoutMs: 15_000 });
  if (result.code !== 0) return undefined;
  const time = Date.parse(result.stdout.trim());
  return Number.isNaN(time) ? undefined : time;
}

function lines(output: string): string[] {
  return output
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

async function listRefs(args: string[]): Promise<string[]> {
  const result = await runDocker(args, { timeoutMs: 30_000 });
  return result.code === 0 ? lines(result.stdout) : [];
}

/**
 * Removes containers, networks and images labelled `agniparikshe=1` that are older
 * than `maxAgeMinutes`. Anything we created but did not clean up (for example after
 * a crash) can be swept away with `cleanupStale(0)`.
 */
export async function cleanupStale(maxAgeMinutes = 60): Promise<CleanupReport> {
  if (!(await isDockerAvailable())) {
    throw new SandboxError('Docker is not available. Start Docker Desktop and try again.');
  }

  const cutoff = Date.now() - maxAgeMinutes * 60_000;
  const report: CleanupReport = { containers: [], networks: [], images: [] };

  const containers = await listRefs([
    'ps', '-a', '--filter', `label=${SANDBOX_LABEL}`, '--format', '{{.Names}}',
  ]);
  for (const name of containers) {
    const time = await createdTime(name);
    if (time !== undefined && time <= cutoff) {
      const removed = await runDocker(['rm', '-f', name], { timeoutMs: 30_000 });
      if (removed.code === 0) report.containers.push(name);
    }
  }

  const networks = await listRefs([
    'network', 'ls', '--filter', `label=${SANDBOX_LABEL}`, '--format', '{{.Name}}',
  ]);
  for (const name of networks) {
    const time = await createdTime(name);
    if (time !== undefined && time <= cutoff) {
      const removed = await runDocker(['network', 'rm', name], { timeoutMs: 30_000 });
      if (removed.code === 0) report.networks.push(name);
    }
  }

  const images = await listRefs([
    'images', '--filter', `label=${SANDBOX_LABEL}`, '--format', '{{.ID}}',
  ]);
  for (const ref of images) {
    const time = await createdTime(ref);
    if (time !== undefined && time <= cutoff) {
      const removed = await runDocker(['rmi', '-f', ref], { timeoutMs: 30_000 });
      if (removed.code === 0) report.images.push(ref);
    }
  }

  return report;
}
