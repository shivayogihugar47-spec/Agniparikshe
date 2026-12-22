import { buildRemediation } from '@agniparikshe/core';
import type { Finding, Patch } from '@agniparikshe/ui';
import { getOwner, requireOwner } from '@/lib/server/owner';
import { getScanRecord, updateScanRecord } from '@/lib/server/store';

// Finding ids look like "<scanId>-<ruleId>-<n>"; the scan id has a fixed shape.
const SCAN_ID_IN_FINDING = /^(scan-[0-9]+-[0-9a-f]{8})-/;

/**
 * The exact offending line, recovered from the stored evidence snippet. New
 * scans already carry a patch; this is only used for older scans whose source
 * file is no longer available. The snippet starts one line above the finding
 * (see contextLines), so the offending line is the second one.
 */
function knownLineFor(finding: Finding): string {
  const lines = finding.evidenceSnippet.split(/\r?\n/);
  const index = finding.startLine > 1 ? 1 : 0;
  return lines[index] ?? lines[0] ?? '';
}

/** Build the fix kit for a finding, or return the one the scan already made. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await getOwner();
  if (!owner) return requireOwner();

  const { id } = await params;
  const match = SCAN_ID_IN_FINDING.exec(id);
  const record = match ? await getScanRecord(match[1]) : null;
  const finding = record?.scan.findings.find((item) => item.id === id);
  if (!record || record.owner !== owner || !finding) {
    return Response.json({ error: 'Finding not found.' }, { status: 404 });
  }

  if (finding.patch) return Response.json(finding.patch);

  const remediation = buildRemediation({
    ruleId: finding.ruleId,
    title: finding.title,
    filePath: finding.filePath,
    startLine: finding.startLine,
    endLine: finding.endLine,
    evidenceSnippet: finding.evidenceSnippet,
    fileText: '',
    knownLine: knownLineFor(finding),
  });
  const patch: Patch = {
    id: `patch-${finding.id}`,
    findingId: finding.id,
    diff: remediation.diff,
    filesChanged: remediation.filesChanged,
    verification: 'pending',
    userActions: remediation.userActions,
    saferPrompt: remediation.saferPrompt,
    rulesFile: remediation.rulesFile,
    regressionTest: remediation.regressionTest,
  };

  const findings = record.scan.findings.map((item) => (item.id === id ? { ...item, patch } : item));
  await updateScanRecord(record.scan.id, { scan: { ...record.scan, findings } });
  return Response.json(patch);
}
