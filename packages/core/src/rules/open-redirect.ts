import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { contextLines, lineOf } from './support';
import { collectTaintedNames, enclosingFunction, expressionTainted } from './taint';

const REDIRECT_METHODS = new Set(['redirect', 'location']);

function isRedirectCall(call: ts.CallExpression): boolean {
  const expr = call.expression;
  if (ts.isIdentifier(expr)) return expr.text === 'redirect';
  if (!ts.isPropertyAccessExpression(expr)) return false;
  if (!REDIRECT_METHODS.has(expr.name.text)) return false;
  const recv = expr.expression;
  if (ts.isIdentifier(recv)) return recv.text === 'res' || recv.text === 'NextResponse' || recv.text === 'response';
  return ts.isPropertyAccessExpression(recv) && recv.name.text === 'NextResponse';
}

/** Taint check that also looks inside `new URL(value, base)`. */
function targetTainted(arg: ts.Expression, taint: Set<string>, sf: ts.SourceFile): boolean {
  if (expressionTainted(arg, taint, sf)) return true;
  if (ts.isNewExpression(arg) && arg.arguments) {
    return arg.arguments.some((a) => expressionTainted(a, taint, sf));
  }
  return false;
}

function inspectCall(call: ts.CallExpression, file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf || !isRedirectCall(call)) return;
  const target = call.arguments[0];
  if (!target) return;
  const taint = collectTaintedNames(enclosingFunction(call) ?? sf, sf);
  if (!targetTainted(target, taint, sf)) return;

  const startLine = lineOf(sf, call.getStart(sf));
  push({
    relPath: file.relPath,
    startLine,
    endLine: lineOf(sf, call.getEnd()),
    evidence: contextLines(file.text, startLine, Math.min(startLine + 1, lineOf(sf, call.getEnd()))),
    detail: `A redirect target is taken from user input in ${file.relPath} (open redirect).`,
  });
}

export const openRedirectRule: Rule = {
  id: 'AGNI-INJ-007',
  title: 'Open Redirect',
  cwe: 'CWE-601',
  owasp: 'A01:2021 Broken Access Control',
  impact: 2,
  exploitability: 3,
  explanation: 'A redirect goes to a destination supplied by the user.',
  whyDangerous:
    'Attackers use a trusted link from your site to send victims to a phishing or malware page.',
  whyAiMakesThis:
    'AI tools wire "?next=" style parameters straight into redirect() so the return-to-page feature works.',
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
