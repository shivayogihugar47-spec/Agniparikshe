import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { firstLines, sqlFiles } from './shared';

interface TableHit {
  table: string;
  relPath: string;
  line: number;
  evidence: string;
}

interface PolicyHit {
  table: string;
  relPath: string;
  line: number;
  evidence: string;
  restricted: boolean;
}

/** Replace comments with spaces but keep newlines so line numbers stay correct. */
function stripComments(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/--[^\n]*/g, '');
}

function lineAtIndex(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text[i] === '\n') line += 1;
  }
  return line;
}

/** "public"."orders" -> { schema: "public", table: "orders" }. */
function parseTableRef(raw: string): { schema: string; table: string } {
  const parts = raw
    .split('.')
    .map((p) => p.replace(/^["'`\[]+/, '').replace(/["'`\]]+$/, '').trim().toLowerCase());
  if (parts.length >= 2) {
    return { schema: parts[parts.length - 2] ?? '', table: parts[parts.length - 1] ?? '' };
  }
  return { schema: 'public', table: parts[0] ?? '' };
}

const CREATE_TABLE_RE = /create\s+table\s+(?:if\s+not\s+exists\s+)?([a-z0-9_"`[\].]+)/gi;
const ENABLE_RLS_RE =
  /alter\s+table\s+(?:if\s+exists\s+)?([a-z0-9_"`[\].]+)\s+enable\s+row\s+level\s+security/gi;
const CREATE_POLICY_RE = /create\s+policy[\s\S]*?;/gi;

// Row Level Security only matters when the tables are exposed through Supabase's
// public REST API (reached with the anon key). A plain PostgreSQL project, where
// only the backend connects, does not need it — so only run this rule when the
// project actually uses Supabase.
const SUPABASE_PATH_RE = /(^|\/)supabase\//i;
const SUPABASE_TEXT_RE =
  /@supabase\/|\bNEXT_PUBLIC_SUPABASE\w*\b|\bSUPABASE_(URL|ANON_KEY|SERVICE_ROLE_KEY)\b|\bauth\.(uid|users|role)\b/i;

function usesSupabase(files: SourceFile[]): boolean {
  return files.some(
    (file) => SUPABASE_PATH_RE.test(file.relPath) || SUPABASE_TEXT_RE.test(file.text),
  );
}

function collectCreateTables(files: SourceFile[]): TableHit[] {
  const hits: TableHit[] = [];
  for (const file of files) {
    const text = stripComments(file.text);
    CREATE_TABLE_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = CREATE_TABLE_RE.exec(text))) {
      const ref = parseTableRef(match[1] ?? '');
      if (!ref.table) continue;
      if (ref.schema !== 'public' && ref.schema !== '') continue;
      const line = lineAtIndex(text, match.index);
      hits.push({ table: ref.table, relPath: file.relPath, line, evidence: firstLines(file.text, line, 3) });
    }
  }
  return hits;
}

function collectEnabledTables(files: SourceFile[]): Set<string> {
  const enabled = new Set<string>();
  for (const file of files) {
    const text = stripComments(file.text);
    ENABLE_RLS_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = ENABLE_RLS_RE.exec(text))) {
      enabled.add(parseTableRef(match[1] ?? '').table);
    }
  }
  return enabled;
}

function collectPolicies(files: SourceFile[]): PolicyHit[] {
  const hits: PolicyHit[] = [];
  for (const file of files) {
    const text = stripComments(file.text);
    CREATE_POLICY_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = CREATE_POLICY_RE.exec(text))) {
      const stmt = match[0];
      const allowsEveryone =
        /using\s*\(\s*true\s*\)/i.test(stmt) || /with\s*check\s*\(\s*true\s*\)/i.test(stmt);
      if (!allowsEveryone) continue;
      const table = parseTableRef(stmt.match(/\bon\s+([a-z0-9_"`[\].]+)/i)?.[1] ?? '').table;
      const toClause = stmt.match(/\bto\s+([^;]*?)(?=\busing\b|\bwith\b|;|$)/i)?.[1] ?? '';
      const restricted = toClause.trim().length > 0 && !/\b(anon|public)\b/i.test(toClause);
      const line = lineAtIndex(text, match.index);
      hits.push({
        table,
        relPath: file.relPath,
        line,
        evidence: firstLines(file.text, line, 3),
        restricted,
      });
    }
  }
  return hits;
}

export const supabaseRlsRule: Rule = {
  id: 'AGNI-RLS-001',
  title: 'Database Table Without Row Level Security',
  cwe: 'CWE-284',
  owasp: 'A01:2021 Broken Access Control',
  impact: 4,
  exploitability: 3,
  explanation: 'A Supabase table is reachable through the public API without Row Level Security.',
  whyDangerous:
    'Anyone who has the public Supabase key can read or change every row of the table.',
  whyAiMakesThis:
    'AI tools create tables so the app works and forget to turn on Row Level Security, which leaves the table open to anyone who has the public Supabase key.',
  run(ctx: ScanContext): RawFinding[] {
    if (!usesSupabase(ctx.files)) return [];
    const sqls = sqlFiles(ctx.files);
    if (sqls.length === 0) return [];

    const findings: RawFinding[] = [];
    const enabled = collectEnabledTables(sqls);
    const seen = new Set<string>();
    for (const hit of collectCreateTables(sqls)) {
      if (enabled.has(hit.table) || seen.has(hit.table)) continue;
      seen.add(hit.table);
      findings.push({
        relPath: hit.relPath,
        startLine: hit.line,
        endLine: hit.line,
        evidence: hit.evidence,
        detail: `The table "${hit.table}" is created in ${hit.relPath} without ENABLE ROW LEVEL SECURITY.`,
      });
    }

    for (const policy of collectPolicies(sqls)) {
      findings.push({
        relPath: policy.relPath,
        startLine: policy.line,
        endLine: policy.line,
        evidence: policy.evidence,
        detail: policy.restricted
          ? `A policy on "${policy.table}" in ${policy.relPath} uses USING (true); it is one severity level lower because it only applies to authenticated users.`
          : `A policy on "${policy.table}" in ${policy.relPath} allows everyone with USING (true).`,
      });
    }
    return findings;
  },
};
