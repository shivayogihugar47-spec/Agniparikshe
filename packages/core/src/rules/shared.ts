import ts from 'typescript';
import type { SourceFile } from '../rule';

/** Nearest enclosing function-like node, or undefined at file scope. */
export function enclosingFunction(node: ts.Node): ts.Node | undefined {
  let current: ts.Node | undefined = node.parent;
  while (current) {
    if (
      ts.isFunctionDeclaration(current) ||
      ts.isFunctionExpression(current) ||
      ts.isArrowFunction(current) ||
      ts.isMethodDeclaration(current)
    ) {
      return current;
    }
    current = current.parent;
  }
  return undefined;
}

/** Names that look like a database access (Supabase, Prisma, a raw client, ...). */
export const DB_LIKE = new Set([
  'supabase',
  'prisma',
  'db',
  'pool',
  'client',
  'knex',
  'mongoose',
  'sequelize',
  'query',
  'execute',
  'raw',
  'from',
  'select',
  'insert',
  'update',
  'delete',
  'upsert',
  'create',
  'eq',
  'find',
  'findone',
  'findmany',
  'findunique',
  'findfirst',
]);

/** True when the subtree mentions a database-like call or receiver. */
export function usesDbLikeCall(node: ts.Node): boolean {
  let found = false;
  const visit = (n: ts.Node): void => {
    if (found) return;
    if (ts.isIdentifier(n) && DB_LIKE.has(n.text.toLowerCase())) {
      found = true;
      return;
    }
    if (ts.isPropertyAccessExpression(n) && DB_LIKE.has(n.name.text.toLowerCase())) {
      found = true;
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
}

/** Phrases that mean "authentication was checked" in a Next.js / Supabase app. */
const AUTH_HINT_RE =
  /(\bgetUser\b|\bgetSession\b|\bgetServerSession\b|\bcurrentUser\b|\bverifyToken\b|\brequireAuth\b|\brequireUser\b|\bisLoggedIn\b|\bgetToken\b|jwt\s*\.\s*verify|auth\s*\(\s*\)|authorization|cookies\s*\(\s*\)\s*\.\s*get)/i;

/** True when the subtree performs some authentication check. */
export function hasAuthReference(node: ts.Node, sf: ts.SourceFile): boolean {
  return AUTH_HINT_RE.test(node.getText(sf));
}

/** Phrases that mean a query is scoped to the current user / record owner. */
const OWNER_RE =
  /(user\s*\.\s*id|user_id|userId|session\s*\.\s*user|req\s*\.\s*user|request\s*\.\s*user|auth\s*\.\s*uid|owner_?id|\bowner\b|created_by|createdBy|currentUser|profile\s*\.\s*id)/i;

/** True when the subtree filters or compares against the current user / owner. */
export function hasOwnerReference(node: ts.Node, sf: ts.SourceFile): boolean {
  return OWNER_RE.test(node.getText(sf));
}

/** True when an if-statement in the subtree compares against the current user / owner. */
export function hasOwnerGuard(node: ts.Node, sf: ts.SourceFile): boolean {
  let found = false;
  const visit = (n: ts.Node): void => {
    if (found) return;
    if (ts.isIfStatement(n) && OWNER_RE.test(n.expression.getText(sf))) {
      found = true;
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
}

/** The first `count` lines beginning at the 1-based `startLine`. */
export function firstLines(text: string, startLine: number, count: number): string {
  const lines = text.split(/\r?\n/);
  return lines.slice(Math.max(0, startLine - 1), startLine - 1 + count).join('\n');
}

const ROUTE_BASENAMES = new Set(['route.ts', 'route.js', 'route.tsx', 'route.jsx']);

/** True for a Next.js App Router route handler file (route.* under an "app" folder). */
export function isNextRouteFile(relPath: string): boolean {
  const parts = relPath.split('/');
  const base = (parts[parts.length - 1] ?? '').toLowerCase();
  if (!ROUTE_BASENAMES.has(base)) return false;
  return parts.slice(0, -1).some((p) => p.toLowerCase() === 'app');
}

const SKIP_ROUTE_RE = /(login|signin|signup|register|health|status|public|webhook|callback|favicon)/i;

/** Route path derived from the folders between the last "app" folder and the file. */
export function nextRoutePath(relPath: string): string {
  const dirs = relPath.split('/').slice(0, -1);
  for (let i = dirs.length - 1; i >= 0; i--) {
    if (dirs[i].toLowerCase() === 'app') return dirs.slice(i + 1).join('/');
  }
  return dirs.join('/');
}

/** True when the derived route path is one that is allowed to be public. */
export function isSkippedRoutePath(relPath: string): boolean {
  return SKIP_ROUTE_RE.test(nextRoutePath(relPath));
}

export const NEXT_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);

export interface ExportedHandler {
  name: string;
  node: ts.Node;
}

function hasExportModifier(node: ts.Node): boolean {
  const mods = ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined;
  return Boolean(mods?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));
}

/** Exported GET/POST/... handlers in a route file (function or const arrow). */
export function nextExportedHandlers(sf: ts.SourceFile): ExportedHandler[] {
  const out: ExportedHandler[] = [];
  for (const stmt of sf.statements) {
    if (
      ts.isFunctionDeclaration(stmt) &&
      stmt.name &&
      NEXT_METHODS.has(stmt.name.text) &&
      stmt.body &&
      hasExportModifier(stmt)
    ) {
      out.push({ name: stmt.name.text, node: stmt });
      continue;
    }
    if (ts.isVariableStatement(stmt) && hasExportModifier(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (!ts.isIdentifier(decl.name) || !NEXT_METHODS.has(decl.name.text)) continue;
        const init = decl.initializer;
        if (init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) {
          out.push({ name: decl.name.text, node: decl });
        }
      }
    }
  }
  return out;
}

const EXPRESS_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'all']);
const EXPRESS_RECEIVER_RE = /^(app|router|server|api)$/i;

