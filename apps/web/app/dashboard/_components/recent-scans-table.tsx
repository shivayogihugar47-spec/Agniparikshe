import Link from 'next/link';
import type { Scan, ScanStatus, Severity } from '@agniparikshe/ui';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { parseRepo } from '@/lib/dashboard/repo-summary';
import { formatDateTime, isScanRunning, scanStatusLabel, scanStatusTone } from './dashboard-utils';

const SEVERITIES: readonly { key: Severity; short: string }[] = [
  { key: 'critical', short: 'C' },
  { key: 'high', short: 'H' },
  { key: 'medium', short: 'M' },
  { key: 'low', short: 'L' },
];

const LINK_CLS =
  'shrink-0 rounded-[4px] text-xs font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand';

function formatRepoLabel(repoUrl: string): string {
  const { owner, name } = parseRepo(repoUrl);
  return owner ? `${owner}/${name}` : name;
}

function StatusPill({ status }: { readonly status: ScanStatus }) {
  return (
    <span className={cn('inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium', scanStatusTone(status))}>
      {scanStatusLabel(status)}
    </span>
  );
}

function CountSummary({ counts }: { readonly counts: Record<Severity, number> }) {
  return (
    <span className="inline-flex flex-wrap gap-2 font-mono text-xs tabular-nums text-text-muted">
      {SEVERITIES.map(({ key, short }) => (
        <span key={key} title={`${counts[key]} ${key}`}>{short}:{counts[key]}</span>
      ))}
    </span>
  );
}

export function RecentScansTable({ scans }: { readonly scans: readonly Scan[] }) {
  const recent = [...scans]
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
    .slice(0, 10);

  if (recent.length === 0) return null;

  return (
    <section aria-labelledby="recent-scans-heading" className="mt-10 space-y-4">
      <h2 id="recent-scans-heading" className="text-lg font-semibold tracking-tight text-text">
        Recent scans
      </h2>

      <div className="hidden overflow-x-auto rounded-xl border border-border bg-surface md:block">
        <table className="w-full min-w-[680px] border-collapse text-left text-sm">
          <caption className="sr-only">Ten most recent repository scans, newest first.</caption>
          <thead className="border-b border-border bg-background-soft text-xs font-semibold uppercase tracking-wider text-text-muted">
            <tr>
              <th scope="col" className="px-4 py-3">Date and time</th>
              <th scope="col" className="px-4 py-3">Repository</th>
              <th scope="col" className="px-4 py-3">Commit</th>
              <th scope="col" className="px-4 py-3">Status</th>
              <th scope="col" className="px-4 py-3">Score</th>
              <th scope="col" className="px-4 py-3">Counts</th>
              <th scope="col" className="px-4 py-3 text-right">Report</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {recent.map((scan) => {
              const running = isScanRunning(scan.status);
              const commit = scan.commitSha ? scan.commitSha.slice(0, 7) : '-';
              return (
                <tr key={scan.id} className="hover:bg-background-soft/60">
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-text-muted">{formatDateTime(scan.startedAt)}</td>
                  <td className="max-w-[220px] truncate px-4 py-3 font-mono text-xs text-text">{formatRepoLabel(scan.repoUrl)}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-text-muted">{commit}</td>
                  <td className="whitespace-nowrap px-4 py-3"><StatusPill status={scan.status} /></td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-text">{running ? '-' : scan.score}</td>
                  <td className="whitespace-nowrap px-4 py-3"><CountSummary counts={scan.counts} /></td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <Link href={`/scan/${scan.id}`} className={LINK_CLS}>
                      {running ? 'View progress' : 'View report'}
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="space-y-3 md:hidden">
        {recent.map((scan) => {
          const running = isScanRunning(scan.status);
          const commit = scan.commitSha ? scan.commitSha.slice(0, 7) : '-';
          return (
            <Card key={scan.id} className="gap-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs font-semibold text-text">{formatRepoLabel(scan.repoUrl)}</p>
                  <p className="mt-0.5 text-xs text-text-muted">{formatDateTime(scan.startedAt)}</p>
                </div>
                <StatusPill status={scan.status} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono text-text-muted">Commit {commit}</span>
                <span className="font-semibold tabular-nums text-text">Score: {running ? '-' : scan.score}</span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
                <CountSummary counts={scan.counts} />
                <Link href={`/scan/${scan.id}`} className={LINK_CLS}>
                  {running ? 'View progress' : 'View report'}
                </Link>
              </div>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
