import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-LOG-001';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('secret-logging rule', () => {
  it('flags a password written to the console', async () => {
    const project = makeTempProject({
      'src/login.js': [
        "app.post('/login', (req, res) => {",
        '  console.log(req.body.password);',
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

  it('flags a token written through a logger', async () => {
    const project = makeTempProject({
      'src/auth.js': ['logger.info({ apiKey: config.apiKey });'].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(true);
    } finally {
      project.cleanup();
    }
  });

  it('ignores logging of normal messages', async () => {
    const project = makeTempProject({
      'src/server.js': [
        "console.log('user logged in');",
        'console.info({ userId: user.id });',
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
