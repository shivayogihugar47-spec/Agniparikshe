import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { calculateScore, countBySeverity } from '@agniparikshe/core';
import { isDockerAvailable } from '@agniparikshe/sandbox';
import { ATTACKABLE_RULE_IDS, attackOneFinding } from '@/lib/server/attack-phase';
import { cloneRepo } from '@/lib/server/clone';
import { getOwner, requireOwner } from '@/lib/server/owner';
import { parseRepoUrl } from '@/lib/server/repo-url';
import { beginAttack, endAttack } from '@/lib/server/runner';
import { getScanRecord, updateScanRecord } from '@/lib/server/store';

// Finding ids look like "<scanId>-<ruleId>-<n>"; the scan id has a fixed shape.
const SCAN_ID_IN_FINDING = /^(scan-[0-9]+-[0-9a-f]{8})-/;

/**
 * Prove a single finding with a real attack. The source is re-cloned (the scan
 * deletes its copy when it finishes), the app is started in the sandbox, and
 * the result is written back onto the stored finding.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await getOwner();
  if (!owner) return requireOwner();

  const { id } = await params;
  const match = SCAN_ID_IN_FINDING.exec(id);
  const record = match ? await getScanRecord(match[1]) : null;
  const finding = record?.scan.findings.find((item) => item.id === id);
  if (!record || record.owner !== owner || !finding) {
    return Response.json({ error: 'Finding not found.' }, { status: 404 });
  }

  // Already proven: hand back the stored result.
  if (finding.trace) return Response.json(finding);

  if (!ATTACKABLE_RULE_IDS.has(finding.ruleId)) {
    return Response.json(
      { error: 'This finding comes from a source-code check, so there is no runtime attack for it.' },
      { status: 400 },
    );
  }

  const parsed = parseRepoUrl(record.scan.repoUrl);
  if (!parsed) {
    return Response.json(
      { error: 'This scan is missing its repository link, so the attack cannot be re-run.' },
      { status: 400 },
    );
  }

  if (!(await isDockerAvailable())) {
    return Response.json(
      { error: 'Docker is not running on this server, so the attack cannot run.' },
      { status: 503 },
    );
  }

  if (!beginAttack()) {
    return Response.json(
      { error: 'Another attack is already running. Please try again in a moment.' },
      { status: 409 },
    );
  }

  let dest: string | null = null;
  try {
    dest = await fs.mkdtemp(path.join(os.tmpdir(), 'agni-attack-'));
    await cloneRepo(parsed.cloneUrl, dest);
    const updated = await attackOneFinding(dest, finding);

    const findings = record.scan.findings.map((item) => (item.id === id ? updated : item));
    await updateScanRecord(record.scan.id, {
      scan: {
        ...record.scan,
        findings,
        counts: countBySeverity(findings),
        score: calculateScore(findings),
      },
    });
    return Response.json(updated);
  } catch (err) {
    console.error('[attack] on-demand attack failed:', err instanceof Error ? err.message : err);
    return Response.json(
      { error: err instanceof Error ? err.message : 'The attack could not run.' },
      { status: 500 },
    );
  } finally {
    endAttack();
    if (dest) await fs.rm(dest, { recursive: true, force: true }).catch(() => undefined);
  }
}
