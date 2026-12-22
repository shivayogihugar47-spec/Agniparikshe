import type { AttackAuth, AttackLogin, AttackResource, AttackUser } from './types';

const MAX_STRING = 200;
const MAX_SENSITIVE_FIELDS = 10;
const MAX_SOURCE_HINTS = 20;
const MAX_WRITE_FIELDS = 20;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

const USER_KEYS = new Set(['name', 'username', 'password']);
const LOGIN_KEYS = new Set(['path', 'usernameField', 'passwordField', 'tokenField']);
const AUTH_KEYS = new Set(['header', 'scheme']);
const RESOURCE_KEYS = new Set(['name', 'path', 'ownedIds', 'sensitiveFields', 'writeFields', 'sourceHints']);

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function firstUnknownKey(obj: Record<string, unknown>, allowed: Set<string>): string | undefined {
  return Object.keys(obj).find((key) => !allowed.has(key));
}

export function stringError(value: unknown, label: string): string | undefined {
  if (typeof value !== 'string') return `${label} must be a string.`;
  if (value.length === 0) return `${label} must not be empty.`;
  if (value.length > MAX_STRING) return `${label} must be at most ${MAX_STRING} characters.`;
  return undefined;
}

/** Path rules shared by login.path, healthPath and resource paths. */
export function pathError(value: unknown, label: string, needsIdSlot: boolean): string | undefined {
  if (typeof value !== 'string') return `${label} must be a string.`;
  if (value.length === 0 || value.length > MAX_STRING) return `${label} must be a short string.`;
  if (!value.startsWith('/')) return `${label} must start with "/".`;
  if (value.startsWith('//')) return `${label} must not start with "//".`;
  if (value.includes('://')) return `${label} must not contain "://".`;
  if (value.includes('\\')) return `${label} must not contain a backslash.`;
  if (needsIdSlot) {
    const slots = value.split('{id}').length - 1;
    if (slots !== 1) return `${label} must contain exactly one {id}.`;
  }
  return undefined;
}

export function readUser(value: unknown, index: number): AttackUser | string {
  if (!isPlainObject(value)) return `User ${index + 1} must be an object.`;
  const unknown = firstUnknownKey(value, USER_KEYS);
  if (unknown) return `User ${index + 1} has an unknown key: "${unknown}".`;
  for (const key of ['name', 'username', 'password'] as const) {
    const err = stringError(value[key], `User ${index + 1} "${key}"`);
    if (err) return err;
  }
  return {
    name: value.name as string,
    username: value.username as string,
    password: value.password as string,
  };
}

export function readLogin(value: unknown): AttackLogin | string {
  if (!isPlainObject(value)) return 'login must be an object.';
  const unknown = firstUnknownKey(value, LOGIN_KEYS);
  if (unknown) return `login has an unknown key: "${unknown}".`;
  const pathErr = pathError(value.path, 'login.path', false);
  if (pathErr) return pathErr;
  const login: AttackLogin = { path: value.path as string };
  for (const key of ['usernameField', 'passwordField', 'tokenField'] as const) {
    if (value[key] === undefined) continue;
    const err = stringError(value[key], `login.${key}`);
    if (err) return err;
    login[key] = value[key] as string;
  }
  return login;
}

export function readAuth(value: unknown): AttackAuth | string {
  if (!isPlainObject(value)) return 'auth must be an object.';
  const unknown = firstUnknownKey(value, AUTH_KEYS);
  if (unknown) return `auth has an unknown key: "${unknown}".`;
  const auth: AttackAuth = {};
  for (const key of ['header', 'scheme'] as const) {
    if (value[key] === undefined) continue;
    const err = stringError(value[key], `auth.${key}`);
    if (err) return err;
    auth[key] = value[key] as string;
  }
  return auth;
}

function stringArrayError(value: unknown, label: string, max: number): string | undefined {
  if (!Array.isArray(value)) return `${label} must be an array.`;
  if (value.length > max) return `${label} must have at most ${max} items.`;
  for (const item of value) {
    const err = stringError(item, `${label} item`);
    if (err) return err;
  }
  return undefined;
}

export function readResource(
  value: unknown,
  index: number,
  userNames: [string, string],
): AttackResource | string {
  const label = `resource ${index + 1}`;
  if (!isPlainObject(value)) return `${label} must be an object.`;
  const unknown = firstUnknownKey(value, RESOURCE_KEYS);
  if (unknown) return `${label} has an unknown key: "${unknown}".`;
  const nameErr = stringError(value.name, `${label} "name"`);
  if (nameErr) return nameErr;
  const pathErr = pathError(value.path, `${label} "path"`, true);
  if (pathErr) return pathErr;
  if (!isPlainObject(value.ownedIds)) return `${label} "ownedIds" must be an object.`;
  const ownedIds: Record<string, string[]> = {};
  for (const userName of userNames) {
    const ids = value.ownedIds[userName];
    if (!Array.isArray(ids) || ids.length === 0) {
      return `${label} "ownedIds" must list at least one id for "${userName}".`;
    }
    for (const id of ids) {
      if (typeof id !== 'string' || !ID_RE.test(id)) {
        return `${label} has an invalid id (use letters, digits, "_" or "-", up to 64 characters).`;
      }
    }
    ownedIds[userName] = ids as string[];
  }
  for (const key of Object.keys(value.ownedIds)) {
    if (!userNames.includes(key)) return `${label} "ownedIds" has an unknown user "${key}".`;
  }
  const resource: AttackResource = { name: value.name as string, path: value.path as string, ownedIds };
  if (value.sensitiveFields !== undefined) {
    const err = stringArrayError(value.sensitiveFields, `${label} "sensitiveFields"`, MAX_SENSITIVE_FIELDS);
    if (err) return err;
    resource.sensitiveFields = value.sensitiveFields as string[];
  }
  if (value.writeFields !== undefined) {
    const err = stringArrayError(value.writeFields, `${label} "writeFields"`, MAX_WRITE_FIELDS);
    if (err) return err;
    resource.writeFields = value.writeFields as string[];
  }
  if (value.sourceHints !== undefined) {
    const err = stringArrayError(value.sourceHints, `${label} "sourceHints"`, MAX_SOURCE_HINTS);
    if (err) return err;
    resource.sourceHints = value.sourceHints as string[];
  }
  return resource;
}
