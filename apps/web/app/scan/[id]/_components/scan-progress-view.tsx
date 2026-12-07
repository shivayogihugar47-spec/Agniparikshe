'use client';

import { PipelineStepper } from '@agniparikshe/ui';
import type { Scan, ScanStatus } from '@agniparikshe/ui';
import { GitCommit, Loader2 } from 'lucide-react';

// Sample activity log text for preview until real-time backend logs are connected.
const SAMPLE_STAGE_LOGS: Record<Exclude<ScanStatus, 'completed' | 'failed'>, readonly string[]> = {
  queued: [
    'Waiting for an available security runner',
    'Preparing repository metadata check',
    'Checking sandbox container pool',
    'Verifying scan configuration defaults',
    'Allocating isolated workspace quota',
    'Queued ahead of background maintenance jobs',
  ],
  scanning: [
    'Cloning repository at requested commit',
    'Indexed 42 source files across workspace',
    'Found 14 API routes and 6 middleware handlers',
    'Mapping database queries and session helpers',
    'Flagged 3 candidate authorization boundaries',
    'Handing candidate list to sandbox builder',
  ],
  building_sandbox: [
    'Creating isolated sandbox copy of the app',
    'Installing workspace dependencies inside sandbox',
    'Starting local test database container',
    'Seeding non-production test user accounts',
    'Checking sandbox HTTP server health on port 4000',
    'Sandbox ready for live exploit verification',
  ],
  attacking: [
    'Loading candidate security checks against sandbox',
    'Logging in as test User A to get session token',
    'Testing /api/orders/:id for missing ownership check',
    'Testing /api/users/search for SQL injection vectors',
    'Checking outgoing webhook URL validation rules',
    'Recording verified HTTP attack traces',
  ],
  fixing: [
    'Generating minimal code patch for confirmed IDOR',
    'Adding userId ownership filter to database query',
    'Parameterizing SQL search query inputs',
    'Checking TypeScript types after patch edits',
    'Drafting safer AI rules and regression tests',
    'Sending patched build to verification stage',
  ],
  verifying: [
    'Rebuilding sandbox copy with proposed patches',
    'Replaying original /api/orders/1042 attack as User A',
    'Confirmed server now blocks access with 404',
    'Replaying SQL injection payload against search filter',
    'Confirmed database query safely binds parameters',
    'Finalizing security score and audit report',
  ],
};

const STAGE_SUMMARY: Record<Exclude<ScanStatus, 'completed' | 'failed'>, string> = {
  queued: 'Your scan is in line and will start in a moment.',
  scanning: 'Scanning your repository files to locate possible security flaws.',
  building_sandbox: 'Spinning up an isolated copy of your app so tests never touch production.',
  attacking: 'Running safe attacks against the sandbox to prove which issues are real.',
  fixing: 'Writing code fixes for the problems confirmed during testing.',
  verifying: 'Re-running the attacks against the fixed code to prove the holes are closed.',
};

interface ScanProgressViewProps {
  scan: Scan;
}

export function ScanProgressView({ scan }: ScanProgressViewProps) {
  const activeKey =
    scan.status === 'completed' || scan.status === 'failed' ? 'scanning' : scan.status;
  const logLines = SAMPLE_STAGE_LOGS[activeKey];
  const stageMessage = STAGE_SUMMARY[activeKey];

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-3 border-b border-border pb-4 sm:flex-row sm:items-center">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand">
              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              <span>Scan in progress</span>
            </div>
            <h1 className="truncate font-mono text-sm font-semibold text-text sm:text-base">
              {scan.repoUrl}
            </h1>
          </div>
          <div className="inline-flex items-center gap-1.5 self-start rounded-lg border border-border bg-background-soft px-2.5 py-1 font-mono text-xs text-text-muted sm:self-center">
            <GitCommit className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{scan.commitSha.slice(0, 7)}</span>
          </div>
        </div>

        <div className="mt-5">
          <PipelineStepper status={scan.status} />
        </div>

        <p aria-live="polite" className="mt-5 text-sm font-medium text-text">
          {stageMessage}
        </p>
      </div>

      <div className="rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-text">Live activity log</h2>
          <span className="rounded-full border border-border bg-background-soft px-2.5 py-0.5 text-[11px] font-medium text-text-muted">
            Sample preview log
          </span>
        </div>
        <ul className="space-y-2 rounded-lg border border-border bg-background-soft p-3.5 font-mono text-xs text-text">
          {logLines.map((line, index) => (
            <li key={line} className="flex items-start gap-2.5">
              <span className="select-none text-text-muted">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
