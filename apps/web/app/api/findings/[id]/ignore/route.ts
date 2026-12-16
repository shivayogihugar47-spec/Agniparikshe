import type { Finding } from '@agniparikshe/ui';
import { getOwner, requireOwner } from '@/lib/server/owner';
import { getScanRecord, updateScanRecord } from '@/lib/server/store';

// Finding ids look like "<scanId>-<ruleId>-<n>"; the scan id has a fixed shape.
const SCAN_ID_IN_FINDING = /^(scan-[0-9]+-[0-9a-f]{8})-/;

interface IgnoreRequestBody {
  reason?: unknown;
}

/** Mark a finding as ignored with a short audit reason. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let body: IgnoreRequestBody | null = null;
  try {
    body = (await request.json()) as IgnoreRequestBody;
  } catch {
    body = null;
  }

  const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
  if (!reason) {
    return Response.json(
      { error: 'Please give a short reason for ignoring this finding.' },
      { status: 400 },
    );
  }
  if (reason.length > 500) {
    return Response.json(
      { error: 'The reason must be 500 characters or fewer.' },
      { status: 400 },
    );
  }

  const owner = await getOwner(request);
  const unauthorized = requireOwner();
  if (unauthorized) return unauthorized;

  const match = SCAN_ID_IN_FINDING.exec(id);
  const record = match ? await getScanRecord(match[1]) : null;
  const finding = record?.scan.findings.find((item) => item.id === id);
  if (!record || record.owner !== owner || !finding) {
    return Response.json({ error: 'Finding not found.' }, { status: 404 });
  }

  if (!record.ignoredFindingIds.includes(id)) {
    await updateScanRecord(record.scan.id, {
      ignoredFindingIds: [...record.ignoredFindingIds, id],
    });
  }

  const updated: Finding = { ...finding, status: 'ignored' };
  return Response.json(updated);
}
