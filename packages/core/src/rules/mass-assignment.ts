import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { contextLines, lineOf } from './support';
import { collectTaintedNames, enclosingFunction, expressionTainted } from './taint';

const WRITE_SINKS =
  /^(create|createmany|insert|insertone|insertmany|update|updatemany|updateone|save|upsert|set|add|replaceone|findoneandupdate|patch)$/i;

function pushLine(
  file: SourceFile,
  node: ts.Node,
  detail: string,
  push: (h: RawFinding) => void,
): void {
  const sf = file.ast;
  if (!sf) return;
  const startLine = lineOf(sf, node.getStart(sf));
  push({
    relPath: file.relPath,
    startLine,
    endLine: lineOf(sf, node.getEnd()),
    evidence: contextLines(file.text, startLine, Math.min(startLine + 1, lineOf(sf, node.getEnd()))),
    detail,
  });
}

/** Object.assign(target, req.body) copies every user field onto a record. */
function inspectObjectAssign(call: ts.CallExpression, file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf) return;
  const expr = call.expression;
  if (!ts.isPropertyAccessExpression(expr) || expr.name.text !== 'assign') return;
  if (!ts.isIdentifier(expr.expression) || expr.expression.text !== 'Object') return;
  if (call.arguments.length < 2) return;

  const taint = collectTaintedNames(enclosingFunction(call) ?? sf, sf);
  const taintedArg = call.arguments.slice(1).some((a) => expressionTainted(a, taint, sf));
  if (!taintedArg) return;
  pushLine(
    file,
    call,
    `Object.assign spreads the whole request body onto a record in ${file.relPath}, letting a user set fields they should not (mass assignment).`,
    push,
  );
}

/** `{ ...req.body }` passed into a create/update call. */
function inspectSpread(node: ts.SpreadAssignment, file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf) return;
  const taint = collectTaintedNames(enclosingFunction(node) ?? sf, sf);
  if (!expressionTainted(node.expression, taint, sf)) return;

  const obj = node.parent;
  if (!ts.isObjectLiteralExpression(obj)) return;
  const call = obj.parent;
  const isWriteCall =
    (ts.isCallExpression(call) || ts.isNewExpression(call)) &&
    call.arguments?.some((a) => a === obj);
  if (!isWriteCall) return;

  if (ts.isCallExpression(call)) {
    const name = ts.isIdentifier(call.expression)
      ? call.expression.text
      : ts.isPropertyAccessExpression(call.expression)
        ? call.expression.name.text
        : '';
    if (!WRITE_SINKS.test(name)) return;
  }

  pushLine(
    file,
    obj,
    `The whole request body is spread into a record in ${file.relPath}, allowing a user to set protected fields (mass assignment).`,
    push,
  );
}

export const massAssignmentRule: Rule = {
  id: 'AGNI-AUTHZ-002',
  title: 'Mass Assignment',
  cwe: 'CWE-915',
  owasp: 'A01:2021 Broken Access Control',
  impact: 3,
  exploitability: 3,
  explanation: 'The whole request body is copied onto a record without picking allowed fields.',
  whyDangerous:
    'A user can set fields they should not control, such as role, isAdmin or balance.',
  whyAiMakesThis:
    'AI tools pass req.body straight into create/update so the endpoint accepts every field automatically.',
  run(ctx: ScanContext): RawFinding[] {
    const findings: RawFinding[] = [];
    const push = (h: RawFinding): void => {
      findings.push(h);
    };
    for (const file of ctx.files) {
      const sf = file.ast;
      if (!sf) continue;
      const visit = (node: ts.Node): void => {
        if (ts.isCallExpression(node)) inspectObjectAssign(node, file, push);
        if (ts.isSpreadAssignment(node)) inspectSpread(node, file, push);
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    return findings;
  },
};
