'use client';

import { AppShell } from '@/components/app/app-shell';
import { RequireSession } from '@/components/app/require-session';
import { DashboardContent } from './_components/dashboard-content';

export default function DashboardPage() {
  return (
    <RequireSession>
      {(session) => (
        <AppShell session={session}>
          <DashboardContent />
        </AppShell>
      )}
    </RequireSession>
  );
}
