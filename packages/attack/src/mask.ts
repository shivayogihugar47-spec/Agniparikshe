/** Keep the first 4 characters of a secret, hide the rest. */
export function maskSecret(value: string): string {
  if (typeof value !== 'string' || value.length === 0) return '';
  if (value.length <= 4) return '***';
  return `${value.slice(0, 4)}***`;
}

const SENSITIVE_HEADERS = new Set(['authorization', 'cookie', 'set-cookie', 'x-api-key']);
const SENSITIVE_KEY_RE = /token|secret|password|authorization|api[_-]?key/i;
const MAX_BODY = 2000;

function maskHeaderValue(key: string, value: string): string {
  if (key.toLowerCase() === 'authorization') {
    const space = value.indexOf(' ');
    if (space > 0) return `${value.slice(0, space)} ${maskSecret(value.slice(space + 1))}`;
  }
  return maskSecret(value);
}

/** Mask the values of well-known sensitive headers. */
export function maskHeaders(headers: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    out[key] = SENSITIVE_HEADERS.has(key.toLowerCase()) ? maskHeaderValue(key, value) : value;
  }
  return out;
}

function tryParseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function maskText(text: string, knownSecrets: string[]): string {
  let out = text;
  for (const secret of knownSecrets) {
    if (secret) out = out.split(secret).join(maskSecret(secret));
  }
  return out;
}

function maskValue(value: unknown, knownSecrets: string[]): unknown {
  if (Array.isArray(value)) return value.map((item) => maskValue(item, knownSecrets));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(key) && (typeof inner === 'string' || typeof inner === 'number')) {
        out[key] = maskSecret(String(inner));
      } else {
        out[key] = maskValue(inner, knownSecrets);
      }
    }
    return out;
  }
  if (typeof value === 'string') return maskText(value, knownSecrets);
  return value;
}

/** Cut a body down to a safe size and mark that it was cut. */
export function truncateBody(text: string, max = MAX_BODY): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)} (truncated)`;
}

/**
 * Mask a response body for a trace: sensitive JSON keys, any known token
 * string anywhere, and then truncate to 2000 characters.
 */
export function maskBody(body: string | undefined, knownSecrets: string[] = []): string | undefined {
  if (body === undefined) return undefined;
  const parsed = tryParseJson(body);
  const text =
    parsed !== undefined && parsed !== null && typeof parsed === 'object'
      ? JSON.stringify(maskValue(parsed, knownSecrets))
      : maskText(body, knownSecrets);
  return truncateBody(text);
}
