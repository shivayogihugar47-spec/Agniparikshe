import type { Metadata } from 'next';
import { LegalPageShell } from '@/components/docs/legal-page-shell';
import { cn } from '@/lib/utils';
import {
  ROADMAP_INTRO,
  ROADMAP_SECTIONS,
  ROADMAP_UPDATED,
  type RoadmapStatus,
} from '@/lib/roadmap-content';

export const metadata: Metadata = {
  title: 'Roadmap - Agniparikshe',
  description:
    'What is built today in Agniparikshe, what is in progress, and what is planned next.',
};

function statusPillTone(status: RoadmapStatus): string {
  if (status === 'Built') {
    return 'border-success/30 bg-success-tint text-success';
  }
  if (status === 'In progress') {
    return 'border-low/30 bg-low-tint text-low';
  }
  return 'border-brand/25 bg-brand-tint text-brand';
}

export default function RoadmapPage() {
  return (
    <LegalPageShell>
      <article className="space-y-8">
        <header className="space-y-2 border-b border-border pb-4">
          <h1 className="text-2xl font-bold tracking-tight text-text sm:text-3xl">Roadmap</h1>
          <p className="text-sm leading-relaxed text-text-muted">{ROADMAP_INTRO}</p>
          <p className="text-xs font-medium text-text-muted">{ROADMAP_UPDATED}</p>
        </header>

        <div className="space-y-8">
          {ROADMAP_SECTIONS.map((section) => (
            <section key={section.id} aria-labelledby={`roadmap-${section.id}`} className="space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2
                  id={`roadmap-${section.id}`}
                  className="text-lg font-semibold tracking-tight text-text"
                >
                  {section.heading}
                </h2>
                <span
                  className={cn(
                    'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
                    statusPillTone(section.status)
                  )}
                >
                  {section.status}
                </span>
              </div>

              <ul className="space-y-3">
                {section.items.map((item) => (
                  <li
                    key={item.title}
                    className="rounded-xl border border-border bg-background-soft p-4"
                  >
                    <p className="text-sm font-semibold text-text">{item.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-text-muted">
                      {item.description}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </article>
    </LegalPageShell>
  );
}
