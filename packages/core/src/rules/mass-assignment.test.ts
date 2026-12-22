import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-AUTHZ-002';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('mass-assignment rule', () => {
  it('flags the request body spread into a create call', async () => {
    const project = makeTempProject({
      'src/users.js': [
        "app.post('/users', async (req, res) => {",
        '  const user = await db.users.create({ ...req.body });',
        '  res.json(user);',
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

  it('flags Object.assign with the request body', async () => {
    const project = makeTempProject({
      'src/users.js': [
        "app.put('/users/:id', async (req, res) => {",
        '  Object.assign(user, req.body);',
        '  res.json(user);',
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

  it('ignores picking only the allowed fields', async () => {
    const project = makeTempProject({
      'src/users.js': [
        "app.post('/users', async (req, res) => {",
        '  const user = await db.users.create({ email: req.body.email, name: req.body.name });',
        '  res.json(user);',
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
