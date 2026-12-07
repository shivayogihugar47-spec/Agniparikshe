'use client';

import React, { useId, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Finding } from '../types';
import { FindingFixTab } from './FindingFixTab';
import { FindingOverviewTab } from './FindingOverviewTab';
import { FindingProofTab } from './FindingProofTab';
import { FindingVerifyTab } from './FindingVerifyTab';
import { SeverityBadge } from './SeverityBadge';
import { StatusBadge } from './StatusBadge';

export type FindingDetailTab = 'overview' | 'proof' | 'fix' | 'verify';
export type FindingDetailBusyAction = 'attack' | 'fix' | 'ignore' | null;

export interface FindingDetailProps {
  finding: Finding;
  onAttack?: () => Promise<void> | void;
  onGenerateFix?: () => Promise<void> | void;
  onIgnore?: (reason: string) => Promise<void> | void;
  busy?: FindingDetailBusyAction;
  error?: string | null;
  onRetry?: () => void;
  titleId?: string;
  className?: string;
}

const TABS: readonly { id: FindingDetailTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'proof', label: 'Proof' },
  { id: 'fix', label: 'Fix' },
  { id: 'verify', label: 'Verify' },
];

/** Tabbed inspection view for a single security finding. */
export const FindingDetail: React.FC<FindingDetailProps> = ({
  finding,
  onAttack,
  onGenerateFix,
  onIgnore,
  busy = null,
  error = null,
  onRetry,
  titleId,
  className = '',
}) => {
  const [activeTab, setActiveTab] = useState<FindingDetailTab>('overview');
  const baseId = useId();
  const tabRefs = useRef<Partial<Record<FindingDetailTab, HTMLButtonElement | null>>>({});

  const handleTabKeyDown = (event: React.KeyboardEvent, idx: number) => {
    const keyMap: Record<string, number> = {
      ArrowRight: (idx + 1) % TABS.length,
      ArrowLeft: (idx - 1 + TABS.length) % TABS.length,
      Home: 0,
      End: TABS.length - 1,
    };
    const nextIdx = keyMap[event.key];
    if (nextIdx === undefined) return;
    event.preventDefault();
    const nextTab = TABS[nextIdx].id;
    setActiveTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  const activeTabId = `${baseId}-tab-${activeTab}`;
  const panelId = `${baseId}-panel`;

  return (
    <div className={`space-y-5 ${className}`}>
      <div className="space-y-3 border-b border-border pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={finding.severity} />
          <StatusBadge status={finding.status} />
          <span className="rounded-md border border-border bg-background-soft px-2 py-0.5 font-mono text-[11px] text-text-muted">
            {finding.cwe}
          </span>
          <span className="rounded-md border border-border bg-background-soft px-2 py-0.5 font-mono text-[11px] text-text-muted">
            {finding.owasp}
          </span>
        </div>
        <h2 id={titleId} className="text-lg font-bold leading-snug text-text">
          {finding.title}
        </h2>
        <div className="truncate font-mono text-xs text-text-muted">
          {finding.filePath}:{finding.startLine}-{finding.endLine}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-critical/30 bg-critical-tint p-3.5 text-xs font-medium text-critical"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="rounded-[8px] border border-critical/30 bg-white px-2.5 py-1 text-xs font-medium text-critical hover:bg-critical-tint/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              Retry
            </button>
          )}
        </div>
      )}

      <div role="tablist" aria-label="Finding detail sections" className="flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map((tab, idx) => {
          const isSelected = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              ref={(el) => { tabRefs.current[tab.id] = el; }}
              id={`${baseId}-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={panelId}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`shrink-0 border-b-2 px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                isSelected ? 'border-brand text-brand' : 'border-transparent text-text-muted hover:text-text'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div id={panelId} role="tabpanel" aria-labelledby={activeTabId}>
        {activeTab === 'overview' && <FindingOverviewTab finding={finding} onIgnore={onIgnore} busy={busy === 'ignore'} />}
        {activeTab === 'proof' && <FindingProofTab finding={finding} onAttack={onAttack} busy={busy === 'attack'} />}
        {activeTab === 'fix' && <FindingFixTab finding={finding} onGenerateFix={onGenerateFix} busy={busy === 'fix'} />}
        {activeTab === 'verify' && <FindingVerifyTab finding={finding} />}
      </div>
    </div>
  );
};
