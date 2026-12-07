'use client';

import * as React from 'react';
import { Skeleton } from '@agniparikshe/ui';
import { ScanPageClient } from './_components/scan-page-client';
import { ScanTopBar } from './_components/scan-top-bar';

function ScanRouteContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params);
  return <ScanPageClient scanId={id} />;
}

function RouteFallback() {
  return (
    <div className="space-y-6">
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
    <div className="min-h-screen bg-background-soft text-text font-sans">
      <ScanTopBar />
      <main className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <React.Suspense fallback={<RouteFallback />}>
          <ScanRouteContent params={params} />
        </React.Suspense>
      </main>
    </div>
  );
}
