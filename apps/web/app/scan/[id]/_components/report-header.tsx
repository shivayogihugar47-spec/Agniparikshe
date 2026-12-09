'use client';

import { useState } from 'react';
import Link from 'next/link';
import { BadgeSnippet, ScoreGauge, SeverityBadge } from '@agniparikshe/ui';
import type { Scan, Severity } from '@agniparikshe/ui';
import { GitCommit, History } from 'lucide-react';
import { repoSlugFromUrl } from '@/lib/repo-slug';
import { ReportActions } from './report-actions';

interface ReportHeaderProps {
  scan: Scan;
}

const SEVERITIES: readonly Severity[] = ['critical', 'high', 'medium', 'low'];

function getScoreVerdict(score: number): string {
  if (score < 50) return 'This app is not safe to ship yet.';
  if (score < 80) return 'Some serious problems need fixing.';
  return 'Looking good. Review what is left.';
}

export function ReportHeader({ scan }: ReportHeaderProps) {
  const [showBadge, setShowBadge] = useState(false);
  const repoSlug = repoSlugFromUrl(scan.repoUrl);

  return (
    <div className="space-y-5 rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-col items-center gap-6 md:flex-row md:items-start">
        <div className="flex shrink-0 flex-col items-center text-center">
          <ScoreGauge score={scan.score} size="lg" label="Security score" />
          <p className="mt-2 max-w-[220px] text-xs font-medium text-text-muted">
            {getScoreVerdict(scan.score)}
          </p>
        </div>

        <div className="min-w-0 w-full flex-1 space-y-4">
          <div className="flex flex-col justify-between gap-2 border-b border-border pb-4 sm:flex-row sm:items-start">
            <div className="min-w-0 space-y-1.5">
              <h1 className="truncate font-mono text-sm font-semibold text-text sm:text-base">
                {scan.repoUrl}
              </h1>
              <div className="inline-flex items-center gap-1.5 font-mono text-xs text-text-muted">
                <GitCommit className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Commit {scan.commitSha.slice(0, 7)}</span>
              </div>
            </div>
            {repoSlug && (
              <Link
                href={`/repos/${repoSlug}`}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 self-start rounded-[8px] border border-border bg-background-soft px-3 py-1.5 text-xs font-medium text-text transition-colors hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:min-h-0"
              >
                <History className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                <span>Score history</span>
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {SEVERITIES.map((sev) => (
              <div
                key={sev}
                className="inline-flex items-center gap-2 rounded-lg border border-border bg-background-soft px-2.5 py-1.5"
              >
                <SeverityBadge severity={sev} />
                <span className="font-mono text-xs font-semibold tabular-nums text-text">
                  {scan.counts[sev] ?? 0}
                </span>
              </div>
            ))}
          </div>

          <ReportActions
            scanId={scan.id}
            showBadge={showBadge}
            onToggleBadge={() => setShowBadge((b) => !b)}
          />
        </div>
      </div>

      {showBadge && (
        <div className="border-t border-border pt-4">
          <BadgeSnippet scanId={scan.id} baseUrl="https://agniparikshe.dev" />
        </div>
      )}
    </div>
  );
}
