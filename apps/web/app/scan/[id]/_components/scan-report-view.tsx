'use client';

import { useState } from 'react';
import type { Finding, Scan } from '@agniparikshe/ui';
import {
  FindingFilters,
  type SeverityFilter,
  type StatusFilter,
} from './finding-filters';
import { FindingList } from './finding-list';
import { ReportHeader } from './report-header';

interface ScanReportViewProps {
  scan: Scan;
  selectedFindingId: string | null;
  onSelectFinding: (finding: Finding) => void;
}

export function ScanReportView({
  scan,
  selectedFindingId,
  onSelectFinding,
}: ScanReportViewProps) {
  const [query, setQuery] = useState('');
  const [severity, setSeverity] = useState<SeverityFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('all');

  const normalizedQuery = query.trim().toLowerCase();
  const filteredFindings = scan.findings.filter((item) => {
    if (severity !== 'all' && item.severity !== severity) return false;
    if (status !== 'all' && item.status !== status) return false;
    if (normalizedQuery) {
      const matchesTitle = item.title.toLowerCase().includes(normalizedQuery);
      const matchesPath = item.filePath.toLowerCase().includes(normalizedQuery);
      if (!matchesTitle && !matchesPath) return false;
    }
    return true;
  });

  const clearFilters = () => {
    setQuery('');
    setSeverity('all');
    setStatus('all');
  };

  return (
    <section className="space-y-6">
      <ReportHeader scan={scan} />
      <FindingFilters
        query={query}
        severity={severity}
        status={status}
        shownCount={filteredFindings.length}
        totalCount={scan.findings.length}
        onQueryChange={setQuery}
        onSeverityChange={setSeverity}
        onStatusChange={setStatus}
        onClear={clearFilters}
      />
      <FindingList
        findings={filteredFindings}
        totalCount={scan.findings.length}
        selectedFindingId={selectedFindingId}
        onSelectFinding={onSelectFinding}
        onClearFilters={clearFilters}
      />
    </section>
  );
}
