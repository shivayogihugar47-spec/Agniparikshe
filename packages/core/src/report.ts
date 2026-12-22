// Builds a pentester-style audit report from a completed scan, in three
// formats: machine-readable JSON, a readable Markdown document and SARIF
// (for CI and GitHub code scanning). Every finding carries a CVSS-style base
// score derived from its rule, plus the attack proof when an exploit confirmed it.
import type { Finding, Scan, Severity, TraceStep } from './types';
import type { Rule } from './rule';
import { rules as allRules } from './rules/index';
import { cvssFor, ratingFromScore, type CvssRating } from './cvss';

/** The formats this package can render. `md` is accepted as an alias for markdown. */
export const REPORT_FORMATS = ['json', 'markdown', 'sarif'] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

export interface ReportCvss {
  vector: string;
  baseScore: number;
  rating: CvssRating;
  /** Confirmed means an attack proved it; unverified means it was only detected. */
  confidence: 'confirmed' | 'unverified';
}

export interface ReportFinding {
  id: string;
  ruleId: string;
  title: string;
  severity: Severity;
  status: Finding['status'];
  cwe: string;
  owasp: string;
  cvss: ReportCvss;
  location: { filePath: string; startLine: number; endLine: number };
  explanation: string;
  whyDangerous: string;
  whyAiMakesThis?: string;
  evidence: string;
  proof: { exploitSucceeded: boolean; checkerMessage: string; steps: TraceStep[] } | null;
  remediation:
    | { userActions: string[]; saferPrompt?: string; regressionTest?: { fileName: string; content: string } }
    | null;
}

export interface ReportSummary {
  total: number;
  confirmed: number;
  bySeverity: Record<Severity, number>;
  byStatus: Record<string, number>;
  highestCvss: number;
  confirmedCvss: number | null;
  riskRating: CvssRating;
  /** Whether the headline rating is backed by a confirmed exploit or only static evidence. */
  riskBasis: 'confirmed' | 'unverified';
}

export interface AuditReport {
  tool: 'Agniparikshe';
  formatVersion: 1;
  generatedAt: string;
  scan: {
    id: string;
    repoUrl: string;
    commitSha: string;
    status: Scan['status'];
    score: number;
    startedAt: string;
    finishedAt?: string;
  };
  warnings: string[];
  summary: ReportSummary;
  findings: ReportFinding[];
}

const TOOL_URI = 'https://github.com/shivayogihugar47-spec/Agniparikshe';

function ruleMap(): Map<string, Rule> {
  return new Map(allRules.map((rule) => [rule.id, rule]));
}

function cvssForFinding(finding: Finding, byId: Map<string, Rule>): ReportCvss {
  const rule = byId.get(finding.ruleId);
  const cvss = rule ? cvssFor(rule.impact, rule.exploitability) : null;
  return {
    vector: cvss?.vector ?? '',
    baseScore: cvss?.baseScore ?? 0,
    rating: cvss?.rating ?? 'None',
    confidence: finding.status === 'confirmed' ? 'confirmed' : 'unverified',
  };
}

function toReportFinding(finding: Finding, byId: Map<string, Rule>): ReportFinding {
  return {
    id: finding.id,
    ruleId: finding.ruleId,
    title: finding.title,
    severity: finding.severity,
    status: finding.status,
    cwe: finding.cwe,
    owasp: finding.owasp,
    cvss: cvssForFinding(finding, byId),
    location: { filePath: finding.filePath, startLine: finding.startLine, endLine: finding.endLine },
    explanation: finding.explanation,
    whyDangerous: finding.whyDangerous,
    whyAiMakesThis: finding.whyAiMakesThis,
    evidence: finding.evidenceSnippet,
    proof: finding.trace
      ? {
          exploitSucceeded: finding.trace.exploitSucceeded,
          checkerMessage: finding.trace.checkerMessage,
          steps: finding.trace.steps,
        }
      : null,
    remediation: finding.patch
      ? {
          userActions: finding.patch.userActions,
          saferPrompt: finding.patch.saferPrompt,
          regressionTest: finding.patch.regressionTest,
        }
      : null,
  };
}

