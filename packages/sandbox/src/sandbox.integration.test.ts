import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isDockerAvailable, runDocker } from './docker';
import { SANDBOX_LABEL } from './names';
import { createSandbox } from './sandbox';
import type { Sandbox } from './types';

const dockerAvailable = await isDockerAvailable();

const here = dirname(fileURLToPath(import.meta.url));
const VULNERABLE = resolve(here, '../../../fixtures/orders-api-vulnerable');
const SAFE = resolve(here, '../../../fixtures/orders-api-safe');

const EGRESS_SCRIPT = "fetch('https://example.com').then(()=>process.exit(0),()=>process.exit(1))";
const SUITE_TIMEOUT_MS = 5 * 60_000;

async function login(sandbox: Sandbox, username: string, password: string): Promise<string> {
  const response = await sandbox.request({
    method: 'POST',
    path: '/login',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  expect(response.status).toBe(200);
  return (JSON.parse(response.body) as { token: string }).token;
}

async function labelled(format: string, args: string[]): Promise<string[]> {
  const result = await runDocker([...args, '--filter', `label=${SANDBOX_LABEL}`, '--format', format], {
    timeoutMs: 30_000,
  });
  return result.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

async function assertNothingLeft(): Promise<void> {
  expect(await labelled('{{.Names}}', ['ps', '-a'])).toEqual([]);
  expect(await labelled('{{.Name}}', ['network', 'ls'])).toEqual([]);
  expect(await labelled('{{.ID}}', ['images'])).toEqual([]);
}

describe.skipIf(!dockerAvailable)('sandbox integration (Docker)', () => {
  it('runs both fixture apps and confirms ownership behaviour', async () => {
    const fixtures = [
      { dir: VULNERABLE, label: 'orders-api-vulnerable', safe: false },
      { dir: SAFE, label: 'orders-api-safe', safe: true },
    ];

    for (const fixture of fixtures) {
      const sandbox = await createSandbox(fixture.dir);
      try {
        const health = await sandbox.request({ method: 'GET', path: '/health' });
        expect(health.status).toBe(200);
        expect(JSON.parse(health.body)).toEqual({ ok: true });

        const token = await login(sandbox, 'alice', 'FAKE-alice-pass-0000');

        const own = await sandbox.request({
          method: 'GET',
          path: '/orders/101',
          headers: { authorization: `Bearer ${token}` },
        });
        expect(own.status).toBe(200);
        expect((JSON.parse(own.body) as { item: string }).item).toBe("Alice's laptop");

        const other = await sandbox.request({
          method: 'GET',
          path: '/orders/102',
          headers: { authorization: `Bearer ${token}` },
        });
        expect(other.status).toBe(fixture.safe ? 403 : 200);

        // The app container has no internet, so this fetch must fail (exit 1).
        const egress = await runDocker(['exec', `agni-app-${sandbox.id}`, 'node', '-e', EGRESS_SCRIPT], {
          timeoutMs: 45_000,
        });
        expect(egress.code).toBe(1);
      } finally {
        await sandbox.destroy();
      }

      await sandbox.destroy(); // destroy must be idempotent
      await assertNothingLeft();
    }
  }, SUITE_TIMEOUT_MS);

  it('fails with "did not start in time" for an app that never listens, and cleans up', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'agni-nolisten-'));
    try {
      await writeFile(join(dir, 'package.json'), JSON.stringify({ main: 'server.js' }), 'utf8');
      // Stays alive but never binds the port.
      await writeFile(join(dir, 'server.js'), 'setInterval(() => {}, 1000);', 'utf8');

      await expect(createSandbox(dir, { startTimeoutMs: 8_000 })).rejects.toThrow(
        'The app did not start in time.',
      );
      await assertNothingLeft();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, SUITE_TIMEOUT_MS);
});
