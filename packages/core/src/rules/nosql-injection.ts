import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { contextLines, lineOf } from './support';
import { collectTaintedNames, enclosingFunction, expressionTainted } from './taint';

const MONGO_METHODS = new Set([
  'find',
  'findone',
  'findbyid',
  'findbyidandupdate',
  'findoneandupdate',
  'findoneanddelete',
  'updateone',
  'updatemany',
  'replaceone',
  'deleteone',
  'deletemany',
  'count',
  'countdocuments',
  'distinct',
]);
const OPERATOR_KEY_RE = /^\$/;

function calleeLowerName(expr: ts.Expression): string | undefined {
  if (ts.isIdentifier(expr)) return expr.text.toLowerCase();
  if (ts.isPropertyAccessExpression(expr)) return expr.name.text.toLowerCase();
  return undefined;
}

/** True when a `$`-operator key (like $ne, $gt, $where) carries user input. */
function hasTaintedOperator(node: ts.Node, taint: Set<string>, sf: ts.SourceFile): boolean {
  let found = false;
  const visit = (n: ts.Node): void => {
    if (found) return;
    if (ts.isPropertyAssignment(n)) {
      const name = ts.isIdentifier(n.name) || ts.isStringLiteral(n.name) ? n.name.text : '';
      if (OPERATOR_KEY_RE.test(name) && expressionTainted(n.initializer, taint, sf)) {
        found = true;
        return;
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
}

function inspectCall(call: ts.CallExpression, file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf) return;
  const name = calleeLowerName(call.expression);
  if (!name || !MONGO_METHODS.has(name)) return;
  const first = call.arguments[0];
  if (!first) return;

  const taint = collectTaintedNames(enclosingFunction(call) ?? sf, sf);
  const wholeFilterTainted = expressionTainted(first, taint, sf) && !ts.isObjectLiteralExpression(first);
  const operatorTainted = hasTaintedOperator(first, taint, sf);
  if (!wholeFilterTainted && !operatorTainted) return;

  const startLine = lineOf(sf, call.getStart(sf));
  push({
    relPath: file.relPath,
    startLine,
    endLine: lineOf(sf, call.getEnd()),
    evidence: contextLines(file.text, startLine, Math.min(startLine + 1, lineOf(sf, call.getEnd()))),
    detail: `User input is used directly as a database query filter in ${file.relPath} (NoSQL operator injection).`,
  });
}

export const noSqlInjectionRule: Rule = {
  id: 'AGNI-INJ-003',
  title: 'NoSQL Injection',
  cwe: 'CWE-943',
  owasp: 'A03:2021 Injection',
  impact: 4,
  exploitability: 3,
  explanation: 'Request data is used as a database filter object without validation.',
  whyDangerous:
    'An attacker can send query operators (like {"$ne": null}) to bypass login checks or read other records.',
  whyAiMakesThis:
    'AI tools hand req.body straight to a MongoDB-style query so the endpoint "just works" with any shape of input.',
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
