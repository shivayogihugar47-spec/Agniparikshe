// server-only code
// Auto-discovery: finds a signup route, creates two fake accounts, finds the
// matching create endpoint and attacks the vulnerable route the static scanner
// already found — all without an agniparikshe.attack.json file. Every HTTP call
// goes through the same sandbox.request() channel the recipes use.
import {
  addAutoPrefix,
  createRecord,
  fakePassword,
  fakeUsername,
  loginUser,
  signupOnce,
  signupPlans,
  type SignupPlan,
} from './discovery-accounts';
import {
  allRoutes,
  bodyFields,
  buildContext,
  findInText,
  nextRouteFileBase,
  normalizedBase,
  pathBase,
  pickField,
  resourceName,
  toTemplate,
  type AttackFinding,
  type DiscoveryContext,
  type InferredResource,
  type LoginInfo,
  type SignupInfo,
} from './discovery-scan';
import { buildConfig } from './discovery-config';
import { runRecipes } from './recipes';
import type { AttackConfig, RecipeResult, RequestFn } from './types';

const USER_FIELDS = ['username', 'email', 'name', 'user', 'login'];
const PASS_FIELDS = ['password', 'pass', 'pwd'];
const TOKEN_FIELDS = ['accessToken', 'access_token', 'token', 'jwt'];
const ROUTE_DETAIL_RE = /The route "([A-Z]+)\s+([^"]+)"/;
const NEXT_HANDLER_RE = /handler "([A-Z]+)"/;

export interface DiscoveryRoutes {
  signup: string;
  login: string;
  create: string;
  resource: string;
}

export type DiscoverOutcome =
  | { outcome: 'could_not_verify'; reason: string }
  | { outcome: 'ran'; results: RecipeResult[]; users: [string, string]; routes: DiscoveryRoutes; config: AttackConfig };

function fail(reason: string): DiscoverOutcome {
  return { outcome: 'could_not_verify', reason };
}

/** Recover the route template, id name and method from a static finding. */
export function inferResourceFromFinding(finding: AttackFinding): InferredResource | null {
  const text = `${finding.explanation} ${finding.evidenceSnippet ?? ''}`;
  let method: string | undefined;
  let rawPath: string | undefined;
  const route = ROUTE_DETAIL_RE.exec(text);
  if (route) {
    method = route[1];
    rawPath = route[2];
  } else if (finding.ruleId === 'AGNI-AUTH-002') {
    const handler = NEXT_HANDLER_RE.exec(text);
    const fromFile = nextRouteFileBase(finding.filePath);
    if (handler && fromFile) {
      method = handler[1];
      rawPath = fromFile;
    }
  }
  if (!method || !rawPath) return null;
  const template = toTemplate(rawPath);
  if (!template) return null;
  const base = pathBase(template.path);
  return { name: resourceName(base), path: template.path, pathBase: base, method, idParam: template.idParam };
}

function fileFor(ctx: DiscoveryContext, file: string): string {
  return ctx.files.find((item) => item.relPath === file)?.text ?? '';
}

function postRoute(ctx: DiscoveryContext, pattern: RegExp, excludePath?: string): SignupInfo | undefined {
  for (const route of allRoutes(ctx)) {
    if (route.method !== 'POST' || route.path === excludePath || !pattern.test(route.path)) continue;
    return { path: route.path, file: route.file, fields: bodyFields(fileFor(ctx, route.file)) };
  }
  return undefined;
}

export function findSignupRoute(ctx: DiscoveryContext): SignupInfo | undefined {
  return postRoute(ctx, /(signup|sign-?up|register|registration|create-?account|new-?account|enroll)/i);
}

const LOGIN_PATH_RE = /(login|log-?in|signin|sign-?in|authenticate|session)/i;
const AUTH_PATH_RE = /auth/i;