/** Handler functions passed to app/router.get|post|put|patch|delete(...) in Express. */
export function expressHandlerFunctions(sf: ts.SourceFile): ts.Node[] {
  const out: ts.Node[] = [];
  const visit = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
      const recv = n.expression.expression;
      const method = n.expression.name.text.toLowerCase();
      if (ts.isIdentifier(recv) && EXPRESS_RECEIVER_RE.test(recv.text) && EXPRESS_METHODS.has(method)) {
        for (const arg of n.arguments.slice(1)) {
          if (ts.isArrowFunction(arg) || ts.isFunctionExpression(arg)) out.push(arg);
        }
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** True when a file starts with the "use server" directive. */
export function fileIsServerAction(sf: ts.SourceFile): boolean {
  const first = sf.statements[0];
  return Boolean(
    first &&
      ts.isExpressionStatement(first) &&
      ts.isStringLiteral(first.expression) &&
      first.expression.text === 'use server',
  );
}

/** True when a function body starts with the "use server" directive. */
export function functionIsServerAction(node: ts.Node): boolean {
  const body = ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node)
    ? node.body
    : undefined;
  if (!body || !ts.isBlock(body)) return false;
  const first = body.statements[0];
  return Boolean(
    first &&
      ts.isExpressionStatement(first) &&
      ts.isStringLiteral(first.expression) &&
      first.expression.text === 'use server',
  );
}

/** Top-level function declarations and const-arrow functions in a file. */
export function topLevelFunctions(sf: ts.SourceFile): ts.Node[] {
  const out: ts.Node[] = [];
  for (const stmt of sf.statements) {
    if (ts.isFunctionDeclaration(stmt) && stmt.body) {
      out.push(stmt);
      continue;
    }
    if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        const init = decl.initializer;
        if (init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) out.push(init);
      }
    }
  }
  return out;
}

/** A loaded .sql file for the RLS rule. */
export function sqlFiles(files: SourceFile[]): SourceFile[] {
  return files.filter((f) => f.relPath.toLowerCase().endsWith('.sql'));
}

// Test and spec files, where fixture data and demo credentials are expected.
// A credential here is still shown, but it is much less likely to be a real leak.
const TEST_PATH_RE =
  /(^|\/)(__tests__|__mocks__|test|tests|spec|specs)(\/|$)|\.(test|spec)\.[cm]?[jt]sx?$/i;

/** True when the file lives in a test or spec folder (or is a *.test / *.spec file). */
export function isTestPath(relPath: string): boolean {
  return TEST_PATH_RE.test(relPath);
}
