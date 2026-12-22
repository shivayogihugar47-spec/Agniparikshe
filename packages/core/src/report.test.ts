import { describe, expect, it } from 'vitest';
import type { Finding, Scan } from './types';
import { buildReport, renderJsonReport, renderMarkdownReport, renderReport, renderSarifReport } from './report';

function finding(overrides: Partial<Finding>): Finding {
  return {
    id: 'scan-1-AGNI-SEC-002-1',
    scanId: 'scan-1',
    ruleId: 'AGNI-SEC-002',
    title: 'Credentials exposed on a page',
    severity: 'critical',
    status: 'candidate',
    cwe: 'CWE-798',
    owasp: 'A07:2021 Identification and Authentication Failures',
    filePath: 'public/index.html',
    startLine: 3,
    endLine: 3,
    explanation: 'A default login pair is written on a landing page.',
    whyDangerous: 'Anyone who opens the page learns the login.',
    evidenceSnippet: 'Demo login: admin / ****',
    ...overrides,
  };
}

const scan: Scan = {
  id: 'scan-1',
  repoUrl: 'https://github.com/example/demo',
  commitSha: 'abc123',
  status: 'completed',
  score: 63,
  startedAt: '2026-12-22T10:00:00.000Z',
  finishedAt: '2026-12-22T10:02:00.000Z',
  counts: { critical: 1, high: 1, medium: 0, low: 0 },
  findings: [
    finding({
      status: 'confirmed',
      trace: {
        id: 'trace-1',
        findingId: 'scan-1-AGNI-SEC-002-1',
        exploitSucceeded: true,
        checkerMessage: 'The default credentials logged in successfully.',
        createdAt: '2026-12-22T10:01:00.000Z',
        steps: [
          {
            index: 1,
            description: 'Log in with the default pair',
            request: { method: 'POST', url: '/login', headers: {}, body: '{"email":"admin"}' },
            response: { status: 200, headers: {}, body: '{"token":"...masked..."}' },
          },
        ],
      },
      patch: {
        id: 'patch-1',
        findingId: 'scan-1-AGNI-SEC-002-1',
        diff: '',
        filesChanged: [],
        verification: 'pending',
        userActions: ['Remove the demo credentials from the page.'],
        saferPrompt: 'Do not ship default credentials.',
        regressionTest: { fileName: 'credentials.test.ts', content: 'expect(true).toBe(true)' },
      },
    }),
    finding({
      id: 'scan-1-AGNI-AUTHZ-001-1',
      ruleId: 'AGNI-AUTHZ-001',
      title: 'Record ownership is not checked',
      severity: 'high',
      status: 'candidate',
      cwe: 'CWE-639',
      owasp: 'A01:2021 Broken Access Control',
      filePath: 'src/server.js',
      startLine: 20,
      endLine: 22,
      explanation: 'A record is looked up by a request id without an owner check.',
      whyDangerous: 'One user can read another user records.',
      evidenceSnippet: 'db.order.findOne({ id: req.params.id })',
    }),
  ],
};

describe('buildReport', () => {
  it('summarizes findings, confirmation and risk', () => {
    const report = buildReport(scan, { warnings: ['Docker was not available.'] });
    expect(report.summary.total).toBe(2);
    expect(report.summary.confirmed).toBe(1);
    expect(report.summary.bySeverity).toEqual({ critical: 1, high: 1, medium: 0, low: 0 });
    expect(report.summary.highestCvss).toBe(10);
    expect(report.summary.confirmedCvss).toBe(10);
    expect(report.summary.riskRating).toBe('Critical');
    expect(report.summary.riskBasis).toBe('confirmed');
    expect(report.warnings).toEqual(['Docker was not available.']);
  });

  it('scores each finding from its rule and marks confidence', () => {
    const report = buildReport(scan);
    const exposed = report.findings[0];
    expect(exposed.cvss.baseScore).toBe(10);
    expect(exposed.cvss.rating).toBe('Critical');
    expect(exposed.cvss.confidence).toBe('confirmed');
    expect(exposed.proof?.steps).toHaveLength(1);

    const ownership = report.findings[1];
    expect(ownership.cvss.baseScore).toBe(7.1);
    expect(ownership.cvss.confidence).toBe('unverified');
    expect(ownership.proof).toBeNull();
  });

  it('falls back to an unverified rating when nothing is confirmed', () => {
    const unconfirmed: Scan = { ...scan, findings: [scan.findings[1]] };
    const report = buildReport(unconfirmed);
    expect(report.summary.confirmedCvss).toBeNull();
    expect(report.summary.riskBasis).toBe('unverified');
    expect(report.summary.riskRating).toBe('High');
  });
});

describe('renderJsonReport', () => {
  it('produces parsable JSON with the scan and findings', () => {
    const report = buildReport(scan);
    const parsed = JSON.parse(renderJsonReport(report));
    expect(parsed.tool).toBe('Agniparikshe');
    expect(parsed.scan.id).toBe('scan-1');
    expect(parsed.findings).toHaveLength(2);
  });
});

describe('renderMarkdownReport', () => {
  it('includes the target, summary and per-finding detail', () => {
    const md = renderMarkdownReport(buildReport(scan));
    expect(md).toContain('# Agniparikshe Security Audit Report');
    expect(md).toContain('https://github.com/example/demo');
    expect(md).toContain('| Critical | 1 |');
    expect(md).toContain('### 1. [critical] Credentials exposed on a page');
    expect(md).toContain('CVSS: 10.0 (Critical)');
    expect(md).toContain('confirmed by a live attack');
    expect(md).toContain('Remove the demo credentials from the page.');
  });
});

describe('renderSarifReport', () => {
  it('produces valid SARIF 2.1.0 with one result per finding', () => {
    const sarif = JSON.parse(renderSarifReport(buildReport(scan)));
    expect(sarif.version).toBe('2.1.0');
    expect(sarif.runs[0].tool.driver.name).toBe('Agniparikshe');
    expect(sarif.runs[0].tool.driver.rules).toHaveLength(2);
    expect(sarif.runs[0].results).toHaveLength(2);
    expect(sarif.runs[0].results[0].level).toBe('error');
    expect(sarif.runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri).toBe(
      'public/index.html',
    );
    expect(sarif.runs[0].results[0].properties.cvssBaseScore).toBe(10);
  });
});

describe('renderReport', () => {
  it('routes each format and accepts md as markdown', () => {
    const report = buildReport(scan);
    expect(renderReport(report, 'JSON')).toBe(renderJsonReport(report));
    expect(renderReport(report, 'md')).toBe(renderMarkdownReport(report));
    expect(renderReport(report, 'sarif')).toBe(renderSarifReport(report));
    expect(renderReport(report, 'pdf')).toBeNull();
  });
});
