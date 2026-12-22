// server-only code
// Runs the attack engine during a scan. Apps that ship an attack config are
// attacked with it; apps without one are attacked by auto-discovery instead.
import { existsSync, promises as fs } from 'node:fs';
import path from 'node:path';
import { calculateScore, countBySeverity, rules, severityForStatus } from '@agniparikshe/core';
import type { Rule } from '@agniparikshe/core';
import {
  buildImmunizeBundle,
  inferResourceFromFinding,
  runAttack,
  runDiscovery,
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
/** Findings the attack engine can try to prove, with or without a config. */
const ATTACK_RULES = new Set([
  'AGNI-AUTHZ-001',
  'AGNI-AUTHZ-002',
  'AGNI-AUTH-001',
  'AGNI-AUTH-002',
  'AGNI-INJ-001',
  'AGNI-CONF-001',
  'AGNI-SEC-002',
]);

/** The rule ids a runtime attack can prove (exported for the on-demand route). */
export const ATTACKABLE_RULE_IDS: ReadonlySet<string> = ATTACK_RULES;
const MAX_DISCOVERY_APPS = 8;
/** Discovery plus its attacks must fit in this window, per app. */
const DISCOVERY_TIMEOUT_MS = 90_000;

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
  const hints = [resource.path.replace('{id}', ':id'), resource.path.replace('{id}', '[id]')];
  const base = resource.path.endsWith('/{id}') ? resource.path.slice(0, -'/{id}'.length) : '';
  if (base.length >= 2) hints.push(base);
  return hints;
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
    // Keep the diff the scan already produced; the attack only adds its proof
    // and a matching guardrail bundle.
    diff: finding.patch?.diff ?? '',
    filesChanged: finding.patch?.filesChanged ?? [],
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

/**
 * Apply a config-level proof (one that is not tied to a single resource, such
 * as the default-credentials check). Every finding of a matching rule inside
 * the app is marked, because the proof is about the app as a whole.
 */
async function applyConfigLevelResult(
  result: RecipeResult,
  entry: ConfigEntry,
  ctx: PhaseContext,
): Promise<void> {
  const fallback = entry.config.resources[0];
  if (!fallback) return;
  for (const finding of ctx.findings) {
    const existing = ctx.updated.get(finding.id);
    if (existing && (existing.status === 'confirmed' || !result.exploitSucceeded)) continue;
    if (!result.ruleIds.includes(finding.ruleId)) continue;
    if (!isInside(finding.filePath, entry.folderRel)) continue;
    ctx.updated.set(finding.id, applyToFinding(finding, result, entry.config, fallback, ctx.ruleById));
  }
}

/** Mark every finding that this recipe qualifies, once. */
async function applyResult(
  result: RecipeResult,
  entry: ConfigEntry,
  ctx: PhaseContext,
): Promise<void> {
  if (result.skipped) return; // no attack ran, so the finding stays a candidate
  const resource = entry.config.resources.find((item) => item.name === result.resourceName);
  if (!resource) {
    await applyConfigLevelResult(result, entry, ctx);
    return;
  }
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

/** The nearest folder above a finding's file that looks like an app. */
function appDirFor(cloneDir: string, filePath: string): string {
  const parts = filePath.split('/');
  parts.pop();
  for (let i = parts.length; i >= 0; i -= 1) {
    const rel = parts.slice(0, i).join('/');
    const dir = rel ? path.join(cloneDir, rel) : cloneDir;
    if (existsSync(path.join(dir, 'package.json'))) return dir;
  }
  return cloneDir;
}

/** Keep a finding a candidate and add one short, honest line about the check. */
function withNote(finding: Finding, reason: string): Finding {
  const note = `We could not confirm this automatically: ${reason}`;
  return { ...finding, whyDangerous: `${finding.whyDangerous.trimEnd()} ${note}` };
}

/** Auto-discover test accounts for one app and apply the proofs to its findings. */
async function discoverApp(
  cloneDir: string,
  appDir: string,
  findings: Finding[],
  ctx: PhaseContext,
): Promise<void> {
  // Prefer a finding the route can be recovered from; the others cannot guide us.
  const representative = findings.find((finding) => inferResourceFromFinding(finding) !== null);
  if (!representative) {
    for (const finding of findings) {
      if (!ctx.updated.has(finding.id)) {
        ctx.updated.set(finding.id, withNote(finding, 'Could not determine the exact route to attack.'));
      }
    }
    return;
  }

  const run = await runDiscovery(appDir, representative, { totalTimeoutMs: DISCOVERY_TIMEOUT_MS });
  const outcome = run.outcome;
  if (outcome.outcome === 'could_not_verify') {
    for (const finding of findings) {
      if (!ctx.updated.has(finding.id)) {
        ctx.updated.set(finding.id, withNote(finding, outcome.reason));
      }
    }
    return;
  }

  const entry: ConfigEntry = {
    dir: appDir,
    folderRel: toPosix(path.relative(cloneDir, appDir)),
    config: outcome.config,
  };
  for (const result of outcome.results) {
    await applyResult(result, entry, ctx);
  }
}

/** Group findings by app and run auto-discovery at most once per app. */
async function runDiscoveryForApps(
  cloneDir: string,
  eligible: Finding[],
  ctx: PhaseContext,
  warnings: string[],
): Promise<void> {
  const groups = new Map<string, Finding[]>();
  for (const finding of eligible) {
    const dir = appDirFor(cloneDir, finding.filePath);
    const list = groups.get(dir);
    if (list) list.push(finding);
    else groups.set(dir, [finding]);
  }

  let apps = 0;
  for (const [appDir, findings] of groups) {
    if (apps >= MAX_DISCOVERY_APPS) {
      warnings.push(
        'Some findings were not checked automatically because the repository has many apps.',
      );
      break;
    }
    apps += 1;
    await discoverApp(cloneDir, appDir, findings, ctx);
  }
}

/**
 * Attack every app in the clone: apps that ship an attack config are attacked
 * with it; apps without one are attacked by auto-discovery instead. Confirmed
 * findings get a proof trace and an immunize patch; blocked ones become
 * unconfirmed; findings that could not be checked automatically stay candidates
 * with an honest note. Never throws: failures only add plain warnings and keep
 * the static results.
 */
export async function runAttackPhase(
  cloneDir: string,
  scan: StoredScan,
  setStatus: SetScanStatus,
): Promise<StoredScan> {
  const warnings = [...(scan.warnings ?? [])];
  const configs = await loadConfigs(cloneDir, warnings);
  const eligible = scan.findings.filter((finding) => ATTACK_RULES.has(finding.ruleId));
  if (configs.length === 0 && eligible.length === 0) {
    return { ...scan, status: 'completed', warnings };
  }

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

  const coveredDirs = new Set<string>();
  for (const entry of configs) {
    coveredDirs.add(entry.dir);
    const outcome = await runAttack(entry.dir, entry.config);
    if (outcome.error) {
      warnings.push(`Attacks could not run for one app: ${outcome.error}`);
      continue;
    }
    for (const result of outcome.results) {
      await applyResult(result, entry, ctx);
    }
  }

  // Attack every app that does not ship its own config too: discover test
  // accounts and routes automatically, once per app.
  const uncovered = eligible.filter(
    (finding) => !coveredDirs.has(appDirFor(cloneDir, finding.filePath)),
  );
  if (uncovered.length > 0) {
    await runDiscoveryForApps(cloneDir, uncovered, ctx, warnings);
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

/**
 * Attack a single finding on demand, using an app directory the caller has
 * already cloned. The app's own attack config is used when it ships one;
 * otherwise auto-discovery runs for this finding only. Returns the finding with
 * a proof trace when the attack could run, or the finding unchanged.
 */
export async function attackOneFinding(cloneDir: string, finding: Finding): Promise<Finding> {
  const ctx: PhaseContext = {
    cloneDir,
    findings: [finding],
    updated: new Map<string, Finding>(),
    ruleById: new Map(rules.map((rule) => [rule.id, rule])),
    textCache: new Map<string, string | null>(),
  };
  const appDir = appDirFor(cloneDir, finding.filePath);

  const configs = await loadConfigs(appDir, []);
  for (const entry of configs) {
    const outcome = await runAttack(entry.dir, entry.config);
    if (outcome.error) continue;
    for (const result of outcome.results) {
      await applyResult(result, entry, ctx);
    }
  }

  if (!ctx.updated.has(finding.id)) {
    await discoverApp(cloneDir, appDir, [finding], ctx);
  }
  return ctx.updated.get(finding.id) ?? finding;
}
