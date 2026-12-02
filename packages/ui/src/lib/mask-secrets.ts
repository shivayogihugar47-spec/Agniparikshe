const SENSITIVE_KEY_PATTERN =
  /auth|token|secret|password|passwd|api[-_]?key|cookie|credential|private[-_]?key|jwt|session/i;

const AUTH_PREFIX_PATTERN = /^(Bearer|Basic|Token)\s+(.+)$/i;

const INLINE_SECRET_PATTERN =
  /\b(eyJ[A-Za-z0-9_.-]+|sk_[A-Za-z0-9_]+|gh[pousr]_[A-Za-z0-9_]+|AKIA[0-9A-Z]{8,})\b/g;

/** Masks a secret string so only its first 4 characters remain visible. */
export function maskSecretValue(value: string): string {
  const authMatch = AUTH_PREFIX_PATTERN.exec(value);
  if (authMatch) {
    const [, scheme, tokenPart] = authMatch;
    return `${scheme} ${maskRawToken(tokenPart)}`;
  }
  return maskRawToken(value);
}

function maskRawToken(token: string): string {
  if (token.length <= 4) {
    return '****';
  }
  const starCount = Math.min(Math.max(token.length - 4, 4), 12);
  return `${token.slice(0, 4)}${'*'.repeat(starCount)}`;
}

/** Returns a new header record with token/secret header values masked. */
export function maskHeaders(
  headers: Record<string, string>
): Record<string, string> {
  const masked: Record<string, string> = {};
  for (const [key, val] of Object.entries(headers)) {
    if (SENSITIVE_KEY_PATTERN.test(key) || INLINE_SECRET_PATTERN.test(val)) {
      INLINE_SECRET_PATTERN.lastIndex = 0;
      masked[key] = maskSecretValue(val);
    } else {
      masked[key] = val;
    }
  }
  return masked;
}

function maskJsonNode(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map(maskJsonNode);
  }
  if (node !== null && typeof node === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === 'string' && SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = maskSecretValue(v);
      } else {
        out[k] = maskJsonNode(v);
      }
    }
    return out;
  }
  if (typeof node === 'string') {
    return node.replace(INLINE_SECRET_PATTERN, (match) => maskRawToken(match));
  }
  return node;
}

/** Pretty-prints and masks secrets in a request or response body string. */
export function formatMaskedBody(body?: string): string {
  if (!body) return '';
  try {
    const parsed: unknown = JSON.parse(body);
    return JSON.stringify(maskJsonNode(parsed), null, 2);
  } catch {
    return body.replace(INLINE_SECRET_PATTERN, (match) => maskRawToken(match));
  }
}