function summarize(findings: ReportFinding[]): ReportSummary {
  const bySeverity: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  const byStatus: Record<string, number> = {};
  let confirmed = 0;
  let highestCvss = 0;
  let confirmedCvss: number | null = null;

  for (const finding of findings) {
    bySeverity[finding.severity] += 1;
    byStatus[finding.status] = (byStatus[finding.status] ?? 0) + 1;
    highestCvss = Math.max(highestCvss, finding.cvss.baseScore);
    if (finding.status === 'confirmed') {
      confirmed += 1;
      confirmedCvss = Math.max(confirmedCvss ?? 0, finding.cvss.baseScore);
    }
  }

  const riskBasis: ReportSummary['riskBasis'] = confirmedCvss !== null ? 'confirmed' : 'unverified';
  const ratingSource = confirmedCvss ?? highestCvss;
  return {
    total: findings.length,
    confirmed,
    bySeverity,
    byStatus,
    highestCvss,
    confirmedCvss,
    riskRating: ratingFromScore(ratingSource),
    riskBasis,
  };
}

/** Turn a completed scan into a structured audit report. */
export function buildReport(scan: Scan, options: { warnings?: string[] } = {}): AuditReport {
  const byId = ruleMap();
  const findings = scan.findings.map((finding) => toReportFinding(finding, byId));
  return {
    tool: 'Agniparikshe',
    formatVersion: 1,
    generatedAt: new Date().toISOString(),
    scan: {
      id: scan.id,
      repoUrl: scan.repoUrl,
      commitSha: scan.commitSha,
      status: scan.status,
      score: scan.score,
      startedAt: scan.startedAt,
      finishedAt: scan.finishedAt,
    },
    warnings: options.warnings ?? [],
    summary: summarize(findings),
    findings,
  };
}

/** Render the report as pretty-printed JSON. */
export function renderJsonReport(report: AuditReport): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

function cell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function proofLines(proof: ReportFinding['proof']): string[] {
  if (!proof) return ['**Proof of exploit:** no dynamic proof was run for this finding.'];
  const status = proof.exploitSucceeded ? 'confirmed by a live attack' : 'not reproduced';
  const lines = ['', `**Proof of exploit:** ${status} - ${proof.checkerMessage}`];
  if (proof.steps.length > 0) {
    lines.push('', '| # | Step | Request | Response |', '| --- | --- | --- | --- |');
    for (const step of proof.steps) {
      const req = `${step.request.method} ${step.request.url}`;
      lines.push(`| ${step.index} | ${cell(step.description)} | ${cell(req)} | ${step.response.status} |`);
    }
  }
  return lines;
}

function remediationLines(remediation: ReportFinding['remediation']): string[] {
  if (!remediation) return ['**Remediation:** start a new scan to generate a fix suggestion for this finding.'];
  const lines = ['**Remediation:**', ''];
  for (const action of remediation.userActions) lines.push(`- ${action}`);
  if (remediation.saferPrompt) {
    lines.push('', 'Safer AI prompt:', '', '```text', remediation.saferPrompt, '```');
  }
  if (remediation.regressionTest) {
    lines.push('', `Regression test: \`${remediation.regressionTest.fileName}\``);
  }
  return lines;
}

/** Render the report as a readable Markdown document. */
export function renderMarkdownReport(report: AuditReport): string {
  const { scan, summary } = report;
  const lines: string[] = [];
  lines.push('# Agniparikshe Security Audit Report', '');
  lines.push(`**Target:** ${scan.repoUrl}`);
  lines.push(`**Commit:** ${scan.commitSha}`);
  lines.push(`**Scan:** ${scan.id} (status: ${scan.status})`);
  lines.push(`**Started:** ${scan.startedAt}`);
  if (scan.finishedAt) lines.push(`**Finished:** ${scan.finishedAt}`);
  lines.push(`**Report generated:** ${report.generatedAt}`);
  lines.push(`**Overall score:** ${scan.score}/100`);
  const basis = summary.riskBasis === 'confirmed' ? 'confirmed by a live attack' : 'static evidence only';
  lines.push(`**Risk rating:** ${summary.riskRating} (${basis})`, '');

  lines.push('## Executive summary', '');
  lines.push(`Total findings: ${summary.total} (confirmed: ${summary.confirmed})`, '');
  lines.push('| Severity | Count |', '| --- | --- |');
  for (const level of ['critical', 'high', 'medium', 'low'] as Severity[]) {
    lines.push(`| ${level[0].toUpperCase()}${level.slice(1)} | ${summary.bySeverity[level]} |`);
  }
  lines.push('', `Highest CVSS base score: ${summary.highestCvss.toFixed(1)}`);
  if (summary.confirmedCvss !== null) {
    lines.push(`Highest confirmed CVSS base score: ${summary.confirmedCvss.toFixed(1)}`);
  }

  if (report.warnings.length > 0) {
    lines.push('', '## Scan warnings', '');
    for (const warning of report.warnings) lines.push(`- ${warning}`);
  }

  lines.push('', '## Findings', '');
  if (report.findings.length === 0) {
    lines.push('No findings were reported for this scan.', '');
  }

  report.findings.forEach((finding, index) => {
    lines.push(`### ${index + 1}. [${finding.severity}] ${finding.title}`, '');
    lines.push(`- Rule: ${finding.ruleId}`);
    lines.push(`- Status: ${finding.status}`);
    lines.push(`- CVSS: ${finding.cvss.baseScore.toFixed(1)} (${finding.cvss.rating}) - ${finding.cvss.vector}`);
    lines.push(`- CWE: ${finding.cwe}`);
    lines.push(`- OWASP: ${finding.owasp}`);
    lines.push(`- Location: ${finding.location.filePath}:${finding.location.startLine}-${finding.location.endLine}`, '');
    lines.push(finding.explanation, '');
    lines.push(`**Why dangerous:** ${finding.whyDangerous}`, '');
    lines.push('**Evidence:**', '', '```text', finding.evidence, '```');
    lines.push(...proofLines(finding.proof), '');
    lines.push(...remediationLines(finding.remediation), '');
  });

  lines.push('## Methodology', '');
  lines.push('- Static analysis across 26 rules covering secrets, injection, authentication, access control and configuration.');
  lines.push('- Findings that could be exploited were verified by a live attack inside an isolated Docker sandbox.');
  lines.push('- Confirmed findings carry a proof; everything else is reported as unverified.');
  lines.push('- CVSS scores are derived from each rule\'s impact and exploitability and are CVSS v3.1 style, not a substitute for a full manual assessment.');
  return `${lines.join('\n').trimEnd()}\n`;
}

