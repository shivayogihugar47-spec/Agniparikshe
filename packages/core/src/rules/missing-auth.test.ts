import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-AUTH-001';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('missing-auth rule', () => {
  it('flags a data route with no auth middleware', async () => {
    const project = makeTempProject({
      'src/server.js': [
        'const app = require("express")();',
        'app.get("/orders/:id", async (req, res) => {',
        '  const order = await db.orders.findOne({ id: req.params.id });',
        '  res.json(order);',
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

  it('does not flag a route protected by an inline auth handler', async () => {
    const project = makeTempProject({
      'src/server.js': [
        'const app = require("express")();',
        'app.get("/orders/:id", requireAuth, async (req, res) => {',
        '  const order = await db.orders.findOne({ id: req.params.id });',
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

  it('does not flag a route covered by an earlier app.use(auth) middleware', async () => {
    const project = makeTempProject({
      'src/server.js': [
        'const app = require("express")();',
        'app.use(ensureLoggedIn);',
        'app.get("/orders/:id", async (req, res) => {',
        '  const order = await db.orders.findOne({ id: req.params.id });',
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
