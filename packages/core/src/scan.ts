import { execFileSync } from 'node:child_process';
import type { Finding, Scan } from './types';
import type { RawFinding, Rule, ScanContext } from './rule';
import { loadProject } from './files';
import { rules as defaultRules } from './rules/index';
import { calculateScore, countBySeverity, lowerOneLevel, severityFromScore } from './severity';

/** A completed scan plus any rule failures recorded along the way. */
export type ScanResult = Scan & { warnings: string[] };

export interface ScanOptions {
  repoUrl?: string;
  scanId?: string;
  /** Allow rules to use the network (the npm registry check). Off by default. */
  checkRegistry?: boolean;
}

const SEVERITY_ORDER: Record<Finding['severity'], number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

function resolveCommitSha(rootDir: string): string {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return 'unknown';
  }
}

function buildExplanation(rule: Rule, detail: string | undefined, relPath: string): string {
  // Rules put the file path inside `detail`; fall back to it when detail is absent.
  const suffix = detail ? ` ${detail}` : ` File: ${relPath}.`;
  return `${rule.explanation}${suffix}`;
}

/**
 * Keep one finding per file and line. A rule that walks the AST can match the
 * same line more than once (for example two comparisons written on one line),
 * which would otherwise show the same issue two or three times in the UI.
 */
function dedupeHits(raw: RawFinding[]): RawFinding[] {
  const seen = new Set<string>();
  const out: RawFinding[] = [];
  for (const hit of raw) {
    const key = `${hit.relPath}:${hit.startLine}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(hit);
  }
  return out;
}

function buildFindings(
  rule: Rule,
  scanId: string,
  severity: Finding['severity'],
  raw: RawFinding[],
): Finding[] {
  return dedupeHits(raw).map((hit, index) => ({
    id: `${scanId}-${rule.id}-${index + 1}`,
    scanId,
    ruleId: rule.id,
    title: hit.title ?? rule.title,
    severity: hit.severity ?? severity,
    status: 'candidate',
    cwe: rule.cwe,
    owasp: rule.owasp,
    filePath: hit.relPath,
    startLine: hit.startLine,
    endLine: hit.endLine,
    explanation: buildExplanation(rule, hit.detail, hit.relPath),
    whyDangerous: rule.whyDangerous,
    whyAiMakesThis: rule.whyAiMakesThis,
    evidenceSnippet: hit.evidence,
  }));
}

function sortFindings(findings: Finding[]): Finding[] {
  return [...findings].sort((a, b) => {
    const bySeverity = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (bySeverity !== 0) return bySeverity;
    const byFile = a.filePath.localeCompare(b.filePath);
    if (byFile !== 0) return byFile;
    return a.startLine - b.startLine;
  });
}

/** Scan a project with an explicit list of rules (used by tests). */
export async function scanWithRules(
  rootDir: string,
  ruleList: Rule[],
  options: ScanOptions = {},
): Promise<ScanResult> {
  const startedAt = new Date().toISOString();
  const scanId = options.scanId ?? `scan-${Date.now()}`;
  const files = loadProject(rootDir);
  const warnings: string[] = [];
  const ctx: ScanContext = {
    rootDir,
    files,
    warnings,
    checkRegistry: options.checkRegistry ?? false,
  };

  const findings: Finding[] = [];
  for (const rule of ruleList) {
    const severity = lowerOneLevel(severityFromScore(rule.impact + rule.exploitability));
    try {
      findings.push(...buildFindings(rule, scanId, severity, await rule.run(ctx)));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      warnings.push(`Rule ${rule.id} failed: ${message}`);
    }
  }

  const sorted = sortFindings(findings);
  return {
    id: scanId,
    repoUrl: options.repoUrl ?? 'local',
    commitSha: resolveCommitSha(rootDir),
    status: 'completed',
    score: calculateScore(sorted),
    startedAt,
    finishedAt: new Date().toISOString(),
    counts: countBySeverity(sorted),
    findings: sorted,
    warnings,
  };
}

/** Scan a project with the built-in v0.1 rules. */
export function scanProject(rootDir: string, options: ScanOptions = {}): Promise<ScanResult> {
  return scanWithRules(rootDir, defaultRules, options);
}
