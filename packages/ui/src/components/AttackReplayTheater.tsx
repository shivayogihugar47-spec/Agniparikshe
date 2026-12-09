'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { AttackTrace } from '../types';
import { AttackReplaySvg } from './AttackReplaySvg';
import { EmptyState } from './EmptyState';
import { usePrefersReducedMotion } from './theater-helpers';

export interface AttackReplayTheaterProps {
  trace: AttackTrace | undefined;
  autoPlay?: boolean;
  className?: string;
}

/** Interactive animated sequence diagram replaying an automated attack trace. */
export const AttackReplayTheater: React.FC<AttackReplayTheaterProps> = ({
  trace,
  autoPlay = false,
  className = '',
}) => {
  const reducedMotion = usePrefersReducedMotion();
  const steps = trace?.steps ?? [];
  const lastIdx = Math.max(0, steps.length - 1);

  const [stepIdx, setStepIdx] = useState(0);
  const [subPhase, setSubPhase] = useState<0 | 1 | 2>(2);
  const [playing, setPlaying] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => () => clearTimer(), []);

  useEffect(() => {
    if (!autoPlay || reducedMotion || steps.length === 0) return;
    const id = setTimeout(() => { setStepIdx(0); setSubPhase(0); setPlaying(true); }, 0);
    return () => clearTimeout(id);
  }, [autoPlay, reducedMotion, steps.length]);

  useEffect(() => {
    clearTimer();
    if (!playing || reducedMotion || steps.length === 0) return;
    timerRef.current = setTimeout(() => {
      if (subPhase < 2) setSubPhase((p) => (p + 1) as 0 | 1 | 2);
      else if (stepIdx < lastIdx) { setStepIdx((i) => i + 1); setSubPhase(0); }
      else setPlaying(false);
    }, 300);
    return () => clearTimer();
  }, [playing, subPhase, stepIdx, lastIdx, reducedMotion, steps.length]);

  if (!trace || steps.length === 0) {
    return <EmptyState title="No attack proof yet" description="Run the attack to see the proof here" className={className} />;
  }

  const effectiveIdx = reducedMotion ? lastIdx : stepIdx;
  const effectivePhase: 0 | 1 | 2 = reducedMotion ? 2 : subPhase;
  const showVerdict = effectiveIdx === lastIdx && effectivePhase === 2;

  const handlePlay = () => {
    if (effectiveIdx === lastIdx && effectivePhase === 2) { setStepIdx(0); setSubPhase(0); }
    setPlaying(true);
  };

  const handleRestart = () => {
    clearTimer();
    setStepIdx(0);
    setSubPhase(0);
    setPlaying(!reducedMotion);
  };

  return (
    <div className={`space-y-3 rounded-xl border border-border bg-white p-4 shadow-sm ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {!reducedMotion && (
            <button
              type="button"
              onClick={() => (playing ? setPlaying(false) : handlePlay())}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] bg-brand px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:min-h-0"
            >
              {playing ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{playing ? 'Pause' : 'Play'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleRestart}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-border bg-white px-3.5 py-2 text-xs font-medium text-text transition-colors hover:bg-background-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:min-h-0"
          >
            <RotateCcw className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
            <span>Restart</span>
          </button>
        </div>
        <span className="font-mono text-xs font-medium text-text-muted">Step {effectiveIdx + 1} of {steps.length}</span>
      </div>

      <AttackReplaySvg
        steps={steps}
        visibleStepIdx={effectiveIdx}
        subPhase={effectivePhase}
        exploitSucceeded={trace.exploitSucceeded}
        showVerdict={showVerdict}
        reducedMotion={reducedMotion}
      />

      <input
        type="range"
        min={0}
        max={lastIdx}
        value={effectiveIdx}
        aria-label="Replay position"
        onChange={(e) => { setPlaying(false); setStepIdx(Number(e.target.value)); setSubPhase(2); }}
        className="h-2 w-full cursor-pointer accent-[#C2410C]"
      />

      <p aria-live="polite" className="rounded-lg border border-border bg-background-soft px-3.5 py-2.5 text-xs font-medium text-text">
        {steps[effectiveIdx].description}
      </p>

      {showVerdict && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs font-medium ${
            trace.exploitSucceeded ? 'border-critical/30 bg-critical-tint text-critical' : 'border-success/30 bg-success-tint text-success'
          }`}
        >
          {trace.exploitSucceeded ? <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
          <span><strong>{trace.exploitSucceeded ? 'Data leaked: ' : 'Attack blocked: '}</strong>{trace.checkerMessage}</span>
        </div>
      )}
    </div>
  );
};
