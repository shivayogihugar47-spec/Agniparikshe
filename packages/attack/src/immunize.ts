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

const MASS_ASSIGN_ACTIONS = [
  'Copy only the fields a user is allowed to change onto the record.',
  'Never pass req.body straight into create or update.',
  'Reject or ignore privileged fields such as role, isAdmin or balance.',
  'Run Agniparikshe again and confirm the extra field is no longer kept.',
];

const MASS_ASSIGN_RULES = [
  'Only copy the fields a user is allowed to change onto a record.',
  'Never spread or assign the whole request body onto a database record.',
  'Keep a list of allowed fields per route and enforce it on the server.',
  'Never let a user set role, isAdmin, balance or any other privileged field.',
  'Add a regression test that sends an extra admin field and expects it to be ignored.',
];

const SQLI_ACTIONS = [
  'Use parameterised queries or an ORM binding for every value that reaches SQL.',
  'Never build a SQL string by joining a request value into it.',
  'Validate that an id has the expected shape before using it in a query.',
  'Run Agniparikshe again and confirm the quote no longer causes a database error.',
];

const SQLI_RULES = [
  'Use parameterised queries (placeholders) for every value that reaches SQL.',
  'Never concatenate or template request values into a SQL string.',
  'Let the ORM or driver bind the values; do not "fix" quotes by hand.',
  'Return a generic message and hide database errors from the client.',
  'Add a regression test that sends a quote in an id and expects no database error.',
];

const DEFAULT_CREDS_ACTIONS = [
  'Remove the demo or default login from the page, the README and the seed data.',
  'Require a strong, unique password for any seeded account.',
  'Block sign-in with well-known passwords such as "admin".',
  'Run Agniparikshe again and confirm the default login no longer works.',
];

const DEFAULT_CREDS_RULES = [
  'Never ship default or demo credentials in code, page content or seed data.',
  'Never print a working username and password in a README, landing page or help text.',
  'Require a strong password for every seeded or demo account.',
  'Reject well-known passwords such as "admin", "password" or "123456".',
  'Add a regression test that proves the default login is refused.',
];

const CORS_ACTIONS = [
  'Replace any reflected Origin with an explicit list of trusted origins.',
  'Never answer with "Access-Control-Allow-Origin: *" while also allowing credentials.',
  'Only allow credentials for origins you fully trust and control.',
  'Run Agniparikshe again and confirm the hostile origin is refused.',
];

