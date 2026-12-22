import { randomBytes } from 'node:crypto';
import { bodyHasSqlError, bodyHasValue } from './checker';
import {
  cap,
  crossUserUpdateMessage,
  defaultCredentialsMessage,
  massAssignmentMessage,
  skippedResult,
  sqlInjectionMessage,
} from './messages';
import { authHeaders, fillPath, isOk, tryRequest, type Session } from './session';
import { makeStep, toTrace, type StepParts } from './trace';
import type { AttackConfig, AttackResource, RecipeResult, RequestFn } from './types';

const OWNERSHIP_RULE = 'AGNI-AUTHZ-001';
const MASS_ASSIGN_RULE = 'AGNI-AUTHZ-002';
const SQLI_RULE = 'AGNI-INJ-001';
const DEFAULT_CREDS_RULES = ['AGNI-SEC-002'];

const WRITE_METHODS = ['PATCH', 'PUT'];
const JSON_HEADERS = { 'content-type': 'application/json' };

/** Fields that read like free text, so a marker value is unlikely to be rejected. */
const PREFERRED_WRITE_RE = /(name|title|note|label|item|text|comment|description|reference)/i;
const SKIP_WRITE_RE = /(^|_)(id|email|password|token)$/i;
const WRITE_FALLBACK_FIELD = 'name';

function hex(length: number): string {
  return randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);
}

/** The body field a write recipe should change (free text, never id/email). */
export function writeField(resource: AttackResource): string {
  const fields = (resource.writeFields ?? []).filter((field) => !SKIP_WRITE_RE.test(field));
  return fields.find((field) => PREFERRED_WRITE_RE.test(field)) ?? fields[0] ?? WRITE_FALLBACK_FIELD;
}

function bothDirections(sessions: Session[]): [Session, Session][] {
  return [
    [sessions[0], sessions[1]],
    [sessions[1], sessions[0]],
  ];
}

/**
 * The attacker writes to the victim's record, then the victim reads their own
 * record again. The attack counts only when the victim sees the change, which
 * proves the write route never checked who owns the record.
 */
export async function crossUserUpdate(
  config: AttackConfig,
  client: RequestFn,
  resource: AttackResource,
  sessions: Session[],
  secrets: string[],
  traceId: string,
  initial: StepParts[],
): Promise<RecipeResult> {
  const parts: StepParts[] = [...initial];
  const field = writeField(resource);
  const marker = `agni-${hex(6)}`;
  const body = JSON.stringify({ [field]: marker });
  let exploitSucceeded = false;
  let message = '';
  let attempts = 0;
  const setOnce = (text: string): void => {
    if (!message) message = text;
  };

  for (const [attacker, victim] of bothDirections(sessions)) {
    for (const id of resource.ownedIds[victim.name] ?? []) {
      const path = fillPath(resource.path, id);
      const victimHeaders = authHeaders(config, victim.token);
      const baseline = await tryRequest(client, { method: 'GET', path, headers: victimHeaders });
      if (!isOk(baseline)) continue;

      const attackerHeaders = { ...authHeaders(config, attacker.token), ...JSON_HEADERS };
      for (const method of WRITE_METHODS) {
        const write = await tryRequest(client, { method, path, headers: attackerHeaders, body });
        if (!write) continue;
        parts.push(
          makeStep(
            {
              description: `${cap(attacker.name)} changes the ${resource.name} "${field}" using ${cap(attacker.name)}'s login`,
              method,
              path,
              headers: attackerHeaders,
              body,
              response: write,
            },
            secrets,
          ),
        );
        attempts++;
        if (write.status < 200 || write.status > 299) {
          setOnce(crossUserUpdateMessage(attacker.name, victim.name, resource.name, false));
          if (write.status === 404 || write.status === 405) continue;
          break;
        }

        const after = await tryRequest(client, { method: 'GET', path, headers: victimHeaders });
        if (!after) continue;
        parts.push(
          makeStep(
            {
              description: `${cap(victim.name)} reads their own ${resource.name} again`,
              method: 'GET',
              path,
              headers: victimHeaders,
              response: after,
            },
            secrets,
          ),
        );
        const changed = bodyHasValue(after.body, field, marker);
        setOnce(crossUserUpdateMessage(attacker.name, victim.name, resource.name, changed));
        if (changed) exploitSucceeded = true;
        break;
      }
    }
    if (exploitSucceeded) break;
  }

  if (attempts === 0) {
    return skippedResult(
      'cross-user-update',
      resource,
      [OWNERSHIP_RULE],
      `The ${resource.name} record could not be read by its owner, so this check was skipped.`,
      traceId,
      parts,
    );
  }
  return {
    recipe: 'cross-user-update',
    resourceName: resource.name,
    resourcePath: resource.path,
    ruleIds: [OWNERSHIP_RULE],
    exploitSucceeded,
    trace: toTrace(traceId, parts, exploitSucceeded, message),
  };
}

