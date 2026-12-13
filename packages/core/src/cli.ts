import fs from 'node:fs';
import { scanProject } from './scan';
import type { ScanResult } from './scan';
import type { Severity } from './types';

const SEVERITY_ORDER: Severity[] = ['critical', 'high', 'medium', 'low'];

interface ParsedArgs {
  target: string;
  json: boolean;
  out?: string;
  failOn: Severity;
  checkRegistry: boolean;
}

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.stderr.write(
    'Usage: scan <path> [--json] [--out <file>] [--fail-on critical|high|medium|low] [--check-registry]\n',
  );
  process.exit(2);
}

function parseArgs(argv: string[]): ParsedArgs {
  const args = argv.slice();
  const command = args.shift();
  if (command !== 'scan') fail(`Unknown command: ${command ?? '(none)'}`);

  let target: string | undefined;
  let json = false;
  let out: string | undefined;
  let failOn: Severity = 'high';
  let checkRegistry = false;

  while (args.length > 0) {
    const arg = args.shift() as string;
    if (arg === '--json') {
      json = true;
    } else if (arg === '--check-registry') {
      checkRegistry = true;
    } else if (arg === '--out') {
      out = args.shift();
      if (!out) fail('Missing value for --out');
    } else if (arg === '--fail-on') {
      const value = args.shift();
      if (!value || !SEVERITY_ORDER.includes(value as Severity)) fail('Invalid --fail-on value');
      failOn = value as Severity;
    } else if (arg.startsWith('--')) {
      fail(`Unknown option: ${arg}`);
    } else if (!target) {
      target = arg;
    } else {
      fail(`Unexpected extra argument: ${arg}`);
    }
  }

  if (!target) fail('Missing path');
  return { target, json, out, failOn, checkRegistry };
}

function printSummary(result: ScanResult): void {
  const lines: string[] = [];
  lines.push(`Score: ${result.score}`);
  lines.push(
    `Counts: ${SEVERITY_ORDER.map((s) => `${s} ${result.counts[s]}`).join(', ')}`,
  );
  for (const warning of result.warnings) lines.push(`Warning: ${warning}`);
  lines.push('');
  if (result.findings.length === 0) {
    lines.push('No findings.');
  }
  for (const finding of result.findings) {
    lines.push(
      `${finding.severity.toUpperCase()}  ${finding.ruleId}  ${finding.filePath}:${finding.startLine}  ${finding.title}`,
    );
    lines.push(`  ${finding.explanation}`);
  }
  process.stdout.write(`${lines.join('\n')}\n`);
}

async function main(): Promise<void> {
  const { target, json, out, failOn, checkRegistry } = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(target)) fail(`Path does not exist: ${target}`);

  const result = await scanProject(target, { checkRegistry });
  if (out) fs.writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
  if (json) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  else printSummary(result);

  const threshold = SEVERITY_ORDER.indexOf(failOn);
  const failed = result.findings.some((f) => SEVERITY_ORDER.indexOf(f.severity) <= threshold);
  process.exit(failed ? 1 : 0);
}

main().catch((err: unknown) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(2);
});
