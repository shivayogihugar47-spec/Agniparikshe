'use client';

import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import type { SortOption } from './dashboard-utils';

interface RepoControlsProps {
  readonly query: string;
  readonly sort: SortOption;
  readonly shownCount: number;
  readonly totalCount: number;
  readonly onQueryChange: (value: string) => void;
  readonly onSortChange: (value: SortOption) => void;
}

export function RepoControls({
  query,
  sort,
  shownCount,
  totalCount,
  onQueryChange,
  onSortChange,
}: RepoControlsProps) {
  const noun = totalCount === 1 ? 'repository' : 'repositories';

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-end">
        <div className="w-full sm:max-w-xs">
          <label htmlFor="repo-search" className="mb-1 block text-xs font-medium text-text-muted">
            Search repositories
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <Input
              id="repo-search"
              type="search"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="Owner or repository name"
              className="pl-9"
            />
          </div>
        </div>

        <div className="w-full sm:w-48">
          <label htmlFor="repo-sort" className="mb-1 block text-xs font-medium text-text-muted">
            Sort by
          </label>
          <select
            id="repo-sort"
            value={sort}
            onChange={(event) => onSortChange(event.target.value as SortOption)}
            className="h-10 w-full rounded-[8px] border border-border bg-surface px-3 text-sm text-text outline-none transition-colors focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            <option value="newest">Newest scan</option>
            <option value="lowest">Lowest score</option>
            <option value="highest">Highest score</option>
            <option value="name">Name</option>
          </select>
        </div>
      </div>

      <p role="status" aria-live="polite" className="text-xs font-medium text-text-muted">
        Showing {shownCount} of {totalCount} {noun}
      </p>
    </div>
  );
}
