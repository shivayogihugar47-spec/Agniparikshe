import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import type { Rule } from './rule';
import { rules, v01Rules, v02Rules } from './rules/index';
import { scanProject, scanWithRules } from './scan';

const here = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.resolve(here, '../../../fixtures');
const VULNERABLE = path.join(FIXTURES, 'vulnerable-shop');
const SAFE = path.join(FIXTURES, 'safe-shop');
const VULNERABLE_NEXT = path.join(FIXTURES, 'nextjs-supabase-shop');
const SAFE_NEXT = path.join(FIXTURES, 'nextjs-supabase-safe');
const CREDENTIALS_ON_PAGE = path.join(FIXTURES, 'credentials-on-page');
const SECRET_VALUE = 'FAKE_do_not_use_0000000000000000';

/** Mock the npm registry: the given name 404s, everything else exists. */
function stubRegistry(missingName: string): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (String(url).includes(missingName)) return { ok: false, status: 404 };
      return { ok: true, status: 200 };
    }),
  );
}

describe('integration: fixtures/vulnerable-shop', () => {
  it('reports every Express-era rule id at least once', async () => {
    const result = await scanProject(VULNERABLE);
    for (const rule of v01Rules) {
      expect(result.findings.some((f) => f.ruleId === rule.id)).toBe(true);
    }
  });

  it('points the exposed-secret finding at the exact file and line, masked', async () => {
    const result = await scanProject(VULNERABLE);
    const lines = readFileSync(path.join(VULNERABLE, 'src/db.js'), 'utf8').split(/\r?\n/);
    const expectedLine = lines.findIndex((line) => line.includes('API_SECRET')) + 1;

    const finding = result.findings.find(
      (f) => f.ruleId === 'AGNI-SEC-001' && f.filePath === 'src/db.js',
    );
    expect(finding).toBeDefined();
    expect(finding?.startLine).toBe(expectedLine);
    expect(finding?.evidenceSnippet).toContain('FAKE');

    for (const f of result.findings) {
      expect(f.evidenceSnippet).not.toContain(SECRET_VALUE);
    }
  });

  it('does not stop the scan when one rule throws', async () => {
    const throwing: Rule = {
      id: 'AGNI-TEST-000',
      title: 'Throwing Rule',
      cwe: 'CWE-0',
      owasp: 'n/a',
      impact: 1,
      exploitability: 1,
      explanation: 'test rule',
      whyDangerous: 'test',
      whyAiMakesThis: 'test',
      run() {
        throw new Error('boom');
      },
    };
    const result = await scanWithRules(VULNERABLE, [throwing, ...rules]);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain('AGNI-TEST-000');
    expect(result.findings.some((f) => f.ruleId === 'AGNI-SEC-001')).toBe(true);
  });
});

describe('integration: fixtures/safe-shop', () => {
  it('reports zero findings', async () => {
    const result = await scanProject(SAFE);
    expect(result.findings).toEqual([]);
  });
});

describe('integration: fixtures/nextjs-supabase-shop', () => {
  it('reports each v0.2 rule id and points two findings at the exact file and line', async () => {
    stubRegistry('agni-fake-package-xyz-123');
    try {
      const result = await scanWithRules(VULNERABLE_NEXT, rules, { checkRegistry: true });
      for (const rule of v02Rules) {
        expect(result.findings.some((f) => f.ruleId === rule.id)).toBe(true);
      }

      const routeFile = 'src/app/api/orders/[id]/route.ts';
      const routeLines = readFileSync(path.join(VULNERABLE_NEXT, routeFile), 'utf8').split(/\r?\n/);
      const idLine = routeLines.findIndex((line) => line.includes('params.id')) + 1;
      const ownership = result.findings.find(
        (f) => f.ruleId === 'AGNI-AUTHZ-001' && f.filePath === routeFile,
      );
      expect(ownership?.startLine).toBe(idLine);

      const sqlFile = 'supabase/migrations/001_init.sql';
      const sqlLines = readFileSync(path.join(VULNERABLE_NEXT, sqlFile), 'utf8').split(/\r?\n/);
      const tableLine =
        sqlLines.findIndex((line) => line.toLowerCase().includes('create table')) + 1;
      const rls = result.findings.find((f) => f.ruleId === 'AGNI-RLS-001' && f.filePath === sqlFile);
      expect(rls?.startLine).toBe(tableLine);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps going when an async rule rejects', async () => {
    const rejecting: Rule = {
      id: 'AGNI-TEST-999',
      title: 'Rejecting Rule',
      cwe: 'CWE-0',
      owasp: 'n/a',
      impact: 1,
      exploitability: 1,
      explanation: 'test rule',
      whyDangerous: 'test',
      whyAiMakesThis: 'test',
      async run() {
        throw new Error('async boom');
      },
    };
    const result = await scanWithRules(VULNERABLE_NEXT, [rejecting, ...rules]);
    expect(result.warnings.some((w) => w.includes('AGNI-TEST-999'))).toBe(true);
    expect(result.findings.some((f) => f.ruleId === 'AGNI-AUTH-002')).toBe(true);
    expect(result.status).toBe('completed');
  });
});

describe('integration: fixtures/nextjs-supabase-safe', () => {
  it('reports zero findings', async () => {
    stubRegistry('__never_missing__');
    try {
      const result = await scanWithRules(SAFE_NEXT, rules, { checkRegistry: true });
      expect(result.findings).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('integration: fixtures/credentials-on-page', () => {
  it('no longer reports a perfect score when a login pair sits on the landing page', async () => {
    const result = await scanProject(CREDENTIALS_ON_PAGE);
    expect(result.findings.some((f) => f.ruleId === 'AGNI-SEC-002')).toBe(true);
    expect(result.score).toBeLessThan(100);
  });
});
