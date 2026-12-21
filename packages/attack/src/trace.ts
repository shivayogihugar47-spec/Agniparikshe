import type { SandboxResponse } from '@agniparikshe/sandbox';
import { maskBody, maskHeaders } from './mask';
import type { AttackTrace, TraceStep } from './types';

/** A step before its position in a trace is known. */
export type StepParts = Omit<TraceStep, 'index'>;

/** One raw request/response plus the plain-English description for the trace. */
export interface Exchange {
  description: string;
  method: string;
  path: string;
  headers: Record<string, string>;
  body?: string;
  response: SandboxResponse;
}

/** Build a trace step with every header and body masked. */
export function makeStep(exchange: Exchange, secrets: string[]): StepParts {
  const step: StepParts = {
    description: exchange.description,
    request: {
      method: exchange.method,
      url: exchange.path,
      headers: maskHeaders(exchange.headers),
    },
    response: {
      status: exchange.response.status,
      headers: maskHeaders(exchange.response.headers),
      body: maskBody(exchange.response.body, secrets),
    },
  };
  const requestBody = maskBody(exchange.body, secrets);
  if (requestBody !== undefined) step.request.body = requestBody;
  return step;
}

/** Number the steps and assemble the final trace object. */
export function toTrace(
  id: string,
  parts: StepParts[],
  exploitSucceeded: boolean,
  checkerMessage: string,
): AttackTrace {
  return {
    id,
    findingId: '',
    steps: parts.map((part, index) => ({ index: index + 1, ...part })),
    exploitSucceeded,
    checkerMessage,
    createdAt: new Date().toISOString(),
  };
}
