import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { calleeName, contextLines, lineOf } from './support';

const RESPONSE_SINKS = new Set(['send', 'json', 'end', 'write', 'sendstatus', 'reply']);
const STACK_RE = /\.\s*stack\b/;

function inspectCall(call: ts.CallExpression, file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf) return;
  const name = calleeName(call.expression)?.toLowerCase() ?? '';
  if (!RESPONSE_SINKS.has(name)) return;
  const leaks = call.arguments.some((arg) => STACK_RE.test(arg.getText(sf)));
  if (!leaks) return;
  const startLine = lineOf(sf, call.getStart(sf));
  push({
    relPath: file.relPath,
    startLine,
    endLine: lineOf(sf, call.getEnd()),
    evidence: contextLines(file.text, startLine, Math.min(startLine + 1, lineOf(sf, call.getEnd()))),
    detail: `An error stack trace is sent to the client in ${file.relPath}, revealing internal paths and code.`,
  });
}

export const debugExposureRule: Rule = {
  id: 'AGNI-CONF-002',
  title: 'Stack Trace Exposed to the Client',
  cwe: 'CWE-209',
  owasp: 'A05:2021 Security Misconfiguration',
  impact: 2,
  exploitability: 2,
  explanation: 'A raw error object or stack trace is returned in an HTTP response.',
  whyDangerous:
    'Stack traces reveal file paths, library versions and internal logic that help an attacker.',
  whyAiMakesThis:
    'AI tools send the caught error straight back to the user so the developer can debug the endpoint.',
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
