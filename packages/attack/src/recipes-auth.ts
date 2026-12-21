import { isLeak } from './checker';
import { cap, invalidTokenMessage, noLoginMessage, skippedResult } from './messages';
import { authHeaders, fillPath, isOk, tryRequest, type Session } from './session';
import { makeStep, toTrace, type StepParts } from './trace';
import type { AttackConfig, AttackResource, RecipeResult, RequestFn } from './types';

const AUTH_RULES = ['AGNI-AUTH-001', 'AGNI-AUTH-002'];
/** A marker token that no real login ever returns. */
const INVALID_TOKEN = 'agniparikshe-invalid-token-0000';

/** The owner's record is requested again with no login at all. */
export async function noLoginRead(config: AttackConfig, client: RequestFn, resource: AttackResource, sessions: Session[], secrets: string[], traceId: string, initial: StepParts[]): Promise<RecipeResult> {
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
    return skippedResult('no-login-read', resource, AUTH_RULES, `The owner could not read their own ${resource.name}, so this check was skipped.`, traceId, parts);
  }
  return {
    recipe: 'no-login-read',
    resourceName: resource.name,
    resourcePath: resource.path,
    ruleIds: AUTH_RULES,
    exploitSucceeded,
    trace: toTrace(traceId, parts, exploitSucceeded, message),
  };
}

/** The owner's record is requested again with a token the app never issued. */
export async function invalidTokenRead(config: AttackConfig, client: RequestFn, resource: AttackResource, sessions: Session[], secrets: string[], traceId: string, initial: StepParts[]): Promise<RecipeResult> {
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

    const attackHeaders = authHeaders(config, INVALID_TOKEN);
    const attack = await tryRequest(client, { method: 'GET', path, headers: attackHeaders });
    if (!attack) continue;
    parts.push(makeStep({ description: `${cap(victim.name)}'s ${resource.name} is requested with an invalid login token`, method: 'GET', path, headers: attackHeaders, response: attack }, secrets));
    attempts++;

    const leak = isLeak({ baselineStatus: baseline.status, baselineBody: baseline.body, attackStatus: attack.status, attackBody: attack.body, sensitiveFields: resource.sensitiveFields });
    message = invalidTokenMessage(victim.name, resource.name, leak);
    if (leak.leaked) {
      exploitSucceeded = true;
      break;
    }
  }

  if (attempts === 0) {
    return skippedResult('invalid-token-read', resource, AUTH_RULES, `The owner could not read their own ${resource.name}, so this check was skipped.`, traceId, parts);
  }
  return {
    recipe: 'invalid-token-read',
    resourceName: resource.name,
    resourcePath: resource.path,
    ruleIds: AUTH_RULES,
    exploitSucceeded,
    trace: toTrace(traceId, parts, exploitSucceeded, message),
  };
}
