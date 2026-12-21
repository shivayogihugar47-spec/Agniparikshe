import Link from 'next/link';
import { Info } from 'lucide-react';

export function CandidateBanner() {
  return (
    <div
      role="note"
      className="flex flex-col gap-2 rounded-xl border border-brand/25 bg-brand-tint/60 p-4 text-sm text-text sm:flex-row sm:items-start sm:gap-3"
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
      <p className="leading-relaxed">
        These findings are candidates. The scanner found them by reading your code. A finding
        becomes Confirmed only after a sandbox attack proves it, and that step is still being
        built.{' '}
        <Link
          href="/docs/how-findings-are-proven"
          className="rounded-[4px] font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          How findings are proven
        </Link>
      </p>
    </div>
  );
}
