'use client';

import { EmptyState, FindingCard } from '@agniparikshe/ui';
import type { Finding, FindingStatus, Severity } from '@agniparikshe/ui';

interface FindingListProps {
  findings: Finding[];
  totalCount: number;
  selectedFindingId: string | null;
  onSelectFinding: (finding: Finding) => void;
  onClearFilters?: () => void;
}

const SEVERITY_ORDER: Record<Severity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

function getStatusRank(status: FindingStatus): number {
  if (status === 'confirmed') return 0;
  if (status === 'unconfirmed') return 1;
  return 2;
}

export function FindingList({
  findings,
  totalCount,
  selectedFindingId,
  onSelectFinding,
  onClearFilters,
}: FindingListProps) {
  if (totalCount === 0) {
    return (
      <EmptyState
        title="No problems found"
        description="Your score is 100"
      />
    );
  }

  if (findings.length === 0) {
    return (
      <EmptyState
        title="No findings match your filters"
        description="Try clearing your search or selecting different filter options."
        action={
          onClearFilters ? (
            <button
              type="button"
              onClick={onClearFilters}
              className="rounded-[8px] border border-border bg-white px-3.5 py-2 text-xs font-medium text-text shadow-xs transition-colors hover:bg-background-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
            >
              Clear filters
            </button>
          ) : undefined
        }
      />
    );
  }

  const sorted = [...findings].sort((a, b) => {
    const sevDiff = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (sevDiff !== 0) return sevDiff;
    return getStatusRank(a.status) - getStatusRank(b.status);
  });

  return (
    <div className="space-y-3">
      <div className="space-y-3">
        {sorted.map((finding) => (
          <FindingCard
            key={finding.id}
            finding={finding}
            selected={finding.id === selectedFindingId}
            onSelect={(item) => {
              // TODO next prompt: open finding detail drawer
              onSelectFinding(item);
            }}
          />
        ))}
      </div>
      <p className="pt-1 text-xs text-text-muted">
        Confirmed means we proved it by attacking a safe copy of your app.
      </p>
    </div>
  );
}
