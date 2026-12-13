import type { RawFinding, Rule, ScanContext, SourceFile } from '../rule';
import { firstLines } from './shared';

const SKIP_NAME_RE = /^@types\//;
const PROTOCOL_RE = /^(workspace|file|git|link|npm|https?|github):/i;
const TIMEOUT_MS = 5000;
const MAX_CONCURRENT = 8;

interface DepRef {
  name: string;
  relPath: string;
  line: number;
}

function isPackageJson(file: SourceFile): boolean {
  return (file.relPath.split('/').pop() ?? '').toLowerCase() === 'package.json';
}

function safeJson(file: SourceFile): Record<string, unknown> | undefined {
  try {
    const value = JSON.parse(file.text) as unknown;
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

function lineOfName(text: string, name: string): number {
  const lines = text.split(/\r?\n/);
  const needle = `"${name}"`;
  for (let i = 0; i < lines.length; i++) {
    if ((lines[i] ?? '').includes(needle)) return i + 1;
  }
  return 1;
}

function collectDeps(files: SourceFile[]): DepRef[] {
  const packages = files.filter(isPackageJson);
  const ownNames = new Set<string>();
  for (const file of packages) {
    const json = safeJson(file);
    if (json && typeof json.name === 'string') ownNames.add(json.name);
  }

  const seen = new Set<string>();
  const deps: DepRef[] = [];
  for (const file of packages) {
    const json = safeJson(file);
    if (!json) continue;
    for (const key of ['dependencies', 'devDependencies']) {
      const block = json[key];
      if (!block || typeof block !== 'object') continue;
      for (const [name, version] of Object.entries(block as Record<string, unknown>)) {
        if (seen.has(name)) continue;
        if (SKIP_NAME_RE.test(name)) continue;
        if (ownNames.has(name)) continue;
        if (typeof version === 'string' && PROTOCOL_RE.test(version)) continue;
        seen.add(name);
        deps.push({ name, relPath: file.relPath, line: lineOfName(file.text, name) });
      }
    }
  }
  return deps;
}

async function checkOne(
  name: string,
  warnings: string[],
): Promise<'exists' | 'missing' | 'unknown'> {
  const url = `https://registry.npmjs.org/${encodeURIComponent(name)}`;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (response.status === 404) return 'missing';
    if (response.ok) return 'exists';
    warnings.push(`Could not verify npm package "${name}" (HTTP ${response.status}).`);
    return 'unknown';
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    warnings.push(`Could not verify npm package "${name}" (${message}).`);
    return 'unknown';
  }
}

async function runPool(
  deps: DepRef[],
  warnings: string[],
): Promise<Map<string, DepRef>> {
  const missing = new Map<string, DepRef>();
  const queue = deps.slice();
  const workers = Array.from({ length: Math.min(MAX_CONCURRENT, queue.length) }, async () => {
    let next = queue.shift();
    while (next) {
      const dep = next;
      const status = await checkOne(dep.name, warnings);
      if (status === 'missing') missing.set(dep.name, dep);
      next = queue.shift();
    }
  });
  await Promise.all(workers);
  return missing;
}

export const packageExistsRule: Rule = {
  id: 'AGNI-PKG-001',
  title: 'Package That Does Not Exist on npm',
  cwe: 'CWE-1357',
  owasp: 'A06:2021 Vulnerable and Outdated Components',
  impact: 2,
  exploitability: 1,
  explanation: 'A dependency name is not published on the npm registry.',
  whyDangerous:
    'If the name is registered by an attacker later, installing it would run untrusted code.',
  whyAiMakesThis:
    'AI tools sometimes invent package names that sound real, and attackers can register those names later.',
  async run(ctx: ScanContext): Promise<RawFinding[]> {
    if (!ctx.checkRegistry) return [];
    const warnings = ctx.warnings ?? [];
    const deps = collectDeps(ctx.files);
    if (deps.length === 0) return [];

    const missing = await runPool(deps, warnings);
    const byLine = new Map<string, RawFinding>();
    for (const dep of missing.values()) {
      byLine.set(dep.relPath + ':' + dep.line, {
        relPath: dep.relPath,
        startLine: dep.line,
        endLine: dep.line,
        evidence: firstLines(
          ctx.files.find((f) => f.relPath === dep.relPath)?.text ?? '',
          dep.line,
          1,
        ),
        detail: `The dependency "${dep.name}" in ${dep.relPath} does not exist on the npm registry.`,
      });
    }
    return [...byLine.values()];
  },
};
