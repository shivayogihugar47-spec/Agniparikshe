'use client';

import * as React from 'react';
import { Skeleton } from '@agniparikshe/ui';
import { AppShell } from '@/components/app/app-shell';
import { RequireSession } from '@/components/app/require-session';
import { NewScanForm } from './_components/new-scan-form';

function FormSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-8 w-48" aria-label="Loading new scan form" />
      <Skeleton className="h-64 w-full rounded-xl" aria-label="Loading new scan form" />
    </div>
  );
}

export default function NewScanPage() {
  return (
    <RequireSession>
      {(session) => (
        <AppShell session={session}>
          {/* useSearchParams must be inside a Suspense boundary for production builds. */}
          <React.Suspense fallback={<FormSkeleton />}>
            <NewScanForm />
          </React.Suspense>
        </AppShell>
      )}
    </RequireSession>
  );
}
