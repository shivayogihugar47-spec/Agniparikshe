'use client';

import React, { useEffect, useState } from 'react';
import { Skeleton } from './Skeleton';

export type ScoreGaugeSize = 'sm' | 'md' | 'lg';

export interface ScoreGaugeProps {
  score: number;
  size?: ScoreGaugeSize;
  label?: string;
  loading?: boolean;
  className?: string;
}

const SIZE_CONFIG: Record<
  ScoreGaugeSize,
  { px: number; stroke: number; textClass: string; labelClass: string }
> = {
  sm: { px: 96, stroke: 8, textClass: 'text-xl', labelClass: 'text-xs' },
  md: { px: 144, stroke: 10, textClass: 'text-3xl', labelClass: 'text-sm' },
  lg: { px: 200, stroke: 12, textClass: 'text-4xl', labelClass: 'text-sm' },
};

function getScoreTone(score: number): { strokeClass: string; textClass: string } {
  if (score < 50) {
    return { strokeClass: 'stroke-critical', textClass: 'text-critical' };
  }
  if (score < 80) {
    return { strokeClass: 'stroke-high', textClass: 'text-high' };
  }
  return { strokeClass: 'stroke-success', textClass: 'text-success' };
}

/** Circular security score gauge from 0 to 100 with animated SVG progress ring. */
export const ScoreGauge: React.FC<ScoreGaugeProps> = ({
  score,
  size = 'md',
  label,
  loading = false,
  className = '',
}) => {
  const clampedScore = Number.isFinite(score)
    ? Math.max(0, Math.min(100, Math.round(score)))
    : 0;

  const [displayScore, setDisplayScore] = useState(0);

  useEffect(() => {
    const frameId = requestAnimationFrame(() => {
      setDisplayScore(clampedScore);
    });
    return () => cancelAnimationFrame(frameId);
  }, [clampedScore]);

  const config = SIZE_CONFIG[size];

  if (loading) {
    return (
      <div className={`inline-flex flex-col items-center ${className}`}>
        <div style={{ width: config.px, height: config.px }}>
          <Skeleton
            aria-label="Loading security score"
            className="h-full w-full rounded-full"
          />
        </div>
        {label && <Skeleton className="mt-2.5 h-4 w-24" />}
      </div>
    );
  }

  const center = config.px / 2;
  const radius = center - config.stroke;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (displayScore / 100) * circumference;
  const tone = getScoreTone(clampedScore);

  return (
    <div
      role="img"
      aria-label={`Security score ${clampedScore} out of 100`}
      className={`inline-flex flex-col items-center ${className}`}
    >
      <div
        className="relative inline-flex items-center justify-center"
        style={{ width: config.px, height: config.px }}
      >
        <svg
          width={config.px}
          height={config.px}
          viewBox={`0 0 ${config.px} ${config.px}`}
          className="-rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            strokeWidth={config.stroke}
            className="stroke-border"
          />
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            strokeWidth={config.stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className={`${tone.strokeClass} transition-[stroke-dashoffset] duration-[800ms] ease-out motion-reduce:transition-none`}
          />
        </svg>
        <span
          aria-hidden="true"
          className={`absolute font-sans font-bold tabular-nums ${config.textClass} ${tone.textClass}`}
        >
          {clampedScore}
        </span>
      </div>
      {label && (
        <span
          className={`mt-2 text-center font-medium text-text-muted ${config.labelClass}`}
        >
          {label}
        </span>
      )}
    </div>
  );
};