const CORS_RULES = [
  'Never echo the request Origin straight back in Access-Control-Allow-Origin.',
  'Allow only an explicit list of trusted origins; do not reflect arbitrary origins.',
  'Never combine "Access-Control-Allow-Origin: *" with Access-Control-Allow-Credentials: true.',
  'Only set Access-Control-Allow-Credentials: true for origins you control.',
  'Keep the origin allow-list in configuration, not in per-route code.',
  'Add a regression test that sends a hostile Origin and expects it to be refused.',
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

function massAssignmentTest(config: AttackConfig, resource: AttackResource): string {
  const [userA] = config.users;
  const id = resource.ownedIds[userA.name][0];
  const target = resource.path.replace('{id}', String(id));
  return [
    "import test from 'node:test';",
    "import assert from 'node:assert';",
    '',
    "const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';",
    `const LOGIN_PATH = ${JSON.stringify(config.login.path)};`,
    `const TARGET = ${JSON.stringify(target)};`,
    `const USER_A = { username: ${JSON.stringify(userA.username)}, password: ${JSON.stringify(userA.password)} };`,
    '',
    loginHelper(config),
    '',
    `test('extra privileged fields are ignored on the ${resource.name}', async () => {`,
    '  const token = await login(USER_A);',
    '  const res = await fetch(BASE_URL + TARGET, {',
    "    method: 'PATCH',",
    '    headers: {',
    "      'content-type': 'application/json',",
    headerLine(config),
    '    },',
    "    body: JSON.stringify({ isAdmin: true, role: 'admin' }),",
    '  });',
    '  const data = await res.json().catch(() => ({}));',
    "  assert.notEqual(data.isAdmin, true, 'isAdmin must not be kept');",
    "  assert.notEqual(data.role, 'admin', 'role must not be set by the user');",
    '});',
    '',
  ].join('\n');
}

function sqlInjectionTest(config: AttackConfig, resource: AttackResource): string {
  const [userA] = config.users;
  const id = resource.ownedIds[userA.name][0];
  const target = resource.path.replace('{id}', `${id}'`);
  return [
    "import test from 'node:test';",
    "import assert from 'node:assert';",
    '',
    "const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';",
    `const LOGIN_PATH = ${JSON.stringify(config.login.path)};`,
    `const TARGET = ${JSON.stringify(target)};`,
    `const USER_A = { username: ${JSON.stringify(userA.username)}, password: ${JSON.stringify(userA.password)} };`,
    '',
    loginHelper(config),
    '',
    `test('a quote in the ${resource.name} id does not raise a database error', async () => {`,
    '  const token = await login(USER_A);',
    '  const res = await fetch(BASE_URL + encodeURI(TARGET), {',
    '    headers: {',
    headerLine(config),
    '    },',
    '  });',
    '  const text = await res.text();',
    "  assert.ok(",
    "    !/SQL syntax|sqlite|Sequelize|syntax error at or near|mysql_|PG::/i.test(text),",
    "    'a database error leaked to the client',",
    '  );',
    '});',
    '',
  ].join('\n');
}

function defaultCredentialsTest(config: AttackConfig): string {
  const usernameField = JSON.stringify(config.login.usernameField ?? 'username');
  const passwordField = JSON.stringify(config.login.passwordField ?? 'password');
  return [
    "import test from 'node:test';",
    "import assert from 'node:assert';",
    '',
    "const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';",
    `const LOGIN_PATH = ${JSON.stringify(config.login.path)};`,
    '',
    "test('well-known default credentials are refused', async () => {",
    '  const res = await fetch(BASE_URL + LOGIN_PATH, {',
    "    method: 'POST',",
    "    headers: { 'content-type': 'application/json' },",
    `    body: JSON.stringify({ ${usernameField}: 'admin', ${passwordField}: 'admin' }),`,
    '  });',
    "  assert.ok(!res.ok, 'the default login should not succeed');",
    '});',
    '',
  ].join('\n');
}

function corsTest(config: AttackConfig): string {
  const resource = config.resources[0];
  const path = resource ? resource.path.replace('/{id}', '') : '/';
  return [
    "import test from 'node:test';",
    "import assert from 'node:assert';",
    '',
    "const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';",
    `const TARGET = ${JSON.stringify(path)};`,
    "const HOSTILE_ORIGIN = 'https://evil.agniparikshe.example';",
    '',
    "test('a hostile website origin is not trusted', async () => {",
    '  const res = await fetch(BASE_URL + TARGET, {',
    '    headers: { Origin: HOSTILE_ORIGIN },',
    '  });',
    "  const allowOrigin = res.headers.get('access-control-allow-origin') || '';",
    "  assert.notEqual(allowOrigin, HOSTILE_ORIGIN, 'the hostile origin must not be echoed back');",
    "  const allowCreds = (res.headers.get('access-control-allow-credentials') || '').toLowerCase() === 'true';",
    "  assert.ok(",
    "    !(allowOrigin === '*' && allowCreds),",
    "    'wildcard origin must not be combined with credentials',",
    '  );',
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
  if (ruleId === 'AGNI-AUTHZ-002') {
    return {
      userActions: MASS_ASSIGN_ACTIONS,
      saferPrompt: `Build the ${resource.name} routes. Copy only the fields a user is allowed to change and never pass the whole request body into create or update.`,
      rulesFile: { fileName: '.cursorrules', content: rulesContent(MASS_ASSIGN_RULES) },
      regressionTest: { fileName: `${resource.name}.mass-assignment.test.mjs`, content: massAssignmentTest(config, resource) },
    };
  }
  if (ruleId === 'AGNI-INJ-001') {
    return {
      userActions: SQLI_ACTIONS,
      saferPrompt: `Build the ${resource.name} routes. Use parameterised queries for every value and never join a request value into a SQL string.`,
      rulesFile: { fileName: '.cursorrules', content: rulesContent(SQLI_RULES) },
      regressionTest: { fileName: `${resource.name}.sql-injection.test.mjs`, content: sqlInjectionTest(config, resource) },
    };
  }
  if (ruleId === 'AGNI-SEC-002') {
    return {
      userActions: DEFAULT_CREDS_ACTIONS,
      saferPrompt:
        'Remove every default or demo credential from the page content, the README and the seed data, and refuse well-known passwords such as "admin".',
      rulesFile: { fileName: '.cursorrules', content: rulesContent(DEFAULT_CREDS_RULES) },
      regressionTest: { fileName: 'default-credentials.test.mjs', content: defaultCredentialsTest(config) },
    };
  }
  if (ruleId === 'AGNI-CONF-001') {
    return {
      userActions: CORS_ACTIONS,
      saferPrompt:
        'Restrict CORS to an explicit list of trusted origins and never reflect the request Origin or combine a wildcard origin with credentials.',
      rulesFile: { fileName: '.cursorrules', content: rulesContent(CORS_RULES) },
      regressionTest: { fileName: 'cors-origin.test.mjs', content: corsTest(config) },
    };
  }
  return {
    userActions: NO_LOGIN_ACTIONS,
    saferPrompt: `Build the ${resource.name} routes. Every route that returns or changes a record must require a logged-in user and return 401 when the caller is not authenticated.`,
    rulesFile: { fileName: '.cursorrules', content: rulesContent(NO_LOGIN_RULES) },
    regressionTest: { fileName: `${resource.name}.auth.test.mjs`, content: noLoginTest(config, resource) },
  };
}
