import type { Metadata } from 'next';
import { DocsPageFrame } from '@/components/docs/docs-page-frame';
import { StatusPill } from '@/components/docs/status-pill';
import { GETTING_STARTED_STEPS } from '@/lib/docs-content';

export const metadata: Metadata = {
  title: 'Getting started - Agniparikshe Docs',
  description:
    'Walk through the five-step Agniparikshe scan workflow and see which parts are available now or planned.',
};

export default function GettingStartedPage() {
  return (
    <DocsPageFrame slug="getting-started">
      <div
        role="note"
        className="rounded-xl border border-brand/25 bg-brand-tint/60 p-4 text-sm font-medium text-text"
      >
        Until the scanner is connected, the screens show sample results.
      </div>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-text">How a scan works in five steps</h2>
        <ol className="space-y-3">
          {GETTING_STARTED_STEPS.map((item) => (
            <li
              key={item.step}
              className="rounded-xl border border-border bg-background-soft p-4"
            >
              <div className="flex items-start gap-3">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
                  {item.step}
                </span>
                <div className="min-w-0 flex-1 space-y-2">
                  <h3 className="text-sm font-semibold text-text">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-text-muted">{item.detail}</p>
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-text-muted">
                    {item.screenStatus && item.screenNote && (
                      <span className="inline-flex items-center gap-1.5">
                        <StatusPill label={item.screenStatus} />
                        <span>{item.screenNote}</span>
                      </span>
                    )}
                    {item.backendStatus && item.backendNote && (
                      <span className="inline-flex items-center gap-1.5">
                        <StatusPill label={item.backendStatus} />
                        <span>{item.backendNote}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </DocsPageFrame>
  );
}
