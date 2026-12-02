'use client';

import React, { useState } from 'react';
import {
  DiffViewer,
  ScoreGauge,
  TraceViewer,
  mockFindingsCompleted,
} from '@agniparikshe/ui';

export default function ScanComponentsDemoPage() {
  const [replayCount, setReplayCount] = useState(0);
  const sampleFinding = mockFindingsCompleted[0];
  const sampleTrace = sampleFinding?.trace;
  const sampleDiff = sampleFinding?.patch?.diff ?? '';
  const sampleFilePath = sampleFinding?.patch?.filesChanged[0];

  return (
    <main className="min-h-screen bg-background-soft px-4 py-6 font-sans text-text sm:px-6 md:p-12">
      <div className="mx-auto max-w-6xl space-y-10">
        <header className="rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col justify-between gap-3 border-b border-border pb-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-text sm:text-2xl">
                Scan Components Internal Demo
              </h1>
              <p className="mt-1 text-sm text-text-muted">
                Preview of ScoreGauge, TraceViewer, and DiffViewer from @agniparikshe/ui.
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background-soft px-3 py-2 text-xs font-medium text-text-muted">
              Internal page for the team. Not linked from the site.
            </div>
          </div>
        </header>

        <section className="space-y-6 rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
          <div>
            <h2 className="text-lg font-semibold text-text">1. ScoreGauge</h2>
            <p className="text-sm text-text-muted">
              Scores 38, 62, and 91 across sm, md, and lg sizes, plus loading state.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-background-soft p-5">
              <ScoreGauge score={38} size="sm" label="Score 38 (sm)" />
            </div>
            <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-background-soft p-5">
              <ScoreGauge score={62} size="md" label="Score 62 (md)" />
            </div>
            <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-background-soft p-5">
              <ScoreGauge score={91} size="lg" label="Score 91 (lg)" />
            </div>
            <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-background-soft p-5">
              <ScoreGauge score={0} size="md" label="Loading state" loading />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-3">
            <div className="flex flex-col items-center rounded-xl border border-border bg-background-soft p-4">
              <ScoreGauge score={38} size="md" label="Score 38 (md)" />
            </div>
            <div className="flex flex-col items-center rounded-xl border border-border bg-background-soft p-4">
              <ScoreGauge score={62} size="lg" label="Score 62 (lg)" />
            </div>
            <div className="flex flex-col items-center rounded-xl border border-border bg-background-soft p-4">
              <ScoreGauge score={91} size="sm" label="Score 91 (sm)" />
            </div>
          </div>
        </section>

        <section className="space-y-6 rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-text">2. TraceViewer</h2>
              <p className="text-sm text-text-muted">
                Sample attack trace with masked secrets, empty state, and loading state.
              </p>
            </div>
            <span className="rounded-md border border-border bg-background-soft px-2.5 py-1 font-mono text-xs text-text-muted">
              Replays completed: {replayCount}
            </span>
          </div>
          <div className="space-y-6">
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
                Sample Attack Trace (mocks.ts)
              </h3>
              <TraceViewer
                trace={sampleTrace}
                onReplayComplete={() => setReplayCount((c) => c + 1)}
              />
            </div>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Undefined Trace (Empty State)
                </h3>
                <TraceViewer trace={undefined} />
              </div>
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Loading State
                </h3>
                <TraceViewer trace={undefined} loading />
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-6 rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
          <div>
            <h2 className="text-lg font-semibold text-text">3. DiffViewer</h2>
            <p className="text-sm text-text-muted">
              Unified patch diff from mocks.ts, empty diff state, and loading state.
            </p>
          </div>
          <div className="space-y-6">
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
                Sample Patch Diff (mocks.ts)
              </h3>
              <DiffViewer diff={sampleDiff} filePath={sampleFilePath} />
            </div>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Empty Diff (Empty State)
                </h3>
                <DiffViewer diff="" />
              </div>
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Loading State
                </h3>
                <DiffViewer diff="" loading />
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
