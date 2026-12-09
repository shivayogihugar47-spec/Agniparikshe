'use client';

import * as React from 'react';
import { Skeleton } from '@agniparikshe/ui';
import { AppShell } from '@/components/app/app-shell';
import { RequireSession } from '@/components/app/require-session';
import { RepoHistoryClient } from './_components/repo-history-client';

function RepoHistoryRouteContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params);
  return <RepoHistoryClient slug={id} />;
}

function RepoHistoryFallback() {
  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <Skeleton className="h-40 w-full rounded-xl" aria-label="Loading repository history" />
      <Skeleton className="h-64 w-full rounded-xl" aria-label="Loading score chart" />
    </div>
  );
}

export default function RepoHistoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <React.Suspense fallback={<RepoHistoryFallback />}>
      <RequireSession>
        {(session) => (
          <AppShell session={session}>
            <RepoHistoryRouteContent params={params} />
          </AppShell>
        )}
      </RequireSession>
    </React.Suspense>
  );
}
