import Link from 'next/link';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import {
  ScoreGauge,
  SeverityBadge,
  type ScanStatus,
  type Severity,
} from '@agniparikshe/ui';
import { Card } from '@/components/ui/card';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatRelativeTime, type RepoSummary } from '@/lib/dashboard/repo-summary';

const SEVERITY_ORDER: readonly Severity[] = ['critical', 'high', 'medium', 'low'];

function isInProgress(status: ScanStatus): boolean {
  return status !== 'completed' && status !== 'failed';
}

function scanStatusLabel(status: ScanStatus): string {
  if (status === 'completed') {
    return 'Completed';
  }
  if (status === 'failed') {
    return 'Failed';
  }
  return 'In progress';
}

function scanStatusTone(status: ScanStatus): string {
  if (status === 'completed') {
    return 'border-success/20 bg-success-tint text-success';
  }
  if (status === 'failed') {
    return 'border-critical/20 bg-critical-tint text-critical';
  }
  return 'border-brand/20 bg-brand-tint text-brand';
}

function ScoreTrend({ delta }: { readonly delta: number | null }) {
  if (delta === null) {
    return <span className="text-xs text-text-muted">First scan</span>;
  }

  if (delta === 0) {
    return <span className="text-xs text-text-muted">No change</span>;
  }

  const up = delta > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-xs font-medium',
        up ? 'text-success' : 'text-critical'
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {up ? `up ${delta} points since the last scan` : `down ${Math.abs(delta)} points`}
    </span>
  );
}

export function RepoCard({ repo }: { readonly repo: RepoSummary }) {
  const inProgress = isInProgress(repo.latest.status);

  return (
    <Card className="justify-between gap-5 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {repo.owner && <p className="truncate text-xs text-text-muted">{repo.owner}</p>}
          <h3
            className="truncate font-mono text-base font-semibold text-text"
            title={repo.name}
          >
            {repo.name}
          </h3>
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium',
            scanStatusTone(repo.latest.status)
          )}
        >
          {scanStatusLabel(repo.latest.status)}
        </span>
      </div>

      <div className="flex items-center gap-5">
        <ScoreGauge score={repo.latest.score} size="sm" />
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap gap-1.5">
            {SEVERITY_ORDER.map((severity) => (
              <span key={severity} className="inline-flex items-center gap-1">
                <SeverityBadge severity={severity} />
                <span className="text-xs font-semibold tabular-nums text-text">
                  {repo.counts[severity]}
                </span>
              </span>
            ))}
          </div>
          <p className="text-xs text-text-muted">
            Last scan {formatRelativeTime(repo.latest.startedAt)}
          </p>
          {!inProgress && <ScoreTrend delta={repo.scoreDelta} />}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link
          href={`/scan/${repo.latest.id}`}
          className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'whitespace-nowrap')}
        >
          {inProgress ? 'View progress' : 'View report'}
        </Link>
        <Link
          href={`/scan/new?repo=${encodeURIComponent(repo.repoUrl)}`}
          className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'whitespace-nowrap')}
        >
          Scan again
        </Link>
      </div>
    </Card>
  );
}
