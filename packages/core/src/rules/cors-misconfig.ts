import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { contextLines, lineOf, propOrIdentName } from './support';

function isWildcard(expr: ts.Expression): boolean {
  if (expr.kind === ts.SyntaxKind.TrueKeyword) return true;
  return ts.isStringLiteral(expr) && (expr.text === '*' || expr.text === '');
}

function objectFlag(obj: ts.ObjectLiteralExpression, key: string): boolean {
  return obj.properties.some(
    (p) => ts.isPropertyAssignment(p) && propOrIdentName(p.name) === key && p.initializer.kind === ts.SyntaxKind.TrueKeyword,
  );
}

function pushLine(
  file: SourceFile,
  node: ts.Node,
  detail: string,
  push: (h: RawFinding) => void,
): void {
  const sf = file.ast;
  if (!sf) return;
  const startLine = lineOf(sf, node.getStart(sf));
  push({
    relPath: file.relPath,
    startLine,
    endLine: lineOf(sf, node.getEnd()),
    evidence: contextLines(file.text, startLine, Math.min(startLine + 1, lineOf(sf, node.getEnd()))),
    detail,
  });
}

function inspectCorsCall(call: ts.CallExpression, file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf) return;
  const expr = call.expression;
  const name = ts.isIdentifier(expr) ? expr.text : ts.isPropertyAccessExpression(expr) ? expr.name.text : '';
  if (name !== 'cors') return;

  const first = call.arguments[0];
  if (!first) {
    pushLine(file, call, `cors() in ${file.relPath} is enabled with no options, so it allows every website to call this API.`, push);
    return;
  }
  if (!ts.isObjectLiteralExpression(first)) return;
  const originProp = first.properties.find(
    (p): p is ts.PropertyAssignment => ts.isPropertyAssignment(p) && propOrIdentName(p.name) === 'origin',
  );
  const credentials = objectFlag(first, 'credentials');
  const originWild = originProp ? isWildcard(originProp.initializer) : false;
  if (originWild && credentials) {
    pushLine(file, call, `CORS in ${file.relPath} allows every origin together with credentials, so any site can read the user's data.`, push);
  } else if (originWild) {
    pushLine(file, call, `CORS in ${file.relPath} allows every origin (*), exposing the API to any website.`, push);
  }
}

function inspectHeader(prop: ts.PropertyAssignment, file: SourceFile, push: (h: RawFinding) => void): void {
  const name = propOrIdentName(prop.name);
  if (!name || name.toLowerCase() !== 'access-control-allow-origin') return;
  if (!isWildcard(prop.initializer)) return;
  pushLine(file, prop, `An Access-Control-Allow-Origin wildcard header is set in ${file.relPath}.`, push);
}

export const corsMisconfigRule: Rule = {
  id: 'AGNI-CONF-001',
  title: 'Permissive CORS Policy',
  cwe: 'CWE-942',
  owasp: 'A05:2021 Security Misconfiguration',
  impact: 2,
  exploitability: 2,
  explanation: 'The API allows cross-origin requests from any website.',
  whyDangerous:
    'Any malicious page can call the API with the victim\'s cookies and read the responses.',
  whyAiMakesThis:
    'AI tools enable CORS with a wildcard so the frontend "just works" from any address.',
  run(ctx: ScanContext): RawFinding[] {
    const findings: RawFinding[] = [];
    const push = (h: RawFinding): void => {
      findings.push(h);
    };
    for (const file of ctx.files) {
      const sf = file.ast;
      if (!sf) continue;
      const visit = (node: ts.Node): void => {
        if (ts.isCallExpression(node)) inspectCorsCall(node, file, push);
        if (ts.isPropertyAssignment(node)) inspectHeader(node, file, push);
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    return findings;
  },
};
