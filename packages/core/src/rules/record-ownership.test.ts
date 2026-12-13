import { describe, expect, it } from 'vitest';
import type { ScanResult } from '../scan';
import { scanWithRules } from '../scan';
import { makeTempProject } from '../test-utils';
import { recordOwnershipRule } from './record-ownership';

const RULE = 'AGNI-AUTHZ-001';

async function scan(files: Record<string, string>): Promise<ScanResult> {
  const project = makeTempProject(files);
  try {
    return await scanWithRules(project.dir, [recordOwnershipRule]);
  } finally {
    project.cleanup();
  }
}

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('record-ownership rule', () => {
  it('flags a Supabase lookup by request id with no owner filter', async () => {
    const result = await scan({
      'src/app/api/orders/[id]/route.ts': [
        "import { supabase } from '@/lib/db';",
        'export async function GET(request: Request, { params }: { params: { id: string } }) {',
        "  const order = await supabase.from('orders').select().eq('id', params.id);",
        '  return Response.json(order);',
        '}',
      ].join('\n'),
    });
    expect(hasRule(result.findings)).toBe(true);
  });

  it('flags an Express query by req.params.id with no owner check', async () => {
    const result = await scan({
      'src/server.js': [
        'const app = require("express")();',
        'app.get("/orders/:id", async (req, res) => {',
        '  const rows = await db.query("SELECT * FROM orders WHERE id = $1", [req.params.id]);',
        '  res.json(rows);',
        '});',
      ].join('\n'),
    });
    expect(hasRule(result.findings)).toBe(true);
  });

  it('does not flag a query that also filters by the current user', async () => {
    const result = await scan({
      'src/app/api/orders/[id]/route.ts': [
        "import { supabase } from '@/lib/db';",
        "import { getUser } from '@/lib/auth';",
        'export async function GET(request: Request, { params }: { params: { id: string } }) {',
        '  const user = await getUser();',
        "  const order = await supabase.from('orders').select().eq('id', params.id).eq('user_id', user.id);",
        '  return Response.json(order);',
        '}',
      ].join('\n'),
    });
    expect(hasRule(result.findings)).toBe(false);
  });

  it('does not flag a Prisma lookup scoped to the session user', async () => {
    const result = await scan({
      'src/app/api/orders/[id]/route.ts': [
        "import { prisma } from '@/lib/db';",
        "import { getSession } from '@/lib/auth';",
        'export async function GET(request: Request, { params }: { params: { id: string } }) {',
        '  const session = await getSession();',
        '  const order = await prisma.order.findUnique({ where: { id: params.id, userId: session.user.id } });',
        '  return Response.json(order);',
        '}',
      ].join('\n'),
    });
    expect(hasRule(result.findings)).toBe(false);
  });

  it('does not flag a lookup guarded by an owner comparison', async () => {
    const result = await scan({
      'src/server.js': [
        'const app = require("express")();',
        'app.get("/orders/:id", async (req, res) => {',
        '  const order = await db.orders.findOne({ id: req.params.id });',
        '  if (order.userId !== req.user.id) return res.sendStatus(403);',
        '  res.json(order);',
        '});',
      ].join('\n'),
    });
    expect(hasRule(result.findings)).toBe(false);
  });
});
