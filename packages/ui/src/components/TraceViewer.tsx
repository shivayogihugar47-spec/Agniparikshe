'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { AttackTrace } from '../types';
import { EmptyState } from './EmptyState';
import { Skeleton } from './Skeleton';
import { TraceStepCard } from './TraceStepCard';

export interface TraceViewerProps {
  trace: AttackTrace | undefined;
  loading?: boolean;
  onReplayComplete?: () => void;
  className?: string;
}

type ReplayPhase = 'idle' | 'playing' | 'completed';

/** Renders a numbered exploit attack trace with step-by-step replay and checker verdict. */
export const TraceViewer: React.FC<TraceViewerProps> = ({
  trace,
  loading = false,
  onReplayComplete,
  className = '',
}) => {
  const [phase, setPhase] = useState<ReplayPhase>('idle');
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };

  useEffect(() => () => clearTimers(), []);

  if (loading) {
    return (
      <div className={`space-y-3 rounded-xl border border-border bg-white p-4 shadow-sm ${className}`}>
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-9 w-32 rounded-[8px]" />
        </div>
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-14 w-full rounded-xl" />
      </div>
    );
  }

  if (!trace || trace.steps.length === 0) {
    return (
      <EmptyState
        title="No attack proof yet"
        description="Run the attack to see the proof here"
        className={className}
      />
    );
  }

  const startReplay = () => {
    clearTimers();
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      setActiveIndex(trace.steps.length - 1);
      setPhase('completed');
      onReplayComplete?.();
      return;
    }

    setPhase('playing');
    setActiveIndex(0);

    trace.steps.forEach((_, idx) => {
      if (idx === 0) return;
      timersRef.current.push(setTimeout(() => setActiveIndex(idx), idx * 700));
    });

    timersRef.current.push(
      setTimeout(() => {
        setPhase('completed');
        setActiveIndex(-1);
        onReplayComplete?.();
      }, trace.steps.length * 700)
    );
  };

  const buttonLabel =
    phase === 'completed' ? 'Restart' : phase === 'playing' ? 'Replaying...' : 'Replay attack';

  return (
    <div className={`space-y-3 rounded-xl border border-border bg-background-soft p-4 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold text-text">
          Attack Proof ({trace.steps.length} {trace.steps.length === 1 ? 'step' : 'steps'})
        </div>
        <button
          type="button"
          onClick={startReplay}
          disabled={phase === 'playing'}
          className="inline-flex items-center gap-1.5 rounded-[8px] border border-border bg-white px-3.5 py-2 text-xs font-medium text-text shadow-xs transition-colors hover:bg-background-soft disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        >
          {phase === 'completed' ? (
            <RotateCcw className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
          ) : (
            <Play className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
          )}
          <span>{buttonLabel}</span>
        </button>
      </div>

      <ol className="space-y-3">
        {trace.steps.map((step, idx) => (
          <li key={step.index}>
            <TraceStepCard
              step={step}
              isActive={phase === 'playing' && idx === activeIndex}
              isDimmed={phase === 'playing' && idx > activeIndex}
            />
          </li>
        ))}
      </ol>

      {phase !== 'playing' && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm font-medium ${
            trace.exploitSucceeded
              ? 'border-critical/30 bg-critical-tint text-critical'
              : 'border-success/30 bg-success-tint text-success'
          }`}
        >
          {trace.exploitSucceeded ? (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>
            {trace.exploitSucceeded ? 'Attack succeeded: ' : 'Attack blocked: '}
            {trace.checkerMessage}
          </span>
        </div>
      )}
    </div>
  );
};
