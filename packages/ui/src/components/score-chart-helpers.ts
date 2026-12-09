import { ScoreHistoryPoint } from '../types';

export interface ChartCoord {
  x: number;
  y: number;
  score: number;
  dateLabel: string;
  scanId: string;
}

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
});

export const CHART_W = 640;
export const CHART_H = 260;
export const PAD = { top: 24, right: 32, bottom: 40, left: 44 };
export const GRID_TICKS = [0, 25, 50, 75, 100] as const;

export function getPointColor(score: number): string {
  if (score < 50) return '#B91C1C';
  if (score < 80) return '#B45309';
  return '#15803D';
}

export function buildChartCoords(points: ScoreHistoryPoint[]): ChartCoord[] {
  const innerW = CHART_W - PAD.left - PAD.right;
  const innerH = CHART_H - PAD.top - PAD.bottom;

  return points.map((pt, idx) => {
    const clamped = Math.max(0, Math.min(100, Math.round(pt.score)));
    const xRatio = points.length === 1 ? 0.5 : idx / (points.length - 1);
    const x = PAD.left + xRatio * innerW;
    const y = PAD.top + ((100 - clamped) / 100) * innerH;
    const parsedTime = Date.parse(pt.date);
    const dateLabel = Number.isNaN(parsedTime) ? pt.date : dateFormatter.format(parsedTime);
    return { x, y, score: clamped, dateLabel, scanId: pt.scanId };
  });
}

export function getTotalPathLength(coords: ChartCoord[]): number {
  return coords.reduce((acc, cur, idx) => {
    if (idx === 0) return 0;
    const prev = coords[idx - 1];
    return acc + Math.hypot(cur.x - prev.x, cur.y - prev.y);
  }, 0);
}

export function buildChartAriaSummary(points: ScoreHistoryPoint[]): string {
  if (points.length === 0) return 'No security score history';
  const first = Math.round(points[0].score);
  const last = Math.round(points[points.length - 1].score);
  if (points.length === 1) return `Security score ${last} from 1 scan`;
  if (last > first) return `Security score rose from ${first} to ${last} over ${points.length} scans`;
  if (last < first) return `Security score dropped from ${first} to ${last} over ${points.length} scans`;
  return `Security score stayed at ${last} over ${points.length} scans`;
}
