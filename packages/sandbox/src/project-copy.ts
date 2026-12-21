import { cp, lstat, readdir, rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { SandboxError } from './errors';

const EXCLUDED_DIRS = new Set(['node_modules', '.git', '.next', 'dist', 'build', 'coverage', '.data']);
const EXCLUDED_FILES = new Set(['.npmrc', 'id_rsa']);
const MAX_BYTES = 200 * 1024 * 1024;
const MAX_FILES = 20_000;

/** True for names we never copy into the sandbox (secrets, build output, VCS). */
function isExcluded(name: string): boolean {
  if (EXCLUDED_DIRS.has(name) || EXCLUDED_FILES.has(name)) return true;
  if (name.startsWith('.env')) return true;
  if (name.endsWith('.pem') || name.endsWith('.key')) return true;
  return false;
}

/** Measures the project before copying so huge projects are refused up front. */
async function measure(dir: string): Promise<{ bytes: number; files: number }> {
  let bytes = 0;
  let files = 0;

  const walk = async (current: string): Promise<void> => {
    const entries = await readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      if (isExcluded(entry.name)) continue;
      const full = join(current, entry.name);
      const info = await lstat(full);
      if (info.isSymbolicLink()) continue;
      if (info.isDirectory()) {
        await walk(full);
        continue;
      }
      if (info.isFile()) {
        bytes += info.size;
        files += 1;
        if (bytes > MAX_BYTES) throw new SandboxError('The project is too large to run in the sandbox.');
        if (files > MAX_FILES) throw new SandboxError('The project has too many files to run in the sandbox.');
      }
    }
  };

  await walk(dir);
  return { bytes, files };
}

/**
 * Copies `srcDir` into a fresh folder `destDir`, leaving the original untouched.
 * Skips `node_modules`, `.git`, build output, every `.env*` file, `.npmrc`,
 * `id_rsa`, and any `.pem` / `.key` file. Symlinks are never followed. Refuses
 * projects over 200 MB or over 20000 files.
 */
export async function copyProject(srcDir: string, destDir: string): Promise<void> {
  await measure(srcDir);

  try {
    await cp(srcDir, destDir, {
      recursive: true,
      dereference: false,
      filter: async (src) => {
        const name = basename(src);
        if (name.length > 0 && isExcluded(name)) return false;
        const info = await lstat(src);
        if (info.isSymbolicLink()) return false;
        return true;
      },
    });
  } catch (error) {
    await rm(destDir, { recursive: true, force: true }).catch(() => undefined);
    if (error instanceof SandboxError) throw error;
    throw new SandboxError('The project could not be copied into the sandbox.', {
      cause: error,
    });
  }
}
