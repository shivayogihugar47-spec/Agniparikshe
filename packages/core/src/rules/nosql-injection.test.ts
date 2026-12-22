import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-INJ-003';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('nosql-injection rule', () => {
  it('flags a whole request object used as a query filter', async () => {
    const project = makeTempProject({
      'src/login.js': [
        "app.post('/login', async (req, res) => {",
        '  const user = await db.users.findOne(req.body);',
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

  it('flags a MongoDB operator key carrying user input', async () => {
    const project = makeTempProject({
      'src/search.js': [
        "app.post('/search', async (req, res) => {",
        '  const rows = await db.users.findOne({ email: req.body.email, $gt: req.body.gt });',
        '  res.json(rows);',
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

  it('ignores a filter built from a validated id', async () => {
    const project = makeTempProject({
      'src/orders.js': [
        "app.get('/orders/:id', async (req, res) => {",
        '  const order = await db.orders.findOne({ _id: new ObjectId(req.params.id) });',
        '  res.json(order);',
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
