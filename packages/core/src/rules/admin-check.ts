import ts from 'typescript';
import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { contextLines, lineOf } from './support';
import { hasAuthReference, isNextRouteFile, nextExportedHandlers } from './shared';

const ROLE_RE =
  /(role|isadmin|is_admin|admin|permission|authoriz|can\(|hasrole|cant\(|scopes?|claims|rbac|acl|privilege)/i;
const ADMIN_PATH_RE = /\/(admin|superuser|manage|management|roles?|permissions?|internal)(\/|$|['"`])/i;
const EXPRESS_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'all']);
const EXPRESS_RECEIVER_RE = /^(app|router|server|api)$/i;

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
    evidence: contextLines(file.text, startLine, Math.min(startLine + 2, lineOf(sf, node.getEnd()))),
    detail,
  });
}

function expressAdminFindings(file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf) return;
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      EXPRESS_RECEIVER_RE.test(node.expression.expression.text) &&
      EXPRESS_METHODS.has(node.expression.name.text.toLowerCase())
    ) {
      const pathArg = node.arguments[0];
      if (pathArg && ts.isStringLiteral(pathArg) && ADMIN_PATH_RE.test(pathArg.text)) {
        const handlers = node.arguments.slice(1);
        const handlerHasRole = handlers.some((h) => ROLE_RE.test(h.getText(sf)));
        if (!handlerHasRole) {
          pushLine(
            file,
            node,
            `The admin route "${node.expression.name.text.toUpperCase()} ${pathArg.text}" in ${file.relPath} has no role or permission check.`,
            push,
          );
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

function nextAdminFindings(file: SourceFile, push: (h: RawFinding) => void): void {
  const sf = file.ast;
  if (!sf || !isNextRouteFile(file.relPath)) return;
  if (!/\/admin(\/|$)/i.test('/' + file.relPath)) return;
  for (const handler of nextExportedHandlers(sf)) {
    if (ROLE_RE.test(handler.node.getText(sf))) continue;
    if (hasAuthReference(handler.node, sf)) continue;
    pushLine(
      file,
      handler.node,
      `The admin route handler "${handler.name}" in ${file.relPath} does not check the caller's role or permission.`,
      push,
    );
  }
}

export const adminCheckRule: Rule = {
  id: 'AGNI-AUTHZ-003',
  title: 'Missing Admin or Role Check',
  cwe: 'CWE-862',
  owasp: 'A01:2021 Broken Access Control',
  impact: 3,
  exploitability: 3,
  explanation: 'An admin or management route does not verify that the caller has a privileged role.',
  whyDangerous:
    'Any logged-in user, or even anonymous visitor, can reach admin actions and change the whole system.',
  whyAiMakesThis:
    'AI tools protect a route by checking that the user is logged in but forget to check that the user is an administrator.',
  run(ctx: ScanContext): RawFinding[] {
    const findings: RawFinding[] = [];
    const push = (h: RawFinding): void => {
      findings.push(h);
    };
    for (const file of ctx.files) {
      if (!file.ast) continue;
      expressAdminFindings(file, push);
      nextAdminFindings(file, push);
    }
    return findings;
  },
};
