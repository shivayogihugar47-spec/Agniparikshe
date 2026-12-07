'use client';

import React from 'react';
import { Play } from 'lucide-react';
import { Finding } from '../types';
import { EmptyState } from './EmptyState';
import { Skeleton } from './Skeleton';
import { TraceViewer } from './TraceViewer';

export interface FindingProofTabProps {
  finding: Finding;
  onAttack?: () => Promise<void> | void;
  busy?: boolean;
}

/** Proof tab showing the exploit attack trace or an action to run the sandbox attack. */
export const FindingProofTab: React.FC<FindingProofTabProps> = ({
  finding,
  onAttack,
  busy = false,
}) => {
  if (busy) {
    return (
      <div aria-live="polite" className="space-y-3 rounded-xl border border-border bg-white p-4">
        <p className="text-sm font-medium text-brand">Attacking a safe copy of your app...</p>
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
      </div>
    );
  }

  const hasVerifiedTrace = Boolean(finding.trace) && finding.status !== 'unconfirmed';

  return (
    <div className="space-y-4">
      {hasVerifiedTrace && finding.trace ? (
        <TraceViewer trace={finding.trace} />
      ) : (
        <EmptyState
          title="No attack proof yet"
          description="Run the attack to see if this flaw can really be exploited"
          action={
            <button
              type="button"
              onClick={() => void onAttack?.()}
              disabled={!onAttack}
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-brand px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Run attack</span>
            </button>
          }
        />
      )}
      <p className="text-xs text-text-muted">
        Confirmed means we proved it by attacking a safe copy of your app.
      </p>
    </div>
  );
};
