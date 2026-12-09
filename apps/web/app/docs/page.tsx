import type { Metadata } from 'next';
import Link from 'next/link';
import { DocsPageFrame } from '@/components/docs/docs-page-frame';
import { StatusPill } from '@/components/docs/status-pill';
import { DOCS_NAV, OVERVIEW_AVAILABILITY, OVERVIEW_LOOP } from '@/lib/docs-content';

export const metadata: Metadata = {
  title: 'Overview - Agniparikshe Docs',
  description:
    'What Agniparikshe is, how the six-step security loop works, and which features are available now or planned.',
};

export default function DocsOverviewPage() {
  return (
    <DocsPageFrame slug="overview">
      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-text">What Agniparikshe is</h2>
        <p className="text-sm leading-relaxed text-text-muted">
          Agniparikshe is an open source security tool designed for applications built with AI coding assistants.
          Instead of leaving you with unverified static warnings, it is built to test potential flaws safely inside
          an isolated copy of your app, prepare targeted fixes, and re-test those fixes.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">The six-step loop</h2>
        <ol className="space-y-2.5">
          {OVERVIEW_LOOP.map((step, index) => (
            <li
              key={step.name}
              className="flex items-start gap-3 rounded-xl border border-border bg-background-soft p-3.5"
            >
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-tint text-xs font-bold text-brand">
                {index + 1}
              </span>
              <div className="text-sm">
                <span className="font-semibold text-text">{step.name}:</span>{' '}
                <span className="text-text-muted">{step.detail}</span>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">Available now and planned</h2>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-background-soft text-xs font-semibold uppercase tracking-wide text-text-muted">
                <th scope="col" className="px-4 py-3">Part of Agniparikshe</th>
                <th scope="col" className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {OVERVIEW_AVAILABILITY.map((row) => (
                <tr key={row.item}>
                  <td className="px-4 py-3 text-text">{row.item}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <StatusPill label={row.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">Explore the documentation</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {DOCS_NAV.filter((item) => item.slug !== 'overview').map((item) => (
            <Link
              key={item.slug}
              href={item.href}
              className="rounded-xl border border-border bg-background-soft p-4 transition-colors hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <div className="text-sm font-semibold text-text">{item.title}</div>
              <p className="mt-1 text-xs leading-relaxed text-text-muted">{item.intro}</p>
            </Link>
          ))}
        </div>
      </section>
    </DocsPageFrame>
  );
}
