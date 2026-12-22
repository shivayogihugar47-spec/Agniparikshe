import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { contextLines, lineOf, propOrIdentName } from './support';

const SECRET_NAME_RE =
  /(token|session|otp|code|secret|nonce|salt|reset|verification|otp_?code|api_?key|password|passwd|pwd|identifier)/i;

function isMathRandom(node: ts.Node): boolean {
  if (!ts.isCallExpression(node)) return false;
  const expr = node.expression;
  return (
    ts.isPropertyAccessExpression(expr) &&
    expr.name.text === 'random' &&
    ts.isIdentifier(expr.expression) &&
    expr.expression.text === 'Math'
  );
}

function containsMathRandom(node: ts.Node): boolean {
  let found = false;
  const visit = (n: ts.Node): void => {
    if (found) return;
    if (isMathRandom(n)) {
      found = true;
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
}

function inspectDeclaration(
  name: string | undefined,
  initializer: ts.Expression | undefined,
  node: ts.Node,
  file: SourceFile,
  push: (h: RawFinding) => void,
): void {
  const sf = file.ast;
  if (!sf || !name || !initializer) return;
  if (!SECRET_NAME_RE.test(name) || !containsMathRandom(initializer)) return;
  const startLine = lineOf(sf, node.getStart(sf));
  push({
    relPath: file.relPath,
    startLine,
    endLine: lineOf(sf, node.getEnd()),
    evidence: contextLines(file.text, startLine, Math.min(startLine + 1, lineOf(sf, node.getEnd()))),
    detail: `"${name}" in ${file.relPath} is generated with Math.random(), which is predictable and not safe for security values.`,
  });
}

export const insecureRandomRule: Rule = {
  id: 'AGNI-CRYPTO-002',
  title: 'Insecure Randomness for Security Values',
  cwe: 'CWE-338',
  owasp: 'A02:2021 Cryptographic Failures',
  impact: 3,
  exploitability: 2,
  explanation: 'A token or identifier is generated with Math.random() instead of a cryptographic source.',
  whyDangerous:
    'An attacker can predict the values and guess session tokens, password-reset codes or IDs.',
  whyAiMakesThis:
    'AI tools use Math.random() because it is the shortest way to make an ID look random.',
  run(ctx: ScanContext): RawFinding[] {
    const findings: RawFinding[] = [];
    const push = (h: RawFinding): void => {
      findings.push(h);
    };
    for (const file of ctx.files) {
      const sf = file.ast;
      if (!sf) continue;
      const visit = (node: ts.Node): void => {
        if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
          inspectDeclaration(node.name.text, node.initializer, node, file, push);
        }
        if (ts.isPropertyAssignment(node)) {
          inspectDeclaration(propOrIdentName(node.name), node.initializer, node, file, push);
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    return findings;
  },
};
