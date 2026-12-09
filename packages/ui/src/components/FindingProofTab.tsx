'use client';

import React, { useState } from 'react';
import { Play } from 'lucide-react';
import { Finding } from '../types';
import { AttackReplayTheater } from './AttackReplayTheater';
import { EmptyState } from './EmptyState';
import { Skeleton } from './Skeleton';
import { TraceViewer } from './TraceViewer';

export interface FindingProofTabProps {
  finding: Finding;
  onAttack?: () => Promise<void> | void;
  busy?: boolean;
}

/** Proof tab showing the exploit attack trace (list or theater view) or Run attack CTA. */
export const FindingProofTab: React.FC<FindingProofTabProps> = ({
  finding,
  onAttack,
  busy = false,
}) => {
  const [viewMode, setViewMode] = useState<'list' | 'theater'>('list');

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
        <div className="space-y-3">
          <div
            role="radiogroup"
            aria-label="Proof view mode"
            className="inline-flex rounded-[8px] border border-border bg-background-soft p-1"
          >
            {(
              [
                { id: 'list', label: 'List view' },
                { id: 'theater', label: 'Theater view' },
              ] as const
            ).map((opt) => {
              const selected = viewMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setViewMode(opt.id)}
                  className={`min-h-[40px] rounded-[6px] px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:min-h-0 ${selected ? 'bg-white text-text shadow-xs' : 'text-text-muted hover:text-text'
                    }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          {viewMode === 'list' ? (
            <TraceViewer trace={finding.trace} />
          ) : (
            <AttackReplayTheater trace={finding.trace} />
          )}
        </div>
      ) : (
        <EmptyState
          title="No attack proof yet"
          description="Run the attack to see if this flaw can really be exploited"
          action={
            <button
              type="button"
              onClick={() => void onAttack?.()}
              disabled={!onAttack}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] bg-brand px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 sm:min-h-0"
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
