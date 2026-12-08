import { useSyncExternalStore } from 'react';
import { TraceStep } from '../types';
import { formatMaskedBody } from '../lib/mask-secrets';

export const SVG_W = 640;
export const X_ATTACKER = 88;
export const X_APP = 310;
export const X_DATA = 532;
export const HEADER_Y = 44;
export const ROW_H = 66;
export const START_Y = 74;

const subscribeReducedMotion = (cb: () => void) => {
  if (typeof window === 'undefined') return () => {};
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};

const getReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);
}

/** Extracts a masked, concise "METHOD /path" label plus full URL for tooltip title. */
export function formatStepRequestLabel(step: TraceStep): { short: string; full: string } {
  const maskedUrl = formatMaskedBody(step.request.url);
  let pathOnly = maskedUrl;
  try {
    const parsed = new URL(maskedUrl);
    pathOnly = `${parsed.pathname}${parsed.search}`;
  } catch {
    pathOnly = maskedUrl;
  }
  const full = `${step.request.method} ${pathOnly}`;
  const short = full.length > 28 ? `${full.slice(0, 27)}\u2026` : full;
  return { short, full };
}

export function getResponseColor(status: number): string {
  if (status >= 200 && status < 300) return '#15803D';
  if (status >= 400 && status < 500) return '#B45309';
  if (status >= 500) return '#B91C1C';
  return '#57534E';
}
