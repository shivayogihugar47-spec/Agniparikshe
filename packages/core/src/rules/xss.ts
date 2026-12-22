import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { contextLines, lineOf } from './support';
import { collectTaintedNames, enclosingFunction, expressionTainted } from './taint';

const HTML_SINK_METHODS = new Set(['insertadjacenthtml', 'write', 'writeln']);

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

/** React's dangerouslySetInnerHTML is an escape hatch - flag it when dynamic. */
function inspectDangerousHtml(attr: ts.JsxAttribute, file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf) return;
  const init = attr.initializer;
  if (!init || !ts.isJsxExpression(init) || !init.expression) return;
  const obj = init.expression;
  if (!ts.isObjectLiteralExpression(obj)) return;
  const htmlProp = obj.properties.find(
    (p): p is ts.PropertyAssignment =>
      ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && p.name.text === '__html',
  );
  if (!htmlProp) return;
  if (ts.isStringLiteral(htmlProp.initializer)) return;
  const taint = collectTaintedNames(enclosingFunction(attr) ?? sf, sf);
  const tainted = expressionTainted(htmlProp.initializer, taint, sf);
  pushLine(
    file,
    attr,
    tainted
      ? `User input is rendered as raw HTML with dangerouslySetInnerHTML in ${file.relPath}.`
      : `Raw HTML is injected with dangerouslySetInnerHTML in ${file.relPath}; any user-controlled part is an XSS risk.`,
    push,
  );
}

function inspectAssignment(node: ts.BinaryExpression, file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf || node.operatorToken.kind !== ts.SyntaxKind.EqualsToken) return;
  const left = node.left;
  if (!ts.isPropertyAccessExpression(left)) return;
  if (left.name.text !== 'innerHTML' && left.name.text !== 'outerHTML') return;
  const taint = collectTaintedNames(enclosingFunction(node) ?? sf, sf);
  if (!expressionTainted(node.right, taint, sf)) return;
  pushLine(
    file,
    node,
    `User input is written into ${left.name.text} in ${file.relPath}, which allows script injection.`,
    push,
  );
}

function inspectCall(call: ts.CallExpression, file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf) return;
  const name = ts.isIdentifier(call.expression) ? call.expression.text.toLowerCase() : undefined;
  if (name === 'insertadjacenthtml') {
    const taint = collectTaintedNames(enclosingFunction(call) ?? sf, sf);
    if (call.arguments.some((a) => expressionTainted(a, taint, sf))) {
      pushLine(file, call, `User input is injected as HTML with insertAdjacentHTML in ${file.relPath}.`, push);
    }
    return;
  }
  if (name && HTML_SINK_METHODS.has(name) && ts.isPropertyAccessExpression(call.expression)) {
    const recv = call.expression.expression;
    if (!ts.isIdentifier(recv) || recv.text !== 'document') return;
    const taint = collectTaintedNames(enclosingFunction(call) ?? sf, sf);
    if (call.arguments.some((a) => expressionTainted(a, taint, sf))) {
      pushLine(file, call, `User input is written with document.${name}(...) in ${file.relPath}.`, push);
    }
  }
}

export const xssRule: Rule = {
  id: 'AGNI-INJ-004',
  title: 'Cross-Site Scripting (XSS)',
  cwe: 'CWE-79',
  owasp: 'A03:2021 Injection',
  impact: 4,
  exploitability: 2,
  explanation: 'User input is rendered as raw HTML without escaping.',
  whyDangerous:
    'An attacker can run their own scripts in another user\'s browser and steal sessions or data.',
  whyAiMakesThis:
    'AI tools reach for dangerouslySetInnerHTML or innerHTML to render formatted content without thinking about escaping.',
  run(ctx: ScanContext): RawFinding[] {
    const findings: RawFinding[] = [];
    const push = (h: RawFinding): void => {
      findings.push(h);
    };
    for (const file of ctx.files) {
      const sf = file.ast;
      if (!sf) continue;
      const visit = (node: ts.Node): void => {
        if (
          ts.isJsxAttribute(node) &&
          ts.isIdentifier(node.name) &&
          node.name.text === 'dangerouslySetInnerHTML'
        ) {
          inspectDangerousHtml(node, file, push);
        }
        if (ts.isBinaryExpression(node)) inspectAssignment(node, file, push);
        if (ts.isCallExpression(node)) inspectCall(node, file, push);
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    return findings;
  },
};
