// server-only code
export interface ParsedRepoUrl {
  owner: string;
  repo: string;
  /** Canonical https clone URL for git. */
  cloneUrl: string;
  /** Stable "owner--repo" slug used by the UI routes. */
  slug: string;
}

const NAME_SEGMENT = /^[A-Za-z0-9._-]+$/;

/**
 * Strictly parse a GitHub repository URL.
 *
 * Accepts only `https://github.com/owner/repo` with an optional `.git` suffix
 * or trailing slash. Everything else (http, other hosts, subdomains, ports,
 * credentials, query strings, extra path parts, `..` traversal) is rejected.
 */
export function parseRepoUrl(input: string): ParsedRepoUrl | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (!trimmed.toLowerCase().startsWith('https://')) return null;

  // Reject "." / ".." segments before the URL parser normalizes them away.
  const afterScheme = trimmed.slice('https://'.length);
  const firstSlash = afterScheme.indexOf('/');
  if (firstSlash === -1) return null;
  const rawSegments = afterScheme.slice(firstSlash).split('/');
  if (rawSegments.some((segment) => segment === '.' || segment === '..')) return null;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  if (url.protocol !== 'https:') return null;
  if (url.hostname !== 'github.com') return null; // no "www.", no subdomains
  if (url.username || url.password) return null; // no credentials
  if (url.port) return null; // no port
  if (url.search || url.hash) return null; // path only

  const path = url.pathname.replace(/^\/+/, '').replace(/\/+$/, '');
  const parts = path.split('/');
  if (parts.length !== 2) return null;

  const owner = parts[0];
  let repo = parts[1];
  if (repo.toLowerCase().endsWith('.git')) repo = repo.slice(0, -'.git'.length);

  if (!owner || !repo) return null;
  if (!NAME_SEGMENT.test(owner) || !NAME_SEGMENT.test(repo)) return null;
  if (owner === '.' || owner === '..' || repo === '.' || repo === '..') return null;

  return {
    owner,
    repo,
    cloneUrl: `https://github.com/${owner}/${repo}.git`,
    slug: `${owner}--${repo}`,
  };
}
