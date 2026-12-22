import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-INJ-002';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('command-injection rule', () => {
  it('flags user input passed to exec()', async () => {
    const project = makeTempProject({
      'src/server.js': [
        "const { exec } = require('child_process');",
        "app.get('/ping', (req, res) => {",
        '  exec(req.query.host, (err, out) => res.send(out));',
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

  it('flags user input turned into code with new Function()', async () => {
    const project = makeTempProject({
      'src/calc.js': [
        "app.post('/calc', (req, res) => {",
        "  const fn = new Function('return ' + req.body.expr);",
        '  res.json(fn());',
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

  it('ignores constant commands and execFile without a shell option', async () => {
    const project = makeTempProject({
      'src/safe.js': [
        "const { exec, execFile } = require('child_process');",
        "app.get('/ping', (req, res) => {",
        "  exec('echo hello', (err, out) => res.send(out));",
        "  execFile('/bin/ping', ['-c', '1', req.query.host]);",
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
