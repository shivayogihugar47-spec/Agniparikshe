import { connection } from 'next/server';
import { REPORT_FORMATS, buildReport, renderReport } from '@agniparikshe/core';
import { getOwner, requireOwner } from '@/lib/server/owner';
import { getScanRecord, resolvedFindings } from '@/lib/server/store';

const EXTENSIONS: Record<string, string> = { json: 'json', markdown: 'md', md: 'md', sarif: 'sarif' };

/**
 * Export an audit report for a scan. `?format=` picks the output (json,
 * markdown or sarif); anything else is a 400. Missing and other-owner scans
 * both return 404.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;

  const owner = await getOwner();
  if (!owner) return requireOwner();

  const record = await getScanRecord(id);
  if (!record || record.owner !== owner) {
    return Response.json({ error: 'Scan not found.' }, { status: 404 });
  }

  const format = (new URL(request.url).searchParams.get('format') ?? 'json').trim().toLowerCase();
  const scan = { ...record.scan, findings: resolvedFindings(record) };
  const content = renderReport(buildReport(scan, { warnings: record.scan.warnings }), format);
  if (content === null) {
    return Response.json(
      { error: `Unsupported report format. Use one of: ${REPORT_FORMATS.join(', ')}.` },
      { status: 400 },
    );
  }

  return Response.json({
    scanId: id,
    format,
    filename: `agniparikshe-audit-${id}.${EXTENSIONS[format] ?? format}`,
    content,
  });
}
