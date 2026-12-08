'use client';

import type { FindingStatus, Severity } from '@agniparikshe/ui';
import { Search, X } from 'lucide-react';

export type SeverityFilter = 'all' | Severity;
export type StatusFilter =
  | 'all'
  | Extract<FindingStatus, 'confirmed' | 'unconfirmed' | 'fix_verified' | 'fix_failed' | 'ignored'>;

interface FindingFiltersProps {
  query: string;
  severity: SeverityFilter;
  status: StatusFilter;
  shownCount: number;
  totalCount: number;
  onQueryChange: (value: string) => void;
  onSeverityChange: (value: SeverityFilter) => void;
  onStatusChange: (value: StatusFilter) => void;
  onClear: () => void;
}

const SEVERITY_OPTIONS: readonly { value: SeverityFilter; label: string }[] = [
  { value: 'all', label: 'All severities' },
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

const STATUS_OPTIONS: readonly { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'unconfirmed', label: 'Unconfirmed' },
  { value: 'fix_verified', label: 'Fix Verified' },
  { value: 'fix_failed', label: 'Fix Failed' },
  { value: 'ignored', label: 'Ignored' },
];

export function FindingFilters({
  query,
  severity,
  status,
  shownCount,
  totalCount,
  onQueryChange,
  onSeverityChange,
  onStatusChange,
  onClear,
}: FindingFiltersProps) {
  const hasFilters = query !== '' || severity !== 'all' || status !== 'all';

  return (
    <div className="space-y-3 rounded-xl border border-border bg-white p-4 shadow-sm">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="relative md:col-span-6">
          <label htmlFor="finding-search" className="sr-only">
            Search findings by title or file path
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <input
            id="finding-search"
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search by title or file path..."
            className="h-10 w-full rounded-[8px] border border-border bg-white pr-3 pl-9 text-sm text-text placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          />
        </div>

        <div className="md:col-span-3">
          <label htmlFor="severity-filter" className="sr-only">
            Filter by severity
          </label>
          <select
            id="severity-filter"
            value={severity}
            onChange={(e) => onSeverityChange(e.target.value as SeverityFilter)}
            className="h-10 w-full rounded-[8px] border border-border bg-white px-3 text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {SEVERITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <label htmlFor="status-filter" className="sr-only">
            Filter by status
          </label>
          <select
            id="status-filter"
            value={status}
            onChange={(e) => onStatusChange(e.target.value as StatusFilter)}
            className="h-10 w-full rounded-[8px] border border-border bg-white px-3 text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
        <span aria-live="polite" className="font-medium">
          Showing {shownCount} of {totalCount} {totalCount === 1 ? 'finding' : 'findings'}
        </span>
        <button
          type="button"
          onClick={onClear}
          disabled={!hasFilters}
          className="inline-flex min-h-[40px] items-center gap-1 rounded-[8px] border border-border bg-white px-2.5 py-1 text-xs font-medium text-text transition-colors hover:bg-background-soft disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:min-h-0"
        >
          <X className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
          <span>Clear filters</span>
        </button>
      </div>
    </div>
  );
}
