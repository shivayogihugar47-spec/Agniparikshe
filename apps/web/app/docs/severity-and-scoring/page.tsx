import type { Metadata } from 'next';
import { DocsPageFrame } from '@/components/docs/docs-page-frame';
import { SEVERITY_EXAMPLES } from '@/components/docs/docs-evidence-data';

export const metadata: Metadata = {
  title: 'Severity and scoring - Agniparikshe Docs',
  description:
    'How Impact, Exploitability, confirmation status, and penalty weights produce severity levels and the 0 to 100 security score.',
};

export default function SeverityAndScoringPage() {
  return (
    <DocsPageFrame slug="severity-and-scoring">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">How severity is calculated</h2>
        <p className="text-sm leading-relaxed text-text-muted">
          Each finding is rated by adding an <strong className="text-text">Impact</strong> score (1 to 4) and an{' '}
          <strong className="text-text">Exploitability</strong> score (1 to 3). A total of 7 is{' '}
          <strong className="text-text">Critical</strong>, 5 to 6 is <strong className="text-text">High</strong>, 4 is{' '}
          <strong className="text-text">Medium</strong>, and 3 or less is <strong className="text-text">Low</strong>.
          An <strong className="text-text">Unconfirmed</strong> finding is lowered by one severity level.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-background-soft p-4 text-xs text-text-muted space-y-1.5">
            <div className="text-sm font-semibold text-text">Impact (1 to 4)</div>
            <p><strong className="text-text">4:</strong> Full database access, secrets, or code execution</p>
            <p><strong className="text-text">3:</strong> Other users&apos; private data or changing their records</p>
            <p><strong className="text-text">2:</strong> Limited data exposure or limited changes</p>
            <p><strong className="text-text">1:</strong> Minor information leak</p>
          </div>
          <div className="rounded-xl border border-border bg-background-soft p-4 text-xs text-text-muted space-y-1.5">
            <div className="text-sm font-semibold text-text">Exploitability (1 to 3)</div>
            <p><strong className="text-text">3:</strong> Anyone on the internet with no login required</p>
            <p><strong className="text-text">2:</strong> Needs an ordinary signed-in account</p>
            <p><strong className="text-text">1:</strong> Needs special conditions or non-default setup</p>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">Six examples</h2>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-background-soft text-xs font-semibold uppercase tracking-wide text-text-muted">
                <th scope="col" className="px-4 py-3">Example flaw</th>
                <th scope="col" className="px-4 py-3">Impact + Exploitability</th>
                <th scope="col" className="px-4 py-3">Severity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {SEVERITY_EXAMPLES.map((row) => (
                <tr key={row.flaw}>
                  <td className="px-4 py-3 text-text">{row.flaw}</td>
                  <td className="px-4 py-3 font-mono text-xs text-text-muted">{row.formula}</td>
                  <td className="px-4 py-3 font-semibold text-text">{row.severity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">The 0 to 100 security score</h2>
        <p className="text-sm leading-relaxed text-text-muted">
          Start at <strong className="text-text">100</strong> and subtract <strong className="text-text">25</strong> per
          Critical, <strong className="text-text">15</strong> per High, <strong className="text-text">7</strong> per
          Medium, and <strong className="text-text">2</strong> per Low finding, each multiplied by{' '}
          <strong className="text-text">1.0</strong> if Confirmed or <strong className="text-text">0.4</strong> if
          Unconfirmed, with a minimum score of <strong className="text-text">0</strong>. Scores under 50 appear in red,
          50 to 79 in amber, and 80 or above in green.
        </p>
        <p className="rounded-xl border border-border bg-background-soft p-3.5 text-xs text-text-muted">
          This is a simplified scoring model inspired by CVSS and is not a full CVSS calculation.
        </p>
      </section>
    </DocsPageFrame>
  );
}
