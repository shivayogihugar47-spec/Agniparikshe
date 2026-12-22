// A CVSS v3.1-style base score derived from the two numbers every Agniparikshe
// rule already carries: impact (1 to 4) and exploitability (1 to 3). The vector
// is built from those two values so the score is consistent with the severity
// the rest of the app shows, instead of being a second, unrelated number.

/** The qualitative rating for a CVSS base score, per the v3.1 bands. */
export type CvssRating = 'None' | 'Low' | 'Medium' | 'High' | 'Critical';

export interface CvssScore {
  /** The full vector, for example "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H". */
  vector: string;
  /** The base score, rounded to one decimal, from 0.0 to 10.0. */
  baseScore: number;
  rating: CvssRating;
}

type Impact = 1 | 2 | 3 | 4;
type Exploitability = 1 | 2 | 3;

// v3.1 metric weights (see the CVSS v3.1 specification, section 7.4).
const AV: Record<string, number> = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 };
const AC = 0.77; // Local: our probes are scripted and repeatable.
const PR_UNCHANGED: Record<string, number> = { N: 0.85, L: 0.62, H: 0.27 };
const PR_CHANGED: Record<string, number> = { N: 0.85, L: 0.68, H: 0.5 };
const UI: Record<string, number> = { N: 0.85, R: 0.62 };
const CIA: Record<string, number> = { H: 0.56, L: 0.22, N: 0 };

/** Round up to one decimal, as the CVSS specification requires. */
function roundUp(value: number): number {
  return Math.ceil(value * 10 - 1e-9) / 10;
}

/** Impact (1 to 4) becomes the scope and the confidentiality/integrity/availability set. */
function impactMetrics(impact: Impact): { S: 'U' | 'C'; C: string; I: string; A: string } {
  switch (impact) {
    case 4:
      // Full database access, secrets or code execution.
      return { S: 'C', C: 'H', I: 'H', A: 'H' };
    case 3:
      // Other users' private data, or changing their records.
      return { S: 'U', C: 'H', I: 'L', A: 'N' };
    case 2:
      // Limited data exposure or limited changes.
      return { S: 'U', C: 'L', I: 'L', A: 'N' };
    default:
      // Minor information leak.
      return { S: 'U', C: 'L', I: 'N', A: 'N' };
  }
}

/** Exploitability (1 to 3) becomes the attack vector, privileges and interaction. */
function exploitMetrics(exploitability: Exploitability): { AV: string; PR: string; UI: string } {
  switch (exploitability) {
    case 3:
      // Anyone on the internet, no login required.
      return { AV: 'N', PR: 'N', UI: 'N' };
    case 2:
      // Needs an ordinary signed-in account.
      return { AV: 'N', PR: 'L', UI: 'N' };
    default:
      // Needs special conditions or a non-default setup, and some user action.
      return { AV: 'N', PR: 'L', UI: 'R' };
  }
}

/** Map a 0.0 to 10.0 base score to its qualitative rating band. */
export function ratingFromScore(score: number): CvssRating {
  if (score <= 0) return 'None';
  if (score < 4) return 'Low';
  if (score < 7) return 'Medium';
  if (score < 9) return 'High';
  return 'Critical';
}

/** Build the CVSS:3.1 vector string for a rule's impact and exploitability. */
export function deriveCvssVector(impact: Impact, exploitability: Exploitability): string {
  const i = impactMetrics(impact);
  const e = exploitMetrics(exploitability);
  return `CVSS:3.1/AV:${e.AV}/AC:L/PR:${e.PR}/UI:${e.UI}/S:${i.S}/C:${i.C}/I:${i.I}/A:${i.A}`;
}

/**
 * Compute the CVSS v3.1 base score from a rule's impact and exploitability.
 * Uses the exact v3.1 formulas so the result is a real CVSS score, not a guess.
 */
export function cvssBaseScore(impact: Impact, exploitability: Exploitability): number {
  const i = impactMetrics(impact);
  const e = exploitMetrics(exploitability);

  const iss = 1 - (1 - CIA[i.C]) * (1 - CIA[i.I]) * (1 - CIA[i.A]);
  const impactScore =
    i.S === 'C'
      ? 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15)
      : 6.42 * iss;

  const pr = (i.S === 'C' ? PR_CHANGED : PR_UNCHANGED)[e.PR];
  const exploitabilityScore = 8.22 * AV[e.AV] * AC * pr * UI[e.UI];

  if (impactScore <= 0) return 0;
  const raw =
    i.S === 'C'
      ? Math.min(1.08 * (impactScore + exploitabilityScore), 10)
      : Math.min(impactScore + exploitabilityScore, 10);
  return roundUp(raw);
}

/** The full CVSS result (vector, base score and rating) for a rule. */
export function cvssFor(impact: Impact, exploitability: Exploitability): CvssScore {
  const baseScore = cvssBaseScore(impact, exploitability);
  return {
    vector: deriveCvssVector(impact, exploitability),
    baseScore,
    rating: ratingFromScore(baseScore),
  };
}
