import { describe, expect, it } from 'vitest';
import type { SandboxRequest, SandboxResponse } from '@agniparikshe/sandbox';
import { runRecipes } from './recipes';
import type { AttackConfig, RequestFn } from './types';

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
  auth: { header: 'Authorization', scheme: 'Bearer' },
  resources: [
    {
      name: 'order',
      path: '/orders/{id}',
      ownedIds: { alice: ['101'], bob: ['102'] },
      sensitiveFields: ['item', 'address'],
    },
  ],
};

const USERS = [
  { username: 'alice', password: 'FAKE-alice-pass-0000', token: 'tok-alice', id: 1 },
  { username: 'bob', password: 'FAKE-bob-pass-0000', token: 'tok-bob', id: 2 },
];

const ORDERS: Record<string, { id: number; userId: number; item: string; address: string }> = {
  '101': { id: 101, userId: 1, item: "Alice's laptop", address: '1 Alice Street' },
  '102': { id: 102, userId: 2, item: "Bob's phone", address: '2 Bob Road' },
};

interface FakeOptions {
  ownershipCheck?: boolean;
  failLogin?: boolean;
  failBaseline?: boolean;
}

function json(status: number, body: unknown): SandboxResponse {
  return { status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
}

function fakeClient(options: FakeOptions = {}): RequestFn {
  const byToken = new Map(USERS.map((user) => [user.token, user]));
  return {
    async request(req: SandboxRequest): Promise<SandboxResponse> {
      if (req.path === '/login') {
        if (options.failLogin) return json(401, { error: 'Unauthorized' });
        const body = JSON.parse(req.body ?? '{}') as { username?: string; password?: string };
        const user = USERS.find((candidate) => candidate.username === body.username && candidate.password === body.password);
        if (!user) return json(401, { error: 'Unauthorized' });
        return json(200, { token: user.token });
      }
      if (options.failBaseline) return json(404, { error: 'Not found' });
      const headers = req.headers ?? {};
      const authKey = Object.keys(headers).find((key) => key.toLowerCase() === 'authorization');
      const token = authKey ? headers[authKey].replace(/^Bearer /, '') : '';
      const user = byToken.get(token);
      if (!user) return json(401, { error: 'Unauthorized' });
      const order = ORDERS[req.path.split('/').pop() ?? ''];
      if (!order) return json(404, { error: 'Not found' });
      if (options.ownershipCheck && order.userId !== user.id) return json(403, { error: 'Not allowed' });
      return json(200, order);
    },
  };
}

describe('runRecipes', () => {
  it('confirms a cross-user read and masks the trace', async () => {
    const run = await runRecipes(config, fakeClient());
    const crossUser = run.results.find((result) => result.recipe === 'cross-user-read');
    expect(crossUser).toBeDefined();
    expect(crossUser?.exploitSucceeded).toBe(true);
    expect(crossUser?.trace.id).toBe('trace-1');
    expect(crossUser?.trace.checkerMessage).toBe("Alice received Bob's private order data (fields: item, address).");
    expect(crossUser?.trace.steps.map((step) => step.description)).toEqual([
      'Log in as alice',
      'Log in as bob',
      "Bob reads their own order (baseline)",
      "Alice asks for Bob's order using Alice's login",
    ]);
    const serialized = JSON.stringify(crossUser?.trace);
    expect(serialized).not.toContain('tok-alice');
    expect(serialized).not.toContain('FAKE-alice-pass-0000');
  });

  it('reports the attack as blocked when the app enforces ownership', async () => {
    const run = await runRecipes(config, fakeClient({ ownershipCheck: true }));
    const crossUser = run.results.find((result) => result.recipe === 'cross-user-read');
    expect(crossUser?.exploitSucceeded).toBe(false);
    expect(crossUser?.trace.checkerMessage).toBe('Attack blocked: the app refused the request (HTTP 403).');
  });

  it('returns a plain message when a login fails', async () => {
    const run = await runRecipes(config, fakeClient({ failLogin: true }));
    expect(run.results).toEqual([]);
    expect(run.error).toBe('Could not log in as alice.');
  });

  it('skips the recipe when the owner cannot read their own record', async () => {
    const run = await runRecipes(config, fakeClient({ failBaseline: true }));
    const crossUser = run.results.find((result) => result.recipe === 'cross-user-read');
    expect(crossUser?.exploitSucceeded).toBe(false);
    expect(crossUser?.skipped).toContain('skipped');
  });
});
