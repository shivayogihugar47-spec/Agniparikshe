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
});
