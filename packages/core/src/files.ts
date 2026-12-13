import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import type { SourceFile } from './rule';

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  '.next',
  'dist',
  'build',
  'coverage',
  '.turbo',
  'out',
]);
const PARSE_EXTS = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs']);
const MAX_BYTES = 1024 * 1024;

/** Convert an OS path to forward slashes. */
export function toPosix(p: string): string {
  return p.split(path.sep).join('/');
}

function scriptKindFor(ext: string): ts.ScriptKind {
  switch (ext) {
    case '.ts':
      return ts.ScriptKind.TS;
    case '.tsx':
      return ts.ScriptKind.TSX;
    case '.jsx':
      return ts.ScriptKind.JSX;
    case '.mjs':
    case '.cjs':
    case '.js':
    default:
      return ts.ScriptKind.JS;
  }
}

function walk(dir: string, rootDir: string, out: SourceFile[]): void {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(abs, rootDir, out);
      continue;
    }
    if (!entry.isFile()) continue;

    let buf: Buffer;
    try {
      buf = fs.readFileSync(abs);
    } catch {
      continue;
    }
    if (buf.length > MAX_BYTES) continue;
    if (buf.includes(0)) continue;

    const text = buf.toString('utf8');
    const relPath = toPosix(path.relative(rootDir, abs));
    const ext = path.extname(entry.name).toLowerCase();
    let ast: ts.SourceFile | undefined;
    if (PARSE_EXTS.has(ext)) {
      ast = ts.createSourceFile(entry.name, text, ts.ScriptTarget.ES2022, true, scriptKindFor(ext));
    }
    out.push({ relPath, text, ast });
  }
}

/** Walk a project folder and load every text file. */
export function loadProject(rootDir: string): SourceFile[] {
  const out: SourceFile[] = [];
  walk(path.resolve(rootDir), path.resolve(rootDir), out);
  return out;
}

/** Simple matcher for the root .gitignore (exact names, trailing-slash folders, "*.ext"). */
export interface GitignoreMatcher {
  isIgnored(relPath: string): boolean;
}

export function loadGitignore(rootDir: string): GitignoreMatcher {
  const exact = new Set<string>();
  const dirNames = new Set<string>();
  const globs: RegExp[] = [];

  let raw = '';
  try {
    raw = fs.readFileSync(path.join(rootDir, '.gitignore'), 'utf8');
  } catch {
    raw = '';
  }

  for (const lineRaw of raw.split(/\r?\n/)) {
    const line = lineRaw.trim();
    if (!line || line.startsWith('#') || line.startsWith('!')) continue;
    const cleaned = line.replace(/^\//, '');
    if (cleaned.endsWith('/')) {
      dirNames.add(cleaned.slice(0, -1));
    } else if (cleaned.startsWith('*.')) {
      const escaped = cleaned
        .slice(1)
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&');
      globs.push(new RegExp(`${escaped}$`));
    } else {
      exact.add(cleaned);
    }
  }

  return {
    isIgnored(relPath: string): boolean {
      if (exact.has(relPath)) return true;
      const parts = relPath.split('/');
      for (const part of parts) {
        if (exact.has(part) || dirNames.has(part)) return true;
      }
      const base = parts[parts.length - 1] ?? '';
      for (const g of globs) {
        if (g.test(base)) return true;
      }
      return false;
    },
  };
}
