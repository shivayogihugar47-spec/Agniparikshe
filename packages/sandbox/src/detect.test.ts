import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { detectStart } from './detect';
import { SandboxError } from './errors';

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'agni-detect-'));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function writePkg(data: unknown): Promise<void> {
  await writeFile(join(dir, 'package.json'), JSON.stringify(data), 'utf8');
}

describe('detectStart', () => {
  it('uses npm start when scripts.start exists', async () => {
    await writePkg({ scripts: { start: 'node server.js' } });
    const info = await detectStart(dir);
    expect(info.command).toEqual(['npm', 'start']);
    expect(info.usesNpm).toBe(true);
    expect(info.port).toBe(3000);
  });

  it('uses the main field when there is no start script', async () => {
    await writePkg({ main: 'app.js' });
    const info = await detectStart(dir);
    expect(info.command).toEqual(['node', 'app.js']);
    expect(info.usesNpm).toBe(false);
  });

  it('falls back to server.js', async () => {
    await writePkg({ name: 'x' });
    await writeFile(join(dir, 'server.js'), '');
    const info = await detectStart(dir);
    expect(info.command).toEqual(['node', 'server.js']);
  });

  it('falls back to src/index.js and honours a port override', async () => {
    await writePkg({ name: 'x' });
    await mkdir(join(dir, 'src'), { recursive: true });
    await writeFile(join(dir, 'src', 'index.js'), '');
    const info = await detectStart(dir, { port: 4000 });
    expect(info.command).toEqual(['node', 'src/index.js']);
    expect(info.port).toBe(4000);
  });

  it('reports a lockfile when one exists', async () => {
    await writePkg({ scripts: { start: 'node .' } });
    await writeFile(join(dir, 'package-lock.json'), '{}');
    const info = await detectStart(dir);
    expect(info.hasLockfile).toBe(true);
  });

  it('throws a plain error when it cannot tell how to start', async () => {
    await writePkg({ name: 'x' });
    await expect(detectStart(dir)).rejects.toBeInstanceOf(SandboxError);
    await expect(detectStart(dir)).rejects.toThrow('We could not tell how to start this app.');
  });
});
