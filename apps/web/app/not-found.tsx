import Link from 'next/link';
import { Flame } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background-soft px-4 py-12 text-center font-sans text-text">
      <div className="w-full max-w-md space-y-6 rounded-xl border border-border bg-white p-8 shadow-sm">
        <div className="inline-flex items-center justify-center gap-2.5">
          <Flame className="h-7 w-7 text-flame fill-flame/15" aria-hidden="true" />
          <span className="text-xl font-bold tracking-tight text-text">Agniparikshe</span>
        </div>

        <div className="space-y-2">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-brand">404</p>
          <h1 className="text-2xl font-bold tracking-tight text-text">Page not found</h1>
          <p className="text-sm leading-relaxed text-text-muted">
            We could not find the page you asked for. It may have been moved or deleted.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            href="/dashboard"
            className="inline-flex min-h-[40px] items-center justify-center rounded-[8px] bg-brand px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            Go to dashboard
          </Link>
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
