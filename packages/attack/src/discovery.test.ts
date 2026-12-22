import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Sandbox } from '@agniparikshe/sandbox';
import {
  discoverAndRun,
  findCreateRouteForResource,
  findLoginRoute,
  findSignupRoute,
  inferResourceFromFinding,
} from './discovery';
import { runDiscovery } from './run-discovery';
import type { AttackFinding, DiscoveryContext } from './discovery-scan';

function ctx(files: Record<string, string>): DiscoveryContext {
  return { files: Object.entries(files).map(([relPath, text]) => ({ relPath, text })) };
}

function tempProject(files: Record<string, string>): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(join(tmpdir(), 'agni-discovery-'));
  for (const [name, content] of Object.entries(files)) {
    const target = join(dir, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

const neverCalled = {
  request: async () => ({ status: 500, headers: {}, body: '{}' }),
};

describe('inferResourceFromFinding', () => {
  it('recovers the route from an Express-style finding', () => {
    const finding: AttackFinding = {
      ruleId: 'AGNI-AUTH-001',
      explanation:
        'A data route is reachable without any authentication check. The route "GET /orders/:id" reaches the database without any authentication check in src/server.js.',
      filePath: 'src/server.js',
    };
    expect(inferResourceFromFinding(finding)).toEqual({
      name: 'order',
      path: '/orders/{id}',
      pathBase: '/orders',
      method: 'GET',
      idParam: 'id',
    });
  });

  it('recovers the route from a Next.js-style finding', () => {
    const finding: AttackFinding = {
      ruleId: 'AGNI-AUTH-002',
      explanation:
        'A Next.js route handler reaches the database without any authentication check. The Next.js route handler "GET" in src/app/api/invoices/[id]/route.ts reaches the database without any authentication check.',
      filePath: 'src/app/api/invoices/[id]/route.ts',
    };
    expect(inferResourceFromFinding(finding)).toEqual({
      name: 'invoice',
      path: '/api/invoices/{id}',
      pathBase: '/api/invoices',
      method: 'GET',
      idParam: 'id',
    });
  });

  it('returns null when no route path can be recovered', () => {
    const ownership: AttackFinding = {
      ruleId: 'AGNI-AUTHZ-001',
      explanation:
        'A record is looked up by a request id without checking that it belongs to the current user. A database call in src/server.js uses an id from the request without filtering by the current user.',
      filePath: 'src/server.js',
    };
    expect(inferResourceFromFinding(ownership)).toBeNull();

    const noSlot: AttackFinding = {
      ruleId: 'AGNI-AUTH-001',
      explanation: 'The route "POST /orders" reaches the database without any authentication check in src/server.js.',
      filePath: 'src/server.js',
    };
    expect(inferResourceFromFinding(noSlot)).toBeNull();
  });
});

describe('findSignupRoute', () => {
  it('finds a clearly named signup route', () => {
    const context = ctx({
      'server.js': "app.post('/signup', (req, res) => { const { email, password } = req.body; res.json({ ok: true }); });",
    });
    const route = findSignupRoute(context);
    expect(route?.path).toBe('/signup');
    expect(route?.fields).toContain('email');
    expect(route?.fields).toContain('password');
  });

  it('finds a differently named route that still matches', () => {
    const context = ctx({
      'routes/auth.js': "router.post('/accounts/register', (req, res) => { const { name, password } = req.body; res.status(201).json({}); });",
    });
    expect(findSignupRoute(context)?.path).toBe('/accounts/register');
  });

  it('returns undefined when there is no signup route', () => {
    const context = ctx({ 'server.js': "app.get('/orders/:id', (req, res) => res.json({}));" });
    expect(findSignupRoute(context)).toBeUndefined();
  });
});

describe('findLoginRoute', () => {
  it('finds the login route and guesses the token field', () => {
    const context = ctx({
      'server.js':
        "app.post('/login', (req, res) => { const { username, password } = req.body; const accessToken = 'x'; res.json({ accessToken }); });",
    });
    const route = findLoginRoute(context);
    expect(route?.path).toBe('/login');
    expect(route?.usernameField).toBe('username');
    expect(route?.passwordField).toBe('password');
    expect(route?.tokenField).toBe('accessToken');
  });

  it('returns undefined when there is no login route', () => {
    const context = ctx({ 'server.js': "app.get('/orders/:id', (req, res) => res.json({}));" });
    expect(findLoginRoute(context)).toBeUndefined();
  });
});

describe('findCreateRouteForResource', () => {
  it('finds the POST route on the exact resource base', () => {
    const context = ctx({
      'server.js': "app.post('/orders', (req, res) => res.status(201).json({ id: 1 }));\napp.get('/orders/:id', (req, res) => res.json({}));",
    });
    expect(findCreateRouteForResource(context, '/orders')?.path).toBe('/orders');
  });

  it('does not accept the {id} route as the create route', () => {
    const context = ctx({
      'server.js': "app.get('/orders/:id', (req, res) => res.json({}));",
    });
    expect(findCreateRouteForResource(context, '/orders')).toBeUndefined();
  });
});

describe('discoverAndRun', () => {
  it('reports could_not_verify when there is no signup route', async () => {
    const project = tempProject({
      'server.js': "const app = require('express')();\napp.get('/orders/:id', (req, res) => res.json({}));",
    });
    const finding: AttackFinding = {
      ruleId: 'AGNI-AUTH-001',
      explanation: 'The route "GET /orders/:id" reaches the database without any authentication check in server.js.',
      filePath: 'server.js',
    };
    try {
      const outcome = await discoverAndRun(neverCalled, finding, project.dir);
      expect(outcome.outcome).toBe('could_not_verify');
      if (outcome.outcome === 'could_not_verify') {
        expect(outcome.reason).toMatch(/signup/i);
      }
    } finally {
      project.cleanup();
    }
  });
});

describe('runDiscovery', () => {
  it('turns a sandbox failure into could_not_verify instead of throwing', async () => {
    const project = tempProject({ 'server.js': '// empty\n' });
    const finding: AttackFinding = {
      ruleId: 'AGNI-AUTH-001',
      explanation: 'The route "GET /orders/:id" reaches the database without any authentication check in server.js.',
      filePath: 'server.js',
    };
    const failing = async (): Promise<Sandbox> => {
      throw new Error('Docker is not available.');
    };
    try {
      const result = await runDiscovery(project.dir, finding, { createSandbox: failing });
      expect(result.outcome.outcome).toBe('could_not_verify');
    } finally {
      project.cleanup();
    }
  });
});

describe('broadened route discovery', () => {
  it('reads Fastify shorthand routes', () => {
    const context = ctx({
      'server.js':
        "const fastify = require('fastify')();\nfastify.post('/signup', async (req, reply) => { const { email, password } = req.body; return { ok: true }; });",
    });
    const route = findSignupRoute(context);
    expect(route?.path).toBe('/signup');
    expect(route?.fields).toContain('password');
  });

  it('reads Fastify object routes', () => {
    const context = ctx({
      'server.js':
        "const server = require('fastify')();\nserver.route({ method: 'POST', url: '/register', handler: async (req, reply) => { const { name, password } = req.body; return {}; } });",
    });
    expect(findSignupRoute(context)?.path).toBe('/register');
  });

  it('reads chained Express router.route() routes', () => {
    const context = ctx({
      'routes.js':
        "router.route('/signup').post((req, res) => { const { username, password } = req.body; res.json({}); });",
    });
    expect(findSignupRoute(context)?.path).toBe('/signup');
  });

  it('reads a Next.js pages/api handler', () => {
    const context = ctx({
      'pages/api/signup.ts':
        "export default function handler(req, res) { if (req.method === 'POST') { const { email, password } = req.body; res.status(200).json({ ok: true }); } }",
    });
    expect(findSignupRoute(context)?.path).toBe('/api/signup');
  });

  it('matches a create route across the /api prefix', () => {
    const context = ctx({
      'server.js': "app.post('/orders', (req, res) => { const { item } = req.body; res.status(201).json({ id: 1 }); });",
    });
    expect(findCreateRouteForResource(context, '/api/orders')?.path).toBe('/orders');
  });

  it('ignores the signup route when picking the login route', () => {
    const context = ctx({
      'server.js':
        "app.post('/auth/signup', (req, res) => { const { email, password } = req.body; res.json({}); });\napp.post('/auth/login', (req, res) => { const { email, password } = req.body; res.json({ token: 'x' }); });",
    });
    expect(findLoginRoute(context, '/auth/signup')?.path).toBe('/auth/login');
  });
});
