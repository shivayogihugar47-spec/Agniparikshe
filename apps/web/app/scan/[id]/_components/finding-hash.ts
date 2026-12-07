import type { Finding, Severity } from '@agniparikshe/ui';

/** Recomputes severity count totals from the current findings array. */
export function computeSeverityCounts(findings: Finding[]): Record<Severity, number> {
  const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const item of findings) {
    counts[item.severity] += 1;
  }
  return counts;
}

/** Extracts a valid finding ID from a URL hash like #finding=fnd-idor-01. */
export function getFindingIdFromHash(findings: Finding[]): string | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash;
  if (!hash.startsWith('#finding=')) return null;
  const rawId = decodeURIComponent(hash.slice('#finding='.length));
  return findings.some((f) => f.id === rawId) ? rawId : null;
}

/** Updates or clears the #finding=<id> URL hash without reloading. */
export function syncFindingHash(findingId: string | null): void {
  if (typeof window === 'undefined') return;
  const nextUrl = findingId
    ? `#finding=${encodeURIComponent(findingId)}`
    : `${window.location.pathname}${window.location.search}`;
  window.history.replaceState(null, '', nextUrl);
}
