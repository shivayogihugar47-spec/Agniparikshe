import type { Metadata } from 'next';
import { DocsPageFrame } from '@/components/docs/docs-page-frame';
import { NOT_COVERED_YET, SUPPORTED_FLAWS } from '@/components/docs/docs-evidence-data';

export const metadata: Metadata = {
  title: 'Supported stack - Agniparikshe Docs',
  description:
    'First-release stack scope (Node.js Express, Next.js, Supabase), the six supported CWE flaw types, and current exclusions.',
};

export default function SupportedStackPage() {
  return (
    <DocsPageFrame slug="supported-stack" badge="Planned">
      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-text">First release scope</h2>
        <p className="text-sm leading-relaxed text-text-muted">
          The first release of the Agniparikshe scanner focuses on{' '}
          <strong className="text-text">Node.js (Express)</strong> and{' '}
          <strong className="text-text">Next.js</strong> applications using{' '}
          <strong className="text-text">Supabase</strong>.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">Six core flaw types and package checks</h2>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-background-soft text-xs font-semibold uppercase tracking-wide text-text-muted">
                <th scope="col" className="px-4 py-3">CWE</th>
                <th scope="col" className="px-4 py-3">Flaw type</th>
                <th scope="col" className="px-4 py-3">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {SUPPORTED_FLAWS.map((row) => (
                <tr key={row.cwe}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-text whitespace-nowrap">
                    {row.cwe}
                  </td>
                  <td className="px-4 py-3 font-medium text-text whitespace-nowrap">{row.name}</td>
                  <td className="px-4 py-3 text-text-muted">{row.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm leading-relaxed text-text-muted">
          Agniparikshe also checks dependencies for non-existent (hallucinated) package names against the public
          package registry.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">Not covered yet</h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-text-muted">
          {NOT_COVERED_YET.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </DocsPageFrame>
  );
}
