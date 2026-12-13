import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Rule } from './rule';
import { rules } from './rules/index';
import { scanProject, scanWithRules } from './scan';

const here = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.resolve(here, '../../../fixtures');
const VULNERABLE = path.join(FIXTURES, 'vulnerable-shop');
const SAFE = path.join(FIXTURES, 'safe-shop');
const SECRET_VALUE = 'FAKE_do_not_use_0000000000000000';

describe('integration: fixtures/vulnerable-shop', () => {
  it('reports every rule id at least once', async () => {
    const result = await scanProject(VULNERABLE);
    for (const rule of rules) {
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
