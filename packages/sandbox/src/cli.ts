#!/usr/bin/env node
import { cleanupStale } from './cleanup';
import { detectStart } from './detect';
import { SandboxError } from './errors';
import { createSandbox } from './sandbox';

const USAGE = 'Usage: sandbox try <dir> [--path /health] | sandbox cleanup';

function parsePath(args: string[]): string | undefined {
  const index = args.indexOf('--path');
  return index === -1 ? undefined : args[index + 1];
}

async function runCleanup(): Promise<number> {
  const report = await cleanupStale(0);
  const show = (label: string, items: string[]): void => {
    console.log(`${label}: ${items.length > 0 ? items.join(', ') : 'none'}`);
  };
  show('Containers removed', report.containers);
  show('Networks removed', report.networks);
  show('Images removed', report.images);
  return 0;
}

async function runTry(args: string[]): Promise<number> {
  const dir = args[0];
  if (!dir) {
    console.error(USAGE);
    return 2;
  }
  const path = parsePath(args) ?? '/';
  const info = await detectStart(dir);
  console.log(`Start command: ${info.command.join(' ')}`);

  const startedAt = Date.now();
  const sandbox = await createSandbox(dir);
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(`Sandbox id: ${sandbox.id}`);
  console.log(`Started in ${seconds}s`);

  try {
    const response = await sandbox.request({ method: 'GET', path });
    console.log(`GET ${path} -> ${response.status}`);
    console.log(`Body: ${response.body.slice(0, 300)}`);
    return 0;
  } finally {
    await sandbox.destroy();
    console.log('Sandbox destroyed.');
  }
}

async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;
  if (command === 'try') return runTry(rest);
  if (command === 'cleanup') return runCleanup();
  console.error(USAGE);
  return 2;
}

main(process.argv.slice(2))
  .then((code) => process.exit(code))
  .catch((error: unknown) => {
    if (error instanceof SandboxError) {
      console.error(error.message);
    } else {
      console.error(error instanceof Error ? error.message : String(error));
    }
    process.exit(1);
  });
