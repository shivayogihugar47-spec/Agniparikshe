import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-INJ-006';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('ssrf rule', () => {
  it('flags fetch() with a URL taken from user input', async () => {
    const project = makeTempProject({
      'src/proxy.js': [
        "app.get('/fetch', async (req, res) => {",
        '  const r = await fetch(req.query.url);',
        '  res.json(await r.json());',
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

  it('flags axios.get() with a URL taken from the request body', async () => {
    const project = makeTempProject({
      'src/proxy.js': [
        "app.post('/preview', async (req, res) => {",
        '  const r = await axios.get(req.body.url);',
        '  res.json(r.data);',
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

  it('ignores a fetch to a fixed URL', async () => {
    const project = makeTempProject({
      'src/status.js': [
        "app.get('/status', async (req, res) => {",
        "  const r = await fetch('https://api.internal/status');",
        '  res.json(await r.json());',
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