type SarifLevel = 'error' | 'warning' | 'note';

function sarifLevel(severity: Severity): SarifLevel {
  if (severity === 'critical' || severity === 'high') return 'error';
  if (severity === 'medium') return 'warning';
  return 'note';
}

/** Render the report as SARIF 2.1.0 for CI and GitHub code scanning. */
export function renderSarifReport(report: AuditReport): string {
  const byId = ruleMap();
  const descriptors: { id: string; index: number }[] = [];
  const indexById = new Map<string, number>();

  for (const finding of report.findings) {
    if (indexById.has(finding.ruleId)) continue;
    indexById.set(finding.ruleId, descriptors.length);
    descriptors.push({ id: finding.ruleId, index: descriptors.length });
  }

  const sarifRules = descriptors.map(({ id }) => {
    const rule = byId.get(id);
    const sample = report.findings.find((finding) => finding.ruleId === id);
    return {
      id,
      name: id,
      shortDescription: { text: rule?.title ?? sample?.title ?? id },
      fullDescription: { text: rule?.explanation ?? sample?.explanation ?? '' },
      defaultConfiguration: { level: sarifLevel(sample?.severity ?? 'low') },
      properties: {
        cwe: rule?.cwe ?? sample?.cwe ?? '',
        owasp: rule?.owasp ?? sample?.owasp ?? '',
      },
    };
  });

  const results = report.findings.map((finding) => ({
    ruleId: finding.ruleId,
    ruleIndex: indexById.get(finding.ruleId) ?? 0,
    level: sarifLevel(finding.severity),
    message: { text: `${finding.title}. ${finding.explanation}` },
    locations: [
      {
        physicalLocation: {
          artifactLocation: { uri: finding.location.filePath },
          region: {
            startLine: Math.max(1, finding.location.startLine),
            endLine: Math.max(1, finding.location.endLine),
          },
        },
      },
    ],
    properties: {
      severity: finding.severity,
      status: finding.status,
      cvssBaseScore: finding.cvss.baseScore,
      cvssVector: finding.cvss.vector,
      cvssConfidence: finding.cvss.confidence,
      cwe: finding.cwe,
      owasp: finding.owasp,
    },
  }));

  const sarif = {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'Agniparikshe',
            informationUri: TOOL_URI,
            version: '0.1.0',
            rules: sarifRules,
          },
        },
        results,
      },
    ],
  };
  return `${JSON.stringify(sarif, null, 2)}\n`;
}

/**
 * Render a report in the requested format. Returns null for an unknown format
 * so callers can answer with a clear error instead of empty content.
 */
export function renderReport(report: AuditReport, format: string): string | null {
  switch (format.trim().toLowerCase()) {
    case 'json':
      return renderJsonReport(report);
    case 'markdown':
    case 'md':
      return renderMarkdownReport(report);
    case 'sarif':
      return renderSarifReport(report);
    default:
      return null;
  }
}
