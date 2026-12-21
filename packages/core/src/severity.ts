import type { Rule } from './rule';
import type { Finding, FindingStatus, Severity } from './types';

const SEVERITY_WEIGHT: Record<Severity, number> = {
  critical: 25,
  high: 15,
  medium: 7,
  low: 2,
};

/** 7 = critical, 5 or 6 = high, 4 = medium, 3 or less = low. */
export function severityFromScore(score: number): Severity {
  if (score >= 7) return 'critical';
  if (score >= 5) return 'high';
  if (score === 4) return 'medium';
  return 'low';
}

/** Drop one level for findings that are only candidates or unconfirmed. */
export function lowerOneLevel(sev: Severity): Severity {
  switch (sev) {
    case 'critical':
      return 'high';
    case 'high':
      return 'medium';
    case 'medium':
      return 'low';
    case 'low':
      return 'low';
  }
}

/**
 * Start at 100 and subtract weighted penalties.
 * Confirmed findings count fully; anything else counts at 40%.
 * `ignored` and `fix_verified` findings are not counted at all.
 */
export function calculateScore(findings: Finding[]): number {
  let score = 100;
  for (const finding of findings) {
    if (finding.status === 'ignored' || finding.status === 'fix_verified') continue;
    const weight = SEVERITY_WEIGHT[finding.severity];
    const multiplier = finding.status === 'confirmed' ? 1.0 : 0.4;
    score -= weight * multiplier;
  }
  return Math.max(0, Math.round(score));
}

/**
 * Full severity (impact plus exploitability) for a `confirmed` finding; one
 * level lower for every other status. `confirmed` means an attack proved it,
 * so the score card shows the full weight; anything else stays a candidate.
 */
export function severityForStatus(
  rule: Pick<Rule, 'impact' | 'exploitability'>,
  status: FindingStatus,
): Severity {
  const full = severityFromScore(rule.impact + rule.exploitability);
  return status === 'confirmed' ? full : lowerOneLevel(full);
}

/** Count findings by severity. */
export function countBySeverity(findings: Finding[]): Record<Severity, number> {
  const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const finding of findings) {
    counts[finding.severity] += 1;
  }
  return counts;
}
