'use client';

import React, { useEffect, useState } from 'react';
import { ScoreHistoryPoint } from '../types';
import { EmptyState } from './EmptyState';
import { Skeleton } from './Skeleton';
import {
  CHART_H,
  CHART_W,
  GRID_TICKS,
  PAD,
  buildChartAriaSummary,
  buildChartCoords,
  getPointColor,
  getTotalPathLength,
} from './score-chart-helpers';

export interface ScoreTrendChartProps {
  points: ScoreHistoryPoint[];
  loading?: boolean;
  className?: string;
}

/** Hand-written responsive SVG line chart showing security score history over scans. */
export const ScoreTrendChart: React.FC<ScoreTrendChartProps> = ({
  points,
  loading = false,
  className = '',
}) => {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(id);
  }, []);

  if (loading) {
    return <Skeleton className={`h-64 w-full rounded-xl ${className}`} aria-label="Loading score trend chart" />;
  }
  if (points.length === 0) {
    return (
      <EmptyState
        title="No score history yet"
        description="Run your first scan to see how your security score changes over time."
        className={className}
      />
    );
  }

  const coords = buildChartCoords(points);
  const linePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const innerH = CHART_H - PAD.top - PAD.bottom;
  const lastCoord = coords[coords.length - 1];
  const activeCoord = activeIdx !== null ? coords[activeIdx] : null;
  const totalPathLen = getTotalPathLength(coords) || 1;

  return (
    <div className={`rounded-xl border border-border bg-white p-3 sm:p-4 ${className}`}>
      <svg
        viewBox={`0 0 ${CHART_W} ${CHART_H}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label={buildChartAriaSummary(points)}
      >
        {GRID_TICKS.map((tick) => {
          const y = PAD.top + ((100 - tick) / 100) * innerH;
          return (
            <g key={tick}>
              <line x1={PAD.left} y1={y} x2={CHART_W - PAD.right} y2={y} stroke="#E7E5E4" strokeDasharray="3 3" />
              <text x={PAD.left - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#57534E">{tick}</text>
            </g>
          );
        })}

        {coords.length > 1 && (
          <polyline
            fill="none"
            stroke="#C2410C"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={linePoints}
            strokeDasharray={totalPathLen}
            strokeDashoffset={drawn ? 0 : totalPathLen}
            className="transition-[stroke-dashoffset] duration-[600ms] ease-out motion-reduce:transition-none"
          />
        )}

        {coords.map((coord, idx) => (
          <g key={coord.scanId}>
            <text x={coord.x} y={CHART_H - 12} textAnchor="middle" fontSize="11" fill="#57534E">{coord.dateLabel}</text>
            <circle
              cx={coord.x}
              cy={coord.y}
              r={activeIdx === idx ? 7 : 5}
              fill={getPointColor(coord.score)}
              stroke="#FFFFFF"
              strokeWidth="2"
              tabIndex={0}
              aria-label={`${coord.dateLabel}: score ${coord.score} out of 100`}
              onMouseEnter={() => setActiveIdx(idx)}
              onMouseLeave={() => setActiveIdx(null)}
              onFocus={() => setActiveIdx(idx)}
              onBlur={() => setActiveIdx(null)}
              onKeyDown={(e) => { if (e.key === 'Escape') setActiveIdx(null); }}
              className="cursor-pointer outline-none focus-visible:stroke-[#C2410C] focus-visible:stroke-[3px]"
            />
          </g>
        ))}

        <text
          x={lastCoord.x}
          y={Math.max(PAD.top - 6, lastCoord.y - 12)}
          textAnchor="middle"
          fontSize="12"
          fontWeight="700"
          fill={getPointColor(lastCoord.score)}
        >
          {lastCoord.score}
        </text>

        {activeCoord && (
          <g pointerEvents="none">
            <rect x={Math.min(Math.max(activeCoord.x - 52, 8), CHART_W - 112)} y={Math.max(4, activeCoord.y - 44)} width="104" height="28" rx="6" fill="#1C1917" />
            <text x={Math.min(Math.max(activeCoord.x, 60), CHART_W - 60)} y={Math.max(22, activeCoord.y - 26)} textAnchor="middle" fontSize="11" fill="#FFFFFF">
              {activeCoord.dateLabel}: {activeCoord.score}
            </text>
          </g>
        )}
      </svg>

      {points.length === 1 && (
        <p className="mt-2 text-center text-xs font-medium text-text-muted">Run another scan to see a trend</p>
      )}

      <table className="sr-only">
        <caption>Security score trend data</caption>
        <thead><tr><th scope="col">Date</th><th scope="col">Score</th></tr></thead>
        <tbody>
          {coords.map((c) => (
            <tr key={c.scanId}><td>{c.dateLabel}</td><td>{c.score}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
