'use client';

import { useEffect, useRef, useState } from 'react';
import { connectMatch, type MatchConnection, type MatchSnapshot } from './matchChannel';

// Live class-match state (03/11/2026): the signed match channel (Realtime + polling) of a session
// inside a class match: the room's status, clock, roster and scores.

export interface MatchLive {
  snap: MatchSnapshot | null;
  /** Server clock (ms) as this device estimates it. */
  now: () => number;
}

export function useMatchLive(token: string | null, enabled: boolean): MatchLive | null {
  const [snap, setSnap] = useState<MatchSnapshot | null>(null);
  const conn = useRef<MatchConnection | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!token || !enabled) return;
    let stale = false;
    connectMatch({
      token,
      join: false,
      onChange: (s) => !stale && setSnap({ ...s }),
    }).then(
      (c) => {
        if (stale) c.close();
        else {
          conn.current = c;
          setReady(true);
        }
      },
      () => undefined,
    );
    return () => {
      stale = true;
      conn.current?.close();
      conn.current = null;
      setReady(false);
    };
  }, [token, enabled]);

  if (!enabled || !ready) return null;
  return {
    snap,
    now: () => conn.current?.now() ?? Date.now(),
  };
}