/** The login route, ignoring the signup route when both share an /auth prefix. */
export function findLoginRoute(ctx: DiscoveryContext, excludePath?: string): LoginInfo | undefined {
  const routes = allRoutes(ctx).filter((route) => route.method === 'POST' && route.path !== excludePath);
  const route = routes.find((item) => LOGIN_PATH_RE.test(item.path)) ?? routes.find((item) => AUTH_PATH_RE.test(item.path));
  if (!route) return undefined;
  const text = fileFor(ctx, route.file);
  return {
    path: route.path,
    file: route.file,
    usernameField: pickField(bodyFields(text), USER_FIELDS),
    passwordField: pickField(bodyFields(text), PASS_FIELDS),
    tokenField: findInText(text, TOKEN_FIELDS),
  };
}

export function findCreateRouteForResource(ctx: DiscoveryContext, resourcePathBase: string): SignupInfo | undefined {
  const target = normalizedBase(resourcePathBase);
  for (const route of allRoutes(ctx)) {
    if (route.method !== 'POST') continue;
    if (route.path !== resourcePathBase && normalizedBase(route.path) !== target) continue;
    return { path: route.path, file: route.file, fields: bodyFields(fileFor(ctx, route.file)) };
  }
  return undefined;
}

async function signupAccount(client: RequestFn, route: SignupInfo, username: string, password: string): Promise<SignupPlan | undefined> {
  const plans = signupPlans(route.fields);
  for (const plan of plans) {
    if (await signupOnce(client, route, plan, username, password)) return plan;
  }
  return undefined;
}

function triedNames(route: SignupInfo): string {
  return signupPlans(route.fields)
    .map((plan) => (plan.alsoEmail ? `${plan.identityField}+email` : plan.identityField))
    .join(', ');
}

/**
 * Discover test accounts and the attack route from source, then run the
 * existing recipes against the sandbox. Never throws: any failure becomes a
 * plain `could_not_verify` reason. Secret values are never printed.
 */
export async function discoverAndRun(sandbox: RequestFn, finding: AttackFinding, projectDir: string): Promise<DiscoverOutcome> {
  try {
    const resource = inferResourceFromFinding(finding);
    if (!resource) return fail('Could not determine the exact route to attack.');

    const ctx = await buildContext(projectDir);

    const signup = findSignupRoute(ctx);
    if (!signup) return fail('No signup or account-creation route was found, so test accounts could not be created automatically.');

    const usernames: [string, string] = [fakeUsername(), fakeUsername()];
    const passwords: [string, string] = [fakePassword(), fakePassword()];

    const plan = await signupAccount(sandbox, signup, usernames[0], passwords[0]);
    if (!plan) return fail(`The signup route ${signup.path} did not accept any obvious field names (tried: ${triedNames(signup)}).`);
    await signupOnce(sandbox, signup, plan, usernames[1], passwords[1]);

    const login = findLoginRoute(ctx, signup.path);
    if (!login) return fail('No login route was found, so the test accounts could not be used.');
    const loginFields = [plan.identityField, login.usernameField].filter((field, index, list) => list.indexOf(field) === index);
    const first = await loginUser(sandbox, login, loginFields, usernames[0], passwords[0]);
    if (!first) return fail('The test accounts could not log in automatically.');
    const second = await loginUser(sandbox, login, loginFields, usernames[1], passwords[1]);
    if (!second) return fail('The test accounts could not log in automatically.');

    const createRoute = findCreateRouteForResource(ctx, resource.pathBase);
    if (!createRoute) return fail('No endpoint to create a new record for this resource was found.');

    const firstId = await createRecord(sandbox, createRoute, first.token, usernames[0]);
    const secondId = await createRecord(sandbox, createRoute, second.token, usernames[1]);
    if (!firstId || !secondId) return fail('A new record could not be created for one of the test accounts.');

    const config = buildConfig(resource, { usernames, passwords }, first, login, firstId, secondId, createRoute.fields);
    const run = await runRecipes(config, sandbox);
    if (run.error) return fail(run.error);

    return {
      outcome: 'ran',
      results: run.results.map(addAutoPrefix),
      users: usernames,
      routes: { signup: signup.path, login: login.path, create: createRoute.path, resource: resource.path },
      config,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return fail(`Automatic verification stopped: ${message}`);
  }
}
