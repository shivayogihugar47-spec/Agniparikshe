export { scanProject, scanWithRules } from './scan';
export type { ScanOptions, ScanResult } from './scan';
export {
  calculateScore,
  countBySeverity,
  lowerOneLevel,
  severityFromScore,
  severityForStatus,
} from './severity';
export {
  cvssBaseScore,
  cvssFor,
  deriveCvssVector,
  ratingFromScore,
} from './cvss';
export type { CvssRating, CvssScore } from './cvss';
export {
  REPORT_FORMATS,
  buildReport,
  renderJsonReport,
  renderMarkdownReport,
  renderReport,
  renderSarifReport,
} from './report';
export type {
  AuditReport,
  ReportCvss,
  ReportFinding,
  ReportFormat,
  ReportSummary,
} from './report';
export { rules } from './rules/index';
export { buildRemediation } from './remediation';
export type { Remediation, RemediationInput } from './remediation';
export * from './types';
export type { RawFinding, Rule, ScanContext, SourceFile } from './rule';
