import React from 'react';
import { AlertCircle, Check } from 'lucide-react';
import { ScanStatus } from '../types';

export interface PipelineStepperProps {
  status: ScanStatus;
  className?: string;
}

interface StageDef {
  key: Exclude<ScanStatus, 'completed' | 'failed'>;
  label: string;
  hint: string;
}

const STAGES: readonly StageDef[] = [
  { key: 'queued', label: 'Queued', hint: 'Waiting for a scan runner' },
  { key: 'scanning', label: 'Scanning', hint: 'Reading your whole repository' },
  { key: 'building_sandbox', label: 'Building sandbox', hint: 'Starting an isolated copy' },
  { key: 'attacking', label: 'Attacking', hint: 'Trying real attacks on a safe copy' },
  { key: 'fixing', label: 'Fixing', hint: 'Preparing safe code patches' },
  { key: 'verifying', label: 'Verifying', hint: 'Attacking again to test the fix' },
];

function getActiveIndex(status: ScanStatus): number {
  if (status === 'completed') return STAGES.length;
  if (status === 'failed') return 0;
  const idx = STAGES.findIndex((s) => s.key === status);
  return idx === -1 ? 0 : idx;
}

/** Shows the 6-stage Agniparikshe scan pipeline with progress, completion, and failure states. */
export const PipelineStepper: React.FC<PipelineStepperProps> = ({
  status,
  className = '',
}) => {
  const activeIdx = getActiveIndex(status);
  const isCompleted = status === 'completed';
  const isFailed = status === 'failed';

  return (
    <ol
      aria-label="Scan pipeline progress"
      className={`grid grid-cols-1 gap-3 md:grid-cols-6 ${className}`}
    >
      {STAGES.map((stage, idx) => {
        const isDone = isCompleted || (!isFailed && idx < activeIdx);
        const isCurrent = !isCompleted && idx === activeIdx;
        const isErrorStage = isFailed && idx === activeIdx;

        const cardStyle = isDone
          ? 'border-success/30 bg-success-tint/50 text-text'
          : isErrorStage
            ? 'border-critical/40 bg-critical-tint/60 text-text'
            : isCurrent
              ? 'border-brand bg-brand-tint/50 text-text'
              : 'border-border bg-background-soft text-text-muted';

        const badgeStyle = isDone
          ? 'bg-success text-white'
          : isErrorStage
            ? 'bg-critical text-white'
            : isCurrent
              ? 'bg-brand text-white animate-pulse motion-reduce:animate-none'
              : 'border border-border bg-white text-text-muted';

        return (
          <li
            key={stage.key}
            aria-current={isCurrent ? 'step' : undefined}
            className={`flex items-start gap-3 rounded-xl border p-3 md:flex-col md:gap-2 ${cardStyle}`}
          >
            <span
              aria-hidden="true"
              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${badgeStyle}`}
            >
              {isDone ? (
                <Check className="h-3.5 w-3.5" />
              ) : isErrorStage ? (
                <AlertCircle className="h-3.5 w-3.5" />
              ) : (
                idx + 1
              )}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-text">{stage.label}</div>
              <p className="mt-0.5 text-[11px] leading-snug text-text-muted">{stage.hint}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
};
