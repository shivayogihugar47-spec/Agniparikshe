'use client';

import { useEffect, useState } from 'react';
import { getSession, type Session } from './session';

export interface UseSessionResult {
  session: Session | null;
  /**
   * False until the browser-side effect has run. This avoids a mismatch between
   * the server render (which cannot read localStorage) and the browser render.
   */
  ready: boolean;
}

/** Read the sample session after mount so server and browser renders match. */
export function useSession(): UseSessionResult {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // localStorage is not available during server rendering, so read it after mount.
    // The read is deferred to a microtask to avoid a synchronous state update inside
    // the effect body (which the react-hooks lint rule disallows).
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) {
        return;
      }
      setSession(getSession());
      setReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return { session, ready };
}
