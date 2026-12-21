import { createSandbox, type Sandbox, type SandboxOptions } from '@agniparikshe/sandbox';
import { runRecipes } from './recipes';
import type { AttackConfig, RecipeResult } from './types';

export interface RunAttackOptions {
  /** Injectable for tests; defaults to the real Docker sandbox. */
  createSandbox?: (dir: string, options: SandboxOptions) => Promise<Sandbox>;
  totalTimeoutMs?: number;
}

export interface AttackOutcome {
  results: RecipeResult[];
  error?: string;
  /** Raw container logs; never show this to users. */
  logsTail?: string;
}

const DEFAULT_TOTAL_TIMEOUT_MS = 240_000;
const START_TIMEOUT_MS = 60_000;
const MAX_LIFETIME_MS = 300_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

function tail(logs: string, lines = 30): string {
  return logs.split('\n').slice(-lines).join('\n');
}

function plainReason(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (message === 'timeout') return 'The attack did not finish in time.';
  if (/start|boot|listen|health|readiness/i.test(message)) return 'The app did not start in time.';
  return 'The app could not be sandboxed for an attack.';
}

async function readLogs(sandbox: Sandbox): Promise<string | undefined> {
  try {
    return await sandbox.logs();
  } catch {
    return undefined;
  }
}

/**
 * Start the project in the Docker sandbox, run the recipes against it, and
 * always destroy the sandbox afterwards (even on error or timeout).
 */
export async function runAttack(appDir: string, config: AttackConfig, options: RunAttackOptions = {}): Promise<AttackOutcome> {
  const makeSandbox = options.createSandbox ?? createSandbox;
  const totalTimeoutMs = options.totalTimeoutMs ?? DEFAULT_TOTAL_TIMEOUT_MS;
  let sandbox: Sandbox | undefined;

  try {
    sandbox = await makeSandbox(appDir, {
      port: config.port ?? 3000,
      healthPath: config.healthPath ?? '/',
      startTimeoutMs: START_TIMEOUT_MS,
      maxLifetimeMs: MAX_LIFETIME_MS,
    });
    const run = await withTimeout(runRecipes(config, sandbox), totalTimeoutMs);
    return run.error ? { results: [], error: run.error } : { results: run.results };
  } catch (error) {
    const outcome: AttackOutcome = { results: [], error: plainReason(error) };
    const logs = sandbox ? await readLogs(sandbox) : undefined;
    if (logs) outcome.logsTail = tail(logs);
    return outcome;
  } finally {
    if (sandbox) {
      try {
        await sandbox.destroy();
      } catch {
        // Best effort: the sandbox sweep will remove anything left behind.
      }
    }
  }
}
