import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { loadGitignore } from '../files';
import { contextLines, lineOf, maskSecret, propOrIdentName } from './support';
import { isTestPath } from './shared';

const SECRET_NAME_RE =
  /(secret|api[_-]?key|private[_-]?key|access[_-]?token|auth[_-]?token|service[_-]?role|password|passwd|pwd|user_?pass|admin_?pass)/i;
const PLACEHOLDER_RE = /(example|your_|xxx|changeme|<|process\.env)/i;
const ENV_FILES = new Set(['.env', '.env.local', '.env.production', '.env.development']);
const NEXT_PUBLIC_BAD_RE = /NEXT_PUBLIC_[A-Z0-9_]*(SECRET|PRIVATE|SERVICE_ROLE|PASSWORD)/i;
const SERVICE_ROLE_RE = /service_role|secret/i;

// Well-known provider formats. These are detection patterns, never real keys.
const PROVIDER_PATTERNS: RegExp[] = [
  /sk_live_[A-Za-z0-9]{16,}/,
  /AKIA[0-9A-Z]{16}/,
  /gh[pousr]_[A-Za-z0-9]{36,}/,
];
const JWT_RE = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/;

function isPlaceholder(value: string): boolean {
  if (value.length === 0) return true;
  if (PLACEHOLDER_RE.test(value)) return true;
  return /^(.)\1*$/.test(value);
}

/** Names that are unambiguously a password, so short literals still count. */
const STRONG_CRED_NAME_RE = /^(password|passwd|pwd|pass|user_?pass|admin_?pass)$/i;

function isStringLiteral(
  node: ts.Expression | undefined,
): node is ts.StringLiteral | ts.NoSubstitutionTemplateLiteral {
  return Boolean(node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)));
}

/**
 * A hardcoded secret is worth flagging when it is long enough to be a real
 * key, or short but assigned to a name that is clearly a password
 * (so `const password = "admin123"` is caught too).
 */
function isUsableSecretLiteral(
  node: ts.Expression | undefined,
  name: string,
): node is ts.StringLiteral | ts.NoSubstitutionTemplateLiteral {
  if (!isStringLiteral(node)) return false;
  if (isPlaceholder(node.text)) return false;
  if (STRONG_CRED_NAME_RE.test(name)) return node.text.length >= 4;
  return node.text.length >= 16;
}

function maskedEvidence(file: SourceFile, startLine: number, endLine: number, secret: string): string {
  return contextLines(file.text, startLine, endLine).split(secret).join(maskSecret(secret));
}

