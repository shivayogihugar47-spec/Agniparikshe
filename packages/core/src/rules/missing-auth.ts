import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { contextLines, lineOf } from './support';

const ROUTE_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete']);
const AUTH_RE =
  /(auth|protect|requireUser|requireAuth|verifyToken|jwt|session|isLoggedIn|ensureLoggedIn|passport)/i;
const SKIP_PATH_RE = /(login|signin|signup|register|health|status|public|webhook|favicon)/i;
const DB_NAMES = new Set([
  'db',
  'prisma',
  'supabase',
  'pool',
  'client',
  'knex',
  'mongoose',
  'sequelize',
  'query',
  'findone',
  'findmany',
  'find',
  'insert',
  'update',
  'delete',
  'from',
]);

function isAppRouter(expr: ts.Expression): boolean {
  return ts.isIdentifier(expr) && (expr.text === 'app' || expr.text === 'router');
}

function nameMatches(node: ts.Node, re: RegExp): boolean {
  if (ts.isIdentifier(node)) return re.test(node.text);
  if (ts.isPropertyAccessExpression(node)) return re.test(node.name.text);
  if (ts.isCallExpression(node)) return nameMatches(node.expression, re);
  return false;
}

function authUsePositions(sf: ts.SourceFile): number[] {
  const positions: number[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'use' &&
      isAppRouter(node.expression.expression) &&
      node.arguments.some((arg) => nameMatches(arg, AUTH_RE))
    ) {
      positions.push(node.getStart(sf));
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return positions;
}

function handlerHasDbLike(handler: ts.Node): boolean {
  let found = false;
  const visit = (node: ts.Node): void => {
    if (found) return;
    if (ts.isIdentifier(node) && DB_NAMES.has(node.text.toLowerCase())) {
      found = true;
      return;
    }
    if (ts.isPropertyAccessExpression(node) && DB_NAMES.has(node.name.text.toLowerCase())) {
      found = true;
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(handler);
  return found;
}

function inspectRoute(
  call: ts.CallExpression,
  file: SourceFile,
  authUses: number[],
  push: (h: RawFinding) => void,
): void {
  const sf = file.ast;
  if (!sf || !ts.isPropertyAccessExpression(call.expression)) return;
  if (!isAppRouter(call.expression.expression)) return;
  const method = call.expression.name.text.toLowerCase();
  if (!ROUTE_METHODS.has(method)) return;

  const pathArg = call.arguments[0];
  if (!pathArg || !ts.isStringLiteral(pathArg) || SKIP_PATH_RE.test(pathArg.text)) return;

  const handlers = call.arguments.slice(1);
  if (handlers.length === 0) return;
  if (handlers.some((handler) => nameMatches(handler, AUTH_RE))) return;
  if (authUses.some((pos) => pos < call.getStart(sf))) return;
  if (!handlers.some(handlerHasDbLike)) return;

  const startLine = lineOf(sf, call.getStart(sf));
  push({
    relPath: file.relPath,
    startLine,
    endLine: startLine,
    evidence: contextLines(file.text, startLine, startLine + 1),
    detail: `The route "${method.toUpperCase()} ${pathArg.text}" reaches the database without any authentication check in ${file.relPath}.`,
  });
}

export const missingAuthRule: Rule = {
  id: 'AGNI-AUTH-001',
  title: 'Missing Authentication',
  cwe: 'CWE-306',
  owasp: 'A01:2021 Broken Access Control',
  impact: 3,
  exploitability: 3,
  explanation: 'A data route is reachable without any authentication check.',
  whyDangerous:
    'Anyone on the network can call the route and read or change data that should require a login.',
  whyAiMakesThis:
    'AI tools focus on making the happy path work and forget to add the auth middleware in front of the route.',
  run(ctx: ScanContext): RawFinding[] {
    const findings: RawFinding[] = [];
    const push = (h: RawFinding): void => {
      findings.push(h);
    };
    for (const file of ctx.files) {
      if (!file.ast) continue;
      const authUses = authUsePositions(file.ast);
      const visit = (node: ts.Node): void => {
        if (ts.isCallExpression(node)) inspectRoute(node, file, authUses, push);
        ts.forEachChild(node, visit);
      };
      visit(file.ast);
    }
    return findings;
  },
};
