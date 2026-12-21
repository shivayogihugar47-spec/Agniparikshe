import { execFile } from 'node:child_process';

export interface DockerResult {
  stdout: string;
  stderr: string;
  /** Process exit code, 124 on timeout, 127 when the docker binary is missing. */
  code: number;
}

export interface RunDockerOptions {
  timeoutMs?: number;
  /** Text written to the child's stdin (used by `docker exec -i`). */
  input?: string;
}

const MAX_BUFFER_BYTES = 10 * 1024 * 1024;
const TIMEOUT_EXIT_CODE = 124;
const MISSING_EXIT_CODE = 127;

/**
 * Runs `docker <args>` with an argument array (never a shell string, never `exec`),
 * so nothing like `;`, `&&` or `|` is ever interpreted. Resolves with the exit code
 * instead of throwing on a non-zero exit; the caller decides what a failure means.
 * A missing docker binary resolves with code 127 so callers can treat it as
 * "docker is not available". Works on Windows (no bash, no shell).
 */
export function runDocker(args: string[], options: RunDockerOptions = {}): Promise<DockerResult> {
  const timeoutMs = options.timeoutMs ?? 60_000;

  return new Promise<DockerResult>((resolve) => {
    let timedOut = false;

    const child = execFile(
      'docker',
      args,
      { maxBuffer: MAX_BUFFER_BYTES, windowsHide: true, encoding: 'utf8' },
      (error, stdout, stderr) => {
        clearTimeout(timer);
        if (timedOut) {
          resolve({ stdout, stderr, code: TIMEOUT_EXIT_CODE });
          return;
        }
        if (error && (error as NodeJS.ErrnoException).code === 'ENOENT') {
          resolve({ stdout: '', stderr: 'docker executable not found', code: MISSING_EXIT_CODE });
          return;
        }
        const rawCode: unknown = error ? (error as { code?: unknown }).code : undefined;
        const code = typeof rawCode === 'number' ? rawCode : error ? 1 : 0;
        resolve({ stdout, stderr, code });
      },
    );

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);

    child.stdin?.on('error', () => {
      // The child may exit before we finish writing stdin; that is not fatal here.
    });
    if (options.input !== undefined) {
      child.stdin?.write(options.input);
      child.stdin?.end();
    }
  });
}

/** True when the Docker engine answers `docker version` within 10 seconds. */
export async function isDockerAvailable(): Promise<boolean> {
  const result = await runDocker(['version', '--format', '{{.Server.Version}}'], {
    timeoutMs: 10_000,
  });
  return result.code === 0 && result.stdout.trim().length > 0;
}
