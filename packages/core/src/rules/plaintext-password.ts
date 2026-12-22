import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { contextLines, lineOf } from './support';
import { enclosingFunction } from './taint';

const PASSWORD_RE = /(password|passwd|pwd|passcode|pass_?phrase)/i;
const SAFE_COMPARE_RE =
  /(bcrypt|argon2|scrypt|pbkdf2|timingsafeequal|\.compare\s*\(|\.verify\s*\(|createhash|subtle\.digest)/i;
const EQUALITY = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
]);

function isStringLiteral(expr: ts.Expression): boolean {
  return ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr);
}

function inspectBinary(node: ts.BinaryExpression, file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf || !EQUALITY.has(node.operatorToken.kind)) return;
  const leftText = node.left.getText(sf);
  const rightText = node.right.getText(sf);
  const leftPw = PASSWORD_RE.test(leftText);
  const rightPw = PASSWORD_RE.test(rightText);

  const bothPassword = leftPw && rightPw;
  const againstLiteral = (leftPw && isStringLiteral(node.right)) || (rightPw && isStringLiteral(node.left));
  if (!bothPassword && !againstLiteral) return;

  const fn = enclosingFunction(node);
  const scopeText = fn ? file.text.slice(fn.getStart(sf), fn.getEnd()) : file.text;
  if (SAFE_COMPARE_RE.test(scopeText)) return;

  const startLine = lineOf(sf, node.getStart(sf));
  push({
    relPath: file.relPath,
    startLine,
    endLine: lineOf(sf, node.getEnd()),
    evidence: contextLines(file.text, startLine, startLine),
    detail: `A password is compared directly with "${node.operatorToken.getText(sf)}" instead of a hash check in ${file.relPath}.`,
  });
}

export const plaintextPasswordRule: Rule = {
  id: 'AGNI-AUTH-003',
  title: 'Plaintext Password Comparison',
  cwe: 'CWE-522',
  owasp: 'A02:2021 Cryptographic Failures',
  impact: 3,
  exploitability: 2,
  explanation: 'A raw password is compared directly rather than through a password-hash check.',
  whyDangerous:
    'It usually means the password is stored in plain text, so a database leak exposes every user password.',
  whyAiMakesThis:
    'AI tools compare the submitted password to the stored value because it is the simplest login check to write.',
  run(ctx: ScanContext): RawFinding[] {
    const findings: RawFinding[] = [];
    const push = (h: RawFinding): void => {
      findings.push(h);
    };
    for (const file of ctx.files) {
      const sf = file.ast;
      if (!sf) continue;
      const visit = (node: ts.Node): void => {
        if (ts.isBinaryExpression(node)) inspectBinary(node, file, push);
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    return findings;
  },
};
