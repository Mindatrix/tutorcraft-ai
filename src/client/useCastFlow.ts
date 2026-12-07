'use client';

import { useCallback, useRef, useState } from 'react';
import { ApiError, sessionApi, type ActResponse, type SessionView } from './sessionApi';

// The cast flow of the full-screen 2D games (owner, 03/12/2026; first in Câu Cá Trại Hè), taken out
// of BattleArena so every such game can use it. Solo / demo sessions started with `castFlow`: the
// server serves each question only when the student taps (view.cast.awaitingCast), so the reveal, a
// card and the scene are not answer time. After an answer, the next view waits here until the student
// taps on. The server's clock and grading are not touched: this only decides when to ask for the
// question. A class match (or an older session) has no `view.cast`: nothing waits.

interface Options {
  token: string | null;
  view: SessionView | null;
  halted: string | null;
  /** Take the reveal off the screen (before the next view shows). */
  clearReveal: () => void;
  /** Show a new server view (and restart the local countdown). */
  applyView: (v: SessionView) => void;
  /** The last answer is in: finalize the session. */
  finish: (tok: string) => void | Promise<void>;
  /** The server no longer knows the session (401 / 404). */
  haltSession: (message: string) => void;
}

export function useCastFlow({ token, view, halted, clearReveal, applyView, finish, haltSession }: Options) {
  const [casting, setCasting] = useState(false);
  /** The last tap failed: `offline` when it did not reach the server (the game says it its own way). */
  const [castError, setCastError] = useState<{ message: string; offline: boolean } | null>(null);
  const nextView = useRef<{ view: SessionView; tok: string } | null>(null);

  /**
   * The student tapped: the server serves the question and starts its clock. A lost reply is safe to
   * retry: the server returns the same question and keeps the first time.
   */
  const castLine = async () => {
    if (!token || casting || halted || !view?.cast?.awaitingCast) return;
    setCasting(true);
    setCastError(null);
    try {
      const { view: v } = await sessionApi.ready(token, view.state.idx);
      applyView(v);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 404)) haltSession(e.message);
      else setCastError({ message: (e as Error).message, offline: e instanceof ApiError && e.status === 0 });
    } finally {
      setCasting(false);
    }
  };

  /** An answer was locked in: true when its next view waits for the student's tap (continueAfterReveal). */
  const holdForTap = useCallback((res: ActResponse, tok: string) => {
    if (!res.afterAnswer || !res.view.cast) return false;
    nextView.current = { view: res.view, tok };
    return true;
  }, []);

  /** Leave the reveal (or card) for the scene, or the result after the last answer. */
  const continueAfterReveal = useCallback(() => {
    const n = nextView.current;
    if (!n) return;
    nextView.current = null;
    clearReveal();
    applyView(n.view);
    if (n.view.state.phase === 'result') void finish(n.tok);
  }, [clearReveal, applyView, finish]);

  return { casting, castError, castLine, holdForTap, continueAfterReveal };
}
