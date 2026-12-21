import { describe, expect, it } from 'vitest';
import type { Sandbox } from '@agniparikshe/sandbox';
import { runAttack } from './run';
import type { AttackConfig } from './types';

const config: AttackConfig = {
  version: 1,
  name: 'orders-api',
  port: 3000,
  healthPath: '/health',
  users: [
    { name: 'alice', username: 'alice', password: 'FAKE-alice-pass-0000' },
    { name: 'bob', username: 'bob', password: 'FAKE-bob-pass-0000' },
  ],
  login: { path: '/login' },
  resources: [
    {
      name: 'order',
      path: '/orders/{id}',
      ownedIds: { alice: ['101'], bob: ['102'] },
      sensitiveFields: ['item', 'address'],
    },
  ],
};

function fakeSandbox(overrides: Partial<Sandbox>): Sandbox {
  return {
    id: 'agni-app-deadbeef',
    request: async () => ({ status: 500, headers: {}, body: '{}' }),
    logs: async () => 'a log line',
    destroy: async () => undefined,
    ...overrides,
  };
}

describe('runAttack', () => {
  it('destroys the sandbox when the recipes throw', async () => {
    let destroyed = false;
    const sandbox = fakeSandbox({ destroy: async () => { destroyed = true; } });
    const exploding = { ...config } as AttackConfig;
    Object.defineProperty(exploding, 'users', {
      get() {
        throw new Error('boom');
      },
    });

    const outcome = await runAttack('/tmp/whatever', exploding, { createSandbox: async () => sandbox });
    expect(destroyed).toBe(true);
    expect(outcome.results).toEqual([]);
    expect(outcome.error).toBeDefined();
  });

  it('destroys the sandbox when the timeout is hit', async () => {
    let destroyed = false;
    const sandbox = fakeSandbox({
      request: () => new Promise(() => undefined),
      destroy: async () => { destroyed = true; },
    });

    const outcome = await runAttack('/tmp/whatever', config, {
      createSandbox: async () => sandbox,
      totalTimeoutMs: 20,
    });
    expect(destroyed).toBe(true);
    expect(outcome.error).toBe('The attack did not finish in time.');
  });

  it('turns a sandbox start failure into a plain message', async () => {
    const outcome = await runAttack('/tmp/whatever', config, {
      createSandbox: async () => {
        throw new Error('The app did not start in time.');
      },
    });
    expect(outcome.error).toBe('The app did not start in time.');
    expect(outcome.results).toEqual([]);
  });
});
