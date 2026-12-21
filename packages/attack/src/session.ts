import type { SandboxRequest, SandboxResponse } from '@agniparikshe/sandbox';
import { makeStep, type Exchange, type StepParts } from './trace';
import type { AttackConfig, RequestFn } from './types';

/** One logged-in fake user with the token the app returned. */
export interface Session {
  name: string;
  token: string;
}

/** Build the auth header for a token using the config's header and scheme. */
export function authHeaders(config: AttackConfig, token: string): Record<string, string> {
  const header = config.auth?.header ?? 'Authorization';
  const scheme = config.auth?.scheme ?? 'Bearer';
  return { [header]: `${scheme} ${token}` };
}

/** Put an id into a resource path such as /orders/{id}. */
export function fillPath(path: string, id: string): string {
  return path.replace('{id}', id);
}

/** Send a request; a sandbox failure becomes `undefined` instead of throwing. */
export async function tryRequest(
  client: RequestFn,
  req: SandboxRequest,
): Promise<SandboxResponse | undefined> {
  try {
    return await client.request(req);
  } catch {
    return undefined;
  }
}

export function isOk(response: SandboxResponse | undefined): response is SandboxResponse {
  return response !== undefined && response.status >= 200 && response.status <= 299;
}

export interface LoginResult {
  sessions: Session[];
  exchanges: Exchange[];
}

/** Log in every configured user; a plain message string means it failed. */
export async function login(config: AttackConfig, client: RequestFn): Promise<LoginResult | string> {
  const usernameField = config.login.usernameField ?? 'username';
  const passwordField = config.login.passwordField ?? 'password';
  const tokenField = config.login.tokenField ?? 'token';
  const sessions: Session[] = [];
  const exchanges: Exchange[] = [];

  for (const user of config.users) {
    const headers = { 'content-type': 'application/json' };
    const body = JSON.stringify({ [usernameField]: user.username, [passwordField]: user.password });
    const response = await tryRequest(client, { method: 'POST', path: config.login.path, headers, body });
    if (!isOk(response)) return `Could not log in as ${user.name}.`;
    let parsed: unknown;
    try {
      parsed = JSON.parse(response.body) as unknown;
    } catch {
      parsed = undefined;
    }
    const token = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>)[tokenField] : undefined;
    if (typeof token !== 'string' || token.length === 0) return `Could not log in as ${user.name}.`;
    exchanges.push({ description: `Log in as ${user.name}`, method: 'POST', path: config.login.path, headers, body, response });
    sessions.push({ name: user.name, token });
  }
  return { sessions, exchanges };
}

/** Build the login trace steps shared by every recipe. */
export function loginSteps(exchanges: Exchange[], secrets: string[]): StepParts[] {
  return exchanges.map((exchange) => makeStep(exchange, secrets));
}
