// server-only code
// Starts the app in the Docker sandbox, runs auto-discovery against it and
// always destroys the sandbox afterwards. Mirrors run.ts, but without a config.
import { createSandbox, type Sandbox, type SandboxOptions } from '@agniparikshe/sandbox';
import { discoverAndRun, type DiscoverOutcome } from './discovery';
import type { AttackFinding } from './discovery-scan';

export interface RunDiscoveryOptions {
  /** Injectable for tests; defaults to the real Docker sandbox. */
  createSandbox?: (dir: string, options: SandboxOptions) => Promise<Sandbox>;
  totalTimeoutMs?: number;
}

export interface DiscoveryRunResult {
  outcome: DiscoverOutcome;
  /** Raw container logs; never show this to users. */
  logsTail?: string;
}

const DEFAULT_TOTAL_TIMEOUT_MS = 90_000;
const START_TIMEOUT_MS = 60_000;
const MAX_LIFETIME_MS = 120_000;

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
  if (message === 'timeout') return 'The automatic check did not finish in time.';
  if (/start|boot|listen|health|readiness/i.test(message)) return 'The app did not start in time.';
  return 'The app could not be sandboxed for an automatic check.';
}

async function readLogs(sandbox: Sandbox): Promise<string | undefined> {
  try {
    return await sandbox.logs();
  } catch {
    return undefined;
  }
}

/**
 * Auto-discover test accounts and the attack route for one app, then run the
 * existing recipes. Never throws: any failure becomes a `could_not_verify`
 * outcome, and the sandbox is always destroyed.
 */
export async function runDiscovery(
  appDir: string,
  finding: AttackFinding,
  options: RunDiscoveryOptions = {},
): Promise<DiscoveryRunResult> {
  const makeSandbox = options.createSandbox ?? createSandbox;
  const totalTimeoutMs = options.totalTimeoutMs ?? DEFAULT_TOTAL_TIMEOUT_MS;
  let sandbox: Sandbox | undefined;

  try {
    sandbox = await makeSandbox(appDir, {
      port: 3000,
      healthPath: '/',
      startTimeoutMs: START_TIMEOUT_MS,
      maxLifetimeMs: MAX_LIFETIME_MS,
    });
    const outcome = await withTimeout(discoverAndRun(sandbox, finding, appDir), totalTimeoutMs);
    return { outcome };
  } catch (error) {
    const result: DiscoveryRunResult = {
      outcome: { outcome: 'could_not_verify', reason: plainReason(error) },
    };
    const logs = sandbox ? await readLogs(sandbox) : undefined;
    if (logs) result.logsTail = tail(logs);
    return result;
  } finally {
    if (sandbox) {
      try {
        await sandbox.destroy();
      } catch {
        // Best effort: the sandbox sweep removes anything left behind.
      }
    }
  }
}
