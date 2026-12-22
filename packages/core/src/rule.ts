import type ts from 'typescript';
import type { Severity } from './types';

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
  /** Warnings a rule wants to surface (for example an unknown network result). */
  warnings?: string[];
  /** When true a rule may use the network (for example the npm registry check). */
  checkRegistry?: boolean;
}

/** A raw hit produced by a rule, before it is turned into a Finding. */
export interface RawFinding {
  relPath: string;
  startLine: number;
  endLine: number;
  evidence: string;
  detail?: string;
  /** Optional per-finding title (for example the Next.js "Server Action" case). */
  title?: string;
  /**
   * Optional severity override. Used to lower a hit that is expected in its
   * context, for example a demo credential sitting in a test file.
   */
  severity?: Severity;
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
  run(ctx: ScanContext): RawFinding[] | Promise<RawFinding[]>;
}
