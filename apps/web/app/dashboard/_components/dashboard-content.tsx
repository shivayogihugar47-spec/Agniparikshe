'use client';

import * as React from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { EmptyState, ErrorState, Skeleton } from '@agniparikshe/ui';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { listScans } from '@/lib/api/client';
import { summarizeScans, type RepoSummary } from '@/lib/dashboard/repo-summary';
import { RepoCard } from './repo-card';

type LoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'ready'; readonly repos: RepoSummary[] };

export function DashboardContent() {
  const [state, setState] = React.useState<LoadState>({ status: 'loading' });

  const load = React.useCallback(() => {
    let active = true;
    setState({ status: 'loading' });

    listScans()
      .then((scans) => {
        if (active) {
          setState({ status: 'ready', repos: summarizeScans(scans) });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            status: 'error',
            message:
              error instanceof Error ? error.message : 'Could not load your repositories.',
          });
        }
      });

    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    // Defer the initial load to a microtask so the effect body does not update
    // state synchronously (which the react-hooks lint rule disallows).
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        load();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [load]);

  return (
    <div aria-busy={state.status === 'loading'} aria-live="polite">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text">Your repositories</h1>
          <p className="mt-1 text-sm text-text-muted">
            Latest security score for each project you have scanned.
          </p>
        </div>
        <Link
          href="/scan/new"
          className={cn(
            buttonVariants({ variant: 'default', size: 'default' }),
            'gap-2 whitespace-nowrap'
          )}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New scan
        </Link>
      </div>

      <div className="mt-8">
        {state.status === 'loading' && <DashboardSkeleton />}

        {state.status === 'error' && (
          <ErrorState message={state.message} onRetry={() => load()} />
        )}

        {state.status === 'ready' && state.repos.length === 0 && (
          <EmptyState
            title="No scans yet"
            description="Scan your first repo to see its security score here"
            action={
              <Link href="/scan/new" className={cn(buttonVariants({ variant: 'default' }))}>
                New scan
              </Link>
            }
          />
        )}

        {state.status === 'ready' && state.repos.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {state.repos.map((repo) => (
              <RepoCard key={repo.repoUrl} repo={repo} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 3 }).map((_, index) => (
        <Skeleton
          key={index}
          className="h-44 w-full rounded-xl"
          aria-label="Loading repositories"
        />
      ))}
    </div>
  );
}
