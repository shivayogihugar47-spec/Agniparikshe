import React from 'react';
import { Clock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Finding } from '../types';
import { EmptyState } from './EmptyState';

export interface FindingVerifyTabProps {
  finding: Finding;
}

/** Verify tab showing whether re-running the exploit attack passed or failed after patching. */
export const FindingVerifyTab: React.FC<FindingVerifyTabProps> = ({ finding }) => {
  const patch = finding.patch;
  if (!patch) {
    return <EmptyState title="Nothing to verify yet" description="Generate a fix first" />;
  }

  if (patch.verification === 'verified') {
    const beforeMessage =
      finding.trace?.checkerMessage ??
      'The original attack succeeded against the unpatched code.';

    return (
      <div className="space-y-4">
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-success/30 bg-success-tint p-3.5 text-sm font-medium text-success"
        >
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Fix verified: the same attack is now blocked.</span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 rounded-xl border border-critical/30 bg-critical-tint/40 p-3.5">
            <div className="text-xs font-semibold text-critical">Before</div>
            <p className="text-xs leading-relaxed text-text">{beforeMessage}</p>
          </div>
          <div className="space-y-1.5 rounded-xl border border-success/30 bg-success-tint/40 p-3.5">
            <div className="text-xs font-semibold text-success">After</div>
            <p className="text-xs leading-relaxed text-text">
              The same attack was run again and failed.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (patch.verification === 'failed') {
    return (
      <div
        role="alert"
        className="flex items-start gap-2.5 rounded-xl border border-critical/30 bg-critical-tint p-4 text-sm font-medium text-critical"
      >
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>The fix did not stop the attack. Review the fix.</span>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-border bg-background-soft p-4 text-sm text-text-muted">
      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
      <span>Verification is waiting. We re-run the same attack after the fix is applied.</span>
    </div>
  );
};
