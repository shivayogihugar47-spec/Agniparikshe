'use client';

import React, { useState } from 'react';
import { Check, Copy, Wrench } from 'lucide-react';
import { Finding } from '../types';
import { ChecklistItem } from './ChecklistItem';
import { CodeSnippet } from './CodeSnippet';
import { DiffViewer } from './DiffViewer';
import { EmptyState } from './EmptyState';
import { Skeleton } from './Skeleton';

export interface FindingFixTabProps {
  finding: Finding;
  onGenerateFix?: () => Promise<void> | void;
  busy?: boolean;
}

/** Fix tab displaying the code patch, manual checklist, and AI guardrails. */
export const FindingFixTab: React.FC<FindingFixTabProps> = ({
  finding,
  onGenerateFix,
  busy = false,
}) => {
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  if (busy) {
    return (
      <div aria-live="polite" className="space-y-3 rounded-xl border border-border bg-white p-4">
        <p className="text-sm font-medium text-brand">Preparing a fix for this finding...</p>
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-14 w-full rounded-xl" />
      </div>
    );
  }

  const patch = finding.patch;
  if (!patch) {
    const isConfirmed = finding.status === 'confirmed';
    return (
      <EmptyState
        title="No fix yet"
        description="We can prepare a fix for confirmed problems"
        action={
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => void onGenerateFix?.()}
              disabled={!isConfirmed || !onGenerateFix}
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-brand px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
            >
              <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Generate fix</span>
            </button>
            {!isConfirmed && (
              <p className="text-xs text-text-muted">
                Confirm this finding with an attack before generating a fix.
              </p>
            )}
          </div>
        }
      />
    );
  }

  const handleCopyPrompt = async () => {
    if (!patch.saferPrompt) return;
    try {
      await navigator.clipboard.writeText(patch.saferPrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      setCopiedPrompt(false);
    }
  };

  const hasGuardrails = Boolean(patch.saferPrompt || patch.rulesFile || patch.regressionTest);

  return (
    <div className="space-y-6">
      <DiffViewer diff={patch.diff} filePath={patch.filesChanged[0]} />

      {patch.userActions.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">
            Do this yourself
          </h3>
          <div className="space-y-2">
            {patch.userActions.map((action, idx) => (
              <ChecklistItem
                key={action}
                text={action}
                done={Boolean(checkedSteps[idx])}
                onToggle={() => setCheckedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }))}
              />
            ))}
          </div>
        </div>
      )}

      {hasGuardrails && (
        <div className="space-y-4 border-t border-border pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">
            Stop your AI from repeating this
          </h3>

          {patch.saferPrompt && (
            <div className="space-y-2 rounded-xl border border-border bg-background-soft p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-text">Safer prompt</span>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  aria-label={copiedPrompt ? 'Copied safer prompt' : 'Copy safer prompt'}
                  className="inline-flex items-center gap-1 rounded-[8px] border border-border bg-white px-2.5 py-1 text-xs font-medium text-text hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  {copiedPrompt ? <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />}
                  <span>{copiedPrompt ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <p className="text-xs leading-relaxed text-text">{patch.saferPrompt}</p>
            </div>
          )}

          {patch.rulesFile && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-text">Rules file</div>
              <CodeSnippet code={patch.rulesFile.content} filePath={patch.rulesFile.fileName} />
              <p className="text-xs text-text-muted">
                Add this file to your project so tools like Cursor and Copilot follow it.
              </p>
            </div>
          )}

          {patch.regressionTest && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-text">Regression test</div>
              <CodeSnippet code={patch.regressionTest.content} filePath={patch.regressionTest.fileName} />
              <p className="text-xs text-text-muted">
                This test fails if the flaw ever comes back.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
