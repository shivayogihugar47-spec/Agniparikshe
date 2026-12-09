'use client';

import Link from 'next/link';
import { AlertCircle, Flame } from 'lucide-react';

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background-soft px-4 py-12 text-center font-sans text-text">
      <div className="w-full max-w-md space-y-6 rounded-xl border border-border bg-white p-8 shadow-sm">
        <div className="inline-flex items-center justify-center gap-2.5">
          <Flame className="h-7 w-7 text-flame fill-flame/15" aria-hidden="true" />
          <span className="text-xl font-bold tracking-tight text-text">Agniparikshe</span>
        </div>

        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-critical-tint text-critical">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight text-text">Something went wrong</h1>
          <p className="text-sm leading-relaxed text-text-muted">
            We ran into an unexpected problem loading this page. Please try again.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-[40px] items-center justify-center rounded-[8px] bg-brand px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center justify-center rounded-[8px] border border-border bg-white px-4 py-2 text-sm font-medium text-text shadow-xs transition-colors hover:bg-background-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}
