import { describe, expect, it } from 'vitest';
import type { ScanResult } from '../scan';
import { scanWithRules } from '../scan';
import { makeTempProject } from '../test-utils';
import { supabaseRlsRule } from './supabase-rls';

const RULE = 'AGNI-RLS-001';
const SQL = 'supabase/migrations/001_init.sql';

async function scan(files: Record<string, string>): Promise<ScanResult> {
  const project = makeTempProject(files);
  try {
    return await scanWithRules(project.dir, [supabaseRlsRule]);
  } finally {
    project.cleanup();
  }
}

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('supabase-rls rule', () => {
  it('flags a public table with no Row Level Security', async () => {
    const result = await scan({
      [SQL]: [
        'create table if not exists public.orders (',
        '  id uuid primary key,',
        '  user_id uuid',
        ');',
      ].join('\n'),
    });
    expect(hasRule(result.findings)).toBe(true);
  });

  it('handles quoted names, a schema prefix and mixed case', async () => {
    const result = await scan({
      [SQL]: ['CREATE TABLE IF NOT EXISTS "public"."Orders" (', '  id uuid primary key', ');'].join(
        '\n',
      ),
    });
    expect(hasRule(result.findings)).toBe(true);
  });

  it('flags a policy that allows everyone', async () => {
    const result = await scan({
      [SQL]: [
        'create table public.orders (id uuid primary key);',
        'alter table public.orders enable row level security;',
        'create policy "anyone" on public.orders for select using (true);',
      ].join('\n'),
    });
    expect(hasRule(result.findings)).toBe(true);
  });

  it('does not flag a table with Row Level Security enabled', async () => {
    const result = await scan({
      [SQL]: [
        'create table public.profiles (id uuid primary key);',
        'alter table public.profiles enable row level security;',
      ].join('\n'),
    });
    expect(hasRule(result.findings)).toBe(false);
  });

  it('does not flag owner-based policies', async () => {
    const result = await scan({
      [SQL]: [
        'create table public.orders (id uuid primary key, user_id uuid);',
        'alter table public.orders enable row level security;',
        'create policy "own" on public.orders for select to authenticated using (auth.uid() = user_id);',
      ].join('\n'),
    });
    expect(hasRule(result.findings)).toBe(false);
  });

  it('reports nothing when there are no .sql files', async () => {
    const result = await scan({
      'package.json': '{\n  "name": "no-sql-here"\n}\n',
    });
    expect(result.findings).toEqual([]);
  });

  it('does not flag plain PostgreSQL SQL when the project does not use Supabase', async () => {
    const result = await scan({
      'postgres/schema.sql': [
        'create table public.users (id uuid primary key, email text not null);',
        'create table public.cases (id uuid primary key, case_no text not null);',
      ].join('\n'),
    });
    expect(hasRule(result.findings)).toBe(false);
  });

  it('still flags a table when the project depends on Supabase outside a supabase/ folder', async () => {
    const result = await scan({
      'package.json': '{\n  "dependencies": { "@supabase/supabase-js": "^2" }\n}\n',
      'db/schema.sql': 'create table public.orders (id uuid primary key);\n',
    });
    expect(hasRule(result.findings)).toBe(true);
  });
});
