// server-only code

/**
 * Real GitHub sign-in is not merged yet (`apps/web/auth.ts` does not exist).
 *
 * TODO: when GitHub OAuth lands, flip this to read the real session:
 *   import { auth } from '@/auth';
 *   const session = await auth();
 *   return session?.user?.login ?? null;
 * Until then every scan belongs to the single local owner.
 */
const REAL_SIGN_IN_ENABLED = false;

const LOCAL_OWNER = 'local';

/** Return the signed-in GitHub username, or "local" while sign-in is missing. */
export async function getOwner(request: Request): Promise<string> {
  // TODO: use `request` to read the real session once auth.ts exists.
  void request;
  return LOCAL_OWNER;
}

/**
 * Return a 401 JSON response when real sign-in exists but nobody is signed in.
 * Returns null while sign-in is not wired up, so routes stay open locally.
 */
export function requireOwner(): Response | null {
  if (!REAL_SIGN_IN_ENABLED) return null;
  // TODO: return 401 when the session is missing.
  return Response.json({ error: 'Please sign in to continue.' }, { status: 401 });
}
