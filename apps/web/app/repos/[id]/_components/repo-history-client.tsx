'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BadgeSnippet, EmptyState, ErrorState, ScoreTrendChart, Skeleton } from '@agniparikshe/ui';
import type { Scan, ScoreHistoryPoint } from '@agniparikshe/ui';
import { getHistory, listScans } from '@/lib/api/client';
import { normalizeRepoUrl, slugToRepo } from '@/lib/repo-slug';
import { RepoHistoryHeader } from './repo-history-header';
import { RepoScanTable } from './repo-scan-table';

interface RepoHistoryClientProps {
  slug: string;
}

export function RepoHistoryClient({ slug }: RepoHistoryClientProps) {
  const repo = slugToRepo(decodeURIComponent(slug));
  const repoUrl = repo?.url ?? null;
  const [scans, setScans] = useState<Scan[]>([]);
  const [history, setHistory] = useState<ScoreHistoryPoint[]>([]);
  const [loading, setLoading] = useState(Boolean(repo));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!repoUrl) return;
    let cancelled = false;
    const targetUrl = normalizeRepoUrl(repoUrl);

    Promise.all([getHistory(slug), listScans()])
      .then(([histData, allScans]) => {
        if (cancelled) return;
        const matching = allScans
          .filter((s) => normalizeRepoUrl(s.repoUrl) === targetUrl)
          .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
        setHistory(histData);
        setScans(matching);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load repository history.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [slug, repoUrl]);

  const handleRetry = async () => {
    if (!repo) return;
    setLoading(true);
    setError(null);
    const targetUrl = normalizeRepoUrl(repo.url);
    try {
      const [histData, allScans] = await Promise.all([getHistory(slug), listScans()]);
      setHistory(histData);
      setScans(
        allScans
          .filter((s) => normalizeRepoUrl(s.repoUrl) === targetUrl)
          .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load repository history.');
    } finally {
      setLoading(false);
    }
  };

  if (!repo) {
    return (
      <div className="space-y-4">
        <ErrorState message="This repository link is invalid or could not be decoded." />
        <div className="text-center">
          <Link
            href="/dashboard"
            className="inline-flex min-h-[40px] items-center rounded-[8px] border border-border bg-white px-4 py-2 text-sm font-medium text-text hover:bg-background-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6" aria-label="Loading repository history">
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={() => void handleRetry()} />;
  }

  if (scans.length === 0) {
    return (
      <EmptyState
        title="No scans yet"
        description="Run a security scan on this repository to start tracking its score history."
        action={
          <Link
            href={`/scan/new?repo=${encodeURIComponent(repo.url)}`}
            className="inline-flex min-h-[40px] items-center rounded-[8px] bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            Start a new scan
          </Link>
        }
      />
    );
  }

  const latestScan = scans[0];

  return (
    <div className="space-y-6">
      <RepoHistoryHeader repo={repo} latestScan={latestScan} history={history} />
      <ScoreTrendChart points={history} />
      <RepoScanTable scans={scans} />
      <BadgeSnippet scanId={latestScan.id} baseUrl="https://agniparikshe.dev" />
    </div>
  );
}