/** Privileged fields a mass-assignment bug would let a user set on themselves. */
const PRIVILEGED_FIELDS: [string, string, unknown][] = [
  ['isAdmin', 'true', true],
  ['is_admin', 'true', true],
  ['admin', 'true', true],
  ['role', 'admin', 'admin'],
];

/**
 * The attacker sends privileged fields on their own record, then reads it
 * again. If the app keeps the value, the whole request body is being trusted.
 */
export async function massAssignmentProbe(
  config: AttackConfig,
  client: RequestFn,
  resource: AttackResource,
  sessions: Session[],
  secrets: string[],
  traceId: string,
  initial: StepParts[],
): Promise<RecipeResult> {
  const parts: StepParts[] = [...initial];
  const attacker = sessions[0];
  const id = resource.ownedIds[attacker.name]?.[0];
  let exploitSucceeded = false;
  let message = '';
  let attempts = 0;

  if (id) {
    const path = fillPath(resource.path, id);
    const headers = { ...authHeaders(config, attacker.token), ...JSON_HEADERS };
    const payload: Record<string, unknown> = {};
    for (const [field, , value] of PRIVILEGED_FIELDS) payload[field] = value;
    const body = JSON.stringify(payload);

    for (const method of WRITE_METHODS) {
      const write = await tryRequest(client, { method, path, headers, body });
      if (!write) continue;
      attempts++;
      parts.push(
        makeStep(
          {
            description: `${cap(attacker.name)} sends the privileged fields "isAdmin" and "role" on their own ${resource.name}`,
            method,
            path,
            headers,
            body,
            response: write,
          },
          secrets,
        ),
      );
      if (write.status < 200 || write.status > 299) {
        message = massAssignmentMessage(attacker.name, resource.name, undefined);
        if (write.status === 404 || write.status === 405) continue;
        break;
      }

      const after = await tryRequest(client, { method: 'GET', path, headers: authHeaders(config, attacker.token) });
      if (!after) continue;
      parts.push(
        makeStep(
          {
            description: `${cap(attacker.name)} reads their own ${resource.name} again`,
            method: 'GET',
            path,
            headers: authHeaders(config, attacker.token),
            response: after,
          },
          secrets,
        ),
      );
      const kept = PRIVILEGED_FIELDS.find(([field, value]) => bodyHasValue(after.body, field, value));
      message = massAssignmentMessage(attacker.name, resource.name, kept?.[0]);
      if (kept) exploitSucceeded = true;
      break;
    }
  }

  if (attempts === 0) {
    return skippedResult(
      'mass-assignment-probe',
      resource,
      [MASS_ASSIGN_RULE],
      `The ${resource.name} record could not be written to, so this check was skipped.`,
      traceId,
      parts,
    );
  }
  return {
    recipe: 'mass-assignment-probe',
    resourceName: resource.name,
    resourcePath: resource.path,
    ruleIds: [MASS_ASSIGN_RULE],
    exploitSucceeded,
    trace: toTrace(traceId, parts, exploitSucceeded, message),
  };
}

/** Payloads that break out of a single quoted SQL value. */
const SQL_PAYLOADS = ["'", "' OR '1'='1"];

/**
 * The owner reads their own record, then the same id is requested with a quote
 * appended. A database-error signature in the reply means the id reaches SQL
 * without being parameterised.
 */
