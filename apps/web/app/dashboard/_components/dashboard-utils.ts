import type { Scan, ScanStatus } from '@agniparikshe/ui';
import type { RepoSummary } from '@/lib/dashboard/repo-summary';

export type SortOption = 'newest' | 'lowest' | 'highest' | 'name';

const dateTimeFormat = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

export function isScanRunning(status: ScanStatus): boolean {
  return status !== 'completed' && status !== 'failed';
}

export function scanStatusLabel(status: ScanStatus): string {
  if (status === 'completed') {
    return 'Completed';
  }
  if (status === 'failed') {
    return 'Failed';
  }
  if (status === 'queued') {
    return 'Queued';
  }
  return 'In progress';
}

export function scanStatusTone(status: ScanStatus): string {
  if (status === 'completed') {
    return 'border-success/20 bg-success-tint text-success';
  }
  if (status === 'failed') {
    return 'border-critical/20 bg-critical-tint text-critical';
  }
  return 'border-brand/20 bg-brand-tint text-brand';
}

/** Match the 401 message returned by apps/web/lib/server/owner.ts. */
export function isUnauthorizedError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const message = error.message.trim();
  return message === 'Please sign in to continue.' || /\b(sign in|unauthorized|401)\b/i.test(message);
}

export function hasCandidateFinding(scans: readonly Scan[]): boolean {
  return scans.some((scan) => scan.findings.some((finding) => finding.status === 'candidate'));
}

export function filterAndSortRepos(
  repos: readonly RepoSummary[],
  query: string,
  sort: SortOption
): RepoSummary[] {
  const needle = query.trim().toLowerCase();
  const filtered = needle
    ? repos.filter(
        (repo) =>
          repo.name.toLowerCase().includes(needle) ||
          repo.owner.toLowerCase().includes(needle) ||
          `${repo.owner}/${repo.name}`.toLowerCase().includes(needle)
      )
    : [...repos];

  return filtered.sort((a, b) => {
    switch (sort) {
      case 'lowest':
        return a.latest.score - b.latest.score;
      case 'highest':
        return b.latest.score - a.latest.score;
      case 'name':
        return `${a.owner}/${a.name}`.localeCompare(`${b.owner}/${b.name}`);
      case 'newest':
      default:
        return Date.parse(b.latest.startedAt) - Date.parse(a.latest.startedAt);
    }
  });
}

export function formatDateTime(iso: string): string {
  const timestamp = Date.parse(iso);
  if (Number.isNaN(timestamp)) {
    return 'Unknown date';
  }
  return dateTimeFormat.format(timestamp);
}