function collectLiteralHits(file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf) return;
  // A demo/test credential is expected in a test file, so show it one level lower.
  const severity = isTestPath(file.relPath) ? ('low' as const) : undefined;
  const visit = (node: ts.Node): void => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      SECRET_NAME_RE.test(node.name.text) &&
      isUsableSecretLiteral(node.initializer, node.name.text)
    ) {
      const startLine = lineOf(sf, node.getStart(sf));
      push({
        relPath: file.relPath,
        startLine,
        endLine: lineOf(sf, node.getEnd()),
        evidence: maskedEvidence(file, startLine, startLine, node.initializer.text),
        detail: `A hardcoded value is assigned to the variable "${node.name.text}" in ${file.relPath}.`,
        severity,
      });
    }
    if (ts.isPropertyAssignment(node)) {
      const name = propOrIdentName(node.name);
      if (name && SECRET_NAME_RE.test(name) && isUsableSecretLiteral(node.initializer, name)) {
        const startLine = lineOf(sf, node.getStart(sf));
        push({
          relPath: file.relPath,
          startLine,
          endLine: lineOf(sf, node.getEnd()),
          evidence: maskedEvidence(file, startLine, startLine, node.initializer.text),
          detail: `A hardcoded value is assigned to the property "${name}" in ${file.relPath}.`,
          severity,
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

function collectProviderHits(file: SourceFile, push: (h: RawFinding) => void): void {
  const lines = file.text.split(/\r?\n/);
  lines.forEach((lineText, index) => {
    for (const pattern of PROVIDER_PATTERNS) {
      const match = lineText.match(pattern);
      if (match) {
        push({
          relPath: file.relPath,
          startLine: index + 1,
          endLine: index + 1,
          evidence: contextLines(file.text, index + 1, index + 1)
            .split(match[0])
            .join(maskSecret(match[0])),
          detail: `A string in ${file.relPath} matches a well-known live credential format.`,
        });
        return;
      }
    }
    const jwt = lineText.match(JWT_RE);
    if (jwt && SERVICE_ROLE_RE.test(lineText)) {
      push({
        relPath: file.relPath,
        startLine: index + 1,
        endLine: index + 1,
        evidence: contextLines(file.text, index + 1, index + 1).split(jwt[0]).join(maskSecret(jwt[0])),
        detail: `A JWT-shaped service key is committed in ${file.relPath}.`,
      });
    }
  });
}

function maskEnvLine(line: string): string {
  const eq = line.indexOf('=');
  if (eq < 0) return line;
  const value = line.slice(eq + 1).trim();
  return `${line.slice(0, eq)}=${maskSecret(value)}`;
}

function collectEnvFileHit(
  file: SourceFile,
  push: (h: RawFinding) => void,
  isIgnored: (relPath: string) => boolean,
): void {
  const base = file.relPath.split('/').pop() ?? '';
  if (!ENV_FILES.has(base) || isIgnored(file.relPath)) return;
  const lines = file.text.split(/\r?\n/);
  const index = lines.findIndex((l) => /^[A-Za-z_][A-Za-z0-9_]*\s*=\s*\S/.test(l));
  if (index < 0) return;
  push({
    relPath: file.relPath,
    startLine: index + 1,
    endLine: index + 1,
    evidence: maskEnvLine(lines[index]),
    detail: `The environment file ${file.relPath} is committed to git and exposes KEY=value pairs.`,
  });
}

function collectNextPublicHits(file: SourceFile, push: (h: RawFinding) => void): void {
  if (!NEXT_PUBLIC_BAD_RE.test(file.text)) return;
  const lines = file.text.split(/\r?\n/);
  lines.forEach((lineText, index) => {
    if (NEXT_PUBLIC_BAD_RE.test(lineText)) {
      push({
        relPath: file.relPath,
        startLine: index + 1,
        endLine: index + 1,
        evidence: maskEnvLine(contextLines(file.text, index + 1, index + 1)),
        detail: `A NEXT_PUBLIC_ variable named like a secret is exposed to the browser in ${file.relPath}.`,
      });
    }
  });
}

function dedupe(findings: RawFinding[]): RawFinding[] {
  const seen = new Set<number>();
  const out: RawFinding[] = [];
  for (const finding of findings) {
    if (seen.has(finding.startLine)) continue;
    seen.add(finding.startLine);
    out.push(finding);
  }
  return out;
}

export const exposedSecretRule: Rule = {
  id: 'AGNI-SEC-001',
  title: 'Exposed Secret',
  cwe: 'CWE-798',
  owasp: 'A02:2021 Cryptographic Failures',
  impact: 4,
  exploitability: 3,
  explanation: 'A hardcoded secret value is stored in source code.',
  whyDangerous:
    'Anyone who can read the repository can reuse the credential to reach private systems and user data.',
  whyAiMakesThis:
    'AI tools often paste a working key straight into the code so the example runs without extra setup.',
  run(ctx: ScanContext): RawFinding[] {
    const isIgnored = loadGitignore(ctx.rootDir).isIgnored;
    const findings: RawFinding[] = [];
    const push = (h: RawFinding): void => {
      findings.push(h);
    };
    for (const file of ctx.files) {
      collectLiteralHits(file, push);
      collectProviderHits(file, push);
      collectNextPublicHits(file, push);
      collectEnvFileHit(file, push, isIgnored);
    }
    return dedupe(findings);
  },
};
