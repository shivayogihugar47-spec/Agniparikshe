import type { Metadata } from 'next';
import { DocsPageFrame } from '@/components/docs/docs-page-frame';
import { EVIDENCE_LEVELS, FINDING_STATUSES } from '@/components/docs/docs-evidence-data';

export const metadata: Metadata = {
  title: 'How findings are proven - Agniparikshe Docs',
  description:
    'Learn the three evidence levels, finding statuses, and deterministic sandbox proof checking in Agniparikshe.',
};

export default function HowFindingsAreProvenPage() {
  return (
    <DocsPageFrame slug="how-findings-are-proven" badge="Planned">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">Three levels of evidence</h2>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-background-soft text-xs font-semibold uppercase tracking-wide text-text-muted">
                <th scope="col" className="px-4 py-3">Level</th>
                <th scope="col" className="px-4 py-3">What happens</th>
                <th scope="col" className="px-4 py-3">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {EVIDENCE_LEVELS.map((row) => (
                <tr key={row.level}>
                  <td className="px-4 py-3 font-semibold text-text whitespace-nowrap">{row.level}</td>
                  <td className="px-4 py-3 text-text-muted">{row.how}</td>
                  <td className="px-4 py-3 font-mono text-xs text-text whitespace-nowrap">{row.outcomes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">The four finding statuses</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {FINDING_STATUSES.map((item) => (
            <div key={item.status} className="rounded-xl border border-border bg-background-soft p-4">
              <div className="text-sm font-semibold text-text">{item.status}</div>
              <p className="mt-1 text-xs leading-relaxed text-text-muted">{item.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-text">Why AI does not grade its own work</h2>
        <p className="text-sm leading-relaxed text-text-muted">
          The AI is only used to plan candidate attacks and explain results in plain English. A plain-code checker
          inspects the actual HTTP status codes and response payloads in the sandbox to decide whether an attack
          succeeded or was blocked.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">Worked example: reading another user&apos;s order</h2>
        <div className="space-y-2 rounded-xl border border-border bg-background-soft p-4 text-sm text-text-muted">
          <p>
            Suppose an order route fetches <code className="font-mono text-xs text-text">/api/orders/:id</code> without
            checking that the order belongs to the signed-in user.
          </p>
          <p>
            Inside the sandbox, the runner logs in as fake User A, requests User B&apos;s order (<code className="font-mono text-xs text-text">GET /api/orders/1042</code>),
            and the plain-code checker verifies that the response returned HTTP 200 with User B&apos;s record, marking the finding <strong className="text-text">Confirmed</strong>.
          </p>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-text">If the app cannot start in the sandbox</h2>
        <p className="text-sm leading-relaxed text-text-muted">
          If your repository cannot boot inside the sandbox container (for example due to missing build scripts or
          external dependencies), static detection findings are still reported but remain <strong className="text-text">Unconfirmed</strong>.
        </p>
      </section>
    </DocsPageFrame>
  );
}
