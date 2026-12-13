import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import {
  fileIsServerAction,
  firstLines,
  functionIsServerAction,
  hasAuthReference,
  isNextRouteFile,
  isSkippedRoutePath,
  nextExportedHandlers,
  topLevelFunctions,
  usesDbLikeCall,
} from './shared';
import { lineOf } from './support';

const SERVER_ACTION_TITLE = 'Missing Authentication (Server Action)';

function pushFinding(
  file: SourceFile,
  node: { getStart(): number; getEnd(): number },
  detail: string,
  push: (h: RawFinding) => void,
  title?: string,
): void {
  const sf = file.ast;
  if (!sf) return;
  const startLine = lineOf(sf, node.getStart());
  push({
    relPath: file.relPath,
    startLine,
    endLine: lineOf(sf, node.getEnd()),
    evidence: firstLines(file.text, startLine, 3),
    detail,
    title,
  });
}

function routeHandlerFindings(
  file: SourceFile,
  push: (h: RawFinding) => void,
): void {
  const sf = file.ast;
  if (!sf) return;
  if (isSkippedRoutePath(file.relPath)) return;
  const fileHasAuth = hasAuthReference(sf, sf);
  for (const handler of nextExportedHandlers(sf)) {
    if (!usesDbLikeCall(handler.node)) continue;
    if (fileHasAuth || hasAuthReference(handler.node, sf)) continue;
    pushFinding(
      file,
      handler.node,
      `The Next.js route handler "${handler.name}" in ${file.relPath} reaches the database without any authentication check.`,
      push,
    );
  }
}

function serverActionFindings(
  file: SourceFile,
  push: (h: RawFinding) => void,
): void {
  const sf = file.ast;
  if (!sf) return;
  const fileLevel = fileIsServerAction(sf);
  for (const fn of topLevelFunctions(sf)) {
    if (!fileLevel && !functionIsServerAction(fn)) continue;
    if (!usesDbLikeCall(fn)) continue;
    if (hasAuthReference(fn, sf)) continue;
    pushFinding(
      file,
      fn,
      `A Server Action in ${file.relPath} reaches the database without any authentication check.`,
      push,
      SERVER_ACTION_TITLE,
    );
  }
}

export const nextjsAuthRule: Rule = {
  id: 'AGNI-AUTH-002',
  title: 'Missing Authentication on Next.js Route',
  cwe: 'CWE-306',
  owasp: 'A01:2021 Broken Access Control',
  impact: 3,
  exploitability: 3,
  explanation: 'A Next.js route handler or Server Action reaches the database without an auth check.',
  whyDangerous:
    'Anyone on the internet can call the URL directly and read or change data that should require a login.',
  whyAiMakesThis:
    'AI tools generate route handlers that work for the happy path and forget that anyone on the internet can call the URL directly.',
  run(ctx: ScanContext): RawFinding[] {
    const findings: RawFinding[] = [];
    const push = (h: RawFinding): void => {
      findings.push(h);
    };
    for (const file of ctx.files) {
      if (!file.ast) continue;
      if (isNextRouteFile(file.relPath)) routeHandlerFindings(file, push);
      serverActionFindings(file, push);
    }
    return findings;
  },
};
