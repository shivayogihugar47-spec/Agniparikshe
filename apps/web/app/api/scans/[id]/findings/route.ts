import { connection } from 'next/server';
import { getOwner, requireOwner } from '@/lib/server/owner';
import { getScanRecord, resolvedFindings } from '@/lib/server/store';

/** Return just the findings for a scan. 404 for missing or other-owner scans. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;

  const owner = await getOwner(request);
  const unauthorized = requireOwner();
  if (unauthorized) return unauthorized;

  const record = await getScanRecord(id);
  if (!record || record.owner !== owner) {
    return Response.json({ error: 'Scan not found.' }, { status: 404 });
  }

  return Response.json(resolvedFindings(record));
}
