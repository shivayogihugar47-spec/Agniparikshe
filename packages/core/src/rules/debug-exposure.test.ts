import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-CONF-002';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('debug-exposure rule', () => {
  it('flags a stack trace sent in the response', async () => {
    const project = makeTempProject({
      'src/server.js': [
        "app.get('/boom', (req, res) => {",
        '  try {',
        "    throw new Error('x');",
        '  } catch (err) {',
        '    res.send(err.stack);',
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

  it('flags a stack trace nested in a JSON response', async () => {
    const project = makeTempProject({
      'src/server.js': [
        'app.use((err, req, res, next) => {',
        '  res.status(500).json({ error: err.stack });',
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

  it('ignores a generic error message', async () => {
    const project = makeTempProject({
      'src/server.js': [
        'app.use((err, req, res, next) => {',
        "  res.status(500).json({ error: 'Internal Server Error' });",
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
