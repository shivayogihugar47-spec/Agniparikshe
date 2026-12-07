import Link from 'next/link';
import { Flame, Plus } from 'lucide-react';

/** Local top navigation bar for the scan page. */
export function ScanTopBar() {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur-xs">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 rounded-[8px] py-1 text-text transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <Flame className="h-6 w-6 text-flame fill-flame/15" aria-hidden="true" />
          <span className="text-lg font-bold tracking-tight text-text">Agniparikshe</span>
        </Link>

        <Link
          href="/scan/new"
          className="inline-flex items-center gap-1.5 rounded-[8px] border border-border bg-white px-3.5 py-2 text-xs font-medium text-text shadow-xs transition-colors hover:bg-background-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 sm:text-sm"
        >
          <Plus className="h-4 w-4 text-brand" aria-hidden="true" />
          <span>Scan another repo</span>
        </Link>
      </div>
    </header>
  );
}
