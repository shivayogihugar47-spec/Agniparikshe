// server-only code
// Runs the attack engine during a scan for apps that ship an attack config.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { calculateScore, countBySeverity, rules, severityForStatus } from '@agniparikshe/core';
import type { Rule } from '@agniparikshe/core';
import {
  buildImmunizeBundle,
  runAttack,
  validateConfig,
  type AttackConfig,
  type AttackResource,
  type RecipeResult,
} from '@agniparikshe/attack';
import { isDockerAvailable } from '@agniparikshe/sandbox';
import type { AttackTrace, Finding, Patch, ScanStatus } from '@agniparikshe/ui';
import type { StoredScan } from './store';

const CONFIG_FILE_NAME = 'agniparikshe.attack.json';
const MAX_CONFIGS = 3;
const MAX_CONFIG_BYTES = 100 * 1024;
const SKIP_DIRS = new Set(['node_modules', '.git', '.next', 'dist', 'build', 'out']);

/** Saves the running scan's status through the store. */
export type SetScanStatus = (status: ScanStatus) => Promise<void>;

interface ConfigEntry {
  dir: string;
  folderRel: string;
  config: AttackConfig;
}

interface PhaseContext {
  cloneDir: string;
  findings: Finding[];
  updated: Map<string, Finding>;
  ruleById: Map<string, Rule>;
  textCache: Map<string, string | null>;
}

function toPosix(p: string): string {
  return p.split(path.sep).join('/');
}

async function readJson(file: string): Promise<unknown> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8')) as unknown;
  } catch {
    return undefined;
  }
}

/** Find up to 3 attack config files, skipping heavy folders and huge files. */
async function collectConfigFiles(root: string): Promise<string[]> {
  const found: string[] = [];
  const stack: string[] = [root];

  while (stack.length > 0 && found.length < MAX_CONFIGS) {
    const dir = stack.pop() as string;
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) stack.push(full);
        continue;
      }
      if (!entry.isFile() || entry.name !== CONFIG_FILE_NAME) continue;
      if (found.length >= MAX_CONFIGS) break;
      try {
        if ((await fs.stat(full)).size > MAX_CONFIG_BYTES) continue;
      } catch {
        continue;
      }
      found.push(full);
    }
  }
  return found;
}

/** Read and validate every config file; invalid ones only add a plain warning. */
async function loadConfigs(root: string, warnings: string[]): Promise<ConfigEntry[]> {
  const files = await collectConfigFiles(root);
  const configs: ConfigEntry[] = [];

  for (const file of files) {
    const parsed = await readJson(file);
    if (parsed === undefined) {
      warnings.push(
        'An attack configuration was skipped because it is not valid: the file is not valid JSON.',
      );
      continue;
    }
    const result = validateConfig(parsed);
    if (!result.ok) {
      warnings.push(
        `An attack configuration was skipped because it is not valid: ${result.error}`,
      );
      continue;
    }
    const dir = path.dirname(file);
    configs.push({ dir, folderRel: toPosix(path.relative(root, dir)), config: result.config });
  }
  return configs;
}

function isInside(filePath: string, folderRel: string): boolean {
  if (folderRel === '' || folderRel === '.') return true;
  return filePath === folderRel || filePath.startsWith(`${folderRel}/`);
}

/** Hints to look for in a finding's source file (config first, else defaults). */
function hintsFor(resource: AttackResource): string[] {
  if (resource.sourceHints && resource.sourceHints.length > 0) return resource.sourceHints;
  return [resource.path.replace('{id}', ':id'), resource.path.replace('{id}', '[id]')];
}

async function sourceMatches(ctx: PhaseContext, filePath: string, hints: string[]): Promise<boolean> {
  const cached = ctx.textCache.get(filePath);
  if (cached === null) return false;
  if (typeof cached === 'string') return hints.some((hint) => cached.includes(hint));

  let text: string | null;
  try {
    text = await fs.readFile(path.join(ctx.cloneDir, filePath), 'utf8');
  } catch {
    text = null;
  }
  ctx.textCache.set(filePath, text);
  return text !== null && hints.some((hint) => text.includes(hint));
}

