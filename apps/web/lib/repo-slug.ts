export interface ParsedRepoSlug {
  owner: string;
  name: string;
  url: string;
}

const VALID_SEGMENT = /^[A-Za-z0-9._-]+$/;

/** Converts a GitHub repository URL into a URL-safe "owner--repo" slug. */
export function repoSlugFromUrl(repoUrl: string): string | null {
  try {
    const parsed = new URL(repoUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.hostname.toLowerCase() !== 'github.com') return null;

    const parts = parsed.pathname.replace(/^\/+|\/+$/g, '').split('/');
    if (parts.length !== 2) return null;

    const owner = parts[0];
    const name = parts[1].replace(/\.git$/i, '');
    if (!owner || !name || !VALID_SEGMENT.test(owner) || !VALID_SEGMENT.test(name)) {
      return null;
    }
    if (owner.includes('--') || name.includes('--')) return null;

    return `${owner}--${name}`;
  } catch {
    return null;
  }
}

/** Decodes an "owner--repo" slug back into owner, repo name, and GitHub URL. */
export function slugToRepo(slug: string): ParsedRepoSlug | null {
  const trimmed = slug.trim();
  const parts = trimmed.split('--');
  if (parts.length !== 2) return null;

  const [owner, name] = parts;
  if (!owner || !name || !VALID_SEGMENT.test(owner) || !VALID_SEGMENT.test(name)) {
    return null;
  }

  return {
    owner,
    name,
    url: `https://github.com/${owner}/${name}`,
  };
}

/** Normalizes repository URLs for case-insensitive matching across scans. */
export function normalizeRepoUrl(repoUrl: string): string {
  return repoUrl.trim().replace(/\/+$/, '').replace(/\.git$/i, '').toLowerCase();
}
