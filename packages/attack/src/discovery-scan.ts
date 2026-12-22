// server-only code
// Small source-scanning helpers for auto-discovery. Kept in their own file so
// discovery.ts stays focused and short. No network or Docker access here.
import { promises as fs } from 'node:fs';
import nodePath from 'node:path';

const SKIP_DIRS = new Set(['node_modules', '.git', '.next', 'dist', 'build', 'out', 'coverage', '.turbo']);
const SOURCE_RE = /\.(js|jsx|ts|tsx|mjs|cjs)$/i;
const MAX_SOURCE_BYTES = 400 * 1024;
const ROUTE_FILE_RE = /^route\.(ts|js|tsx|jsx)$/i;
const PAGES_API_RE = /(?:^|\/)pages\/api\/(.+)\.(?:ts|js|tsx|jsx)$/i;
const BODY_DOT_SRC = 'req(?:uest)?\\s*\\.\\s*body\\s*\\.\\s*([A-Za-z_$][\\w$]*)';
const BODY_DESTRUCTURE_SRC = '\\{([^{}]*)\\}\\s*=\\s*req(?:uest)?\\s*\\.\\s*body';
const EXPRESS_PARAM_RE = /:([A-Za-z_$][\w$]*)/;
const NEXT_PARAM_RE = /\[([A-Za-z_$][\w$]*)\]/;
/** Router variable names that are almost always an HTTP router. */
const BASE_RECEIVERS = ['app', 'router', 'server', 'route', 'fastify', 'instance'];
/** `const api = express.Router()` and friends register routes too. */
const RECEIVER_DECL_RE = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:express\s*\.\s*)?(?:Router|router)\s*\(/g;
/** `const app = express()` / `const server = fastify()` and friends. */
const APP_DECL_RE = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:express|fastify|koa|hapi)\s*\(/g;
const ROUTE_VERB = 'post|get|put|patch|delete';
const CHAIN_ROUTE_RE = /\.\s*route\s*\(\s*['"`]([^'"`]+)['"`]\s*\)\s*\.\s*(post|get|put|patch|delete)\s*\(/g;
const FASTIFY_ROUTE_RE = /\.\s*route\s*\(\s*\{([^}]*)\}/g;
const FASTIFY_METHOD_RE = /method\s*:\s*['"`]?([A-Za-z]+)['"`]?/;
const FASTIFY_URL_RE = /url\s*:\s*['"`]([^'"`]+)['"`]/;

/** The minimum a static Finding must expose for discovery to work. */
export interface AttackFinding {
  ruleId: string;
  explanation: string;
  evidenceSnippet?: string;
  filePath: string;
}

export interface InferredResource {
  name: string;
  path: string;
  pathBase: string;
  method: string;
  idParam: string;
}

interface SourceFileLite {
  relPath: string;
  text: string;
}

export interface DiscoveryContext {
  files: SourceFileLite[];
}

interface ScannedRoute {
  method: string;
  path: string;
  file: string;
}

export interface SignupInfo {
  path: string;
  file: string;
  fields: string[];
}

export interface LoginInfo {
  path: string;
  file: string;
  usernameField: string;
  passwordField: string;
  tokenField: string;
}

/** Read every small source file under dir, skipping heavy folders. */
export async function buildContext(dir: string): Promise<DiscoveryContext> {
  const files: SourceFileLite[] = [];
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop() as string;
    let entries;
    try {
      entries = await fs.readdir(nodePath.join(dir, rel), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) stack.push(childRel);
        continue;
      }
      if (!entry.isFile() || !SOURCE_RE.test(entry.name)) continue;
      try {
        const text = await fs.readFile(nodePath.join(dir, childRel), 'utf8');
        if (text.length <= MAX_SOURCE_BYTES) files.push({ relPath: childRel, text });
      } catch {
        // Unreadable file: skip it.
      }
    }
  }
  return { files };
}

/** The URL path of a Next.js route file, or null when it is not one. */
export function nextRouteFileBase(filePath: string): string | null {
  const parts = filePath.split('/');
  const base = parts[parts.length - 1] ?? '';
  if (!ROUTE_FILE_RE.test(base)) return null;
  const dirs = parts.slice(0, -1);
  for (let i = dirs.length - 1; i >= 0; i--) {
    if (dirs[i].toLowerCase() === 'app') return `/${dirs.slice(i + 1).join('/')}`;
  }
  return `/${dirs.join('/')}`;
}

/** The URL base of a Next.js `pages/api` file, or null when it is not one. */
function nextPagesApiBase(filePath: string): string | null {
  const match = PAGES_API_RE.exec(filePath);
  if (!match) return null;
  const inner = match[1].replace(/\/index$/i, '');
  const url = inner ? `/api/${inner}` : '/api';
  return url.replace(/\/+$/, '') || '/api';
}

function escapeRe(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Router names used in this file: common ones plus `X = express.Router()` / `X = express()`. */
function receiverNames(text: string): string[] {
  const names = new Set<string>(BASE_RECEIVERS);
  for (const re of [RECEIVER_DECL_RE, APP_DECL_RE]) {
    for (const match of text.matchAll(re)) names.add(match[1]);
  }
  return [...names].sort((a, b) => b.length - a.length);
}

function expressRoutes(file: SourceFileLite): ScannedRoute[] {
  const out: ScannedRoute[] = [];
  const names = receiverNames(file.text).map(escapeRe).join('|');
  const re = new RegExp(
    `\\b(?:${names})\\s*\\.\\s*(${ROUTE_VERB})\\s*\\(\\s*['"\`]([^'"\`]+)['"\`]`,
    'g',
  );
  let match: RegExpExecArray | null;
  while ((match = re.exec(file.text)) !== null) {
    out.push({ method: match[1].toUpperCase(), path: match[2], file: file.relPath });
  }
  // `router.route('/x').get(...)` chained style.
  for (const chain of file.text.matchAll(CHAIN_ROUTE_RE)) {
    out.push({ method: chain[2].toUpperCase(), path: chain[1], file: file.relPath });
  }
  // `fastify.route({ method: 'GET', url: '/x' })` object style.
  for (const obj of file.text.matchAll(FASTIFY_ROUTE_RE)) {
    const method = FASTIFY_METHOD_RE.exec(obj[1])?.[1];
    const url = FASTIFY_URL_RE.exec(obj[1])?.[1];
    if (method && url) out.push({ method: method.toUpperCase(), path: url, file: file.relPath });
  }
  return out;
}

function nextRoutes(file: SourceFileLite): ScannedRoute[] {
  const out: ScannedRoute[] = [];
  const base = nextRouteFileBase(file.relPath);
  if (base) {
    for (const method of ['POST', 'GET', 'PUT', 'PATCH', 'DELETE']) {
      const re = new RegExp(`export\\s+(?:async\\s+)?(?:function\\s+${method}\\b|const\\s+${method}\\s*[=:])`);
      if (re.test(file.text)) out.push({ method, path: base, file: file.relPath });
    }
    return out;
  }
  // Next.js `pages/api` style: one default export guarded by req.method.
  const pagesBase = nextPagesApiBase(file.relPath);
  if (pagesBase && /export\s+default/.test(file.text)) {
    for (const method of ['POST', 'GET', 'PUT', 'PATCH', 'DELETE']) {
      const re = new RegExp(`req(?:uest)?\\s*\\.\\s*method\\s*===?\\s*['"\`]${method}['"\`]`, 'i');
      if (re.test(file.text)) out.push({ method, path: pagesBase, file: file.relPath });
    }
  }
  return out;
}

/** Every route the lightweight scanner can see, in file order. */
export function allRoutes(ctx: DiscoveryContext): ScannedRoute[] {
  const out: ScannedRoute[] = [];
  for (const file of ctx.files) out.push(...expressRoutes(file), ...nextRoutes(file));
  return out;
}

const AUTH_PATH_RE = /(login|logout|signin|signup|register|health|public|auth)/i;

/** The first GET route with an id slot — used by the CLI demo. */
export function findAttackableRoute(ctx: DiscoveryContext): ScannedRoute | undefined {
  return allRoutes(ctx).find(
    (route) => route.method === 'GET' && !AUTH_PATH_RE.test(route.path) && (route.path.includes(':') || route.path.includes('[')),
  );
}

/** Field names read from req.body in a chunk of source (in order). */
export function bodyFields(text: string): string[] {
  const found: string[] = [];
  const add = (name: string): void => {
    const clean = name.trim();
    if (clean.length > 0 && !found.includes(clean)) found.push(clean);
  };
  for (const match of text.matchAll(new RegExp(BODY_DOT_SRC, 'g'))) add(match[1]);
  for (const match of text.matchAll(new RegExp(BODY_DESTRUCTURE_SRC, 'g'))) {
    for (const part of match[1].split(',')) {
      add((part.split(':').pop() ?? '').replace(/[^\w$]/g, ''));
    }
  }
  return found;
}

/** The first candidate present in `detected`, else the first candidate. */
export function pickField(detected: string[], candidates: string[]): string {
  return candidates.find((name) => detected.includes(name)) ?? candidates[0];
}

/** The first candidate that appears anywhere in the source text. */
export function findInText(text: string, candidates: string[]): string {
  return candidates.find((name) => text.includes(name)) ?? candidates[0];
}

/** Turn an id-style route into a '{id}' template, or null when it has no slot. */
export function toTemplate(rawPath: string): { path: string; idParam: string } | null {
  const routePath = rawPath.trim().startsWith('/') ? rawPath.trim() : `/${rawPath.trim()}`;
  const express = EXPRESS_PARAM_RE.exec(routePath);
  if (express) return { path: routePath.replace(EXPRESS_PARAM_RE, '{id}'), idParam: express[1] };
  const next = NEXT_PARAM_RE.exec(routePath);
  if (next) return { path: routePath.replace(NEXT_PARAM_RE, '{id}'), idParam: next[1] };
  return null;
}

/** The list base of a '{id}' template (e.g. '/orders/{id}' -> '/orders'). */
export function pathBase(template: string): string {
  const suffix = '/{id}';
  return template.endsWith(suffix) ? template.slice(0, -suffix.length) || '/' : template;
}

/**
 * A path with the trailing slashes and a leading '/api' removed, so a route
 * found as '/orders' matches a resource found as '/api/orders' and vice versa.
 */
export function normalizedBase(pathValue: string): string {
  const trimmed = pathValue.trim().replace(/\/+$/, '');
  const withoutApi = trimmed.replace(/^\/api(?=\/|$)/, '');
  return withoutApi === '' ? '/' : withoutApi;
}

/** A short resource name from a base path (e.g. '/orders' -> 'order'). */
export function resourceName(base: string): string {
  const segments = base.split('/').filter(Boolean);
  const last = (segments[segments.length - 1] ?? 'record').toLowerCase();
  return last.length > 1 && last.endsWith('s') ? last.slice(0, -1) : last;
}
