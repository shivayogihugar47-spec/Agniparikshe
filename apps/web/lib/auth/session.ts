import {
  signIn as nextAuthSignIn,
  signOut as nextAuthSignOut,
} from 'next-auth/react';

export interface Session {
  name: string;
  username: string;
  avatarUrl?: string;
}

/** Start the GitHub OAuth sign-in flow and redirect to `redirectTo` on success. */
export async function signIn(redirectTo = '/dashboard'): Promise<void> {
  await nextAuthSignIn('github', { redirectTo });
}

/** Sign out of the current Auth.js session and redirect to /login. */
export async function signOut(): Promise<void> {
  await nextAuthSignOut({ redirectTo: '/login' });
}

/** Fetch the current session from /api/auth/session, or null when signed out. */
export async function getSession(): Promise<Session | null> {
  try {
    const res = await fetch('/api/auth/session', {
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!res.ok) {
      return null;
    }

    const parsed: unknown = await res.json();
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }

    const candidate = parsed as Record<string, unknown>;
    if (
      typeof candidate.name !== 'string' ||
      typeof candidate.username !== 'string' ||
      candidate.username.length === 0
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
