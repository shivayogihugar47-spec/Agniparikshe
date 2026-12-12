import * as React from 'react';
import { Footer } from '@/components/landing/footer';
import { Header } from '@/components/landing/header';

export function LegalPageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background-soft text-text">
      <a
        href="#legal-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[8px] focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:outline-none"
      >
        Skip to main content
      </a>
      <Header />
      <main
        id="legal-main"
        className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 sm:px-6 sm:py-10 lg:px-8"
      >
        <div className="mx-auto max-w-3xl rounded-xl border border-border bg-white p-6 shadow-sm sm:p-8">
          {children}
        </div>
      </main>
      <Footer />
    </div>
  );
}
