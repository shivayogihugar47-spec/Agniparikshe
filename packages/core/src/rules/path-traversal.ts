import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { calleeName, contextLines, lineOf } from './support';
import {
  collectTaintedNames,
  enclosingFunction,
  isConcatenatedOrTemplate,
  subtreeTainted,
} from './taint';

const FS_SINKS = new Set([
  'readfile',
  'readfilesync',
  'createreadstream',
  'writefile',
  'writefilesync',
  'appendfile',
  'appendfilesync',
  'open',
  'opensync',
  'exists',
  'existssync',
  'stat',
  'sendfile',
  'download',
  'unlink',
  'unlinksync',
  'readdir',
  'readdirsync',
]);
const SANITIZER_RE = /(basename|sanitize|normalize|resolve|serverpath|allowedpaths|whitelist|allowlist)/i;

function inspectCall(call: ts.CallExpression, file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf) return;
  const name = calleeName(call.expression)?.toLowerCase() ?? '';
  if (!FS_SINKS.has(name)) return;
  const first = call.arguments[0];
  if (!first) return;

  const fn = enclosingFunction(call) ?? sf;
  const taint = collectTaintedNames(fn, sf);
  const dynamic = isConcatenatedOrTemplate(first) || ts.isIdentifier(first);
  if (!dynamic || !subtreeTainted(first, taint, sf)) return;

  const scopeText = file.text.slice(fn.getStart(sf), fn.getEnd());
  if (SANITIZER_RE.test(scopeText)) return;

  const startLine = lineOf(sf, call.getStart(sf));
  push({
    relPath: file.relPath,
    startLine,
    endLine: lineOf(sf, call.getEnd()),
    evidence: contextLines(file.text, startLine, Math.min(startLine + 1, lineOf(sf, call.getEnd()))),
    detail: `A file path for "${name}" is built from user input in ${file.relPath} without sanitising it (path traversal).`,
  });
}

export const pathTraversalRule: Rule = {
  id: 'AGNI-INJ-005',
  title: 'Path Traversal',
  cwe: 'CWE-22',
  owasp: 'A01:2021 Broken Access Control',
  impact: 3,
  exploitability: 3,
  explanation: 'A file path is built from user input without checking it.',
  whyDangerous:
    'An attacker can use ".." to read files outside the intended folder, such as configuration or secret files.',
  whyAiMakesThis:
    'AI tools join a request value straight onto a base folder because it works for normal filenames.',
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
