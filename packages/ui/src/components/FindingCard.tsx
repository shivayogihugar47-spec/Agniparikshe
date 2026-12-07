import React from 'react';
import { Finding } from '../types';
import { SeverityBadge } from './SeverityBadge';
import { StatusBadge } from './StatusBadge';

export interface FindingCardProps {
  finding: Finding;
  selected?: boolean;
  onSelect?: (finding: Finding) => void;
  className?: string;
}

function getFirstSentence(text: string): string {
  const match = /^[^.!?]+[.!?]?/.exec(text.trim());
  return match ? match[0].trim() : text.trim();
}

/** Selectable summary card for a single security finding. */
export const FindingCard: React.FC<FindingCardProps> = ({
  finding,
  selected = false,
  onSelect,
  className = '',
}) => {
  const summary = getFirstSentence(finding.explanation);
  const location = `${finding.filePath}:${finding.startLine}-${finding.endLine}`;

  return (
    <button
      type="button"
      onClick={() => onSelect?.(finding)}
      aria-pressed={selected}
      className={`w-full rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 ${
        selected
          ? 'border-brand bg-brand-tint/25 ring-1 ring-brand'
          : 'border-border bg-white hover:bg-background-soft'
      } ${className}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={finding.severity} />
        <StatusBadge status={finding.status} />
        <span className="ml-auto font-mono text-[11px] text-text-muted">{finding.ruleId}</span>
      </div>
      <h3 className="mt-2.5 text-sm font-semibold text-text">{finding.title}</h3>
      <div className="mt-1 truncate font-mono text-xs text-text-muted">{location}</div>
      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-text-muted">{summary}</p>
    </button>
  );
};
