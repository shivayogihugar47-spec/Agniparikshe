import { connection } from 'next/server';
import type { ScoreHistoryPoint } from '@agniparikshe/ui';
import { getOwner, requireOwner } from '@/lib/server/owner';
import { parseRepoUrl } from '@/lib/server/repo-url';
import { listScanRecords } from '@/lib/server/store';

/** Completed-scan score history for one repository (slug "owner--repo"), oldest first. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;

  const owner = await getOwner(request);
  const unauthorized = requireOwner();
  if (unauthorized) return unauthorized;

  const records = await listScanRecords(owner);
  const points: ScoreHistoryPoint[] = records
    .filter((record) => record.scan.status === 'completed')
    .filter((record) => parseRepoUrl(record.scan.repoUrl)?.slug === slug)
    .sort((a, b) => Date.parse(a.scan.startedAt) - Date.parse(b.scan.startedAt))
    .map((record) => ({
      scanId: record.scan.id,
      score: record.scan.score,
      date: record.scan.finishedAt ?? record.scan.startedAt,
    }));

  return Response.json(points);
}
