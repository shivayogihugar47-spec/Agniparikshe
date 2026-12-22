import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildImmunizeBundle } from './immunize';
import type { AttackConfig, AttackResource } from './types';

const config: AttackConfig = {
  version: 1,
  name: 'orders-api',
  users: [
    { name: 'alice', username: 'alice', password: 'FAKE-alice-pass-0000' },
    { name: 'bob', username: 'bob', password: 'FAKE-bob-pass-0000' },
  ],
  login: { path: '/login' },
  resources: [],
};

const resource: AttackResource = {
  name: 'order',
  path: '/orders/{id}',
  ownedIds: { alice: ['101'], bob: ['102'] },
  sensitiveFields: ['item', 'address'],
};

const temps: string[] = [];

afterAll(async () => {
  for (const dir of temps) await rm(dir, { recursive: true, force: true });
});

async function nodeCheck(fileName: string, content: string): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), 'agni-immunize-'));
  temps.push(dir);
  const file = join(dir, fileName);
  await writeFile(file, content, 'utf8');
  expect(() => execFileSync('node', ['--check', file], { stdio: 'pipe' })).not.toThrow();
}

describe('buildImmunizeBundle', () => {
  it('builds the ownership bundle for AGNI-AUTHZ-001', async () => {
    const bundle = buildImmunizeBundle('AGNI-AUTHZ-001', config, resource);
    expect(bundle.userActions.length).toBeGreaterThanOrEqual(3);
    expect(bundle.saferPrompt).toContain('order');
    expect(bundle.saferPrompt).toContain('logged-in user');
    expect(bundle.rulesFile.fileName).toBe('.cursorrules');
    expect(bundle.regressionTest.fileName).toBe('order.ownership.test.mjs');
    expect(bundle.regressionTest.content).toContain('/orders/102');
    expect(bundle.regressionTest.content).toContain('[401, 403, 404]');
    await nodeCheck(bundle.regressionTest.fileName, bundle.regressionTest.content);
  });

  it('builds the no-login bundle for AGNI-AUTH-001', async () => {
    const bundle = buildImmunizeBundle('AGNI-AUTH-001', config, resource);
    expect(bundle.userActions.length).toBeGreaterThanOrEqual(3);
    expect(bundle.saferPrompt).toContain('return 401');
    expect(bundle.regressionTest.fileName).toBe('order.auth.test.mjs');
    expect(bundle.regressionTest.content).toContain('[401, 403]');
    await nodeCheck(bundle.regressionTest.fileName, bundle.regressionTest.content);
  });

  it('builds the CORS bundle for AGNI-CONF-001', async () => {
    const bundle = buildImmunizeBundle('AGNI-CONF-001', config, resource);
    expect(bundle.userActions.length).toBeGreaterThanOrEqual(3);
    expect(bundle.saferPrompt).toContain('trusted origins');
    expect(bundle.regressionTest.fileName).toBe('cors-origin.test.mjs');
    expect(bundle.regressionTest.content).toContain('access-control-allow-origin');
    await nodeCheck(bundle.regressionTest.fileName, bundle.regressionTest.content);
  });
});
