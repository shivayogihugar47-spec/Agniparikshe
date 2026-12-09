import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPageShell } from '@/components/docs/legal-page-shell';
import { DRAFT_POLICY_NOTE, POLICY_UPDATED_DATE, TERMS_SECTIONS } from '@/components/docs/legal-content';

export const metadata: Metadata = {
  title: 'Terms of use - Agniparikshe',
  description:
    'Draft terms of use for the Agniparikshe open source security project, allowed repository scanning, and warranty disclaimers.',
};

export default function TermsPage() {
  return (
    <LegalPageShell>
      <article className="space-y-6">
        <div
          role="note"
          className="rounded-xl border border-brand/25 bg-brand-tint/60 p-4 text-sm font-medium text-text"
        >
          {DRAFT_POLICY_NOTE}
        </div>

        <header className="space-y-2 border-b border-border pb-4">
          <h1 className="text-2xl font-bold tracking-tight text-text sm:text-3xl">
            Terms of use
          </h1>
          <p className="text-xs font-medium text-text-muted">{POLICY_UPDATED_DATE}</p>
        </header>

        <div className="space-y-6">
          {TERMS_SECTIONS.map((sec) => (
            <section key={sec.heading} className="space-y-2">
              <h2 className="text-lg font-semibold text-text">{sec.heading}</h2>
              <p className="text-sm leading-relaxed text-text-muted">{sec.body}</p>
            </section>
          ))}
        </div>

        <div className="border-t border-border pt-4 text-sm text-text-muted">
          Please also review the{' '}
          <Link
            href="/docs/responsible-use"
            className="font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            Responsible use rules
          </Link>
          .
        </div>
      </article>
    </LegalPageShell>
  );
}
