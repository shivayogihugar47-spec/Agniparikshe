// SAMPLE sign-in. TODO: replace with real GitHub OAuth when the backend exists.
//
// This file only ever stores a fake, local demo session. It never stores any
// real token or secret. All reads and writes are wrapped in try/catch and treat
// any storage failure as "signed out".

export interface Session {
  name: string;
  username: string;
  avatarUrl?: string;
}

const STORAGE_KEY = 'agni_session';

const DEMO_SESSION: Session = {
  name: 'Demo Developer',
  username: 'demo-dev',
};

/** Save a sample session in the browser so the rest of the app can read it. */
export function signIn(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(DEMO_SESSION));
  } catch {
    // Storage is unavailable (private mode, quota, etc). Treat as signed out.
  }
}

/** Remove the sample session from the browser. */
export function signOut(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to do - if we cannot write, we are already effectively signed out.
  }
}

/** Read the sample session, or null when there is none or storage is unusable. */
export function getSession(): Session | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }

    const candidate = parsed as Record<string, unknown>;
    if (
      typeof candidate.name !== 'string' ||
      typeof candidate.username !== 'string'
    ) {
      return null;
    }

    return {
      name: candidate.name,
      username: candidate.username,
      avatarUrl:
        typeof candidate.avatarUrl === 'string' ? candidate.avatarUrl : undefined,
    };
  } catch {
    return null;
  }
}
