import type { Scan, Severity } from '@agniparikshe/ui';

export interface RepoSummary {
  repoUrl: string;
  owner: string;
  name: string;
  latest: Scan;
  previous?: Scan;
  /** Difference between the latest and previous score, or null for a first scan. */
  scoreDelta: number | null;
  counts: Record<Severity, number>;
}

const relativeTimeFormat = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

const DIVISIONS: readonly { amount: number; unit: Intl.RelativeTimeFormatUnit }[] = [
  { amount: 60, unit: 'second' },
  { amount: 60, unit: 'minute' },
  { amount: 24, unit: 'hour' },
  { amount: 7, unit: 'day' },
  { amount: 4.34524, unit: 'week' },
  { amount: 12, unit: 'month' },
  { amount: Number.POSITIVE_INFINITY, unit: 'year' },
];

/** Turn a timestamp into text like "2 days ago" using the browser's formatter. */
export function formatRelativeTime(iso: string): string {
  let duration = (Date.parse(iso) - Date.now()) / 1000;
  for (const division of DIVISIONS) {
    if (Math.abs(duration) < division.amount) {
      return relativeTimeFormat.format(Math.round(duration), division.unit);
    }
    duration /= division.amount;
  }
  return relativeTimeFormat.format(Math.round(duration), 'year');
}

/** Pull the owner and repository name out of a GitHub URL (tolerates ".git" and slashes). */
export function parseRepo(repoUrl: string): { owner: string; name: string } {
  try {
    const { pathname } = new URL(repoUrl);
    const parts = pathname.replace(/^\/+|\/+$/g, '').split('/');
    if (parts.length < 2 || !parts[0] || !parts[1]) {
      return { owner: '', name: repoUrl };
    }
    return { owner: parts[0], name: parts[1].replace(/\.git$/, '') };
  } catch {
    return { owner: '', name: repoUrl };
  }
}

/** Group scans by repository and summarise the newest result for each one. */
export function summarizeScans(scans: Scan[]): RepoSummary[] {
  const grouped = new Map<string, Scan[]>();

  for (const scan of scans) {
    const existing = grouped.get(scan.repoUrl);
    if (existing) {
      existing.push(scan);
    } else {
      grouped.set(scan.repoUrl, [scan]);
    }
  }

  const summaries: RepoSummary[] = [];

  for (const [repoUrl, repoScans] of grouped.entries()) {
    const ordered = [...repoScans].sort(
      (a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)
    );
    const latest = ordered[0];
    const previous = ordered[1];
    const { owner, name } = parseRepo(repoUrl);

    summaries.push({
      repoUrl,
      owner,
      name,
      latest,
      previous,
      scoreDelta: previous ? latest.score - previous.score : null,
      counts: latest.counts,
    });
  }

  return summaries.sort(
    (a, b) => Date.parse(b.latest.startedAt) - Date.parse(a.latest.startedAt)
  );
}
