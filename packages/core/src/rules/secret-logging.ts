import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { contextLines, lineOf } from './support';

const LOG_METHODS = new Set(['log', 'info', 'warn', 'error', 'debug', 'trace', 'fatal', 'verbose']);
const LOG_RECEIVERS = new Set(['console', 'logger', 'log', 'winston', 'pino', 'bunyan', 'signale', 'req']);
const SECRET_RE =
  /(password|passwd|pwd|passphrase|token|secret|api[_-]?key|authorization|credential|private[_-]?key|cookie)/i;

function isLoggerCall(call: ts.CallExpression): boolean {
  const expr = call.expression;
  if (!ts.isPropertyAccessExpression(expr)) return false;
  if (!LOG_METHODS.has(expr.name.text.toLowerCase())) return false;
  const recv = expr.expression;
  if (ts.isIdentifier(recv)) return LOG_RECEIVERS.has(recv.text.toLowerCase());
  // e.g. console.log via `globalThis.console.log` or `this.logger.log`
  return ts.isPropertyAccessExpression(recv) && recv.name.text.toLowerCase() === 'console';
}

function inspectCall(call: ts.CallExpression, file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf || !isLoggerCall(call)) return;
  const leaks = call.arguments.some((arg) => {
    if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) return false;
    return SECRET_RE.test(arg.getText(sf));
  });
  if (!leaks) return;
  const startLine = lineOf(sf, call.getStart(sf));
  push({
    relPath: file.relPath,
    startLine,
    endLine: lineOf(sf, call.getEnd()),
    evidence: contextLines(file.text, startLine, Math.min(startLine + 1, lineOf(sf, call.getEnd()))),
    detail: `A secret-looking value is written to the logs in ${file.relPath}.`,
  });
}

export const secretLoggingRule: Rule = {
  id: 'AGNI-LOG-001',
  title: 'Secret Written to Logs',
  cwe: 'CWE-532',
  owasp: 'A09:2021 Security Logging and Monitoring Failures',
  impact: 2,
  exploitability: 1,
  explanation: 'A password, token or key is passed to a logging call.',
  whyDangerous:
    'Logs are often shipped to third-party services or read by many people, so secrets leak widely.',
  whyAiMakesThis:
    'AI tools log the whole request object to help debugging and accidentally include credentials.',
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
