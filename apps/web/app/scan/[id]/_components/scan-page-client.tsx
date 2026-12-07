'use client';

import { useEffect, useState } from 'react';
import { ErrorState, Skeleton } from '@agniparikshe/ui';
import type { Finding, Scan } from '@agniparikshe/ui';
import { getScan } from '@/lib/api/client';
import { ScanFailedView } from './scan-failed-view';
import { ScanProgressView } from './scan-progress-view';
import { ScanReportView } from './scan-report-view';

interface ScanPageClientProps {
  scanId: string;
}

function ScanLoadingSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading scan report">
      <Skeleton className="h-52 w-full rounded-xl" />
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="h-28 w-full rounded-xl" />
    </div>
  );
}

export function ScanPageClient({ scanId }: ScanPageClientProps) {
  const [scan, setScan] = useState<Scan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getScan(scanId)
      .then((data) => {
        if (!cancelled) {
          setScan(data);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load scan details.');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [scanId]);

  const scanStatus = scan?.status;

  useEffect(() => {
    if (!scanStatus || scanStatus === 'completed' || scanStatus === 'failed') {
      return;
    }

    const intervalId = setInterval(async () => {
      try {
        const updated = await getScan(scanId);
        setScan(updated);
      } catch {
        // Keep current view during transient polling failures
      }
    }, 2000);

    return () => clearInterval(intervalId);
  }, [scanId, scanStatus]);

  const handleRetry = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getScan(scanId);
      setScan(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load scan details.');
    } finally {
      setLoading(false);
    }
  };

  if (loading && !scan) return <ScanLoadingSkeleton />;
  if (error && !scan) return <ErrorState message={error} onRetry={() => void handleRetry()} />;
  if (!scan) return <ErrorState message="This scan could not be found." onRetry={() => void handleRetry()} />;

  const handleSelectFinding = (finding: Finding) => {
    // TODO next prompt: open finding detail drawer
    setSelectedFindingId(finding.id);
  };

  if (scan.status === 'failed') {
    return (
      <ScanFailedView
        scan={scan}
        selectedFindingId={selectedFindingId}
        onSelectFinding={handleSelectFinding}
      />
    );
  }

  if (scan.status !== 'completed') {
    return <ScanProgressView scan={scan} />;
  }

  return (
    <ScanReportView
      scan={scan}
      selectedFindingId={selectedFindingId}
      onSelectFinding={handleSelectFinding}
    />
  );
}
