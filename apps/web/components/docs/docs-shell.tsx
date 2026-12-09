import * as React from 'react';
import { Footer } from '@/components/landing/footer';
import { Header } from '@/components/landing/header';
import { DocsSidebar } from './docs-sidebar';

/** Public documentation shell using the landing header and footer without requiring sign-in. */
export function DocsShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background-soft text-text">
      <a
        href="#docs-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[8px] focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:outline-none"
      >
        Skip to main content
      </a>
      <Header />
      <div className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row lg:gap-8 lg:px-8 lg:py-10">
        <DocsSidebar />
        <main id="docs-main" className="min-w-0 flex-1">
          {children}
        </main>
      </div>
      <Footer />
    </div>
  );
}
