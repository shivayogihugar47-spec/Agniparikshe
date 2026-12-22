'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, GitPullRequest, Loader2, Shield } from 'lucide-react';
import { exportReport, openFixPr } from '@/lib/api/client';

interface ReportActionsProps {
  scanId: string;
  showBadge: boolean;
  onToggleBadge: () => void;
}

const EXPORT_FORMATS = ['JSON', 'SARIF', 'Markdown'] as const;

function triggerFileDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function ReportActions({ scanId, showBadge, onToggleBadge }: ReportActionsProps) {
  const [prLoading, setPrLoading] = useState(false);
  const [prUrl, setPrUrl] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setExportOpen(false);
    };
    window.addEventListener('mousedown', onMouseDown);
    return () => window.removeEventListener('mousedown', onMouseDown);
  }, [exportOpen]);

  const handleOpenPr = async () => {
    setPrLoading(true);
    setNotice(null);
    try {
      const res = await openFixPr(scanId);
      setPrUrl(res.prUrl);
      setNotice({ kind: 'ok', text: 'Fix pull request opened.' });
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Could not open pull request.' });
    } finally {
      setPrLoading(false);
    }
  };

  const handleExport = async (format: string) => {
    setExportOpen(false);
    setExportLoading(true);
    setNotice(null);
    try {
      const result = await exportReport(scanId, format.toLowerCase());
      triggerFileDownload(result.filename, result.content);
      setNotice({ kind: 'ok', text: `Download started: ${result.filename}` });
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Could not export report.' });
    } finally {
      setExportLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleOpenPr}
          disabled={prLoading}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-[8px] bg-brand px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 sm:min-h-0"
        >
          {prLoading ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <GitPullRequest className="h-4 w-4" aria-hidden="true" />}
          <span>{prLoading ? 'Opening PR...' : 'Open fix PR'}</span>
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setExportOpen((o) => !o)}
            disabled={exportLoading}
            aria-expanded={exportOpen}
            aria-haspopup="menu"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-border bg-white px-3.5 py-2 text-sm font-medium text-text shadow-xs transition-colors hover:bg-background-soft disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 sm:min-h-0"
          >
            <Download className="h-4 w-4 text-text-muted" aria-hidden="true" />
            <span>{exportLoading ? 'Exporting...' : 'Export report'}</span>
            <ChevronDown className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
          </button>

          {exportOpen && (
            <div role="menu" className="absolute left-0 z-20 mt-1.5 w-36 rounded-lg border border-border bg-white py-1 shadow-md">
              {EXPORT_FORMATS.map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  role="menuitem"
                  onClick={() => handleExport(fmt)}
                  className="block w-full px-3 py-1.5 text-left text-xs font-medium text-text hover:bg-background-soft focus-visible:bg-background-soft focus-visible:outline-none"
                >
                  Export {fmt}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleBadge}
          aria-expanded={showBadge}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-border bg-white px-3.5 py-2 text-sm font-medium text-text shadow-xs transition-colors hover:bg-background-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 sm:min-h-0"
        >
          <Shield className="h-4 w-4 text-brand" aria-hidden="true" />
          <span>README badge</span>
        </button>
      </div>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className={`flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
            notice.kind === 'ok' ? 'border-success/30 bg-success-tint text-success' : 'border-critical/30 bg-critical-tint text-critical'
          }`}
        >
          <span>{notice.text}</span>
          {notice.kind === 'ok' && prUrl && (
            <a href={prUrl} target="_blank" rel="noopener noreferrer" className="underline hover:opacity-80">
              {prUrl}
            </a>
          )}
        </div>
      )}
    </div>
  );
}
