import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { copyProject } from './project-copy';

let src: string;
let dest: string;

beforeEach(async () => {
  src = await mkdtemp(join(tmpdir(), 'agni-copy-src-'));
  const parent = await mkdtemp(join(tmpdir(), 'agni-copy-dest-'));
  dest = join(parent, 'app');
});

afterEach(async () => {
  await rm(src, { recursive: true, force: true });
  await rm(dest, { recursive: true, force: true });
});

async function exists(path: string): Promise<boolean> {
  try {
    const content = await readFile(path);
    return content !== undefined;
  } catch {
    return false;
  }
}

describe('copyProject', () => {
  it('copies normal files but excludes secrets and build output', async () => {
    await writeFile(join(src, 'server.js'), 'console.log(1)');
    await writeFile(join(src, '.env'), 'SECRET=1');
    await writeFile(join(src, '.env.local'), 'SECRET=2');
    await writeFile(join(src, 'cert.pem'), 'key');
    await writeFile(join(src, '.npmrc'), 'x');
    await mkdir(join(src, 'node_modules'), { recursive: true });
    await writeFile(join(src, 'node_modules', 'dep.js'), 'x');
    await mkdir(join(src, '.git'), { recursive: true });
    await writeFile(join(src, '.git', 'HEAD'), 'x');

    await copyProject(src, dest);

    expect(await exists(join(dest, 'server.js'))).toBe(true);
    expect(await exists(join(dest, '.env'))).toBe(false);
    expect(await exists(join(dest, '.env.local'))).toBe(false);
    expect(await exists(join(dest, 'cert.pem'))).toBe(false);
    expect(await exists(join(dest, '.npmrc'))).toBe(false);
    expect(await exists(join(dest, 'node_modules'))).toBe(false);
    expect(await exists(join(dest, '.git'))).toBe(false);
  });

  it('leaves the original folder untouched', async () => {
    await writeFile(join(src, 'server.js'), 'keep me');
    await copyProject(src, dest);
    expect(await readFile(join(src, 'server.js'), 'utf8')).toBe('keep me');
  });
});
