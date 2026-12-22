'use client';

import { useEffect, useState } from 'react';
import type { MatchStatus, MatchView } from '../engine';
import { remove } from './storage';

// Joining the class match from the student page (owner, 04/12/2026, step 2).

export interface ClassOpen {
  open: boolean;
  status?: MatchStatus;
  minutes?: number;
  /**
   * Signed in on this device (tc_student) with a class of the tutor who runs this match: the server
   * keeps the result under that account and uses its name (feat/student-match-link).
   */
  account?: { nickname: string; className: string } | null;
}

function accountOf(v: unknown): ClassOpen['account'] {
  if (!v || typeof v !== 'object') return null;
  const a = v as { nickname?: unknown; className?: unknown };
  return typeof a.nickname === 'string' && a.nickname ? { nickname: a.nickname, className: typeof a.className === 'string' ? a.className : '' } : null;
}

/** Is a class match of this battle open? Asked when the lobby opens and every 15 s while it shows. */
export function useClassOpen(battleId: string, enabled: boolean): ClassOpen | null {
  const [state, setState] = useState<{ id: string; value: ClassOpen } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let off = false;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      try {
        const res = await fetch(`/api/match/open?battleId=${encodeURIComponent(battleId)}`, { cache: 'no-store' });
        const j = (await res.json().catch(() => null)) as ClassOpen | null;
        if (!off && res.ok && j) setState({ id: battleId, value: { open: !!j.open, status: j.status, minutes: j.minutes, account: accountOf(j.account) } });
      } catch {
        /* offline: keep the last answer */
      }
      if (!off) timer = setTimeout(ask, 15_000);
    };
    void ask();
    return () => {
      off = true;
      clearTimeout(timer);
    };
  }, [battleId, enabled]);
  return state?.id === battleId ? state.value : null;
}

export type JoinOutcome = { ok: true; view: MatchView | null; meId: string | null } | { ok: false; status: number; message: string };

/** POST /api/match/join with the session token; the server places the student (team at start). */
export async function joinClass(token: string, name: string): Promise<JoinOutcome> {
  try {
    const res = await fetch('/api/match/join', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'x-battle-session': token }, body: JSON.stringify({ name }) });
    const j = (await res.json().catch(() => ({}))) as { error?: string; view?: MatchView; me?: { id?: string } };
    if (res.ok) return { ok: true, view: j.view ?? null, meId: j.me?.id ?? null };
    return { ok: false, status: res.status, message: j.error ?? 'Không vào được trận lớp.' };
  } catch {
    return { ok: false, status: 0, message: 'Mất kết nối. Thử lại.' };
  }
}

/**
 * "Không phải em? Đổi người" on a shared device: leave the class match (the score stays with the
 * one who played), sign out a class account, forget this device's student key, name and unfinished
 * games, start fresh.
 */
export async function switchStudent(token: string | null): Promise<void> {
  if (token) {
    await fetch('/api/match/leave', { method: 'POST', headers: { 'x-battle-session': token } }).catch(() => undefined);
  }
  // A class account signed in on this device signs out too: the next student starts as themselves.
  await fetch('/api/student/logout', { method: 'POST' }).catch(() => undefined);
  if (typeof window === 'undefined') return;
  // The result outbox (tc:result-outbox) stays: a finished game of the one before still gets sent.
  for (const key of Object.keys(window.localStorage)) if (key.startsWith('tc:session:')) remove(key);
  remove('tc:student-key');
  remove('tc:profile');
  window.location.reload();
}
