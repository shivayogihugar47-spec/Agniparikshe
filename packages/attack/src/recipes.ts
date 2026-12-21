import type { SandboxRequest, SandboxResponse } from '@agniparikshe/sandbox';
import { isLeak } from './checker';
import { cap, crossUserMessage, noLoginMessage, skippedResult } from './messages';
import { makeStep, toTrace, type Exchange, type StepParts } from './trace';
import type { AttackConfig, AttackResource, RecipeResult, RecipeRun, RequestFn } from './types';

const CROSS_USER_RULE = 'AGNI-AUTHZ-001';
const NO_LOGIN_RULES = ['AGNI-AUTH-001', 'AGNI-AUTH-002'];

interface Session {
  name: string;
  token: string;
}

function authHeaders(config: AttackConfig, token: string): Record<string, string> {
  const header = config.auth?.header ?? 'Authorization';
  const scheme = config.auth?.scheme ?? 'Bearer';
  return { [header]: `${scheme} ${token}` };
}

function fillPath(path: string, id: string): string {
  return path.replace('{id}', id);
}

/** Send a request; a sandbox failure becomes `undefined` instead of throwing. */
async function tryRequest(client: RequestFn, req: SandboxRequest): Promise<SandboxResponse | undefined> {
  try {
    return await client.request(req);
  } catch {
    return undefined;
  }
}

function isOk(response: SandboxResponse | undefined): response is SandboxResponse {
  return response !== undefined && response.status >= 200 && response.status <= 299;
}

interface LoginResult {
  sessions: Session[];
  exchanges: Exchange[];
}

/** Log in every configured user; a plain message string means it failed. */
async function login(config: AttackConfig, client: RequestFn): Promise<LoginResult | string> {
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

/** Victim reads their own record, then the attacker reads it with the attacker's token. */
async function crossUserRead(config: AttackConfig, client: RequestFn, resource: AttackResource, sessions: Session[], secrets: string[], traceId: string, initial: StepParts[]): Promise<RecipeResult> {
  const parts: StepParts[] = [...initial];
  const directions: [Session, Session][] = [
    [sessions[0], sessions[1]],
    [sessions[1], sessions[0]],
  ];
  let exploitSucceeded = false;
  let message = '';
  let attempts = 0;

  for (const [attacker, victim] of directions) {
    for (const id of resource.ownedIds[victim.name] ?? []) {
      const path = fillPath(resource.path, id);
      const ownHeaders = authHeaders(config, victim.token);
      const baseline = await tryRequest(client, { method: 'GET', path, headers: ownHeaders });
      if (!isOk(baseline)) continue;
      parts.push(makeStep({ description: `${cap(victim.name)} reads their own ${resource.name} (baseline)`, method: 'GET', path, headers: ownHeaders, response: baseline }, secrets));

      const attackHeaders = authHeaders(config, attacker.token);
      const attack = await tryRequest(client, { method: 'GET', path, headers: attackHeaders });
      if (!attack) continue;
      parts.push(makeStep({ description: `${cap(attacker.name)} asks for ${cap(victim.name)}'s ${resource.name} using ${cap(attacker.name)}'s login`, method: 'GET', path, headers: attackHeaders, response: attack }, secrets));
      attempts++;

      const leak = isLeak({ baselineStatus: baseline.status, baselineBody: baseline.body, attackStatus: attack.status, attackBody: attack.body, sensitiveFields: resource.sensitiveFields });
      message = crossUserMessage(attacker.name, victim.name, resource.name, leak);
      if (leak.leaked) {
        exploitSucceeded = true;
        break;
      }
    }
    if (exploitSucceeded) break;
  }

  if (attempts === 0) {
    return skippedResult('cross-user-read', resource, [CROSS_USER_RULE], `The owner could not read their own ${resource.name}, so this check was skipped.`, traceId, parts);
  }
  return {
    recipe: 'cross-user-read',
    resourceName: resource.name,
    resourcePath: resource.path,
    ruleIds: [CROSS_USER_RULE],
    exploitSucceeded,
    trace: toTrace(traceId, parts, exploitSucceeded, message),
  };
}

/** The owner's record is requested again with no login at all. */
async function noLoginRead(config: AttackConfig, client: RequestFn, resource: AttackResource, sessions: Session[], secrets: string[], traceId: string, initial: StepParts[]): Promise<RecipeResult> {
  const parts: StepParts[] = [...initial];
  const victim = sessions[0];
  let exploitSucceeded = false;
  let message = '';
  let attempts = 0;

  for (const id of resource.ownedIds[victim.name] ?? []) {
    const path = fillPath(resource.path, id);
    const ownHeaders = authHeaders(config, victim.token);
    const baseline = await tryRequest(client, { method: 'GET', path, headers: ownHeaders });
    if (!isOk(baseline)) continue;
    parts.push(makeStep({ description: `${cap(victim.name)} reads their own ${resource.name} (baseline)`, method: 'GET', path, headers: ownHeaders, response: baseline }, secrets));

    const attack = await tryRequest(client, { method: 'GET', path });
    if (!attack) continue;
    parts.push(makeStep({ description: `${cap(victim.name)}'s ${resource.name} is requested with no login`, method: 'GET', path, headers: {}, response: attack }, secrets));
    attempts++;

    const leak = isLeak({ baselineStatus: baseline.status, baselineBody: baseline.body, attackStatus: attack.status, attackBody: attack.body, sensitiveFields: resource.sensitiveFields });
    message = noLoginMessage(victim.name, resource.name, leak);
    if (leak.leaked) {
      exploitSucceeded = true;
      break;
    }
  }

  if (attempts === 0) {
    return skippedResult('no-login-read', resource, NO_LOGIN_RULES, `The owner could not read their own ${resource.name}, so this check was skipped.`, traceId, parts);
  }
  return {
    recipe: 'no-login-read',
    resourceName: resource.name,
    resourcePath: resource.path,
    ruleIds: NO_LOGIN_RULES,
    exploitSucceeded,
    trace: toTrace(traceId, parts, exploitSucceeded, message),
  };
}

/** Log in both users, then run every recipe for every resource. */
export async function runRecipes(config: AttackConfig, client: RequestFn): Promise<RecipeRun> {
  const sessionResult = await login(config, client);
  if (typeof sessionResult === 'string') return { results: [], error: sessionResult };

  const secrets = config.users.map((user) => user.password);
  for (const session of sessionResult.sessions) secrets.push(session.token);
  const loginParts = sessionResult.exchanges.map((exchange) => makeStep(exchange, secrets));

  const results: RecipeResult[] = [];
  let counter = 1;
  for (const resource of config.resources) {
    results.push(await crossUserRead(config, client, resource, sessionResult.sessions, secrets, `trace-${counter++}`, loginParts));
    results.push(await noLoginRead(config, client, resource, sessionResult.sessions, secrets, `trace-${counter++}`, loginParts));
  }
  return { results };
}
