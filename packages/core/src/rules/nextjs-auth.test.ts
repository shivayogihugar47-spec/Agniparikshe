import { describe, expect, it } from 'vitest';
import type { ScanResult } from '../scan';
import { scanWithRules } from '../scan';
import { makeTempProject } from '../test-utils';
import { nextjsAuthRule } from './nextjs-auth';

const RULE = 'AGNI-AUTH-002';

async function scan(files: Record<string, string>): Promise<ScanResult> {
  const project = makeTempProject(files);
  try {
    return await scanWithRules(project.dir, [nextjsAuthRule]);
  } finally {
    project.cleanup();
  }
}

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('nextjs-auth rule', () => {
  it('flags an unprotected route handler that reaches the database', async () => {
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

  it('flags an unprotected Server Action with a Server Action title', async () => {
    const result = await scan({
      'src/app/actions.ts': [
        "'use server';",
        "import { supabase } from '@/lib/db';",
        'export async function deleteOrder(id: string) {',
        "  await supabase.from('orders').delete().eq('id', id);",
        '}',
      ].join('\n'),
    });
    const finding = result.findings.find((f) => f.ruleId === RULE);
    expect(finding).toBeDefined();
    expect(finding?.title).toContain('Server Action');
  });

  it('does not flag a handler that checks the user', async () => {
    const result = await scan({
      'src/app/api/profile/route.ts': [
        "import { supabase } from '@/lib/db';",
        "import { getUser } from '@/lib/auth';",
        'export async function GET() {',
        '  const user = await getUser();',
        "  if (!user) return new Response('Unauthorized', { status: 401 });",
        "  const data = await supabase.from('profiles').select().eq('id', user.id);",
        '  return Response.json(data);',
        '}',
      ].join('\n'),
    });
    expect(hasRule(result.findings)).toBe(false);
  });

  it('does not flag a public health route', async () => {
    const result = await scan({
      'src/app/api/health/route.ts': [
        'export async function GET() {',
        '  return Response.json({ ok: true });',
        '}',
      ].join('\n'),
    });
    expect(hasRule(result.findings)).toBe(false);
  });

  it('does not flag a route handler that never touches the database', async () => {
    const result = await scan({
      'src/app/api/time/route.ts': [
        'export async function GET() {',
        '  return Response.json({ now: new Date().toISOString() });',
        '}',
      ].join('\n'),
    });
    expect(hasRule(result.findings)).toBe(false);
  });
});
