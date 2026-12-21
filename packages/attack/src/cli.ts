import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { validateConfig } from './config';
import { runAttack } from './run';

function usage(): never {
  console.error('Usage: attack <dir> [--config <file>]');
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

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (argv[0] !== 'attack') usage();

  let dir: string | undefined;
  let configPath: string | undefined;
  for (let i = 1; i < argv.length; i++) {
    if (argv[i] === '--config') {
      configPath = argv[++i];
      if (!configPath) usage();
    } else if (dir === undefined) {
      dir = argv[i];
    } else {
      usage();
    }
  }
  if (!dir) usage();

  const appDir = resolve(dir);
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

  for (const recipe of outcome.results) {
    const label = recipe.exploitSucceeded ? 'CONFIRMED' : 'BLOCKED';
    console.log(`${label}  ${recipe.recipe}  ${recipe.resourceName} (${recipe.resourcePath})`);
    console.log(`  ${recipe.trace.checkerMessage}`);
    if (recipe.skipped) console.log(`  Skipped: ${recipe.skipped}`);
    for (const step of recipe.trace.steps) console.log(`    ${step.index}. ${step.description}`);
    console.log('');
  }
  process.exit(0);
}

main().catch(() => {
  console.error('The attack run failed.');
  process.exit(1);
});
