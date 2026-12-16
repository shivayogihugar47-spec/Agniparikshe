// server-only code
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';

const CLONE_TIMEOUT_MS = 60_000;
const MAX_BYTES = 200 * 1024 * 1024; // 200 MB
const MAX_FILES = 20_000;

const NOT_FOUND_MESSAGE =
  'We could not download this repository. Check that the link is correct and that the repository is public.';
const TIMEOUT_MESSAGE = 'Downloading this repository took too long. Please try again.';
const TOO_LARGE_MESSAGE = 'This repository is too large to scan.';

/** Thrown when a git command runs longer than the allowed timeout. */
class GitTimeoutError extends Error {}

function gitEnv(): NodeJS.ProcessEnv {
  // Never let git prompt for credentials or open a terminal.
  return { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '' };
}

export interface RunGitOptions {
  /** Directory to run git in. Defaults to the server process working directory. */
  cwd?: string;
  timeoutMs?: number;
}

/** Run a git command with execFile (no shell) and a hard timeout. */
export function runGit(args: string[], options: RunGitOptions = {}): Promise<string> {
  const timeoutMs = options.timeoutMs ?? CLONE_TIMEOUT_MS;
  return new Promise((resolve, reject) => {
    const child = execFile(
      'git',
      args,
      { cwd: options.cwd, env: gitEnv(), maxBuffer: 10 * 1024 * 1024, windowsHide: true },
      (error, stdout) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(String(stdout));
      },
    );

    const timer = setTimeout(() => {
      child.kill();
      reject(new GitTimeoutError('git command timed out'));
    }, timeoutMs);

    child.on('close', () => clearTimeout(timer));
    child.on('error', () => clearTimeout(timer));
  });
}

/** Read the checked-out commit sha, or "unknown" when it cannot be read. */
export async function readCommitSha(dir: string): Promise<string> {
  try {
    const out = await runGit(['rev-parse', 'HEAD'], { cwd: dir, timeoutMs: 15_000 });
    return out.trim() || 'unknown';
  } catch (err) {
    console.error('[clone] git rev-parse failed:', err instanceof Error ? err.message : err);
    return 'unknown';
  }
}

async function measureDir(root: string): Promise<{ bytes: number; files: number }> {
  let bytes = 0;
  let files = 0;
  const stack: string[] = [root];

  while (stack.length > 0) {
    const dir = stack.pop() as string;
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.name === '.git') continue; // never count git internals
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile()) {
        files += 1;
        try {
          bytes += (await fs.stat(full)).size;
        } catch {
          // ignore unreadable files
        }
      }
    }
  }
  return { bytes, files };
}

/**
 * Clone a public repository into `destDir` (shallow, single branch, no tags).
 *
 * Throws an Error with a user-facing message on failure. Raw git output is
 * logged on the server console and never surfaced to the caller.
 */
export async function cloneRepo(cloneUrl: string, destDir: string): Promise<void> {
  const hooksPath = process.platform === 'win32' ? 'NUL' : '/dev/null';
  const args = [
    'clone',
    '--depth',
    '1',
    '--single-branch',
    '--no-tags',
    '--no-recurse-submodules',
    '-c',
    'core.symlinks=false',
    '-c',
    `core.hooksPath=${hooksPath}`,
    '--',
    cloneUrl,
    destDir,
  ];

  try {
    await runGit(args);
  } catch (err) {
    console.error('[clone] git clone failed:', err instanceof Error ? err.message : err);
    if (err instanceof GitTimeoutError) throw new Error(TIMEOUT_MESSAGE);
    throw new Error(NOT_FOUND_MESSAGE);
  }

  const { bytes, files } = await measureDir(destDir);
  if (bytes > MAX_BYTES || files > MAX_FILES) {
    await fs.rm(destDir, { recursive: true, force: true });
    throw new Error(TOO_LARGE_MESSAGE);
  }
}
