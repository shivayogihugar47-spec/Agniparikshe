export interface LeakInput {
  baselineStatus: number;
  baselineBody: string;
  attackStatus: number;
  attackBody: string;
  sensitiveFields?: string[];
}

export interface LeakResult {
  leaked: boolean;
  fields: string[];
  reason: string;
}

function tryParseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function normalizeBody(body: string, parsed: unknown): string {
  return parsed !== undefined ? canonical(parsed) : body.trim();
}

function isNonEmpty(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === 'string') return value.length > 0;
  if (typeof value === 'number' || typeof value === 'boolean') return true;
  return canonical(value).length > 0;
}

/** Collect every value stored under `key` anywhere in the tree. */
function valuesFor(data: unknown, key: string): unknown[] {
  const found: unknown[] = [];
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (node && typeof node === 'object') {
      const record = node as Record<string, unknown>;
      if (Object.prototype.hasOwnProperty.call(record, key)) found.push(record[key]);
      for (const value of Object.values(record)) visit(value);
    }
  };
  visit(data);
  return found;
}

/**
 * Plain code that decides whether an attack response exposes the owner's data.
 * The same value for a named sensitive field counts as a leak; otherwise the
 * whole response has to match the owner's response exactly.
 */
export function isLeak(input: LeakInput): LeakResult {
  if (input.attackStatus < 200 || input.attackStatus > 299) {
    return { leaked: false, fields: [], reason: `The app refused the request (HTTP ${input.attackStatus}).` };
  }

  const baseline = tryParseJson(input.baselineBody);
  const attack = tryParseJson(input.attackBody);

  if (input.sensitiveFields && input.sensitiveFields.length > 0) {
    const matched: string[] = [];
    for (const field of input.sensitiveFields) {
      const baselineValues = valuesFor(baseline, field);
      const attackValues = valuesFor(attack, field);
      const shared = attackValues.some(
        (attackValue) =>
          isNonEmpty(attackValue) &&
          baselineValues.some((baselineValue) => canonical(baselineValue) === canonical(attackValue)),
      );
      if (shared) matched.push(field);
    }
    if (matched.length > 0) {
      return {
        leaked: true,
        fields: matched,
        reason: `The attacker received the owner's private values for: ${matched.join(', ')}.`,
      };
    }
    return { leaked: false, fields: [], reason: "The attack response did not contain the owner's private values." };
  }

  const baselineNormal = normalizeBody(input.baselineBody, baseline);
  const attackNormal = normalizeBody(input.attackBody, attack);
  if (baselineNormal.length === 0) {
    return { leaked: false, fields: [], reason: 'The owner response was empty.' };
  }
  if (baselineNormal === attackNormal) {
    return { leaked: true, fields: [], reason: 'The attacker received the same response as the owner.' };
  }
  return { leaked: false, fields: [], reason: 'The attack response was different from the owner response.' };
}

/**
 * Does the (JSON) response carry exactly `value` under `field` anywhere?
 * Used by the write recipes to prove a value really stuck. Non-JSON responses
 * never match, so a probe can only confirm on real structured data.
 */
export function bodyHasValue(body: string, field: string, value: string): boolean {
  const parsed = tryParseJson(body);
  if (parsed === undefined) return false;
  return valuesFor(parsed, field).some((found) => String(found) === value);
}

/** Signatures that only appear when a database rejected a broken query. */
const SQL_ERROR_RE =
  /SQL syntax|sqlite3?|mysql_|PostgreSQL|pg_query|PG::|ORA-\d{4,}|SequelizeDatabaseError|SequelizeUniqueConstraintError|syntax error at or near|unterminated quoted string|You have an error in your SQL|ER_PARSE_ERROR|SQLSTATE\[|invalid input syntax for type/i;

/** Does the response body match a database-error signature? */
export function bodyHasSqlError(body: string): boolean {
  return SQL_ERROR_RE.test(body);
}
