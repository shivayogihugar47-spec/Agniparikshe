'use client';

import Link from 'next/link';
import { PipelineStepper } from '@agniparikshe/ui';
import type { Finding, Scan } from '@agniparikshe/ui';
import { AlertCircle, ArrowRight } from 'lucide-react';
import { FindingList } from './finding-list';

interface ScanFailedViewProps {
  scan: Scan;
  selectedFindingId: string | null;
  onSelectFinding: (finding: Finding) => void;
}

export function ScanFailedView({
  scan,
  selectedFindingId,
  onSelectFinding,
}: ScanFailedViewProps) {
  return (
    <section className="space-y-6">
      <div
        role="alert"
        className="rounded-xl border border-critical/30 bg-critical-tint/50 p-6 shadow-sm"
      >
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-critical-tint text-critical">
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-text">
                The scan could not finish
              </h1>
              <p className="mt-1 text-sm text-text-muted">
                Failed stage: <span className="font-mono font-medium text-text">{scan.status}</span>.{' '}
                Repository: <span className="font-mono text-xs">{scan.repoUrl}</span>
              </p>
            </div>
          </div>

          <Link
            href="/scan/new"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-[8px] bg-brand px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            <span>Start a new scan</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-5 rounded-xl bg-white p-4">
          <PipelineStepper status={scan.status} />
        </div>
      </div>

      {scan.findings.length > 0 && (
        <div className="space-y-3 rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
          <div className="rounded-lg border border-high/30 bg-high-tint px-3.5 py-2 text-xs font-medium text-high">
            Showing partial results collected before the scan stopped.
          </div>
          <FindingList
            findings={scan.findings}
            totalCount={scan.findings.length}
            selectedFindingId={selectedFindingId}
            onSelectFinding={onSelectFinding}
          />
        </div>
      )}
    </section>
  );
}
