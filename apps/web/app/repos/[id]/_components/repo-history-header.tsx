'use client';

import { ScoreGauge } from '@agniparikshe/ui';
import type { Scan, ScoreHistoryPoint } from '@agniparikshe/ui';
import { ExternalLink } from 'lucide-react';
import type { ParsedRepoSlug } from '@/lib/repo-slug';

interface RepoHistoryHeaderProps {
  repo: ParsedRepoSlug;
  latestScan: Scan;
  history: ScoreHistoryPoint[];
}

function getTrendSentence(history: ScoreHistoryPoint[], latestScore: number): string {
  if (history.length <= 1) {
    return `Latest security score is ${latestScore} across 1 recorded scan.`;
  }
  const first = Math.round(history[0].score);
  const last = Math.round(history[history.length - 1].score);
  if (last > first) {
    return `Your score rose from ${first} to ${last} over ${history.length} scans.`;
  }
  if (last < first) {
    return `Your score dropped from ${first} to ${last} over ${history.length} scans.`;
  }
  return `Your score has not changed (${last}) over ${history.length} scans.`;
}

export function RepoHistoryHeader({ repo, latestScan, history }: RepoHistoryHeaderProps) {
  return (
    <div className="flex flex-col items-center gap-6 rounded-xl border border-border bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
        <div className="text-xs font-semibold uppercase tracking-wide text-text-muted">
          Repository history
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
          <h1 className="truncate font-mono text-lg font-bold text-text sm:text-xl">
            {repo.owner}/{repo.name}
          </h1>
          <a
            href={repo.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-border bg-background-soft px-3 py-1.5 text-xs font-medium text-text transition-colors hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:min-h-0"
          >
            <span>View on GitHub</span>
            <ExternalLink className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
          </a>
        </div>
        <p className="text-sm text-text-muted">
          {getTrendSentence(history, latestScan.score)}
        </p>
      </div>

      <div className="shrink-0">
        <ScoreGauge score={latestScan.score} size="md" label="Latest score" />
      </div>
    </div>
  );
}
