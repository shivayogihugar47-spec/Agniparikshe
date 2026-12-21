import { isLeak } from './checker';
import { cap, crossUserListMessage, crossUserMessage, skippedResult } from './messages';
import { authHeaders, fillPath, isOk, tryRequest, type Session } from './session';
import { makeStep, toTrace, type StepParts } from './trace';
import type { AttackConfig, AttackResource, RecipeResult, RequestFn } from './types';

const CROSS_USER_RULE = 'AGNI-AUTHZ-001';

/** The collection URL of a resource path, when {id} is the last segment. */
function listPath(path: string): string | undefined {
  const suffix = '/{id}';
  if (!path.endsWith(suffix)) return undefined;
  const base = path.slice(0, -suffix.length);
  return base.length === 0 ? '/' : base;
}

/** Victim reads their own record, then the attacker reads it with their token. */
export async function crossUserRead(config: AttackConfig, client: RequestFn, resource: AttackResource, sessions: Session[], secrets: string[], traceId: string, initial: StepParts[]): Promise<RecipeResult> {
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

/** The attacker lists the whole collection and the victim's record is in it. */
export async function crossUserListRead(config: AttackConfig, client: RequestFn, resource: AttackResource, sessions: Session[], secrets: string[], traceId: string, initial: StepParts[]): Promise<RecipeResult> {
  const parts: StepParts[] = [...initial];
  const collection = listPath(resource.path);
  if (collection === undefined) {
    return skippedResult('cross-user-list-read', resource, [CROSS_USER_RULE], `The ${resource.name} path has no list URL, so this check was skipped.`, traceId, parts);
  }

  const directions: [Session, Session][] = [
    [sessions[0], sessions[1]],
    [sessions[1], sessions[0]],
  ];
  let exploitSucceeded = false;
  let message = '';
  let attempts = 0;

  for (const [attacker, victim] of directions) {
    for (const id of resource.ownedIds[victim.name] ?? []) {
      const ownPath = fillPath(resource.path, id);
      const ownHeaders = authHeaders(config, victim.token);
      const baseline = await tryRequest(client, { method: 'GET', path: ownPath, headers: ownHeaders });
      if (!isOk(baseline)) continue;
      parts.push(makeStep({ description: `${cap(victim.name)} reads their own ${resource.name} (baseline)`, method: 'GET', path: ownPath, headers: ownHeaders, response: baseline }, secrets));

      const attackHeaders = authHeaders(config, attacker.token);
      const attack = await tryRequest(client, { method: 'GET', path: collection, headers: attackHeaders });
      if (!attack) continue;
      parts.push(makeStep({ description: `${cap(attacker.name)} asks for the whole ${resource.name} list using ${cap(attacker.name)}'s login`, method: 'GET', path: collection, headers: attackHeaders, response: attack }, secrets));
      if (attack.status === 404 || attack.status === 405) {
        return skippedResult('cross-user-list-read', resource, [CROSS_USER_RULE], `The app has no ${resource.name} list route, so this check was skipped.`, traceId, parts);
      }
      attempts++;

      const leak = isLeak({ baselineStatus: baseline.status, baselineBody: baseline.body, attackStatus: attack.status, attackBody: attack.body, sensitiveFields: resource.sensitiveFields });
      message = crossUserListMessage(attacker.name, victim.name, resource.name, leak);
      if (leak.leaked) {
        exploitSucceeded = true;
        break;
      }
    }
    if (exploitSucceeded) break;
  }

  if (attempts === 0) {
    return skippedResult('cross-user-list-read', resource, [CROSS_USER_RULE], `The owner could not read their own ${resource.name}, so this check was skipped.`, traceId, parts);
  }
  return {
    recipe: 'cross-user-list-read',
    resourceName: resource.name,
    resourcePath: resource.path,
    ruleIds: [CROSS_USER_RULE],
    exploitSucceeded,
    trace: toTrace(traceId, parts, exploitSucceeded, message),
  };
}
