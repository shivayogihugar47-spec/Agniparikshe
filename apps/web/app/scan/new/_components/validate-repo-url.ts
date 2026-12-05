export interface RepoValidation {
  valid: boolean;
  /** Canonical URL to send to the API (only meaningful when valid). */
  normalized: string;
  /** Human-readable reason the URL was rejected, or null when valid. */
  error: string | null;
}

/** Validate a GitHub repository URL and return a canonical "https://github.com/owner/repo". */
export function validateRepoUrl(raw: string): RepoValidation {
  const trimmed = raw.trim();
  const hint = 'Enter a link like https://github.com/owner/repo';

  if (!trimmed) {
    return { valid: false, normalized: '', error: hint };
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { valid: false, normalized: '', error: hint };
  }

  const host = url.hostname.replace(/^www\./i, '').toLowerCase();
  if (host !== 'github.com') {
    return {
      valid: false,
      normalized: '',
      error: 'Only github.com links are supported. Enter a link like https://github.com/owner/repo',
    };
  }

  const parts = url.pathname.replace(/^\/+|\/+$/g, '').split('/');
  const owner = parts[0];
  const repo = parts[1]?.replace(/\.git$/i, '');

  if (!owner || !repo) {
    return {
      valid: false,
      normalized: '',
      error: 'Add the owner and repository name, like https://github.com/owner/repo',
    };
  }

  return { valid: true, normalized: `https://github.com/${owner}/${repo}`, error: null };
}
