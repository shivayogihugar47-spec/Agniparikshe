import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { getDocPagination } from '@/lib/docs-content';
import { StatusPill } from './status-pill';

interface DocsPageFrameProps {
  slug: string;
  badge?: 'Available now' | 'Planned';
  children: React.ReactNode;
}

export function DocsPageFrame({ slug, badge, children }: DocsPageFrameProps) {
  const { current, prev, next } = getDocPagination(slug);

  return (
    <article className="space-y-8 rounded-xl border border-border bg-white p-5 shadow-sm sm:p-8">
      <header className="space-y-3 border-b border-border pb-5">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-text sm:text-3xl">
            {current.title}
          </h1>
          {badge && <StatusPill label={badge} />}
        </div>
        <p className="text-sm leading-relaxed text-text-muted sm:text-base">
          {current.intro}
        </p>
      </header>

      <div className="space-y-8">{children}</div>

      <nav
        aria-label="Documentation pagination"
        className="flex flex-col gap-3 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between"
      >
        {prev ? (
          <Link
            href={prev.href}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-border bg-background-soft px-4 py-2 text-sm font-medium text-text transition-colors hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:min-h-0"
          >
            <ArrowLeft className="h-4 w-4 text-text-muted" aria-hidden="true" />
            <span>Previous: {prev.title}</span>
          </Link>
        ) : (
          <span />
        )}

        {next && (
          <Link
            href={next.href}
            className="inline-flex min-h-[44px] items-center justify-end gap-2 rounded-[8px] border border-border bg-background-soft px-4 py-2 text-sm font-medium text-text transition-colors hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:min-h-0"
          >
            <span>Next: {next.title}</span>
            <ArrowRight className="h-4 w-4 text-text-muted" aria-hidden="true" />
          </Link>
        )}
      </nav>
    </article>
  );
}
