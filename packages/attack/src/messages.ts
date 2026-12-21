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
