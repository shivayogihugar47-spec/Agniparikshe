import type { Metadata } from 'next';
import { DocsPageFrame } from '@/components/docs/docs-page-frame';
import { RESPONSIBLE_USE_RULES } from '@/components/docs/docs-evidence-data';

export const metadata: Metadata = {
  title: 'Responsible use - Agniparikshe Docs',
  description:
    'Rules for scanning only repositories you own or have permission to test inside isolated sandboxes.',
};

export default function ResponsibleUsePage() {
  return (
    <DocsPageFrame slug="responsible-use">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">Sandbox and authorization rules</h2>
        <ul className="space-y-2.5">
          {RESPONSIBLE_USE_RULES.map((rule) => (
            <li
              key={rule}
              className="rounded-xl border border-border bg-background-soft p-4 text-sm leading-relaxed text-text"
            >
              {rule}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-text">Never target systems you do not own</h2>
        <p className="text-sm leading-relaxed text-text-muted">
          Do not use Agniparikshe to test, scan, or attack any live deployment, third-party service, or repository
          for which you lack explicit authorization.
        </p>
      </section>
    </DocsPageFrame>
  );
}
