'use client';

import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { Finding, FindingDetailBusyAction, Scan } from '@agniparikshe/ui';
import { attackFinding, fixFinding, ignoreFinding } from '@/lib/api/client';
import { computeSeverityCounts } from './finding-hash';

/** Manages per-finding attack, fix, and ignore API mutations and busy/error state. */
export function useFindingActions(setScan: Dispatch<SetStateAction<Scan | null>>) {
  const [busyById, setBusyById] = useState<Record<string, FindingDetailBusyAction>>({});
  const [errById, setErrById] = useState<Record<string, string | null>>({});
  const [retryById, setRetryById] = useState<Record<string, () => void>>({});

  const updateFinding = (id: string, updater: (f: Finding) => Finding) => {
    setScan((prev) => {
      if (!prev) return prev;
      const findings = prev.findings.map((f) => (f.id === id ? updater(f) : f));
      return { ...prev, findings, counts: computeSeverityCounts(findings) };
    });
  };

  const runAction = async (
    id: string,
    kind: Exclude<FindingDetailBusyAction, null>,
    task: () => Promise<void>,
    retryFn: () => void
  ) => {
    setBusyById((prev) => ({ ...prev, [id]: kind }));
    setErrById((prev) => ({ ...prev, [id]: null }));
    setRetryById((prev) => ({ ...prev, [id]: retryFn }));
    try {
      await task();
    } catch (err) {
      setErrById((prev) => ({
        ...prev,
        [id]: err instanceof Error ? err.message : 'Action failed. Please try again.',
      }));
    } finally {
      setBusyById((prev) => ({ ...prev, [id]: null }));
    }
  };

  const handleAttack = (id: string) =>
    runAction(
      id,
      'attack',
      async () => {
        const trace = await attackFinding(id);
        updateFinding(id, (f) => ({
          ...f,
          trace,
          status: trace.exploitSucceeded ? 'confirmed' : f.status,
        }));
      },
      () => void handleAttack(id)
    );

  const handleGenerateFix = (id: string) =>
    runAction(
      id,
      'fix',
      async () => {
        const patch = await fixFinding(id);
        updateFinding(id, (f) => ({ ...f, patch }));
      },
      () => void handleGenerateFix(id)
    );

  const handleIgnore = (id: string, reason: string) =>
    runAction(
      id,
      'ignore',
      async () => {
        const updated = await ignoreFinding(id, reason);
        updateFinding(id, () => updated);
      },
      () => void handleIgnore(id, reason)
    );

  return { busyById, errById, retryById, handleAttack, handleGenerateFix, handleIgnore };
}
