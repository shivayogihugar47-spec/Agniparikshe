'use client';

import React, { useId, useState } from 'react';
import { Finding } from '../types';
import { formatMaskedBody } from '../lib/mask-secrets';
import { CodeSnippet } from './CodeSnippet';

export interface FindingOverviewTabProps {
  finding: Finding;
  onIgnore?: (reason: string) => Promise<void> | void;
  busy?: boolean;
}

/** Overview tab showing plain-language flaw details, code evidence, and ignore action. */
export const FindingOverviewTab: React.FC<FindingOverviewTabProps> = ({
  finding,
  onIgnore,
  busy = false,
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const reasonId = useId();
  const maskedEvidence = formatMaskedBody(finding.evidenceSnippet);

  const handleConfirmIgnore = () => {
    const trimmed = reason.trim();
    if (!trimmed) {
      setValidationError('Please enter a reason before ignoring this finding.');
      return;
    }
    setValidationError(null);
    void onIgnore?.(trimmed);
  };

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">
          What is wrong
        </h3>
        <p className="text-sm leading-relaxed text-text">{finding.explanation}</p>
      </div>

      <div className="space-y-1.5">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">
          Why it is dangerous
        </h3>
        <p className="text-sm leading-relaxed text-text">{finding.whyDangerous}</p>
      </div>

      {finding.whyAiMakesThis && (
        <div className="space-y-1.5 rounded-xl border border-border bg-background-soft p-3.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">
            Why AI tools make this mistake
          </h3>
          <p className="text-sm leading-relaxed text-text">{finding.whyAiMakesThis}</p>
        </div>
      )}

      <div className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">
          Where it is
        </h3>
        <CodeSnippet
          code={maskedEvidence}
          filePath={`${finding.filePath}:${finding.startLine}-${finding.endLine}`}
          startLine={finding.startLine}
        />
      </div>

      {finding.status !== 'ignored' && (
        <div className="border-t border-border pt-4">
          {!confirmOpen ? (
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="min-h-[40px] rounded-[8px] border border-border bg-white px-3.5 py-2 text-xs font-medium text-text shadow-xs transition-colors hover:bg-background-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 sm:min-h-0"
            >
              Ignore this finding
            </button>
          ) : (
            <div className="space-y-3 rounded-xl border border-border bg-background-soft p-4">
              <div className="space-y-1.5">
                <label htmlFor={reasonId} className="block text-xs font-semibold text-text">
                  Reason (required)
                </label>
                <textarea
                  id={reasonId}
                  rows={3}
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder="Explain why this finding can be safely ignored..."
                  className="w-full rounded-[8px] border border-border bg-white p-2.5 text-sm text-text placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                />
                {validationError && (
                  <p role="alert" aria-live="polite" className="text-xs font-medium text-critical">
                    {validationError}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleConfirmIgnore}
                  disabled={busy}
                  className="rounded-[8px] bg-brand px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
                >
                  {busy ? 'Ignoring...' : 'Confirm ignore'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmOpen(false);
                    setValidationError(null);
                  }}
                  disabled={busy}
                  className="rounded-[8px] border border-border bg-white px-3.5 py-2 text-xs font-medium text-text transition-colors hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
