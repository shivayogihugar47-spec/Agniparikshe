import type { RawFinding, Rule, ScanContext } from '../rule';
import { contextLines, maskSecret } from './support';
import { isTestPath } from './shared';

/**
 * Detects credentials that are sitting in page text, documentation or data
 * files instead of being stored safely. This is the case where a demo app
 * prints "login: admin / admin123" on its landing page or in its README.
 */

const CONTENT_EXT_RE = /\.(html?|md|markdown|txt|json|ya?ml|xml|csv)$/i;
const CODE_EXT_RE = /\.(jsx?|tsx?|mjs|cjs)$/i;

/** Content/docs/data files where an unquoted credential value is still meaningful. */
function isContentFile(relPath: string): boolean {
  return CONTENT_EXT_RE.test(relPath);
}

function isScannableFile(relPath: string): boolean {
  if (/(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/i.test(relPath)) return false;
  return isContentFile(relPath) || CODE_EXT_RE.test(relPath);
}

const VALUE_SRC = '[A-Za-z0-9@._!$#%+\\-]{3,}';
const QUOTED_PW_RE = new RegExp(`(?:password|passwd|pwd)\\s*[:=]\\s*["'\`](${VALUE_SRC})["'\`]`, 'i');
const BARE_PW_RE = new RegExp(`(?:password|passwd|pwd)\\s*[:=]\\s*["'\`]?(${VALUE_SRC})`, 'i');
// A "user / pass" pair, but never inside a route path such as "/admin/users".
const SLASH_PAIR_RE = new RegExp(
  `(?<![\\w/])(admin|root|superuser|sysadmin|test|demo|guest|owner|user)\\s*/\\s*(${VALUE_SRC})`,
  'i',
);
const DEFAULT_PHRASE_RE =
  /(default|demo|sample|hardcoded|hard-coded)\s+(login|logins|credential|credentials|password|account|accounts)|test\s+account|seeded?\s+(user|account)|credentials?\s+(below|here)/i;

const USER_LABEL_RE = /\b(user(?:name)?|login|email|account|admin)\b/i;
const SAFE_LINE_RE =
  /(type\s*=\s*["']password["']|placeholder|htmlFor|<input|<label|name\s*=\s*["']password["']|autoComplete|process\.env|import\.meta\.env|\$\{|<password>|\{\{|z\.string|yup\.|joi\.)/i;
const PLACEHOLDER_VALUE_RE =
  /^(your|xxx+|change|changeme|change_me|change-me|example|sample|todo|placeholder|redacted|masked|none|null|undefined|here|enter|secret|string|number|boolean|text|true|false|foo|bar|field|value)$/i;
// A placeholder or label hidden inside a longer value, e.g. "your-database-password",
// "my_api_key", "example-token". A real secret almost never contains a standalone
// "password"/"your" token like this.
const PLACEHOLDER_TOKEN_RE =
  /(?:^|[-_.])(your|my|our|their|example|sample|placeholder|changeme|change_me|change-me|redacted|masked|dummy|todo)(?:$|[-_.])|(?:^|[-_.])(password|passwd|pwd)(?:$|[-_.])/i;
// Common weak passwords that are fine to accept as the second half of a pair.
const WEAK_PW_WORD_RE =
  /^(password|passwd|pass|secret|admin|root|toor|superuser|test|demo|guest|user|login|qwerty|letmein|welcome|changeme|master|abc123|123456|12345678|111111|000000|iloveyou|monkey|dragon|football|baseball|sunshine|princess|superman|trustno1)$/i;
const TRAILING_RE = /^\s*["'`]?\s*[)\]}.,;:!*\-–—]*\s*$/;

function valueOk(value: string): boolean {
  return (
    value.length >= 3 &&
    !PLACEHOLDER_VALUE_RE.test(value) &&
    !PLACEHOLDER_TOKEN_RE.test(value) &&
    !/^[*.\s]+$/.test(value)
  );
}

/** A value that reads like a password: it has a digit or is a known weak password. */
function passwordLike(value: string): boolean {
  return /\d/.test(value) || WEAK_PW_WORD_RE.test(value);
}

function boundaryOk(line: string, match: RegExpMatchArray): boolean {
  const rest = line.slice((match.index ?? 0) + match[0].length);
  return TRAILING_RE.test(rest) || USER_LABEL_RE.test(line);
}

interface Hit {
  secret: string;
  detail: string;
}

function matchCredential(line: string, allowBare: boolean): Hit | undefined {
  const slash = line.match(SLASH_PAIR_RE);
  if (slash && valueOk(slash[2]) && passwordLike(slash[2])) {
    return {
      secret: slash[2],
      detail: 'A default-looking username/password pair is written directly in the file content.',
    };
  }

  const quoted = line.match(QUOTED_PW_RE);
  if (quoted && valueOk(quoted[1]) && boundaryOk(line, quoted)) {
    return {
      secret: quoted[1],
      detail: 'A password-looking value is written next to a "password" label in the content.',
    };
  }

  if (!allowBare) return undefined;
  const bare = line.match(BARE_PW_RE);
  if (bare && valueOk(bare[1]) && boundaryOk(line, bare)) {
    return {
      secret: bare[1],
      detail: 'A password-looking value is written next to a "password" label in the content.',
    };
  }
  return undefined;
}

function maskIn(line: string, secret: string): string {
  return line.split(secret).join(maskSecret(secret));
}

function scanFile(relPath: string, text: string, push: (h: RawFinding) => void): void {
  const content = isContentFile(relPath);
  // A login pair in a test file is almost always a fixture, so show it one level lower.
  const severity = isTestPath(relPath) ? ('low' as const) : undefined;
  const lines = text.split(/\r?\n/);
  lines.forEach((line, index) => {
    if (SAFE_LINE_RE.test(line)) return;
    const hit = matchCredential(line, content);
    const phrase = !hit && content && DEFAULT_PHRASE_RE.test(line);
    if (!hit && !phrase) return;
    const secret = hit?.secret ?? '';
    push({
      relPath,
      startLine: index + 1,
      endLine: index + 1,
      evidence: secret
        ? maskIn(contextLines(text, index + 1, index + 1), secret)
        : contextLines(text, index + 1, index + 1),
      detail:
        hit?.detail ??
        'The content describes default, demo or hardcoded account credentials.',
      title: 'Credentials in Page Content',
      severity,
    });
  });
}

function dedupe(findings: RawFinding[]): RawFinding[] {
  const seen = new Set<string>();
  const out: RawFinding[] = [];
  for (const finding of findings) {
    const key = `${finding.relPath}:${finding.startLine}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(finding);
  }
  return out;
}

export const exposedCredentialsRule: Rule = {
  id: 'AGNI-SEC-002',
  title: 'Credentials Exposed in Page or File Content',
  cwe: 'CWE-798',
  owasp: 'A02:2021 Cryptographic Failures',
  impact: 4,
  exploitability: 3,
  explanation: 'Login credentials are written into page text, documentation or data files.',
  whyDangerous:
    'Anyone who views the page, README or a data file gets a working username and password for free.',
  whyAiMakesThis:
    'AI tools love to add a helpful "demo login" note on the landing page and paste a real username and password next to it.',
  run(ctx: ScanContext): RawFinding[] {
    const findings: RawFinding[] = [];
    const push = (h: RawFinding): void => {
      findings.push(h);
    };
    for (const file of ctx.files) {
      if (!isScannableFile(file.relPath)) continue;
      scanFile(file.relPath, file.text, push);
    }
    return dedupe(findings);
  },
};
