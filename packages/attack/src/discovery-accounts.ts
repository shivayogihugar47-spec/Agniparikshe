// server-only code
// Account creation and record creation helpers for auto-discovery. Every call
// goes through the shared sandbox request channel. Fake usernames/passwords are
// crypto-random; secret values are never logged.
import { randomBytes } from 'node:crypto';
import type { LoginInfo, SignupInfo } from './discovery-scan';
import { isOk, tryRequest } from './session';
import type { RecipeResult, RequestFn } from './types';

const JSON_HEADERS = { 'content-type': 'application/json' };
const TOKEN_FIELDS = ['accessToken', 'access_token', 'token', 'jwt'];
const ID_FIELD_RE = /(^|_)id$/i;

function hex(length: number): string {
  return randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);
}

export function fakeUsername(): string {
  return `agni-${hex(6)}`;
}

export function fakePassword(): string {
  return `Agni-${hex(10)}!`;
}

export interface SignupPlan {
  identityField: string;
  alsoEmail: boolean;
}

/** The field-name arrangements to try at signup, most likely first (max 4). */
export function signupPlans(fields: string[]): SignupPlan[] {
  const base: SignupPlan[] = [
    { identityField: 'username', alsoEmail: false },
    { identityField: 'email', alsoEmail: false },
    { identityField: 'name', alsoEmail: false },
    { identityField: 'username', alsoEmail: true },
  ];
  if (fields.includes('email') && !fields.includes('username')) return [base[1], base[3], base[0], base[2]];
  if (fields.includes('name') && !fields.includes('username') && !fields.includes('email')) {
    return [base[2], base[0], base[1], base[3]];
  }
  return base;
}

function signupBody(plan: SignupPlan, username: string, password: string): Record<string, unknown> {
  const email = `${username}@example.com`;
  const body: Record<string, unknown> = { password };
  if (plan.identityField === 'email') body.email = email;
  else if (plan.identityField === 'name') body.name = username;
  else body.username = username;
  if (plan.alsoEmail && plan.identityField !== 'email') body.email = email;
  return body;
}

/** One POST to the signup route; true when it answers with a 2xx. */
export async function signupOnce(client: RequestFn, route: SignupInfo, plan: SignupPlan, username: string, password: string): Promise<boolean> {
  const response = await tryRequest(client, {
    method: 'POST',
    path: route.path,
    headers: JSON_HEADERS,
    body: JSON.stringify(signupBody(plan, username, password)),
  });
  return isOk(response);
}

function readField(body: string, names: string[]): string | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body) as unknown;
  } catch {
    return undefined;
  }
  if (!parsed || typeof parsed !== 'object') return undefined;
  const record = parsed as Record<string, unknown>;
  for (const name of names) {
    const value = record[name];
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return undefined;
}

function readId(body: string): string | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body) as unknown;
  } catch {
    return undefined;
  }
  const nodes = Array.isArray(parsed) ? parsed : [parsed];
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const record = node as Record<string, unknown>;
    for (const key of ['id', '_id']) {
      const value = record[key];
      if (typeof value === 'string' || typeof value === 'number') return String(value);
    }
    for (const [key, value] of Object.entries(record)) {
      if (ID_FIELD_RE.test(key) && (typeof value === 'string' || typeof value === 'number')) return String(value);
    }
  }
  return undefined;
}

export interface LoggedIn {
  token: string;
  field: string;
}

/** Log a fake account in, trying the given identity field names in order. */
export async function loginUser(client: RequestFn, route: LoginInfo, fields: string[], username: string, password: string): Promise<LoggedIn | undefined> {
  for (const field of fields) {
    const response = await tryRequest(client, {
      method: 'POST',
      path: route.path,
      headers: JSON_HEADERS,
      body: JSON.stringify({ [field]: username, [route.passwordField]: password }),
    });
    if (!isOk(response)) continue;
    const token = readField(response.body, [route.tokenField, ...TOKEN_FIELDS]);
    if (token) return { token, field };
  }
  return undefined;
}

function valueFor(field: string, seed: string): string | number {
  const name = field.toLowerCase();
  if (name.includes('email')) return `${seed}@example.com`;
  if (name.includes('address')) return '1 Test Street';
  if (/(amount|price|total|qty|quantity|count|weight)/.test(name)) return 1;
  if (/(name|title|item|label|reference|destination|note)/.test(name)) return `Test ${seed}`;
  return `test-${seed}`;
}

/** Create one record with plausible values; returns the new id if any. */
export async function createRecord(client: RequestFn, route: SignupInfo, token: string, seed: string): Promise<string | undefined> {
  const body: Record<string, unknown> = {};
  for (const field of route.fields) body[field] = valueFor(field, seed);
  if (Object.keys(body).length === 0) body.name = `Test ${seed}`;
  const response = await tryRequest(client, {
    method: 'POST',
    path: route.path,
    headers: { ...JSON_HEADERS, Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (!isOk(response)) return undefined;
  return readId(response.body);
}

/** Mark every trace step so the UI can show it was auto-discovered. */
export function addAutoPrefix(result: RecipeResult): RecipeResult {
  return {
    ...result,
    trace: {
      ...result.trace,
      steps: result.trace.steps.map((step) => ({ ...step, description: `(auto-discovered) ${step.description}` })),
    },
  };
}
