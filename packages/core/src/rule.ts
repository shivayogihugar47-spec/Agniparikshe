import type ts from 'typescript';

/** A source file loaded from disk. `ast` exists only for js/jsx/ts/tsx/mjs/cjs. */
export interface SourceFile {
  relPath: string;
  text: string;
  ast?: ts.SourceFile;
}

/** Everything a rule needs to inspect a project. */
export interface ScanContext {
  rootDir: string;
  files: SourceFile[];
}

/** A raw hit produced by a rule, before it is turned into a Finding. */
export interface RawFinding {
  relPath: string;
  startLine: number;
  endLine: number;
  evidence: string;
  detail?: string;
}

/** The shape every scanner rule must implement. */
export interface Rule {
  id: string;
  title: string;
  cwe: string;
  owasp: string;
  impact: 1 | 2 | 3 | 4;
  exploitability: 1 | 2 | 3;
  explanation: string;
  whyDangerous: string;
  whyAiMakesThis: string;
  run(ctx: ScanContext): RawFinding[];
}
