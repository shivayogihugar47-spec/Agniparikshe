import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import {
  DB_LIKE,
  expressHandlerFunctions,
  firstLines,
  hasOwnerGuard,
  hasOwnerReference,
  isNextRouteFile,
  nextExportedHandlers,
} from './shared';
import { calleeName, lineOf } from './support';

const REQ_ID_RE =
  /(req|request)\s*\.\s*params\b|(req|request)\s*\.\s*query\s*\.\s*id\b|\bparams\s*\.\s*id\b|searchParams\s*\.\s*get\(\s*["'`]?\w*id/i;
const PARAMS_BASE_RE = /(req|request)\s*\.\s*params\b|(^|[^.\w])params\b/;
const ID_NAME_RE = /^(id|_id|.*_id|.*Id)$/;

/** Names bound to a request id, following destructuring and up to two hops. */
function collectRequestIds(handler: ts.Node, sf: ts.SourceFile): Set<string> {
  const decls: ts.VariableDeclaration[] = [];
  const collect = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node)) decls.push(node);
    ts.forEachChild(node, collect);
  };
  collect(handler);

  const ids = new Set<string>();
  for (const decl of decls) {
    const initText = decl.initializer ? decl.initializer.getText(sf) : '';
    if (ts.isObjectBindingPattern(decl.name) && PARAMS_BASE_RE.test(initText)) {
      for (const el of decl.name.elements) {
        if (ts.isIdentifier(el.name) && ID_NAME_RE.test(el.name.text)) ids.add(el.name.text);
      }
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    for (const decl of decls) {
      if (!ts.isIdentifier(decl.name) || !decl.initializer) continue;
      if (REQ_ID_RE.test(decl.initializer.getText(sf)) || referencesId(decl.initializer, ids)) {
        ids.add(decl.name.text);
      }
    }
  }
  return ids;
}

function referencesId(expr: ts.Expression, ids: Set<string>): boolean {
  if (ts.isIdentifier(expr)) return ids.has(expr.text);
  if (ts.isPropertyAccessExpression(expr) && ts.isIdentifier(expr.expression)) {
    return ids.has(expr.expression.text);
  }
  return false;
}

function subtreeUsesRequestId(node: ts.Node, ids: Set<string>, sf: ts.SourceFile): boolean {
  let found = false;
  const visit = (n: ts.Node): void => {
    if (found) return;
    if (ts.isPropertyAccessExpression(n) && REQ_ID_RE.test(n.getText(sf))) {
      found = true;
      return;
    }
    if (ts.isIdentifier(n) && ids.has(n.text)) {
      found = true;
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
}

function chainRoot(expr: ts.Expression): string | undefined {
  let cur: ts.Expression = expr;
  while (true) {
    if (ts.isCallExpression(cur) || ts.isPropertyAccessExpression(cur) || ts.isParenthesizedExpression(cur)) {
      cur = cur.expression;
      continue;
    }
    return ts.isIdentifier(cur) ? cur.text : undefined;
  }
}

function isDbQueryCall(call: ts.CallExpression): boolean {
  const root = chainRoot(call.expression);
  if (root && DB_LIKE.has(root.toLowerCase())) return true;
  const name = calleeName(call.expression);
  return Boolean(name && DB_LIKE.has(name.toLowerCase()));
}

function isOutermost(call: ts.CallExpression): boolean {
  const parent = call.parent;
  if (!ts.isPropertyAccessExpression(parent) || parent.expression !== call) return true;
  const grand = parent.parent;
  return !(ts.isCallExpression(grand) && grand.expression === parent);
}

function scanHandler(
  handler: ts.Node,
  file: SourceFile,
  ids: Set<string>,
  push: (h: RawFinding) => void,
): void {
  const sf = file.ast;
  if (!sf) return;
  if (hasOwnerGuard(handler, sf)) return;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && isDbQueryCall(node) && isOutermost(node)) {
      if (subtreeUsesRequestId(node, ids, sf) && !hasOwnerReference(node, sf)) {
        const startLine = lineOf(sf, node.getStart(sf));
        push({
          relPath: file.relPath,
          startLine,
          endLine: lineOf(sf, node.getEnd()),
          evidence: firstLines(file.text, startLine, 3),
          detail: `A database call in ${file.relPath} uses an id from the request without filtering by the current user.`,
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(handler);
}

export const recordOwnershipRule: Rule = {
  id: 'AGNI-AUTHZ-001',
  title: 'Record Fetched by ID Without Checking the Owner',
  cwe: 'CWE-639',
  owasp: 'A01:2021 Broken Access Control',
  impact: 3,
  exploitability: 2,
  explanation: 'A record is looked up by a request id without checking that it belongs to the current user.',
  whyDangerous:
    'Any logged-in user can change the id and read or change another user\'s records.',
  whyAiMakesThis:
    'AI tools write the lookup so it works for one user and forget to check that the record belongs to the person asking.',
  run(ctx: ScanContext): RawFinding[] {
    const findings: RawFinding[] = [];
    const push = (h: RawFinding): void => {
      findings.push(h);
    };
    for (const file of ctx.files) {
      const sf = file.ast;
      if (!sf) continue;
      const handlers: ts.Node[] = isNextRouteFile(file.relPath)
        ? nextExportedHandlers(sf).map((h) => h.node)
        : expressHandlerFunctions(sf);
      for (const handler of handlers) {
        scanHandler(handler, file, collectRequestIds(handler, sf), push);
      }
    }
    return findings;
  },
};