export async function sqlInjectionProbe(
  config: AttackConfig,
  client: RequestFn,
  resource: AttackResource,
  sessions: Session[],
  secrets: string[],
  traceId: string,
  initial: StepParts[],
): Promise<RecipeResult> {
  const parts: StepParts[] = [...initial];
  const victim = sessions[0];
  const headers = authHeaders(config, victim.token);
  let exploitSucceeded = false;
  let message = '';
  let attempts = 0;

  for (const id of resource.ownedIds[victim.name] ?? []) {
    const base = fillPath(resource.path, id);
    const baseline = await tryRequest(client, { method: 'GET', path: base, headers });
    if (!isOk(baseline)) continue;
    parts.push(
      makeStep(
        { description: `${cap(victim.name)} reads their own ${resource.name} (baseline)`, method: 'GET', path: base, headers, response: baseline },
        secrets,
      ),
    );

    for (const payload of SQL_PAYLOADS) {
      const path = fillPath(resource.path, encodeURIComponent(`${id}${payload}`));
      const attack = await tryRequest(client, { method: 'GET', path, headers });
      if (!attack) continue;
      parts.push(
        makeStep(
          { description: `${cap(victim.name)}'s ${resource.name} id is requested with an SQL quote`, method: 'GET', path, headers, response: attack },
          secrets,
        ),
      );
      attempts++;
      const hit = bodyHasSqlError(attack.body);
      message = sqlInjectionMessage(resource.name, hit);
      if (hit) {
        exploitSucceeded = true;
        break;
      }
    }
    if (exploitSucceeded) break;
  }

  if (attempts === 0) {
    return skippedResult(
      'sql-injection-probe',
      resource,
      [SQLI_RULE],
      `The owner could not read their own ${resource.name}, so this check was skipped.`,
      traceId,
      parts,
    );
  }
  return {
    recipe: 'sql-injection-probe',
    resourceName: resource.name,
    resourcePath: resource.path,
    ruleIds: [SQLI_RULE],
    exploitSucceeded,
    trace: toTrace(traceId, parts, exploitSucceeded, message),
  };
}

/** The well-known username/password pairs that a demo app often ships with. */
const DEFAULT_CREDENTIALS: [string, string][] = [
  ['admin', 'admin'],
  ['admin', 'admin123'],
  ['admin', 'password'],
  ['admin', '123456'],
  ['admin', 'changeme'],
  ['test', 'test'],
  ['demo', 'demo'],
  ['user', 'user'],
  ['root', 'root'],
];

function readToken(body: string, tokenField: string): string | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body) as unknown;
  } catch {
    return undefined;
  }
  if (!parsed || typeof parsed !== 'object') return undefined;
  const value = (parsed as Record<string, unknown>)[tokenField];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/**
 * Try the well-known default logins against the login route. A successful
 * login proves the credentials printed in a page or README really work.
 * This is a config-level check, so it is attributed to the config name.
 */
export async function defaultCredentialsLogin(
  config: AttackConfig,
  client: RequestFn,
  secrets: string[],
  traceId: string,
  initial: StepParts[],
): Promise<RecipeResult> {
  const parts: StepParts[] = [...initial];
  const usernameField = config.login.usernameField ?? 'username';
  const passwordField = config.login.passwordField ?? 'password';
  const tokenField = config.login.tokenField ?? 'token';
  let exploitSucceeded = false;
  let message = 'Attack blocked: the app rejected every well-known default login.';
  let attempts = 0;

  for (const [username, password] of DEFAULT_CREDENTIALS) {
    const headers = { ...JSON_HEADERS };
    const body = JSON.stringify({ [usernameField]: username, [passwordField]: password });
    const response = await tryRequest(client, { method: 'POST', path: config.login.path, headers, body });
    if (!response) continue;
    parts.push(
      makeStep(
        { description: `Try the well-known default login "${username}"`, method: 'POST', path: config.login.path, headers, body, response },
        secrets,
      ),
    );
    attempts++;
    if (isOk(response) && readToken(response.body, tokenField)) {
      exploitSucceeded = true;
      message = defaultCredentialsMessage(username);
      break;
    }
  }

  const result: RecipeResult = {
    recipe: 'default-credentials-login',
    resourceName: config.name,
    resourcePath: config.login.path,
    ruleIds: DEFAULT_CREDS_RULES,
    exploitSucceeded,
    trace: toTrace(traceId, parts, exploitSucceeded, message),
  };
  if (attempts === 0) {
    return skippedResult(
      'default-credentials-login',
      { name: config.name, path: config.login.path, ownedIds: {} },
      DEFAULT_CREDS_RULES,
      'The login route could not be reached, so this check was skipped.',
      traceId,
      parts,
    );
  }
  return result;
}
