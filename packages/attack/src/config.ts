import type { AttackAuth, AttackConfig, AttackResource, AttackUser } from './types';
import {
  firstUnknownKey,
  isPlainObject,
  pathError,
  readAuth,
  readLogin,
  readResource,
  readUser,
  stringError,
} from './config-fields';

const MAX_RESOURCES = 10;

const TOP_KEYS = new Set(['version', 'name', 'port', 'healthPath', 'users', 'login', 'auth', 'resources']);

export type ConfigResult =
  | { ok: true; config: AttackConfig }
  | { ok: false; error: string };

function fail(error: string): ConfigResult {
  return { ok: false, error };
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
