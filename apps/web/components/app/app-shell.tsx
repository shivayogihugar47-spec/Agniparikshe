import * as React from 'react';
import { Footer } from '@/components/landing/footer';
import type { Session } from '@/lib/auth/session';
import { AppHeader } from './app-header';

interface AppShellProps {
  readonly session: Session;
  readonly children: React.ReactNode;
}

/** Standard signed-in page frame: app header, centered content, landing footer. */
export function AppShell({ session, children }: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background-soft text-text">
      <AppHeader session={session} />
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        {children}
      </main>
      <Footer />
    </div>
  );
}
