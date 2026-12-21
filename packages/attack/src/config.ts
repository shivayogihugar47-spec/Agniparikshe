import type {
  AttackAuth,
  AttackConfig,
  AttackLogin,
  AttackResource,
  AttackUser,
} from './types';

const MAX_STRING = 200;
const MAX_RESOURCES = 10;
const MAX_SENSITIVE_FIELDS = 10;
const MAX_SOURCE_HINTS = 20;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

const TOP_KEYS = new Set(['version', 'name', 'port', 'healthPath', 'users', 'login', 'auth', 'resources']);
const USER_KEYS = new Set(['name', 'username', 'password']);
const LOGIN_KEYS = new Set(['path', 'usernameField', 'passwordField', 'tokenField']);
const AUTH_KEYS = new Set(['header', 'scheme']);
const RESOURCE_KEYS = new Set(['name', 'path', 'ownedIds', 'sensitiveFields', 'sourceHints']);

export type ConfigResult =
  | { ok: true; config: AttackConfig }
  | { ok: false; error: string };

function fail(error: string): ConfigResult {
  return { ok: false, error };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function firstUnknownKey(obj: Record<string, unknown>, allowed: Set<string>): string | undefined {
  return Object.keys(obj).find((key) => !allowed.has(key));
}

function stringError(value: unknown, label: string): string | undefined {
  if (typeof value !== 'string') return `${label} must be a string.`;
  if (value.length === 0) return `${label} must not be empty.`;
  if (value.length > MAX_STRING) return `${label} must be at most ${MAX_STRING} characters.`;
  return undefined;
}

/** Path rules shared by login.path, healthPath and resource paths. */
function pathError(value: unknown, label: string, needsIdSlot: boolean): string | undefined {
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

function readUser(value: unknown, index: number): AttackUser | string {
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

function readLogin(value: unknown): AttackLogin | string {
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

function readAuth(value: unknown): AttackAuth | string {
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

function readResource(value: unknown, index: number, userNames: [string, string]): AttackResource | string {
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
  if (value.sourceHints !== undefined) {
    const err = stringArrayError(value.sourceHints, `${label} "sourceHints"`, MAX_SOURCE_HINTS);
    if (err) return err;
    resource.sourceHints = value.sourceHints as string[];
  }
  return resource;
}

/**
 * Validate an unknown value as an attack configuration.
 * Never throws: returns a plain message instead.
 */
export function validateConfig(input: unknown): ConfigResult {
  if (!isPlainObject(input)) return fail('The attack configuration must be a JSON object.');
  const unknownTop = firstUnknownKey(input, TOP_KEYS);
  if (unknownTop) return fail(`The attack configuration has an unknown key: "${unknownTop}".`);
  if (input.version !== 1) return fail('The attack configuration version must be 1.');

  const nameErr = stringError(input.name, 'name');
  if (nameErr) return fail(nameErr);

  let port = 3000;
  if (input.port !== undefined) {
    if (typeof input.port !== 'number' || !Number.isInteger(input.port) || input.port < 1 || input.port > 65535) {
      return fail('port must be a whole number between 1 and 65535.');
    }
    port = input.port;
  }

  let healthPath = '/';
  if (input.healthPath !== undefined) {
    const err = pathError(input.healthPath, 'healthPath', false);
    if (err) return fail(err);
    healthPath = input.healthPath as string;
  }

  if (!Array.isArray(input.users) || input.users.length !== 2) {
    return fail('users must contain exactly 2 users.');
  }
  const users: AttackUser[] = [];
  for (let i = 0; i < input.users.length; i++) {
    const user = readUser(input.users[i], i);
    if (typeof user === 'string') return fail(user);
    users.push(user);
  }
  if (users[0].name === users[1].name) return fail('users must have two different names.');

  const login = readLogin(input.login);
  if (typeof login === 'string') return fail(login);

  let auth: AttackAuth | undefined;
  if (input.auth !== undefined) {
    const parsed = readAuth(input.auth);
    if (typeof parsed === 'string') return fail(parsed);
    auth = parsed;
  }

  if (!Array.isArray(input.resources) || input.resources.length < 1) {
    return fail('resources must contain at least 1 resource.');
  }
  if (input.resources.length > MAX_RESOURCES) {
    return fail(`resources must contain at most ${MAX_RESOURCES} resources.`);
  }
  const userNames: [string, string] = [users[0].name, users[1].name];
  const resources: AttackResource[] = [];
  for (let i = 0; i < input.resources.length; i++) {
    const resource = readResource(input.resources[i], i, userNames);
    if (typeof resource === 'string') return fail(resource);
    resources.push(resource);
  }

  const config: AttackConfig = {
    version: 1,
    name: input.name as string,
    port,
    healthPath,
    users: [users[0], users[1]],
    login,
    resources,
  };
  if (auth) config.auth = auth;
  return { ok: true, config };
}
