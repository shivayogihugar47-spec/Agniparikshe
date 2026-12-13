import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { calleeName, contextLines, lineOf } from './support';

const SINK_RE = /(query|execute|raw|\$queryRawUnsafe|\$executeRawUnsafe)$/;
const REQ_SOURCE_RE = /^req\.(body|query|params)\b/;
const REQ_ANY_RE = /req\.(body|query|params)/;

interface Scope {
  varMap: Map<string, ts.Expression>;
  taint: Set<string>;
}

function enclosingFunction(node: ts.Node): ts.Node | undefined {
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

function isTainted(expr: ts.Expression, taint: Set<string>, sf: ts.SourceFile): boolean {
  if (ts.isPropertyAccessExpression(expr) && REQ_SOURCE_RE.test(expr.getText(sf))) return true;
  return ts.isIdentifier(expr) && taint.has(expr.text);
}

function containsTaint(expr: ts.Expression, taint: Set<string>, sf: ts.SourceFile): boolean {
  if (isTainted(expr, taint, sf)) return true;
  if (ts.isParenthesizedExpression(expr)) return containsTaint(expr.expression, taint, sf);
  if (ts.isTemplateExpression(expr)) {
    return expr.templateSpans.some((span) => containsTaint(span.expression, taint, sf));
  }
  if (ts.isBinaryExpression(expr) && expr.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    return containsTaint(expr.left, taint, sf) || containsTaint(expr.right, taint, sf);
  }
  return false;
}

function isConcatenatedOrTemplate(expr: ts.Expression): boolean {
  if (ts.isTemplateExpression(expr)) return true;
  if (ts.isBinaryExpression(expr) && expr.operatorToken.kind === ts.SyntaxKind.PlusToken) return true;
  if (ts.isParenthesizedExpression(expr)) return isConcatenatedOrTemplate(expr.expression);
  return false;
}

function resolveIdentifier(expr: ts.Expression, scope: Scope, depth: number): ts.Expression {
  if (depth <= 0) return expr;
  if (ts.isIdentifier(expr)) {
    const init = scope.varMap.get(expr.text);
    if (init) return resolveIdentifier(init, scope, depth - 1);
  }
  return expr;
}

function buildScope(scopeNode: ts.Node, sf: ts.SourceFile): Scope {
  const decls: ts.VariableDeclaration[] = [];
  const collect = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node)) decls.push(node);
    ts.forEachChild(node, collect);
  };
  collect(scopeNode);

  const varMap = new Map<string, ts.Expression>();
  const taint = new Set<string>();
  for (const decl of decls) {
    if (ts.isIdentifier(decl.name) && decl.initializer) varMap.set(decl.name.text, decl.initializer);
  }
  for (let pass = 0; pass < 2; pass++) {
    for (const decl of decls) {
      if (ts.isIdentifier(decl.name)) {
        if (decl.initializer && isTainted(decl.initializer, taint, sf)) taint.add(decl.name.text);
      } else if (decl.initializer && REQ_ANY_RE.test(decl.initializer.getText(sf))) {
        for (const element of decl.name.elements) {
          if (ts.isBindingElement(element) && ts.isIdentifier(element.name)) taint.add(element.name.text);
        }
      }
    }
  }
  return { varMap, taint };
}

function isParameterized(call: ts.CallExpression): boolean {
  const second = call.arguments[1];
  return Boolean(second && (ts.isArrayLiteralExpression(second) || ts.isIdentifier(second)));
}

function inspectCall(call: ts.CallExpression, file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf) return;
  if (!SINK_RE.test(calleeName(call.expression) ?? '')) return;
  const first = call.arguments[0];
  if (!first || isParameterized(call)) return;

  const scope = buildScope(enclosingFunction(call) ?? sf, sf);
  const resolved = resolveIdentifier(first, scope, 2);
  if (ts.isTaggedTemplateExpression(resolved)) return;
  if (!isConcatenatedOrTemplate(resolved)) return;
  if (!containsTaint(resolved, scope.taint, sf)) return;

  const startLine = lineOf(sf, call.getStart(sf));
  push({
    relPath: file.relPath,
    startLine,
    endLine: lineOf(sf, call.getEnd()),
    evidence: contextLines(file.text, startLine, Math.min(startLine + 1, lineOf(sf, call.getEnd()))),
    detail: `User-controlled input is concatenated into a SQL query in ${file.relPath}.`,
  });
}

export const sqlInjectionRule: Rule = {
  id: 'AGNI-INJ-001',
  title: 'SQL Injection',
  cwe: 'CWE-89',
  owasp: 'A03:2021 Injection',
  impact: 4,
  exploitability: 3,
  explanation: 'A SQL query is built by joining user input into the query text.',
  whyDangerous:
    'An attacker can change the query to read, modify or delete any data the database user can reach.',
  whyAiMakesThis:
    'AI tools often build SQL with string interpolation because it looks short and readable.',
  run(ctx: ScanContext): RawFinding[] {
    const findings: RawFinding[] = [];
    const push = (h: RawFinding): void => {
      findings.push(h);
    };
    for (const file of ctx.files) {
      const sf = file.ast;
      if (!sf) continue;
      const visit = (node: ts.Node): void => {
        if (ts.isCallExpression(node)) inspectCall(node, file, push);
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    return findings;
  },
};
