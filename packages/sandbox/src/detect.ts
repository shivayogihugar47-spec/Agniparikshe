import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SandboxError } from './errors';

export interface StartInfo {
  /** The command to run, as an argument array (e.g. ["npm", "start"]). */
  command: string[];
  /** True when the command is `npm start`. */
  usesNpm: boolean;
  /** True when the project ships a dependency lockfile we can install from. */
  hasLockfile: boolean;
  /** The port the app is expected to listen on. */
  port: number;
}

export interface DetectOptions {
  port?: number;
}

const DEFAULT_PORT = 3000;
const LOCKFILES = ['package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml'];
const FALLBACK_FILES = ['server.js', 'index.js', 'app.js', 'src/server.js', 'src/index.js'];
const UNKNOWN_MESSAGE = 'We could not tell how to start this app.';

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

/**
 * Reads `package.json` and decides how the app should start. It never executes
 * anything while detecting — it only reads files.
 */
export async function detectStart(projectDir: string, options?: DetectOptions): Promise<StartInfo> {
  const port = options?.port ?? DEFAULT_PORT;

  let raw: string;
  try {
    raw = await readFile(join(projectDir, 'package.json'), 'utf8');
  } catch {
    throw new SandboxError(UNKNOWN_MESSAGE);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new SandboxError(UNKNOWN_MESSAGE);
  }

  const pkg = asRecord(parsed);
  const scripts = asRecord(pkg.scripts);
  const hasLockfile = (await Promise.all(LOCKFILES.map((name) => exists(join(projectDir, name))))).some(
    Boolean,
  );

  if (typeof scripts.start === 'string' && scripts.start.trim().length > 0) {
    return { command: ['npm', 'start'], usesNpm: true, hasLockfile, port };
  }

  if (typeof pkg.main === 'string' && pkg.main.trim().length > 0) {
    return { command: ['node', pkg.main], usesNpm: false, hasLockfile, port };
  }

  for (const candidate of FALLBACK_FILES) {
    if (await exists(join(projectDir, candidate))) {
      return { command: ['node', candidate], usesNpm: false, hasLockfile, port };
    }
  }

  throw new SandboxError(UNKNOWN_MESSAGE);
}
