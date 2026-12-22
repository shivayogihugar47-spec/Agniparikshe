import type { LeakResult } from './checker';
import { toTrace, type StepParts } from './trace';
import type { AttackResource, RecipeResult } from './types';

export function cap(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function blockMessage(leak: LeakResult): string {
  return `Attack blocked: ${lowerFirst(leak.reason)}`;
}

export function crossUserMessage(attacker: string, victim: string, resource: string, leak: LeakResult): string {
  if (!leak.leaked) return blockMessage(leak);
  const fields = leak.fields.length > 0 ? ` (fields: ${leak.fields.join(', ')})` : '';
  return `${cap(attacker)} received ${cap(victim)}'s private ${resource} data${fields}.`;
}

export function noLoginMessage(victim: string, resource: string, leak: LeakResult): string {
  if (!leak.leaked) return blockMessage(leak);
  const fields = leak.fields.length > 0 ? ` (fields: ${leak.fields.join(', ')})` : '';
  return `${cap(victim)}'s private ${resource} data was returned with no login${fields}.`;
}

export function crossUserListMessage(attacker: string, victim: string, resource: string, leak: LeakResult): string {
  if (!leak.leaked) return blockMessage(leak);
  const fields = leak.fields.length > 0 ? ` (fields: ${leak.fields.join(', ')})` : '';
  return `${cap(attacker)} received ${cap(victim)}'s private ${resource} data from the ${resource} list${fields}.`;
}

export function invalidTokenMessage(victim: string, resource: string, leak: LeakResult): string {
  if (!leak.leaked) return blockMessage(leak);
  const fields = leak.fields.length > 0 ? ` (fields: ${leak.fields.join(', ')})` : '';
  return `${cap(victim)}'s private ${resource} data was returned with an invalid login token${fields}.`;
}

export function crossUserUpdateMessage(attacker: string, victim: string, resource: string, changed: boolean): string {
  if (!changed) return `Attack blocked: ${cap(attacker)}'s change did not reach ${cap(victim)}'s ${resource}.`;
  return `${cap(attacker)} changed ${cap(victim)}'s ${resource} and ${cap(victim)} saw the change.`;
}

export function massAssignmentMessage(attacker: string, resource: string, field: string | undefined): string {
  if (!field) return `Attack blocked: the extra admin field was ignored on the ${resource}.`;
  return `${cap(attacker)} set the privileged field "${field}" on their own ${resource} and the app kept it.`;
}

export function sqlInjectionMessage(resource: string, hit: boolean): string {
  if (!hit) return `Attack blocked: the database did not report a query error for the ${resource} id.`;
  return `A quote in the ${resource} id made the database return a query error, so the value reaches SQL unsafely.`;
}

export function defaultCredentialsMessage(username: string): string {
  return `The app signs in successfully with the well-known default credentials "${username}".`;
}

export function corsMessage(resource: string, allowOrigin: string, allowCredentials: boolean, reflected: boolean): string {
  if (!reflected) return 'Attack blocked: the app did not trust the hostile origin in the CORS headers.';
  const creds = allowCredentials ? ' and allowed credentials' : '';
  return `The app answered a request from the hostile origin with "Access-Control-Allow-Origin: ${allowOrigin}"${creds}, so any website can read the ${resource} data.`;
}

export function skippedResult(recipe: RecipeResult['recipe'], resource: AttackResource, ruleIds: string[], message: string, traceId: string, parts: StepParts[]): RecipeResult {
  return {
    recipe,
    resourceName: resource.name,
    resourcePath: resource.path,
    ruleIds,
    exploitSucceeded: false,
    skipped: message,
    trace: toTrace(traceId, parts, false, message),
  };
}