function applyToFinding(
  finding: Finding,
  result: RecipeResult,
  config: AttackConfig,
  resource: AttackResource,
  ruleById: Map<string, Rule>,
): Finding {
  const rule = ruleById.get(finding.ruleId);
  const trace: AttackTrace = { ...result.trace, id: `trace-${finding.id}`, findingId: finding.id };

  if (!result.exploitSucceeded) {
    return {
      ...finding,
      status: 'unconfirmed',
      severity: rule ? severityForStatus(rule, 'unconfirmed') : finding.severity,
      trace,
    };
  }

  const bundle = buildImmunizeBundle(finding.ruleId, config, resource);
  const patch: Patch = {
    id: `patch-${finding.id}`,
    findingId: finding.id,
    diff: '',
    filesChanged: [],
    verification: 'pending',
    userActions: bundle.userActions,
    saferPrompt: bundle.saferPrompt,
    rulesFile: bundle.rulesFile,
    regressionTest: bundle.regressionTest,
  };
  return {
    ...finding,
    status: 'confirmed',
    severity: rule ? severityForStatus(rule, 'confirmed') : finding.severity,
    trace,
    patch,
  };
}

/** Mark every finding that this recipe qualifies, once. */
async function applyResult(
  result: RecipeResult,
  entry: ConfigEntry,
  ctx: PhaseContext,
): Promise<void> {
  if (result.skipped) return; // no attack ran, so the finding stays a candidate
  const resource = entry.config.resources.find((item) => item.name === result.resourceName);
  if (!resource) return;
  const hints = hintsFor(resource);

  for (const finding of ctx.findings) {
    const existing = ctx.updated.get(finding.id);
    // Keep a confirmed proof; only let a new confirmed attack replace an unconfirmed one.
    if (existing && (existing.status === 'confirmed' || !result.exploitSucceeded)) continue;
    if (!result.ruleIds.includes(finding.ruleId)) continue;
    if (!isInside(finding.filePath, entry.folderRel)) continue;
    if (!(await sourceMatches(ctx, finding.filePath, hints))) continue;
    ctx.updated.set(finding.id, applyToFinding(finding, result, entry.config, resource, ctx.ruleById));
  }
}

/**
 * Attack every app in the clone that ships an attack config. Confirmed findings
 * get a proof trace and an immunize patch; blocked ones become unconfirmed.
 * Never throws: failures only add plain warnings and keep the static results.
 */
export async function runAttackPhase(
  cloneDir: string,
  scan: StoredScan,
  setStatus: SetScanStatus,
): Promise<StoredScan> {
  const warnings = [...(scan.warnings ?? [])];
  const configs = await loadConfigs(cloneDir, warnings);
  if (configs.length === 0) return { ...scan, status: 'completed', warnings };

  if (!(await isDockerAvailable())) {
    warnings.push(
      'Docker is not available on this server, so no attacks were run. Findings stay candidates.',
    );
    return { ...scan, status: 'completed', warnings };
  }

  const ctx: PhaseContext = {
    cloneDir,
    findings: scan.findings,
    updated: new Map<string, Finding>(),
    ruleById: new Map(rules.map((rule) => [rule.id, rule])),
    textCache: new Map<string, string | null>(),
  };

  await setStatus('building_sandbox');
  await setStatus('attacking');

  for (const entry of configs) {
    const outcome = await runAttack(entry.dir, entry.config);
    if (outcome.error) {
      warnings.push(`Attacks could not run for one app: ${outcome.error}`);
      continue;
    }
    for (const result of outcome.results) {
      await applyResult(result, entry, ctx);
    }
  }

  const findings = scan.findings.map((finding) => ctx.updated.get(finding.id) ?? finding);
  return {
    ...scan,
    status: 'completed',
    findings,
    counts: countBySeverity(findings),
    score: calculateScore(findings),
    warnings,
  };
}
