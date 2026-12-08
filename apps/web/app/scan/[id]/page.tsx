'use client';

import * as React from 'react';
import { Skeleton } from '@agniparikshe/ui';
import { AppShell } from '@/components/app/app-shell';
import { RequireSession } from '@/components/app/require-session';
import { ScanPageClient } from './_components/scan-page-client';

function ScanRouteContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params);
  return <ScanPageClient scanId={id} />;
}

function RouteFallback() {
  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <Skeleton className="h-52 w-full rounded-xl" aria-label="Loading scan page" />
      <Skeleton className="h-24 w-full rounded-xl" aria-label="Loading scan filters" />
    </div>
  );
}

export default function ScanPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <React.Suspense fallback={<RouteFallback />}>
      <RequireSession>
        {(session) => (
          <AppShell session={session}>
            <ScanRouteContent params={params} />
          </AppShell>
        )}
      </RequireSession>
    </React.Suspense>
  );
}
