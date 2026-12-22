import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { contextLines, lineOf } from './support';
import { collectTaintedNames, enclosingFunction, expressionTainted } from './taint';

const FETCH_SINKS = new Set([
  'fetch',
  'axios',
  'got',
  'request',
  'superagent',
  'ky',
  'needle',
  'nodefetch',
]);
const MODULE_HTTP = /^https?$/;

function isHttpModuleCall(call: ts.CallExpression): boolean {
  if (!ts.isPropertyAccessExpression(call.expression)) return false;
  const recv = call.expression.expression;
  if (!ts.isIdentifier(recv) || !MODULE_HTTP.test(recv.text)) return false;
  return ['get', 'request'].includes(call.expression.name.text);
}

/** The URL argument of a fetch-like call: first arg, or options.url / options.baseURL. */
function urlArgument(call: ts.CallExpression): ts.Expression | undefined {
  const first = call.arguments[0];
  if (first && !ts.isObjectLiteralExpression(first)) return first;
  const opts = call.arguments.find((a) => ts.isObjectLiteralExpression(a));
  if (!opts || !ts.isObjectLiteralExpression(opts)) return first;
  for (const prop of opts.properties) {
    if (!ts.isPropertyAssignment(prop) || !ts.isIdentifier(prop.name)) continue;
    if (prop.name.text === 'url' || prop.name.text === 'baseURL') return prop.initializer;
  }
  return first;
}

function sinkName(call: ts.CallExpression): string | undefined {
  const expr = call.expression;
  if (ts.isIdentifier(expr)) return expr.text.toLowerCase();
  if (ts.isPropertyAccessExpression(expr)) {
    const recv = expr.expression;
    if (ts.isIdentifier(recv) && FETCH_SINKS.has(recv.text.toLowerCase())) return recv.text.toLowerCase();
    return expr.name.text.toLowerCase();
  }
  return undefined;
}

function inspectCall(call: ts.CallExpression, file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf) return;
  const name = sinkName(call);
  const isFetch = Boolean(name && FETCH_SINKS.has(name));
  if (!isFetch && !isHttpModuleCall(call)) return;

  const url = urlArgument(call);
  if (!url) return;

  const taint = collectTaintedNames(enclosingFunction(call) ?? sf, sf);
  if (!expressionTainted(url, taint, sf)) return;

  const startLine = lineOf(sf, call.getStart(sf));
  push({
    relPath: file.relPath,
    startLine,
    endLine: lineOf(sf, call.getEnd()),
    evidence: contextLines(file.text, startLine, Math.min(startLine + 1, lineOf(sf, call.getEnd()))),
    detail: `A request is sent to a URL taken from user input in ${file.relPath} (server-side request forgery).`,
  });
}

export const ssrfRule: Rule = {
  id: 'AGNI-INJ-006',
  title: 'Server-Side Request Forgery (SSRF)',
  cwe: 'CWE-918',
  owasp: 'A10:2021 Server-Side Request Forgery',
  impact: 4,
  exploitability: 2,
  explanation: 'The server makes an HTTP request to a URL supplied by the user.',
  whyDangerous:
    'An attacker can make the server call internal services, cloud metadata endpoints, or scan the private network.',
  whyAiMakesThis:
    'AI tools pass a user-provided link straight into fetch(...) so the feature can load "any URL".',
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
