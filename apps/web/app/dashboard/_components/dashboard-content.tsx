'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { EmptyState, ErrorState, Skeleton, type Scan } from '@agniparikshe/ui';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { listScans } from '@/lib/api/client';
import { summarizeScans } from '@/lib/dashboard/repo-summary';
import { CandidateBanner } from './candidate-banner';
import {
  filterAndSortRepos,
  hasCandidateFinding,
  isScanRunning,
  isUnauthorizedError,
  type SortOption,
} from './dashboard-utils';
import { RecentScansTable } from './recent-scans-table';
import { RepoCard } from './repo-card';
import { RepoControls } from './repo-controls';

type LoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'ready'; readonly scans: Scan[] };

export function DashboardContent() {
  const router = useRouter();
  const [state, setState] = React.useState<LoadState>({ status: 'loading' });
  const [query, setQuery] = React.useState('');
  const [sort, setSort] = React.useState<SortOption>('newest');

  const fetchScans = React.useCallback(async (silent: boolean) => {
    if (!silent) setState({ status: 'loading' });
    try {
      setState({ status: 'ready', scans: await listScans() });
    } catch (error: unknown) {
      if (isUnauthorizedError(error)) {
        router.replace('/login?next=/dashboard');
        return;
      }
      if (!silent) {
        const message = error instanceof Error ? error.message : 'Could not load your repositories.';
        setState({ status: 'error', message });
      }
    }
  }, [router]);

  React.useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void fetchScans(false);
    });
    return () => { cancelled = true; };
  }, [fetchScans]);

  const hasRunning =
    state.status === 'ready' && state.scans.some((scan) => isScanRunning(scan.status));

  React.useEffect(() => {
    if (!hasRunning) return;
    const timer = window.setInterval(() => { void fetchScans(true); }, 3000);
    return () => { window.clearInterval(timer); };
  }, [hasRunning, fetchScans]);

  const repos = state.status === 'ready' ? summarizeScans(state.scans) : [];
  const filteredRepos = filterAndSortRepos(repos, query, sort);
  const showCandidateBanner = state.status === 'ready' && hasCandidateFinding(state.scans);

  return (
    <div aria-busy={state.status === 'loading'}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text">Your repositories</h1>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-text-muted">
            <p>Latest security score for each project you have scanned.</p>
            {hasRunning && (
              <span role="status" aria-live="polite" className="text-xs font-medium text-brand">
                Updating...
              </span>
            )}
          </div>
        </div>
        <Link
          href="/scan/new"
          className={cn(buttonVariants({ variant: 'default' }), 'gap-2 whitespace-nowrap')}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New scan
        </Link>
      </div>

      <div className="mt-6 space-y-6">
        {state.status === 'loading' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} className="h-44 w-full rounded-xl" aria-label="Loading repositories" />
            ))}
          </div>
        )}
        {state.status === 'error' && (
          <ErrorState message={state.message} onRetry={() => void fetchScans(false)} />
        )}
        {state.status === 'ready' && repos.length === 0 && (
          <EmptyState
            title="No scans yet"
            description="Scan your first repository to see its security score here."
            action={
              <Link href="/scan/new" className={cn(buttonVariants({ variant: 'default' }))}>
                Scan your first repository
              </Link>
            }
          />
        )}
        {state.status === 'ready' && repos.length > 0 && (
          <>
            {showCandidateBanner && <CandidateBanner />}
            <RepoControls
              query={query}
              sort={sort}
              shownCount={filteredRepos.length}
              totalCount={repos.length}
              onQueryChange={setQuery}
              onSortChange={setSort}
            />
            {filteredRepos.length === 0 ? (
              <div className="rounded-xl border border-border bg-surface p-8 text-center">
                <p className="text-sm text-text-muted">No repositories match your search.</p>
                <Button variant="secondary" size="sm" className="mt-3" onClick={() => setQuery('')}>
                  Clear search
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredRepos.map((repo) => (
                  <RepoCard key={repo.repoUrl} repo={repo} />
                ))}
              </div>
            )}
            <RecentScansTable scans={state.scans} />
          </>
        )}
      </div>
    </div>
  );
}
