import type { AttackConfig, AttackResource } from './types';

export interface ImmunizeBundle {
  userActions: string[];
  saferPrompt: string;
  rulesFile: { fileName: string; content: string };
  regressionTest: { fileName: string; content: string };
}

const OWNERSHIP_ACTIONS = [
  'Add a check that the record belongs to the logged-in user before returning it.',
  'Return 404 or 403 when the record does not belong to the logged-in user.',
  'Run Agniparikshe again and confirm the attack is blocked.',
];

const NO_LOGIN_ACTIONS = [
  'Require a logged-in user on every route that returns or changes data.',
  'Return 401 when the caller has no valid login.',
  'Run Agniparikshe again and confirm the attack is blocked.',
];

const OWNERSHIP_RULES = [
  'Every route that returns or changes a record must check that the record belongs to the logged-in user.',
  'Never trust an id that comes from the URL; always compare the record owner to the logged-in user.',
  'Return 403 or 404 when a record does not belong to the logged-in user.',
  'Read the current user from the verified session or token, never from the request body.',
  'Keep the ownership check next to the data access code, not only in the user interface.',
  'Do not add an endpoint that returns every record unless the caller is an administrator.',
  'Add a regression test that proves one user cannot read another user\'s record.',
];

const NO_LOGIN_RULES = [
  'Every route that returns or changes data must require a logged-in user.',
  'Reject requests with no valid token with 401 before touching the database.',
  'Never make a data route public just because it is convenient for the user interface.',
  'Check the session or token with the same code on every route, not per route by hand.',
  'Return as little as possible when a request is refused.',
  'Add a regression test that calls every data route with no token and expects 401.',
];

function rulesContent(rules: string[]): string {
  return ['# Rules for AI coding tools', '', ...rules.map((rule, index) => `${index + 1}. ${rule}`)].join('\n');
}

function loginHelper(config: AttackConfig): string {
  const usernameField = JSON.stringify(config.login.usernameField ?? 'username');
  const passwordField = JSON.stringify(config.login.passwordField ?? 'password');
  const tokenField = JSON.stringify(config.login.tokenField ?? 'token');
  return [
    'async function login(user) {',
    "  const res = await fetch(BASE_URL + LOGIN_PATH, {",
    "    method: 'POST',",
    "    headers: { 'content-type': 'application/json' },",
    `    body: JSON.stringify({ ${usernameField}: user.username, ${passwordField}: user.password }),`,
    '  });',
    "  assert.ok(res.ok, 'login should succeed for ' + user.username);",
    '  const data = await res.json();',
    `  return data[${tokenField}];`,
    '}',
  ].join('\n');
}

function headerLine(config: AttackConfig): string {
  const header = JSON.stringify(config.auth?.header ?? 'Authorization');
  const scheme = JSON.stringify(`${config.auth?.scheme ?? 'Bearer'} `);
  return `      ${header}: ${scheme} + token,`;
}

function ownershipTest(config: AttackConfig, resource: AttackResource): string {
  const [userA, userB] = config.users;
  const victimId = resource.ownedIds[userB.name][0];
  const target = resource.path.replace('{id}', String(victimId));
  return [
    "import test from 'node:test';",
    "import assert from 'node:assert';",
    '',
    "const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';",
    `const LOGIN_PATH = ${JSON.stringify(config.login.path)};`,
    `const TARGET = ${JSON.stringify(target)};`,
    `const USER_A = { username: ${JSON.stringify(userA.username)}, password: ${JSON.stringify(userA.password)} };`,
    `const USER_B = { username: ${JSON.stringify(userB.username)}, password: ${JSON.stringify(userB.password)} };`,
    '',
    loginHelper(config),
    '',
    `test('one user cannot read another user ${resource.name}', async () => {`,
    '  const token = await login(USER_A);',
    '  const res = await fetch(BASE_URL + TARGET, {',
    '    headers: {',
    headerLine(config),
    '    },',
    '  });',
    "  assert.ok([401, 403, 404].includes(res.status), 'expected 401, 403 or 404 but got ' + res.status);",
    '});',
    '',
  ].join('\n');
}

function noLoginTest(config: AttackConfig, resource: AttackResource): string {
  const owner = config.users[0];
  const id = resource.ownedIds[owner.name][0];
  const target = resource.path.replace('{id}', String(id));
  return [
    "import test from 'node:test';",
    "import assert from 'node:assert';",
    '',
    "const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';",
    `const TARGET = ${JSON.stringify(target)};`,
    '',
    `test('${resource.name} is not readable without a login', async () => {`,
    '  const res = await fetch(BASE_URL + TARGET);',
    "  assert.ok([401, 403].includes(res.status), 'expected 401 or 403 but got ' + res.status);",
    '});',
    '',
  ].join('\n');
}

/** Build the "immunize" bundle for a confirmed finding. */
export function buildImmunizeBundle(ruleId: string, config: AttackConfig, resource: AttackResource): ImmunizeBundle {
  if (ruleId === 'AGNI-AUTHZ-001') {
    return {
      userActions: OWNERSHIP_ACTIONS,
      saferPrompt: `Build the ${resource.name} routes. Every route that returns or changes a record must check that the record belongs to the logged-in user and return 403 or 404 otherwise. Never trust an id that comes from the URL.`,
      rulesFile: { fileName: '.cursorrules', content: rulesContent(OWNERSHIP_RULES) },
      regressionTest: { fileName: `${resource.name}.ownership.test.mjs`, content: ownershipTest(config, resource) },
    };
  }
  return {
    userActions: NO_LOGIN_ACTIONS,
    saferPrompt: `Build the ${resource.name} routes. Every route that returns or changes a record must require a logged-in user and return 401 when the caller is not authenticated.`,
    rulesFile: { fileName: '.cursorrules', content: rulesContent(NO_LOGIN_RULES) },
    regressionTest: { fileName: `${resource.name}.auth.test.mjs`, content: noLoginTest(config, resource) },
  };
}
