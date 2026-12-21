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
  listAll?: boolean;
  noList?: boolean;
  acceptAnyToken?: boolean;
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
      const user = options.acceptAnyToken && token.length > 0 ? USERS[0] : byToken.get(token);

      if (req.path === '/orders') {
        if (options.noList) return json(404, { error: 'Not found' });
        if (!user) return json(401, { error: 'Unauthorized' });
        const orders = Object.values(ORDERS);
        return json(200, options.listAll ? orders : orders.filter((order) => order.userId === user.id));
      }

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

  it('confirms a cross-user list read and masks the trace', async () => {
    const run = await runRecipes(config, fakeClient({ listAll: true }));
    const list = run.results.find((result) => result.recipe === 'cross-user-list-read');
    expect(list).toBeDefined();
    expect(list?.exploitSucceeded).toBe(true);
    expect(list?.trace.checkerMessage).toBe("Alice received Bob's private order data from the order list (fields: item, address).");
    const serialized = JSON.stringify(list?.trace);
    expect(serialized).not.toContain('tok-alice');
    expect(serialized).not.toContain('FAKE-bob-pass-0000');
  });

  it('reports the list read as blocked when the app filters the list by owner', async () => {
    const run = await runRecipes(config, fakeClient());
    const list = run.results.find((result) => result.recipe === 'cross-user-list-read');
    expect(list?.exploitSucceeded).toBe(false);
    expect(list?.trace.checkerMessage).toBe("Attack blocked: the attack response did not contain the owner's private values.");
  });

  it('skips the list read when the app has no list route', async () => {
    const run = await runRecipes(config, fakeClient({ noList: true }));
    const list = run.results.find((result) => result.recipe === 'cross-user-list-read');
    expect(list?.exploitSucceeded).toBe(false);
    expect(list?.skipped).toBe('The app has no order list route, so this check was skipped.');
  });

  it('confirms an invalid-token read when the app never checks the token', async () => {
    const run = await runRecipes(config, fakeClient({ acceptAnyToken: true }));
    const invalid = run.results.find((result) => result.recipe === 'invalid-token-read');
    expect(invalid).toBeDefined();
    expect(invalid?.exploitSucceeded).toBe(true);
    expect(invalid?.trace.checkerMessage).toBe("Alice's private order data was returned with an invalid login token (fields: item, address).");
    const serialized = JSON.stringify(invalid?.trace);
    expect(serialized).not.toContain('agniparikshe-invalid-token');
  });

  it('reports the invalid-token read as blocked when the app checks the token', async () => {
    const run = await runRecipes(config, fakeClient());
    const invalid = run.results.find((result) => result.recipe === 'invalid-token-read');
    expect(invalid?.exploitSucceeded).toBe(false);
    expect(invalid?.trace.checkerMessage).toBe('Attack blocked: the app refused the request (HTTP 401).');
  });
});
