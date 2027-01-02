import { TUTOR_MARK_COOKIE } from '../server/loginGate';

// Cổng đăng nhập (23/12/2026): the tutor's Supabase session lives in this browser's storage, which the
// server cannot read. This marker cookie only says "a tutor is signed in here" so proxy.ts can let the
// tutor pages through when REQUIRE_LOGIN_GATE is on. It holds no token and proves nothing: every tutor
// page and API route still checks the real session. 30 days, renewed on each session event.

const MAX_AGE_SEC = 30 * 24 * 60 * 60;

export function setTutorMark(on: boolean): void {
  if (typeof document === 'undefined') return;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = on
    ? `${TUTOR_MARK_COOKIE}=1; Path=/; Max-Age=${MAX_AGE_SEC}; SameSite=Lax${secure}`
    : `${TUTOR_MARK_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
}

/** The marker is there (false when this browser refuses cookies). */
export function hasTutorMark(): boolean {
  if (typeof document === 'undefined') return false;
  return document.cookie.split(';').some((c) => c.trim() === `${TUTOR_MARK_COOKIE}=1`);
}
