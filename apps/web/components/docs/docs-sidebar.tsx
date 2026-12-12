'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { DOCS_NAV } from '@/lib/docs-content';

export function DocsSidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileListId = useId();

  const renderLinks = (onNavigate?: () => void) => (
    <ul className="space-y-1">
      {DOCS_NAV.map((item) => {
        const isCurrent = pathname === item.href;
        return (
          <li key={item.slug}>
            <Link
              href={item.href}
              aria-current={isCurrent ? 'page' : undefined}
              onClick={onNavigate}
              className={`flex min-h-[40px] items-center rounded-[8px] px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand lg:min-h-0 ${
                isCurrent
                  ? 'bg-brand-tint text-brand font-semibold'
                  : 'text-text-muted hover:bg-background-soft hover:text-text'
              }`}
            >
              {item.title}
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <aside className="lg:w-64 lg:shrink-0">
      <div className="lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen((open) => !open)}
          aria-expanded={mobileOpen}
          aria-controls={mobileListId}
          className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-border bg-white px-4 py-2.5 text-sm font-semibold text-text shadow-xs transition-colors hover:bg-background-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <span>On this page</span>
          {mobileOpen ? (
            <ChevronUp className="h-4 w-4 text-text-muted" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-text-muted" aria-hidden="true" />
          )}
        </button>

        {mobileOpen && (
          <nav
            id={mobileListId}
            aria-label="Documentation"
            className="mt-2 rounded-xl border border-border bg-white p-2 shadow-sm"
          >
            {renderLinks(() => setMobileOpen(false))}
          </nav>
        )}
      </div>

      <nav
        aria-label="Documentation"
        className="sticky top-24 hidden rounded-xl border border-border bg-white p-3 shadow-xs lg:block"
      >
        <div className="px-3 pb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
          Documentation
        </div>
        {renderLinks()}
      </nav>
    </aside>
  );
}
