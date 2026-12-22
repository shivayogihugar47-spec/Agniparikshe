import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-CSRF-001';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('csrf rule', () => {
  it('flags a state-changing route when cookie sessions have no CSRF protection', async () => {
    const project = makeTempProject({
      'src/server.js': [
        "const session = require('express-session');",
        "app.use(session({ secret: 'x' }));",
        "app.post('/profile', (req, res) => {",
        '  res.json({ ok: true });',
        '});',
      ].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(true);
    } finally {
      project.cleanup();
    }
  });

  it('ignores routes when a CSRF library is present', async () => {
    const project = makeTempProject({
      'src/server.js': [
        "const session = require('express-session');",
        "const csrf = require('csurf');",
        "app.use(session({ secret: 'x' }));",
        'app.use(csrf());',
        "app.post('/profile', (req, res) => {",
        '  res.json({ ok: true });',
        '});',
      ].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(false);
    } finally {
      project.cleanup();
    }
  });

  it('ignores routes when the app does not use cookie sessions', async () => {
    const project = makeTempProject({
      'src/server.js': [
        "app.post('/profile', (req, res) => {",
        '  res.json({ ok: true });',
        '});',
      ].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(false);
    } finally {
      project.cleanup();
    }
  });
});
