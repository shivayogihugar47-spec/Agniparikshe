import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-INJ-005';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('path-traversal rule', () => {
  it('flags a file path built from user input', async () => {
    const project = makeTempProject({
      'src/files.js': [
        "const fs = require('fs');",
        "app.get('/download', (req, res) => {",
        "  fs.readFile('/data/' + req.query.name, (err, data) => res.send(data));",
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

  it('ignores a path that is sanitised with basename', async () => {
    const project = makeTempProject({
      'src/files.js': [
        "const fs = require('fs');",
        "const path = require('path');",
        "app.get('/download', (req, res) => {",
        '  const safe = path.basename(req.query.name);',
        "  fs.readFile('/data/' + safe, (err, data) => res.send(data));",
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

  it('ignores a constant file path', async () => {
    const project = makeTempProject({
      'src/files.js': [
        "const fs = require('fs');",
        "fs.readFile('/data/static.txt', (err, data) => {});",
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
