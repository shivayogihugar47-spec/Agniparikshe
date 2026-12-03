'use client';

import React, { useId, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { TraceStep } from '../types';
import { formatMaskedBody, maskHeaders } from '../lib/mask-secrets';

export interface TraceStepCardProps {
  step: TraceStep;
  isActive?: boolean;
  isDimmed?: boolean;
  className?: string;
}

function getStatusPillClass(status: number): string {
  if (status >= 200 && status < 300) return 'bg-success-tint text-success border-success/30';
  if (status >= 400 && status < 500) return 'bg-high-tint text-high border-high/30';
  if (status >= 500) return 'bg-critical-tint text-critical border-critical/30';
  return 'bg-stone-100 text-stone-700 border-stone-200';
}

function PayloadBox({
  title,
  headers,
  body,
}: {
  title: string;
  headers: Record<string, string>;
  body?: string;
}) {
  const headerEntries = Object.entries(maskHeaders(headers));
  const maskedBody = formatMaskedBody(body);

  return (
    <div className="rounded-lg border border-border bg-background-soft p-3 text-xs">
      <div className="mb-1.5 font-sans text-[11px] font-semibold uppercase tracking-wide text-text-muted">
        {title}
      </div>
      {headerEntries.length > 0 && (
        <div className="mb-2 space-y-0.5 font-mono text-text">
          {headerEntries.map(([k, v]) => (
            <div key={k} className="break-all">
              <span className="text-text-muted">{k}:</span> {v}
            </div>
          ))}
        </div>
      )}
      {maskedBody ? (
        <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded border border-border bg-white p-2 font-mono text-[11px] text-text">
          {maskedBody}
        </pre>
      ) : (
        <p className="font-mono text-[11px] text-text-muted">No body</p>
      )}
    </div>
  );
}

/** Displays a single HTTP step in an automated exploit trace with masked secrets. */
export const TraceStepCard: React.FC<TraceStepCardProps> = ({
  step,
  isActive = false,
  isDimmed = false,
  className = '',
}) => {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const statusClass = getStatusPillClass(step.response.status);
  const cardSurface = isActive
    ? 'border-border border-l-4 border-l-brand bg-brand-tint/40'
    : 'border-border bg-white';

  return (
    <div
      className={`rounded-xl border p-4 shadow-sm transition-all duration-200 motion-reduce:transition-none ${cardSurface} ${
        isDimmed ? 'opacity-45' : 'opacity-100'
      } ${className}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-start gap-2.5">
            <span
              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                isActive ? 'bg-brand text-white' : 'border border-border bg-stone-100 text-text'
              }`}
            >
              {step.index}
            </span>
            <p className="text-sm font-medium leading-snug text-text">{step.description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:pl-8">
            <code className="break-all rounded border border-border bg-background-soft px-2 py-1 font-mono text-xs text-text">
              <span className="font-semibold text-brand">{step.request.method}</span>{' '}
              {step.request.url}
            </code>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-xs font-medium ${statusClass}`}
            >
              {step.response.status}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          aria-controls={detailsId}
          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-[8px] border border-border bg-white px-3 py-1.5 text-xs font-medium text-text transition-colors hover:bg-background-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        >
          <span>{expanded ? 'Hide details' : 'Show details'}</span>
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
          )}
        </button>
      </div>

      {expanded && (
        <div
          id={detailsId}
          className="mt-3 grid grid-cols-1 gap-3 border-t border-border pt-3 lg:grid-cols-2"
        >
          <PayloadBox title="Request" headers={step.request.headers} body={step.request.body} />
          <PayloadBox title="Response" headers={step.response.headers} body={step.response.body} />
        </div>
      )}
    </div>
  );
};
