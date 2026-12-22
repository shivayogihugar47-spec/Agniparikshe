import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { contextLines, lineOf } from './support';

const SESSION_RE = /express-session|cookie-session|passport\.session|session\(\s*\{/i;
const CSRF_RE = /csurf|csrf|doublecsrf|csrf-csrf|lusca|nes\.?csrf/i;
const STATEFUL_METHODS = new Set(['post', 'put', 'patch', 'delete']);
const RECEIVER_RE = /^(app|router|server|api)$/i;

function projectUsesSession(files: { text: string }[]): boolean {
  return files.some((f) => SESSION_RE.test(f.text));
}

function projectUsesCsrf(files: { text: string }[]): boolean {
  return files.some((f) => CSRF_RE.test(f.text));
}

function collectRouteFindings(file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf) return;
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      RECEIVER_RE.test(node.expression.expression.text) &&
      STATEFUL_METHODS.has(node.expression.name.text.toLowerCase())
    ) {
      const pathArg = node.arguments[0];
      const pathText = pathArg && ts.isStringLiteral(pathArg) ? ` ${pathArg.text}` : '';
      const startLine = lineOf(sf, node.getStart(sf));
      push({
        relPath: file.relPath,
        startLine,
        endLine: lineOf(sf, node.getEnd()),
        evidence: contextLines(file.text, startLine, Math.min(startLine + 1, lineOf(sf, node.getEnd()))),
        detail: `The state-changing route "${node.expression.name.text.toUpperCase()}${pathText}" in ${file.relPath} has no CSRF protection while the app uses cookie sessions.`,
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

export const csrfRule: Rule = {
  id: 'AGNI-CSRF-001',
  title: 'Missing CSRF Protection',
  cwe: 'CWE-352',
  owasp: 'A01:2021 Broken Access Control',
  impact: 2,
  exploitability: 2,
  explanation: 'State-changing routes rely on cookie sessions but no CSRF protection is present.',
  whyDangerous:
    'A malicious site can make a logged-in user submit requests without realising it, changing their data.',
  whyAiMakesThis:
    'AI tools add session cookies for login and never add the CSRF token that cookie-based auth needs.',
  run(ctx: ScanContext): RawFinding[] {
    const findings: RawFinding[] = [];
    const push = (h: RawFinding): void => {
      findings.push(h);
    };
    if (!projectUsesSession(ctx.files) || projectUsesCsrf(ctx.files)) return findings;
    for (const file of ctx.files) {
      if (!file.ast) continue;
      collectRouteFindings(file, push);
    }
    return findings;
  },
};
