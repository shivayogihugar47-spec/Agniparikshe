// server-only code
// Temporary file store. This will be replaced by a real database later.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Finding, Scan } from '@agniparikshe/ui';

/** A stored scan: the shared Scan plus any warnings or failure message. */
export interface StoredScan extends Scan {
  warnings?: string[];
  error?: string;
}

export interface ScanRecord {
  scan: StoredScan;
  owner: string;
  ignoredFindingIds: string[];
}

const DATA_DIR = path.join(process.cwd(), '.data', 'scans');
const SCAN_ID_PATTERN = /^scan-[0-9]+-[0-9a-f]{8}$/;
const STALE_AFTER_MS = 10 * 60 * 1000;

/** Create a fresh scan id: "scan-<timestamp>-<8 random hex>". */
export function newScanId(): string {
  return `scan-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
}

function isValidScanId(id: string): boolean {
  return SCAN_ID_PATTERN.test(id);
}

async function ensureDir(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

/** Write atomically: write to a temp file, then rename over the target. */
async function writeAtomic(file: string, contents: string): Promise<void> {
  const temp = `${file}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  await fs.writeFile(temp, contents, 'utf8');
  await fs.rename(temp, file);
}

/**
 * If a scan was left in a running state by a server restart, report it as
 * failed instead of showing a scan that will never finish.
 */
function applyStale(record: ScanRecord): ScanRecord {
  const { scan } = record;
  if (scan.status !== 'scanning' && scan.status !== 'queued') return record;

  const started = Date.parse(scan.startedAt);
  if (!Number.isFinite(started) || Date.now() - started <= STALE_AFTER_MS) {
    return record;
  }
  return {
    ...record,
    scan: {
      ...scan,
      status: 'failed',
      error: 'This scan was interrupted. Please start it again.',
      finishedAt: scan.finishedAt ?? new Date().toISOString(),
    },
  };
}

export async function saveScan(record: ScanRecord): Promise<void> {
  const id = record.scan.id;
  if (!isValidScanId(id)) throw new Error('Invalid scan id');
  await ensureDir();
  await writeAtomic(path.join(DATA_DIR, `${id}.json`), JSON.stringify(record));
}

export async function getScanRecord(id: string): Promise<ScanRecord | null> {
  if (!isValidScanId(id)) return null;
  let raw: string;
  try {
    raw = await fs.readFile(path.join(DATA_DIR, `${id}.json`), 'utf8');
  } catch {
    return null;
  }
  try {
    return applyStale(JSON.parse(raw) as ScanRecord);
  } catch {
    return null;
  }
}

export async function listScanRecords(owner: string): Promise<ScanRecord[]> {
  let names: string[];
  try {
    names = await fs.readdir(DATA_DIR);
  } catch {
    return [];
  }

  const records: ScanRecord[] = [];
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    const id = name.slice(0, -'.json'.length);
    const record = await getScanRecord(id);
    if (record && record.owner === owner) records.push(record);
  }
  return records;
}

export async function updateScanRecord(
  id: string,
  patch: Partial<ScanRecord>,
): Promise<ScanRecord | null> {
  const existing = await getScanRecord(id);
  if (!existing) return null;

  const merged: ScanRecord = {
    ...existing,
    ...patch,
    scan: patch.scan ?? existing.scan,
  };
  await ensureDir();
  await writeAtomic(path.join(DATA_DIR, `${id}.json`), JSON.stringify(merged));
  return merged;
}

/** Return a record's findings with the ignored ones flagged as "ignored". */
export function resolvedFindings(record: ScanRecord): Finding[] {
  const ignored = new Set(record.ignoredFindingIds);
  return record.scan.findings.map((finding) =>
    ignored.has(finding.id) ? { ...finding, status: 'ignored' } : finding,
  );
}
