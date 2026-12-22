import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { validateConfig } from './config';
import { runAttack } from './run';
import { buildContext, findAttackableRoute, type AttackFinding } from './discovery-scan';
import { runDiscovery } from './run-discovery';
import type { RecipeResult } from './types';

function usage(): never {
  console.error('Usage: attack <dir> [--config <file> | --discover]');
  process.exit(2);
}

async function readConfigFile(file: string): Promise<unknown> {
  let raw: string;
  try {
    raw = await readFile(file, 'utf8');
  } catch {
    console.error(`Could not read the attack configuration file: ${file}`);
    process.exit(1);
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    console.error('The attack configuration file is not valid JSON.');
    process.exit(1);
  }
}

function printResults(results: RecipeResult[]): void {
  for (const recipe of results) {
    const label = recipe.skipped ? 'SKIPPED' : recipe.exploitSucceeded ? 'CONFIRMED' : 'BLOCKED';
    console.log(`${label}  ${recipe.recipe}  ${recipe.resourceName} (${recipe.resourcePath})`);
    console.log(`  ${recipe.skipped ?? recipe.trace.checkerMessage}`);
    for (const step of recipe.trace.steps) console.log(`    ${step.index}. ${step.description}`);
    console.log('');
  }
}

/** Discovery path: no config file, so find the route and fake-test it. */
async function runDiscover(appDir: string): Promise<void> {
  const ctx = await buildContext(appDir);
  const route = findAttackableRoute(ctx);
  if (!route) {
    console.error('No attackable route with an id was found in this app.');
    process.exit(1);
  }

  const finding: AttackFinding = {
    ruleId: 'AGNI-AUTH-001',
    explanation: `The route "${route.method} ${route.path}" reaches the database without any authentication check.`,
    filePath: route.file,
  };

  const { outcome } = await runDiscovery(appDir, finding);
  if (outcome.outcome === 'could_not_verify') {
    console.error(`COULD NOT VERIFY  ${outcome.reason}`);
    process.exit(1);
  }

  console.log(`Discovered accounts (usernames only): ${outcome.users.join(', ')}`);
  console.log(
    `Routes: signup ${outcome.routes.signup}  login ${outcome.routes.login}  create ${outcome.routes.create}  resource ${outcome.routes.resource}`,
  );
  console.log('');
  printResults(outcome.results);
  process.exit(0);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (argv[0] !== 'attack') usage();

  let dir: string | undefined;
  let configPath: string | undefined;
  let discover = false;
  for (let i = 1; i < argv.length; i++) {
    if (argv[i] === '--config') {
      configPath = argv[++i];
      if (!configPath) usage();
    } else if (argv[i] === '--discover') {
      discover = true;
    } else if (dir === undefined) {
      dir = argv[i];
    } else {
      usage();
    }
  }
  if (!dir) usage();

  const appDir = resolve(dir);
  if (discover) {
    await runDiscover(appDir);
    return;
  }

  const file = configPath ? resolve(configPath) : resolve(appDir, 'agniparikshe.attack.json');
  const parsed = await readConfigFile(file);
  const result = validateConfig(parsed);
  if (!result.ok) {
    console.error(`The attack configuration is not valid: ${result.error}`);
    process.exit(1);
  }

  const outcome = await runAttack(appDir, result.config);
  if (outcome.error) {
    console.error(outcome.error);
    process.exit(1);
  }
  printResults(outcome.results);
  process.exit(0);
}

main().catch(() => {
  console.error('The attack run failed.');
  process.exit(1);
});
