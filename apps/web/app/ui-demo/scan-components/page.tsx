'use client';

import React, { useState } from 'react';
import {
  DiffViewer,
  FindingCard,
  PipelineStepper,
  ScoreGauge,
  TraceViewer,
  mockFindingsCompleted,
} from '@agniparikshe/ui';
import type { ScanStatus } from '@agniparikshe/ui';

const SCORE_DEMOS = [
  { score: 38, size: 'sm' as const, label: 'Score 38 (sm)' },
  { score: 62, size: 'md' as const, label: 'Score 62 (md)' },
  { score: 91, size: 'lg' as const, label: 'Score 91 (lg)' },
  { score: 38, size: 'md' as const, label: 'Score 38 (md)' },
  { score: 62, size: 'lg' as const, label: 'Score 62 (lg)' },
  { score: 91, size: 'sm' as const, label: 'Score 91 (sm)' },
];

const PIPELINE_STATUSES: readonly ScanStatus[] = [
  'queued',
  'scanning',
  'building_sandbox',
  'attacking',
  'fixing',
  'verifying',
  'completed',
  'failed',
];

const SEVERITY_SAMPLE_IDS = ['fnd-idor-01', 'fnd-sqli-03', 'fnd-pkg-04', 'fnd-rate-05'];

export default function ScanComponentsDemoPage() {
  const [replayCount, setReplayCount] = useState(0);
  const [selectedFindingId, setSelectedFindingId] = useState<string>('fnd-idor-01');
  const sampleFinding = mockFindingsCompleted[0];
  const severityFindings = mockFindingsCompleted.filter((f) => SEVERITY_SAMPLE_IDS.includes(f.id));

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
                Preview of ScoreGauge, TraceViewer, DiffViewer, PipelineStepper, and FindingCard from @agniparikshe/ui.
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background-soft px-3 py-2 text-xs font-medium text-text-muted">
              Internal page for the team. Not linked from the site.
            </div>
          </div>
        </header>

        <section className="space-y-4 rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-semibold text-text">1. ScoreGauge</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SCORE_DEMOS.slice(0, 3).map((item) => (
              <div key={item.label} className="flex flex-col items-center justify-center rounded-xl border border-border bg-background-soft p-5">
                <ScoreGauge score={item.score} size={item.size} label={item.label} />
              </div>
            ))}
            <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-background-soft p-5">
              <ScoreGauge score={0} size="md" label="Loading state" loading />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-3">
            {SCORE_DEMOS.slice(3).map((item) => (
              <div key={item.label} className="flex flex-col items-center rounded-xl border border-border bg-background-soft p-4">
                <ScoreGauge score={item.score} size={item.size} label={item.label} />
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4 rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-text">2. TraceViewer</h2>
            <span className="rounded-md border border-border bg-background-soft px-2.5 py-1 font-mono text-xs text-text-muted">
              Replays completed: {replayCount}
            </span>
          </div>
          <TraceViewer trace={sampleFinding?.trace} onReplayComplete={() => setReplayCount((c) => c + 1)} />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <TraceViewer trace={undefined} />
            <TraceViewer trace={undefined} loading />
          </div>
        </section>

        <section className="space-y-4 rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-semibold text-text">3. DiffViewer</h2>
          <DiffViewer diff={sampleFinding?.patch?.diff ?? ''} filePath={sampleFinding?.patch?.filesChanged[0]} />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <DiffViewer diff="" />
            <DiffViewer diff="" loading />
          </div>
        </section>

        <section className="space-y-4 rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
          <div>
            <h2 className="text-lg font-semibold text-text">4. PipelineStepper (All Statuses)</h2>
            <p className="text-sm text-text-muted">Every scan stage from queued to completed and failed.</p>
          </div>
          <div className="space-y-4">
            {PIPELINE_STATUSES.map((st) => (
              <div key={st} className="space-y-1.5">
                <div className="font-mono text-xs font-semibold text-text-muted">status=&quot;{st}&quot;</div>
                <PipelineStepper status={st} />
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4 rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
          <div>
            <h2 className="text-lg font-semibold text-text">5. FindingCard (Each Severity, Selected &amp; Unselected)</h2>
            <p className="text-sm text-text-muted">Click any card to toggle which one is selected.</p>
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {severityFindings.map((finding) => (
              <FindingCard
                key={finding.id}
                finding={finding}
                selected={finding.id === selectedFindingId}
                onSelect={(item) => setSelectedFindingId(item.id)}
              />
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
