import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-AUTHZ-003';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('admin-check rule', () => {
  it('flags an admin route with no role check', async () => {
    const project = makeTempProject({
      'src/server.js': [
        "app.get('/admin/users', async (req, res) => {",
        '  const users = await db.users.findMany({});',
        '  res.json(users);',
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

  it('flags a Next.js admin route handler without a role check', async () => {
    const project = makeTempProject({
      'src/app/api/admin/users/route.ts': [
        'export async function GET() {',
        '  const users = await db.users.findMany({});',
        '  return Response.json(users);',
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

  it('ignores an admin route protected by a role check', async () => {
    const project = makeTempProject({
      'src/server.js': [
        "app.get('/admin/users', requireAuth, requireAdmin, async (req, res) => {",
        '  const users = await db.users.findMany({});',
        '  res.json(users);',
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
