import Link from 'next/link';
import { SeverityBadge } from '@agniparikshe/ui';
import type { Scan, ScanStatus, Severity } from '@agniparikshe/ui';

interface RepoScanTableProps {
  scans: Scan[];
}

const SEVERITIES: readonly Severity[] = ['critical', 'high', 'medium', 'low'];

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

function statusLabel(status: ScanStatus): string {
  if (status === 'completed') return 'Completed';
  if (status === 'failed') return 'Failed';
  return 'In progress';
}

function statusClass(status: ScanStatus): string {
  if (status === 'completed') return 'border-success/30 bg-success-tint text-success';
  if (status === 'failed') return 'border-critical/30 bg-critical-tint text-critical';
  return 'border-brand/30 bg-brand-tint text-brand';
}

export function RepoScanTable({ scans }: RepoScanTableProps) {
  return (
    <div className="rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
      <h2 className="mb-4 text-base font-semibold text-text">Scan history</h2>

      {/* Mobile stacked cards below 640px */}
      <div className="space-y-3 sm:hidden">
        {scans.map((scan) => (
          <Link
            key={scan.id}
            href={`/scan/${scan.id}`}
            className="block rounded-xl border border-border bg-background-soft p-4 transition-colors hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-text">
                {dateFormatter.format(new Date(scan.startedAt))}
              </span>
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusClass(scan.status)}`}>
                {statusLabel(scan.status)}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-text-muted">
              <span className="font-mono">{scan.commitSha.slice(0, 7)}</span>
              <span className="font-semibold text-text">Score: {scan.score}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {SEVERITIES.map((sev) => (
                <span key={sev} className="inline-flex items-center gap-1">
                  <SeverityBadge severity={sev} />
                  <span className="font-mono text-xs font-semibold text-text">{scan.counts[sev]}</span>
                </span>
              ))}
            </div>
          </Link>
        ))}
      </div>

      {/* Desktop/tablet table from 640px upward */}
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">Past security scans for this repository</caption>
          <thead>
            <tr className="border-b border-border text-xs font-semibold uppercase tracking-wide text-text-muted">
              <th scope="col" className="py-2.5 pr-4">Date</th>
              <th scope="col" className="py-2.5 pr-4">Commit</th>
              <th scope="col" className="py-2.5 pr-4">Status</th>
              <th scope="col" className="py-2.5 pr-4">Score</th>
              <th scope="col" className="py-2.5 pr-4">Findings</th>
              <th scope="col" className="py-2.5 text-right">Report</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {scans.map((scan) => (
              <tr key={scan.id} className="hover:bg-background-soft">
                <td className="whitespace-nowrap py-3 pr-4 text-xs font-medium text-text">
                  {dateFormatter.format(new Date(scan.startedAt))}
                </td>
                <td className="whitespace-nowrap py-3 pr-4 font-mono text-xs text-text-muted">
                  {scan.commitSha.slice(0, 7)}
                </td>
                <td className="whitespace-nowrap py-3 pr-4">
                  <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusClass(scan.status)}`}>
                    {statusLabel(scan.status)}
                  </span>
                </td>
                <td className="whitespace-nowrap py-3 pr-4 font-mono text-xs font-bold tabular-nums text-text">
                  {scan.score}
                </td>
                <td className="py-3 pr-4">
                  <div className="flex flex-wrap gap-1.5">
                    {SEVERITIES.map((sev) => (
                      <span key={sev} className="inline-flex items-center gap-1">
                        <SeverityBadge severity={sev} />
                        <span className="font-mono text-xs font-semibold text-text">{scan.counts[sev]}</span>
                      </span>
                    ))}
                  </div>
                </td>
                <td className="whitespace-nowrap py-3 text-right">
                  <Link
                    href={`/scan/${scan.id}`}
                    className="inline-flex rounded-[8px] border border-border bg-white px-3 py-1.5 text-xs font-medium text-text hover:bg-background-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    Open
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
