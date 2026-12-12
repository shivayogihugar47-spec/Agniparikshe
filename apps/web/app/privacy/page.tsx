import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPageShell } from '@/components/docs/legal-page-shell';
import { DRAFT_POLICY_NOTE, POLICY_UPDATED_DATE, PRIVACY_SECTIONS } from '@/components/docs/legal-content';
import { StatusPill } from '@/components/docs/status-pill';

export const metadata: Metadata = {
  title: 'Privacy policy - Agniparikshe',
  description:
    'Draft privacy policy explaining browser-only sample session behavior today and planned repository handling.',
};

export default function PrivacyPage() {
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
            Privacy policy
          </h1>
          <p className="text-xs font-medium text-text-muted">{POLICY_UPDATED_DATE}</p>
        </header>

        <div className="space-y-6">
          {PRIVACY_SECTIONS.map((sec) => (
            <section key={sec.heading} className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-text">{sec.heading}</h2>
                {sec.heading.includes('Planned') && <StatusPill label="Planned" />}
              </div>
              <p className="text-sm leading-relaxed text-text-muted">{sec.body}</p>
            </section>
          ))}
        </div>

        <div className="border-t border-border pt-4 text-sm text-text-muted">
          Report privacy questions on{' '}
          <Link
            href="https://github.com/shivayogihugar47-spec/Agniparikshe/issues"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            GitHub Issues
          </Link>
          .
        </div>
      </article>
    </LegalPageShell>
  );
}
