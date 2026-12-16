// server-only code

import { auth } from '@/auth';

/**
 * Return the signed-in GitHub username from the Auth.js session, or null when
 * nobody is signed in.
 *
 * Real GitHub sign-in lives in `apps/web/auth.ts`. If that file is ever removed
 * again, restore the old single-owner fallback by returning the constant
 * "local" here instead of reading the session.
 */
export async function getOwner(): Promise<string | null> {
  try {
    const session = await auth();
    return session?.username ?? null;
  } catch {
    return null;
  }
}

/** The 401 response returned when a request has no signed-in GitHub user. */
export function requireOwner(): Response {
  return Response.json({ error: 'Please sign in to continue.' }, { status: 401 });
}
