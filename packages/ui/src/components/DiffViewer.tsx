'use client';

import React, { useState } from 'react';
import { Check, Copy, FileCode } from 'lucide-react';
import { DiffLineType, parseDiff } from '../lib/parse-diff';
import { EmptyState } from './EmptyState';
import { Skeleton } from './Skeleton';

export interface DiffViewerProps {
  diff: string;
  filePath?: string;
  loading?: boolean;
  className?: string;
}

const ROW_STYLES: Record<
  DiffLineType,
  { rowClass: string; gutterSymbol: string; gutterClass: string }
> = {
  added: { rowClass: 'bg-success-tint/60 text-text', gutterSymbol: '+', gutterClass: 'text-success font-semibold' },
  removed: { rowClass: 'bg-critical-tint/60 text-text', gutterSymbol: '-', gutterClass: 'text-critical font-semibold' },
  hunk: { rowClass: 'bg-background-soft text-text-muted', gutterSymbol: ' ', gutterClass: 'text-text-muted' },
  'file-header': { rowClass: 'bg-background-soft text-text-muted', gutterSymbol: ' ', gutterClass: 'text-text-muted' },
  context: { rowClass: 'bg-white text-text', gutterSymbol: ' ', gutterClass: 'text-text-muted' },
};

/** Displays a unified code diff with line numbers, change summary, and copy action. */
export const DiffViewer: React.FC<DiffViewerProps> = ({
  diff,
  filePath,
  loading = false,
  className = '',
}) => {
  const [copied, setCopied] = useState(false);

  if (loading) {
    return (
      <div className={`space-y-2 rounded-xl border border-border bg-white p-4 shadow-sm ${className}`}>
        <div className="flex items-center justify-between pb-2">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-8 w-20 rounded-[8px]" />
        </div>
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-5/6" />
        <Skeleton className="h-5 w-full" />
      </div>
    );
  }

  const parsed = parseDiff(diff);
  if (parsed.lines.length === 0) {
    return (
      <EmptyState
        title="No changes to show"
        description="There are no code modifications in this patch."
        className={className}
      />
    );
  }

  const displayPath = filePath || parsed.detectedFilePath || 'patch.diff';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(diff);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className={`overflow-hidden rounded-xl border border-border bg-white shadow-sm ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-background-soft px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <FileCode className="h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
          <span className="truncate font-mono text-xs font-medium text-text">{displayPath}</span>
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold">
            <span className="text-success">+{parsed.addedCount}</span>
            <span className="text-critical">{`\u2212${parsed.removedCount}`}</span>
          </span>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? 'Copied diff to clipboard' : 'Copy diff to clipboard'}
          className="inline-flex items-center gap-1.5 rounded-[8px] border border-border bg-white px-2.5 py-1 text-xs font-medium text-text transition-colors hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
              <span className="text-success">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      <div className="max-w-full overflow-x-auto">
        <table className="w-full border-collapse font-mono text-xs">
          <tbody>
            {parsed.lines.map((line, idx) => {
              const { rowClass, gutterSymbol, gutterClass } = ROW_STYLES[line.type];
              return (
                <tr key={idx} className={`leading-relaxed ${rowClass}`}>
                  <td aria-hidden="true" className="w-10 select-none border-r border-border/60 px-2 text-right text-text-muted tabular-nums">
                    {line.oldLineNumber ?? ''}
                  </td>
                  <td aria-hidden="true" className="w-10 select-none border-r border-border/60 px-2 text-right text-text-muted tabular-nums">
                    {line.newLineNumber ?? ''}
                  </td>
                  <td aria-hidden="true" className={`w-6 select-none text-center ${gutterClass}`}>
                    {gutterSymbol}
                  </td>
                  <td className="whitespace-pre px-2 py-0.5">
                    <code>{line.content || ' '}</code>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
