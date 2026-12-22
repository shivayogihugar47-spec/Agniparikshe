import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-AUTH-003';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('plaintext-password rule', () => {
  it('flags a direct comparison of the submitted password', async () => {
    const project = makeTempProject({
      'src/login.js': [
        "app.post('/login', (req, res) => {",
        '  if (req.body.password === user.password) {',
        '    res.json({ ok: true });',
        '  }',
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

  it('ignores a comparison done through bcrypt.compare', async () => {
    const project = makeTempProject({
      'src/login.js': [
        "app.post('/login', async (req, res) => {",
        '  const ok = await bcrypt.compare(req.body.password, user.passwordHash);',
        '  res.json({ ok });',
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

  it('reports one finding per line even when a line has two comparisons', async () => {
    const project = makeTempProject({
      'src/change-password.js': [
        "app.post('/change-password', (req, res) => {",
        "  if (typeof current_password !== 'string' || typeof new_password !== 'string') {",
        '    return res.status(400).end();',
        '  }',
        '});',
      ].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      const hits = result.findings.filter((f) => f.ruleId === RULE);
      expect(hits).toHaveLength(1);
      expect(hits[0].startLine).toBe(2);
    } finally {
      project.cleanup();
    }
  });
});
