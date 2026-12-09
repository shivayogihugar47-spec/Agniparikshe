'use client';

import { useEffect, useId, useRef } from 'react';
import { FindingDetail } from '@agniparikshe/ui';
import type { Finding, FindingDetailBusyAction } from '@agniparikshe/ui';
import { X } from 'lucide-react';

interface FindingDrawerProps {
  finding: Finding | null;
  open: boolean;
  onClose: () => void;
  onAttack?: () => Promise<void> | void;
  onGenerateFix?: () => Promise<void> | void;
  onIgnore?: (reason: string) => Promise<void> | void;
  busy?: FindingDetailBusyAction;
  error?: string | null;
  onRetry?: () => void;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function FindingDrawer({
  finding,
  open,
  onClose,
  onAttack,
  onGenerateFix,
  onIgnore,
  busy = null,
  error = null,
  onRetry,
}: FindingDrawerProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open || !finding) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const frameId = requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;

      const focusables = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      );
      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus();
    };
  }, [open, finding, onClose]);

  if (!open || !finding) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-stone-950/40 backdrop-blur-[1px] transition-opacity duration-150 motion-reduce:transition-none"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 flex h-full w-full flex-col border-l border-border bg-white shadow-xl animate-in slide-in-from-right duration-200 motion-reduce:animate-none sm:w-[560px] sm:max-w-[560px]"
      >
        <div className="flex items-center justify-between border-b border-border bg-background-soft px-5 py-3.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">
            Finding details
          </span>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[8px] border border-border bg-white text-text-muted transition-colors hover:bg-stone-100 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:min-h-[32px] sm:min-w-[32px]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          <FindingDetail
            key={finding.id}
            finding={finding}
            titleId={titleId}
            onAttack={onAttack}
            onGenerateFix={onGenerateFix}
            onIgnore={onIgnore}
            busy={busy}
            error={error}
            onRetry={onRetry}
          />
        </div>
      </div>
    </div>
  );
}
