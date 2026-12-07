'use client';

import { useCallback, useEffect, useState } from 'react';
import { ErrorState, Skeleton } from '@agniparikshe/ui';
import type { Finding, Scan } from '@agniparikshe/ui';
import { getScan } from '@/lib/api/client';
import { getFindingIdFromHash, syncFindingHash } from './finding-hash';
import { FindingDrawer } from './FindingDrawer';
import { ScanFailedView } from './scan-failed-view';
import { ScanProgressView } from './scan-progress-view';
import { ScanReportView } from './scan-report-view';
import { useFindingActions } from './use-finding-actions';

interface ScanPageClientProps {
  scanId: string;
}

export function ScanPageClient({ scanId }: ScanPageClientProps) {
  const [scan, setScan] = useState<Scan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const { busyById, errById, retryById, handleAttack, handleGenerateFix, handleIgnore } =
    useFindingActions(setScan);

  useEffect(() => {
    let cancelled = false;
    getScan(scanId)
      .then((data) => {
        if (cancelled) return;
        setScan(data);
        setError(null);
        setLoading(false);
        const deepId = getFindingIdFromHash(data.findings);
        if (deepId) setSelectedFindingId(deepId);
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
    if (!scanStatus || scanStatus === 'completed' || scanStatus === 'failed') return;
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

  useEffect(() => {
    const onHashChange = () => {
      setSelectedFindingId(scan ? getFindingIdFromHash(scan.findings) : null);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [scan]);

  const handleRetryScan = async () => {
    setLoading(true);
    setError(null);
    try {
      setScan(await getScan(scanId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load scan details.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectFinding = (finding: Finding) => {
    setSelectedFindingId(finding.id);
    syncFindingHash(finding.id);
  };

  const handleCloseDrawer = useCallback(() => {
    setSelectedFindingId(null);
    syncFindingHash(null);
  }, []);

  if (loading && !scan) {
    return (
      <div className="space-y-6" aria-label="Loading scan report">
        <Skeleton className="h-52 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    );
  }
  if (error && !scan) return <ErrorState message={error} onRetry={() => void handleRetryScan()} />;
  if (!scan) return <ErrorState message="This scan could not be found." onRetry={() => void handleRetryScan()} />;

  const activeFinding = scan.findings.find((f) => f.id === selectedFindingId) ?? null;

  return (
    <>
      {scan.status === 'failed' ? (
        <ScanFailedView scan={scan} selectedFindingId={selectedFindingId} onSelectFinding={handleSelectFinding} />
      ) : scan.status !== 'completed' ? (
        <ScanProgressView scan={scan} />
      ) : (
        <ScanReportView scan={scan} selectedFindingId={selectedFindingId} onSelectFinding={handleSelectFinding} />
      )}
      <FindingDrawer
        finding={activeFinding}
        open={Boolean(activeFinding)}
        onClose={handleCloseDrawer}
        onAttack={activeFinding ? () => handleAttack(activeFinding.id) : undefined}
        onGenerateFix={activeFinding ? () => handleGenerateFix(activeFinding.id) : undefined}
        onIgnore={activeFinding ? (reason) => handleIgnore(activeFinding.id, reason) : undefined}
        busy={activeFinding ? busyById[activeFinding.id] ?? null : null}
        error={activeFinding ? errById[activeFinding.id] ?? null : null}
        onRetry={activeFinding ? retryById[activeFinding.id] : undefined}
      />
    </>
  );
}
