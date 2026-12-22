import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { contextLines, lineOf, propOrIdentName } from './support';

const PRIVATE_KEY_RE = /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----/;
const PLACEHOLDER_RE = /(example|your_|changeme|xxx|process\.env|<|\$\{)/i;
const JWT_SECRET_NAME_RE =
  /(jwt_?secret|session_?secret|secret_?key|secretorprivatekey|secretorkey|cookie_?secret|signing_?key|token_?secret)/i;
const SIGN_CALLS = new Set(['sign', 'signsync', 'verify', 'decode']);

function isUsableSecret(text: string): boolean {
  return text.length >= 8 && !PLACEHOLDER_RE.test(text);
}

function isLiteralValue(expr: ts.Expression | undefined): expr is ts.StringLiteral | ts.NoSubstitutionTemplateLiteral {
  return Boolean(expr && (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)));
}

function scanPrivateKeys(file: SourceFile, push: (h: RawFinding) => void): void {
  const lines = file.text.split(/\r?\n/);
  lines.forEach((lineText, index) => {
    if (!PRIVATE_KEY_RE.test(lineText)) return;
    push({
      relPath: file.relPath,
      startLine: index + 1,
      endLine: index + 1,
      evidence: '-----BEGIN PRIVATE KEY-----  (contents hidden)',
      detail: `A private key is committed to the repository in ${file.relPath}.`,
    });
  });
}

function scanJwtSecret(file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf) return;
  const visit = (node: ts.Node): void => {
    let name: string | undefined;
    let initializer: ts.Expression | undefined;
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      name = node.name.text;
      initializer = node.initializer;
    } else if (ts.isPropertyAssignment(node)) {
      name = propOrIdentName(node.name);
      initializer = node.initializer;
    }
    if (name && JWT_SECRET_NAME_RE.test(name) && isLiteralValue(initializer) && isUsableSecret(initializer.text)) {
      const startLine = lineOf(sf, node.getStart(sf));
      push({
        relPath: file.relPath,
        startLine,
        endLine: lineOf(sf, node.getEnd()),
        evidence: contextLines(file.text, startLine, startLine),
        detail: `A signing secret "${name}" is hardcoded in ${file.relPath} instead of coming from the environment.`,
      });
    }

    if (ts.isCallExpression(node)) {
      const callee = ts.isPropertyAccessExpression(node.expression)
        ? node.expression.name.text.toLowerCase()
        : ts.isIdentifier(node.expression)
          ? node.expression.text.toLowerCase()
          : '';
      if (SIGN_CALLS.has(callee)) {
        const secretArg = node.arguments[1];
        if (isLiteralValue(secretArg) && isUsableSecret(secretArg.text)) {
          const startLine = lineOf(sf, node.getStart(sf));
          push({
            relPath: file.relPath,
            startLine,
            endLine: lineOf(sf, node.getEnd()),
            evidence: contextLines(file.text, startLine, startLine),
            detail: `A token signing call in ${file.relPath} uses a hardcoded secret string.`,
          });
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

export const committedKeysRule: Rule = {
  id: 'AGNI-SEC-003',
  title: 'Private Key Committed to the Repository',
  cwe: 'CWE-321',
  owasp: 'A02:2021 Cryptographic Failures',
  impact: 4,
  exploitability: 3,
  explanation: 'A PEM private key is stored inside the repository files.',
  whyDangerous:
    'Anyone with the repository can impersonate the server or decrypt data protected by that key.',
  whyAiMakesThis:
    'AI tools paste a sample key so the TLS or signing example runs without extra setup.',
  run(ctx: ScanContext): RawFinding[] {
    const findings: RawFinding[] = [];
    const push = (h: RawFinding): void => {
      findings.push(h);
    };
    for (const file of ctx.files) scanPrivateKeys(file, push);
    return findings;
  },
};

export const hardcodedJwtSecretRule: Rule = {
  id: 'AGNI-SEC-004',
  title: 'Hardcoded Signing Secret',
  cwe: 'CWE-798',
  owasp: 'A02:2021 Cryptographic Failures',
  impact: 4,
  exploitability: 3,
  explanation: 'A JWT or session signing secret is written directly in the code.',
  whyDangerous:
    'Anyone who reads the code can forge valid tokens and log in as any user.',
  whyAiMakesThis:
    'AI tools hardcode a secret string so the login example works without setting an environment variable.',
  run(ctx: ScanContext): RawFinding[] {
    const findings: RawFinding[] = [];
    const push = (h: RawFinding): void => {
      findings.push(h);
    };
    for (const file of ctx.files) {
      if (file.ast) scanJwtSecret(file, push);
    }
    return findings;
  },
};
