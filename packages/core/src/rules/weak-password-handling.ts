import ts from 'typescript';
import type { RawFinding, Rule, ScanContext } from '../rule';
import { calleeName, contextLines, lineOf, propOrIdentName } from './support';

const PASSWORD_MENTION_RE = /password|passwd|pwd/i;
const WEAK_HASH_RE = /^(md5|sha1|sha-1)$/i;
const SINK_CALL_RE = /(insert|create|save|upsert|add|set|put)/i;
const PASSWORD_KEY_RE = /^(password|passwd|pass)$/i;
const SAFE_KDF_RE = /(bcrypt|argon2|scrypt|pbkdf2|hash)/i;

function enclosingFunction(node: ts.Node): ts.Node | undefined {
  let current: ts.Node | undefined = node.parent;
  while (current) {
    if (
      ts.isFunctionDeclaration(current) ||
      ts.isFunctionExpression(current) ||
      ts.isArrowFunction(current) ||
      ts.isMethodDeclaration(current)
    ) {
      return current;
    }
    current = current.parent;
  }
  return undefined;
}

function isRawPasswordValue(init: ts.Expression, sf: ts.SourceFile): boolean {
  if (ts.isPropertyAccessExpression(init)) {
    const text = init.getText(sf);
    if (/\breq\.body\./.test(text) || /^body\./.test(text)) return true;
  }
  return ts.isIdentifier(init) && init.text === 'password';
}

function findWeakHashUse(
  file: { text: string; ast?: ts.SourceFile; relPath: string },
  push: (h: RawFinding) => void,
): void {
  const sf = file.ast;
  if (!sf || !PASSWORD_MENTION_RE.test(file.text)) return;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && calleeName(node.expression)?.toLowerCase() === 'createhash') {
      const arg0 = node.arguments[0];
      if (arg0 && ts.isStringLiteral(arg0) && WEAK_HASH_RE.test(arg0.text)) {
        const startLine = lineOf(sf, node.getStart(sf));
        push({
          relPath: file.relPath,
          startLine,
          endLine: lineOf(sf, node.getEnd()),
          evidence: contextLines(file.text, startLine, startLine),
          detail: `Password data is hashed with the broken algorithm "${arg0.text}" in ${file.relPath}.`,
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  for (const imp of sf.statements) {
    if (
      ts.isImportDeclaration(imp) &&
      ts.isStringLiteral(imp.moduleSpecifier) &&
      WEAK_HASH_RE.test(imp.moduleSpecifier.text)
    ) {
      const startLine = lineOf(sf, imp.getStart(sf));
      push({
        relPath: file.relPath,
        startLine,
        endLine: startLine,
        evidence: contextLines(file.text, startLine, startLine),
        detail: `The weak hashing package "${imp.moduleSpecifier.text}" is imported in ${file.relPath}.`,
      });
    }
  }
}

function findUnhashedPasswordStore(
  file: { text: string; ast?: ts.SourceFile; relPath: string },
  push: (h: RawFinding) => void,
): void {
  const sf = file.ast;
  if (!sf) return;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && SINK_CALL_RE.test(calleeName(node.expression) ?? '')) {
      for (const arg of node.arguments) {
        if (!ts.isObjectLiteralExpression(arg)) continue;
        for (const prop of arg.properties) {
          if (!ts.isPropertyAssignment(prop)) continue;
          const name = propOrIdentName(prop.name);
          if (!name || !PASSWORD_KEY_RE.test(name)) continue;
          if (!isRawPasswordValue(prop.initializer, sf)) continue;
          const fn = enclosingFunction(node);
          const scopeText = fn ? file.text.slice(fn.getStart(sf), fn.getEnd()) : file.text;
          if (SAFE_KDF_RE.test(scopeText)) continue;
          const startLine = lineOf(sf, prop.getStart(sf));
          push({
            relPath: file.relPath,
            startLine,
            endLine: lineOf(sf, prop.getEnd()),
            evidence: contextLines(file.text, startLine, startLine),
            detail: `A raw user password is stored without hashing in ${file.relPath}.`,
          });
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

export const weakPasswordRule: Rule = {
  id: 'AGNI-CRYPTO-001',
  title: 'Weak Password Handling',
  cwe: 'CWE-328',
  owasp: 'A02:2021 Cryptographic Failures',
  impact: 3,
  exploitability: 1,
  explanation: 'Passwords are stored or hashed in an unsafe way.',
  whyDangerous:
    'A leaked database lets an attacker recover user passwords quickly and reuse them on other sites.',
  whyAiMakesThis:
    'AI tools reach for short, familiar snippets like an md5 hash or a raw password field to keep the code simple.',
  run(ctx: ScanContext): RawFinding[] {
    const findings: RawFinding[] = [];
    const push = (h: RawFinding): void => {
      findings.push(h);
    };
    for (const file of ctx.files) {
      findWeakHashUse(file, push);
      findUnhashedPasswordStore(file, push);
    }
    return findings;
  },
};
