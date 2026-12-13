import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-INJ-001';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('sql-injection rule', () => {
  it('flags user input concatenated into a query', async () => {
    const project = makeTempProject({
      'src/users.js': [
        'async function search(req) {',
        '  const q = "SELECT * FROM users WHERE name = \'" + req.query.name + "\'";',
        '  return db.query(q);',
        '}',
      ].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(true);
    } finally {
      project.cleanup();
    }
  });

  it('flags user input interpolated in a template literal query', async () => {
    const project = makeTempProject({
      'src/users.js': [
        'async function load(req) {',
        '  return db.query(`SELECT * FROM orders WHERE id = ${req.params.id}`);',
        '}',
      ].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(true);
    } finally {
      project.cleanup();
    }
  });

  it('does not flag a parameterized query', async () => {
    const project = makeTempProject({
      'src/users.js': [
        'async function search(req) {',
        '  return db.query("SELECT * FROM users WHERE name = $1", [req.query.name]);',
        '}',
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
