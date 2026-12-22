import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { contextLines, lineOf } from './support';
import { collectTaintedNames, enclosingFunction, expressionTainted } from './taint';

const EXEC_SINKS = new Set(['exec', 'execsync']);
const SHELL_SINKS = new Set(['spawn', 'spawnsync', 'execfile', 'execfilesync', 'fork']);

function lastArgHasShellTrue(call: ts.CallExpression): boolean {
  const last = call.arguments[call.arguments.length - 1];
  if (!last || !ts.isObjectLiteralExpression(last)) return false;
  return last.properties.some(
    (prop) =>
      ts.isPropertyAssignment(prop) &&
      ts.isIdentifier(prop.name) &&
      prop.name.text === 'shell' &&
      prop.initializer.kind === ts.SyntaxKind.TrueKeyword,
  );
}

function inspectCall(call: ts.CallExpression, file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf) return;
  const name = ts.isIdentifier(call.expression) ? call.expression.text.toLowerCase() : undefined;
  if (!name) return;
  const isExec = EXEC_SINKS.has(name);
  const isShell = SHELL_SINKS.has(name);
  if (!isExec && !isShell && name !== 'eval') return;

  const taint = collectTaintedNames(enclosingFunction(call) ?? sf, sf);
  const first = call.arguments[0];
  if (!first) return;

  let hit = false;
  if (name === 'eval') {
    hit = expressionTainted(first, taint, sf);
  } else if (isExec) {
    hit = expressionTainted(first, taint, sf);
  } else if (isShell) {
    hit = lastArgHasShellTrue(call) && call.arguments.slice(0, -1).some((a) => expressionTainted(a, taint, sf));
  }
  if (!hit) return;

  const startLine = lineOf(sf, call.getStart(sf));
  push({
    relPath: file.relPath,
    startLine,
    endLine: lineOf(sf, call.getEnd()),
    evidence: contextLines(file.text, startLine, Math.min(startLine + 1, lineOf(sf, call.getEnd()))),
    detail: `User input flows into the command execution call "${name}" in ${file.relPath}.`,
  });
}

/** True when `new Function(userInput)` builds code from user input. */
function inspectNewFunction(node: ts.NewExpression, file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf || !ts.isIdentifier(node.expression) || node.expression.text !== 'Function') return;
  const taint = collectTaintedNames(enclosingFunction(node) ?? sf, sf);
  const first = node.arguments?.[0];
  if (!first || !expressionTainted(first, taint, sf)) return;
  const startLine = lineOf(sf, node.getStart(sf));
  push({
    relPath: file.relPath,
    startLine,
    endLine: lineOf(sf, node.getEnd()),
    evidence: contextLines(file.text, startLine, startLine),
    detail: `User input is turned into executable code with new Function(...) in ${file.relPath}.`,
  });
}

export const commandInjectionRule: Rule = {
  id: 'AGNI-INJ-002',
  title: 'Command Injection',
  cwe: 'CWE-78',
  owasp: 'A03:2021 Injection',
  impact: 4,
  exploitability: 3,
  explanation: 'User input is passed into a shell or code execution call.',
  whyDangerous:
    'An attacker can run their own operating-system commands on the server, read files or take the host over.',
  whyAiMakesThis:
    'AI tools glue user input straight into exec(...) or eval(...) because it is the quickest way to make the feature work.',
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
        if (ts.isNewExpression(node)) inspectNewFunction(node, file, push);
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    return findings;
  },
};
