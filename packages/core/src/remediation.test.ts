import { describe, expect, it } from 'vitest';
import { buildRemediation } from './remediation';

/** Build a fix kit for a single offending line. */
function kit(ruleId: string, filePath: string, line: string) {
  return buildRemediation({
    ruleId,
    title: ruleId,
    filePath,
    startLine: 1,
    endLine: 1,
    evidenceSnippet: line,
    fileText: `${line}\n`,
  });
}

describe('buildRemediation', () => {
  it('moves a hardcoded secret into an environment variable (AGNI-SEC-001)', () => {
    const secret = 'const API_KEY = "FAKE_do_not_use_0000000000000000";';
    const fix = kit('AGNI-SEC-001', 'src/config.js', secret);
    expect(fix.diff).toContain('--- a/src/config.js');
    expect(fix.diff).toContain('+++ b/src/config.js');
    expect(fix.diff).toContain(`-${secret}`);
    expect(fix.diff).toContain('+const API_KEY = process.env.API_KEY;');
    expect(fix.filesChanged).toEqual(['src/config.js']);
  });

  it('replaces Math.random with a crypto source (AGNI-CRYPTO-002)', () => {
    const line = 'const token = Math.random().toString(36).slice(2);';
    const fix = kit('AGNI-CRYPTO-002', 'src/auth.js', line);
    expect(fix.diff).toContain('-const token = Math.random().toString(36).slice(2);');
    expect(fix.diff).toContain('+const token = crypto.randomUUID();');
  });

  it('replaces a raw password comparison with bcrypt (AGNI-AUTH-003)', () => {
    const line = 'if (user.password === submitted) {';
    const fix = kit('AGNI-AUTH-003', 'src/login.ts', line);
    expect(fix.diff).toContain('+if (await bcrypt.compare(user.password, submitted)) {');
  });

  it('bumps a vulnerable dependency to the fixed version (AGNI-DEP-002)', () => {
    const line = '    "lodash": "4.17.20"';
    const fix = kit('AGNI-DEP-002', 'package.json', line);
    expect(fix.diff).toContain('+    "lodash": "^4.17.21"');
    expect(fix.regressionTest.content).toContain('lodash');
  });

  it('adds a row level security migration (AGNI-RLS-001)', () => {
    const fix = kit('AGNI-RLS-001', 'supabase/schema.sql', 'create table public.notes (');
    expect(fix.filesChanged).toEqual(['supabase/rls-notes.sql']);
    expect(fix.diff).toContain('--- /dev/null');
    expect(fix.diff).toContain('+++ b/supabase/rls-notes.sql');
    expect(fix.diff).toContain('+alter table public.notes enable row level security;');
  });

  it('inserts a guard when the flaw cannot be rewritten mechanically (AGNI-AUTHZ-001)', () => {
    const fix = kit('AGNI-AUTHZ-001', 'src/orders.js', 'app.get("/api/orders/:id", handler);');
    expect(fix.diff).toContain('+// Only return the record when it belongs to the logged-in user:');
    // A guard is a pure insertion: nothing is removed from the file.
    expect(fix.diff).not.toMatch(/^-app\.get/);
  });

  it('always ships the guardrails bundle', () => {
    const fix = kit('AGNI-SEC-001', 'src/config.js', 'const key = "FAKE_do_not_use_0000";');
    expect(fix.userActions.length).toBeGreaterThan(0);
    expect(fix.saferPrompt.length).toBeGreaterThan(0);
    expect(fix.rulesFile.fileName).toBe('.cursorrules');
    expect(fix.rulesFile.content).toContain('# Rules for AI coding tools');
    expect(fix.regressionTest.fileName).toMatch(/^tests\/agni-sec-001-/);
    expect(fix.regressionTest.content).toContain("from 'node:test'");
  });

  it('falls back to a generic kit for an unknown rule', () => {
    const fix = kit('AGNI-UNKNOWN-999', 'src/app.js', 'const x = 1;');
    expect(fix.userActions.length).toBeGreaterThan(0);
    expect(fix.diff).toContain('+++ b/src/app.js');
  });
});
