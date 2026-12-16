import { connection } from 'next/server';
import type { Scan, Severity } from '@agniparikshe/ui';
import { getOwner, requireOwner } from '@/lib/server/owner';
import { parseRepoUrl } from '@/lib/server/repo-url';
import { canStartScan, startScanJob } from '@/lib/server/runner';
import {
  listScanRecords,
  newScanId,
  resolvedFindings,
  saveScan,
  type ScanRecord,
} from '@/lib/server/store';

const EMPTY_COUNTS: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };

interface ScanRequestBody {
  repoUrl?: unknown;
  confirmedOwnership?: unknown;
}

/** Submit a new scan for a public GitHub repository. */
export async function POST(request: Request) {
  let body: ScanRequestBody | null = null;
  try {
    body = (await request.json()) as ScanRequestBody;
  } catch {
    body = null;
  }

  const repoInput = typeof body?.repoUrl === 'string' ? body.repoUrl : '';
  const parsed = parseRepoUrl(repoInput);
  if (!parsed) {
    return Response.json(
      { error: 'Enter a link like https://github.com/owner/repo' },
      { status: 400 },
    );
  }

  if (body?.confirmedOwnership !== true) {
    return Response.json(
      { error: 'Please confirm that you own this repository or have permission to test it.' },
      { status: 400 },
    );
  }

  const owner = await getOwner(request);
  const unauthorized = requireOwner();
  if (unauthorized) return unauthorized;

  if (!canStartScan(owner)) {
    return Response.json(
      { error: 'You already have a scan running. Please wait for it to finish and try again.' },
      { status: 429 },
    );
  }

  const scan: Scan = {
    id: newScanId(),
    repoUrl: `https://github.com/${parsed.owner}/${parsed.repo}`,
    commitSha: '',
    status: 'queued',
    score: 0,
    startedAt: new Date().toISOString(),
    counts: { ...EMPTY_COUNTS },
    findings: [],
  };

  const record: ScanRecord = { scan, owner, ignoredFindingIds: [] };
  await saveScan(record);
  startScanJob(record);

  return Response.json(scan, { status: 202 });
}

/** List the signed-in owner's scans, newest first. */
export async function GET(request: Request) {
  await connection();

  const owner = await getOwner(request);
  const unauthorized = requireOwner();
  if (unauthorized) return unauthorized;

  const records = await listScanRecords(owner);
  const scans = records
    .sort((a, b) => Date.parse(b.scan.startedAt) - Date.parse(a.scan.startedAt))
    .map((record) => ({ ...record.scan, findings: resolvedFindings(record) }));

  return Response.json(scans);
}
