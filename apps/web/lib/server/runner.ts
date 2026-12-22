// server-only code
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scanProject } from '@agniparikshe/core';
import type { ScanStatus } from '@agniparikshe/ui';
import { cloneRepo, readCommitSha } from './clone';
import { parseRepoUrl } from './repo-url';
import { runAttackPhase } from './attack-phase';
import { saveScan, type ScanRecord, type StoredScan } from './store';

const MAX_RUNNING_TOTAL = 2;
const MAX_RUNNING_PER_OWNER = 1;

let runningTotal = 0;
const runningByOwner = new Map<string, number>();
// At most one attack phase runs at a time on this server.
let attackRunning = false;

/** Whether a new scan may start under the current concurrency limits. */
export function canStartScan(owner: string): boolean {
  if (runningTotal >= MAX_RUNNING_TOTAL) return false;
  return (runningByOwner.get(owner) ?? 0) < MAX_RUNNING_PER_OWNER;
}

/**
 * Claim the single attack slot. Returns false when an attack is already
 * running (a scan's attack phase or an on-demand attack), so only one app is
 * ever sandboxed at a time.
 */
export function beginAttack(): boolean {
  if (attackRunning) return false;
  attackRunning = true;
  return true;
}

/** Release the attack slot claimed with beginAttack. */
export function endAttack(): void {
  attackRunning = false;
}

/**
 * Run a scan in the background. Never awaited by the caller, so the HTTP
 * response returns immediately; every error is caught so the server survives.
 */
export function startScanJob(record: ScanRecord): void {
  runningTotal += 1;
  runningByOwner.set(record.owner, (runningByOwner.get(record.owner) ?? 0) + 1);

  void runScan(record)
    .catch((err) => {
      console.error('[scan] background job crashed:', err);
    })
    .finally(() => {
      runningTotal = Math.max(0, runningTotal - 1);
      const left = (runningByOwner.get(record.owner) ?? 1) - 1;
      if (left <= 0) runningByOwner.delete(record.owner);
      else runningByOwner.set(record.owner, left);
    });
}

const KNOWN_MESSAGES = [
  'We could not download this repository.',
  'Downloading this repository took too long.',
  'This repository is too large to scan.',
];

function toUserMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : '';
  if (KNOWN_MESSAGES.some((known) => message.startsWith(known))) return message;
  return 'Something went wrong while scanning this repository. Please try again.';
}

/** Make a path relative to the temp folder so no temp path is stored. */
function toRelative(filePath: string, dest: string): string {
  if (!dest || !filePath.startsWith(dest)) return filePath;
  return filePath.slice(dest.length).replace(/^[\\/]+/, '').replace(/\\/g, '/');
}

/** Defensively strip any occurrence of the temp folder from stored data. */
function scrubScan(scan: StoredScan, dest: string): StoredScan {
  if (!dest) return scan;
  const variants = [dest, dest.replace(/\\/g, '\\\\'), dest.replace(/\\/g, '/')];
  let out = JSON.stringify(scan);
  for (const variant of variants) out = out.split(variant).join('');
  return JSON.parse(out) as StoredScan;
}

/**
 * Run the attack phase for one scan. It never throws: any failure only adds a
 * plain warning and keeps the static findings. Only one phase runs at a time.
 */
async function runAttackStage(
  record: ScanRecord,
  finished: StoredScan,
  dest: string,
): Promise<StoredScan> {
  const warnings = [...(finished.warnings ?? [])];

  if (!beginAttack()) {
    warnings.push(
      'Another scan is already attacking an app on this server, so this scan skipped attacks. Findings stay candidates.',
    );
    return { ...finished, warnings };
  }

  try {
    const setStatus = async (status: ScanStatus): Promise<void> => {
      await saveScan({ ...record, scan: { ...finished, status } });
    };
    return await runAttackPhase(dest, finished, setStatus);
  } catch (err) {
    console.error('[scan] attack phase failed:', err instanceof Error ? err.message : err);
    warnings.push('The attack phase could not finish, so findings stay candidates.');
    return { ...finished, status: 'completed', warnings };
  } finally {
    endAttack();
  }
}

async function runScan(record: ScanRecord): Promise<void> {
  const { scan } = record;
  const scanId = scan.id;
  let dest: string | null = null;

  try {
    await saveScan({ ...record, scan: { ...scan, status: 'scanning' } });

    const parsed = parseRepoUrl(scan.repoUrl);
    if (!parsed) throw new Error('Invalid repository URL.');

    dest = await fs.mkdtemp(path.join(os.tmpdir(), 'agni-scan-'));
    await cloneRepo(parsed.cloneUrl, dest);

    const commitSha = await readCommitSha(dest);
    const result = await scanProject(dest, {
      repoUrl: scan.repoUrl,
      scanId,
      checkRegistry: false,
    });

    let finished: StoredScan = {
      ...result,
      commitSha: commitSha !== 'unknown' ? commitSha : result.commitSha,
      status: 'completed',
      startedAt: scan.startedAt,
      finishedAt: result.finishedAt ?? new Date().toISOString(),
      findings: result.findings.map((finding) => ({
        ...finding,
        filePath: toRelative(finding.filePath, dest as string),
      })),
      warnings: result.warnings ?? [],
    };

    // Attack the app while the clone still exists, then delete it in finally.
    finished = await runAttackStage(record, finished, dest);

    await saveScan({ ...record, scan: scrubScan(finished, dest) });
  } catch (err) {
    console.error('[scan] failed:', err instanceof Error ? err.message : err);
    await saveScan({
      ...record,
      scan: {
        ...scan,
        status: 'failed',
        error: toUserMessage(err),
        finishedAt: new Date().toISOString(),
      },
    }).catch(() => undefined);
  } finally {
    if (dest) await fs.rm(dest, { recursive: true, force: true }).catch(() => undefined);
  }
}
