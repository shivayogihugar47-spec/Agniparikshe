import type { RawFinding, Rule, ScanContext } from '../rule';
import { contextLines } from './support';

interface VulnEntry {
  below: [number, number, number];
  cve: string;
  note: string;
}

/** A small, offline table of well-known vulnerable dependency ceilings. */
const VULNERABLE: Record<string, VulnEntry> = {
  lodash: { below: [4, 17, 21], cve: 'CVE-2021-23337', note: 'command injection and prototype pollution' },
  minimist: { below: [1, 2, 6], cve: 'CVE-2021-44906', note: 'prototype pollution' },
  jsonwebtoken: { below: [9, 0, 0], cve: 'CVE-2022-23529', note: 'token verification bypass' },
  'node-fetch': { below: [2, 6, 7], cve: 'CVE-2022-0235', note: 'leaks cookies when following redirects' },
  axios: { below: [1, 6, 0], cve: 'CVE-2023-45857', note: 'leaks the CSRF token to other origins' },
  express: { below: [4, 19, 2], cve: 'CVE-2024-29041', note: 'open redirect in res.location' },
  tar: { below: [6, 2, 1], cve: 'CVE-2024-28863', note: 'denial of service' },
  ws: { below: [8, 17, 1], cve: 'CVE-2024-37890', note: 'denial of service' },
  semver: { below: [7, 5, 2], cve: 'CVE-2022-25883', note: 'regular expression denial of service' },
  cookie: { below: [0, 7, 0], cve: 'CVE-2024-47764', note: 'cookie injection via out-of-bounds characters' },
  'body-parser': { below: [1, 20, 3], cve: 'CVE-2024-45590', note: 'denial of service' },
  'follow-redirects': { below: [1, 15, 6], cve: 'CVE-2024-28849', note: 'leaks the authorization header on redirect' },
  micromatch: { below: [4, 0, 8], cve: 'CVE-2024-4067', note: 'regular expression denial of service' },
  braces: { below: [3, 0, 3], cve: 'CVE-2024-4068', note: 'denial of service' },
};

/** Parse a concrete x.y.z version out of a package.json spec, or undefined. */
function concreteVersion(spec: string): [number, number, number] | undefined {
  const trimmed = spec.trim();
  if (!trimmed || /[*x]|latest|workspace:|file:|git|\|\||\s/.test(trimmed)) return undefined;
  const match = trimmed.replace(/^[\^~>=<\s]+/, '').match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) return undefined;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function isBelow(version: [number, number, number], ceiling: [number, number, number]): boolean {
  for (let i = 0; i < 3; i++) {
    if (version[i] < ceiling[i]) return true;
    if (version[i] > ceiling[i]) return false;
  }
  return false;
}

/** The first release that is no longer affected by a known advisory, if we track one. */
export function fixedVersionFor(name: string): string | undefined {
  const entry = VULNERABLE[name];
  return entry ? entry.below.join('.') : undefined;
}

function lineOfDependency(text: string, name: string): number {
  const lines = text.split(/\r?\n/);
  const re = new RegExp(`"${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s*:`);
  const index = lines.findIndex((line) => re.test(line));
  return index >= 0 ? index + 1 : 1;
}

export const vulnerableDepsRule: Rule = {
  id: 'AGNI-DEP-002',
  title: 'Known-Vulnerable Dependency',
  cwe: 'CWE-1104',
  owasp: 'A06:2021 Vulnerable and Outdated Components',
  impact: 3,
  exploitability: 3,
  explanation: 'A dependency version with a published security vulnerability is pinned in package.json.',
  whyDangerous:
    'The known flaw can be triggered by an attacker even though your own code is correct.',
  whyAiMakesThis:
    'AI tools copy a familiar older version number into package.json because it appeared in their training data.',
  run(ctx: ScanContext): RawFinding[] {
    const findings: RawFinding[] = [];
    for (const file of ctx.files) {
      if (!/(^|\/)package\.json$/.test(file.relPath)) continue;
      for (const [name, entry] of Object.entries(VULNERABLE)) {
        const re = new RegExp(`"${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s*:\\s*"([^"]+)"`);
        const match = file.text.match(re);
        if (!match) continue;
        const version = concreteVersion(match[1]);
        if (!version || !isBelow(version, entry.below)) continue;
        const startLine = lineOfDependency(file.text, name);
        findings.push({
          relPath: file.relPath,
          startLine,
          endLine: startLine,
          evidence: contextLines(file.text, startLine, startLine),
          detail: `"${name}" is pinned to ${match[1]} in ${file.relPath}, which is affected by ${entry.cve} (${entry.note}).`,
        });
      }
    }
    return findings;
  },
};
