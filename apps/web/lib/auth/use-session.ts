'use client';

import { useEffect, useState } from 'react';
import { getSession, type Session } from './session';

export interface UseSessionResult {
  session: Session | null;
  /**
   * False until the browser-side session fetch has completed. This avoids a
   * mismatch between the server render and the browser render.
   */
  ready: boolean;
}

/** Read the Auth.js session on mount by fetching /api/auth/session. */
export function useSession(): UseSessionResult {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    getSession()
      .then((nextSession) => {
        if (!cancelled) {
          setSession(nextSession);
          setReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSession(null);
          setReady(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { session, ready };
}
