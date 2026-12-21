import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { isDockerAvailable, runDocker, SANDBOX_LABEL } from '@agniparikshe/sandbox';
import { validateConfig } from './config';
import { runAttack } from './run';
import type { AttackConfig } from './types';

const dockerAvailable = await isDockerAvailable();

const here = dirname(fileURLToPath(import.meta.url));
const VULNERABLE = resolve(here, '../../../fixtures/orders-api-vulnerable');
const SAFE = resolve(here, '../../../fixtures/orders-api-safe');
const SUITE_TIMEOUT_MS = 5 * 60_000;

async function loadAttack(dir: string): Promise<AttackConfig> {
  const raw = await readFile(join(dir, 'agniparikshe.attack.json'), 'utf8');
  const result = validateConfig(JSON.parse(raw) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.config;
}

async function labelled(format: string, args: string[]): Promise<string[]> {
  const result = await runDocker([...args, '--filter', `label=${SANDBOX_LABEL}`, '--format', format], { timeoutMs: 30_000 });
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

describe.skipIf(!dockerAvailable)('attack integration (Docker)', () => {
  afterAll(assertNothingLeft);

  it('confirms the vulnerable fixture and blocks the safe fixture', async () => {
    const vulnerable = await runAttack(VULNERABLE, await loadAttack(VULNERABLE));
    const vulnerableCross = vulnerable.results.find((result) => result.recipe === 'cross-user-read');
    expect(vulnerableCross?.exploitSucceeded).toBe(true);

    const safe = await runAttack(SAFE, await loadAttack(SAFE));
    const safeCross = safe.results.find((result) => result.recipe === 'cross-user-read');
    expect(safeCross?.exploitSucceeded).toBe(false);
  }, SUITE_TIMEOUT_MS);
});
