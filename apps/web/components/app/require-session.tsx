'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Skeleton } from '@agniparikshe/ui';
import type { Session } from '@/lib/auth/session';
import { useSession } from '@/lib/auth/use-session';

interface RequireSessionProps {
  /**
   * Rendered only once a session exists. The session is passed to the function
   * so the page can hand it to AppShell without reading storage again.
   */
  readonly children: (session: Session) => React.ReactNode;
}

function RequireSessionSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
      <Skeleton className="h-8 w-64" aria-label="Loading page" />
      <Skeleton className="mt-4 h-40 w-full rounded-xl" />
    </div>
  );
}

/** Gate a page behind the sample sign-in; otherwise redirect to /login. */
export function RequireSession({ children }: RequireSessionProps) {
  const { session, ready } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  React.useEffect(() => {
    if (ready && !session) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [ready, session, router, pathname]);

  if (!ready || !session) {
    return <RequireSessionSkeleton />;
  }

  return <>{children(session)}</>;
}
