// "Đăng nhập bằng Google" for tutors (21/12/2026): where Google sends the tutor back, and what the
// page says when it comes back with an error. The pure part; TutorGate.tsx renders the button.
//
// The way back: Supabase (implicit flow, the SDK's default here) returns to `redirectTo` with the
// session in the URL hash; the page's Supabase client reads it on load (detectSessionInUrl).
//  - From the sign-in page (/tutor/create): back to that page with ?next=<destination>, so a
//    failure is shown on the form (with "Thử lại") and a success goes on to the destination
//    (TutorGate's next= step). Destination: the page's own ?next= (safeNext), else /tutor.
//  - From a page that shows the form itself (Lớp, Đấu trường…): back to that same page.
// Only paths of this site, through safeNext: never another site.

import { nextFromSearch, safeNextPath, TUTOR_SIGN_IN } from './safeNext';
import { tutorAuthFallback } from './tutorAuthError';

export const GOOGLE_DEFAULT_NEXT = '/tutor';

export const GOOGLE_MESSAGES = {
  cancelled: 'Bạn đã huỷ đăng nhập bằng Google. Bấm Thử lại nếu muốn đăng nhập tiếp.',
  disabled: 'Đăng nhập bằng Google chưa được bật cho trang này. Hãy đăng nhập bằng email.',
  failed: 'Google chưa đăng nhập được cho bạn. Bấm Thử lại sau ít phút.',
} as const;

/** The full redirectTo for signInWithOAuth, on this origin only. */
export function googleRedirectTo(origin: string, pathname: string, search: string): string {
  const base = origin.replace(/\/+$/, '');
  const here = safeNextPath(`${pathname}${search}`);
  if (pathname !== TUTOR_SIGN_IN && here) return `${base}${here}`;
  const next = nextFromSearch(search) ?? GOOGLE_DEFAULT_NEXT;
  return `${base}${TUTOR_SIGN_IN}?next=${encodeURIComponent(next)}`;
}

const OAUTH_KEYS = ['error', 'error_code', 'error_description'] as const;

/**
 * The error Google/Supabase put in the URL on the way back (query or hash), as a message for the
 * tutor, or null when there is none. Never the raw (English) text.
 */
export function googleErrorFromUrl(search: string, hash: string): string | null {
  const q = new URLSearchParams(search);
  const h = new URLSearchParams(hash.replace(/^#/, ''));
  const get = (k: string) => q.get(k) ?? h.get(k) ?? '';
  const error = get('error');
  const code = get('error_code');
  const desc = get('error_description');
  if (!error && !code && !desc) return null;
  const all = `${error} ${code} ${desc}`.toLowerCase();
  if (all.includes('access_denied') || all.includes('cancel')) return GOOGLE_MESSAGES.cancelled;
  if (all.includes('provider is not enabled') || all.includes('unsupported provider') || all.includes('validation_failed')) return GOOGLE_MESSAGES.disabled;
  return GOOGLE_MESSAGES.failed;
}

/** The same URL without the error part (so a reload does not show it again), or null when unchanged. */
export function urlWithoutGoogleError(href: string): string | null {
  const u = new URL(href);
  let changed = false;
  for (const k of OAUTH_KEYS) {
    if (u.searchParams.has(k)) {
      u.searchParams.delete(k);
      changed = true;
    }
  }
  const h = new URLSearchParams(u.hash.replace(/^#/, ''));
  if (OAUTH_KEYS.some((k) => h.has(k))) {
    u.hash = '';
    changed = true;
  }
  return changed ? u.toString() : null;
}

/** "Thử lại" helps after a Google error, except when Google sign-in is not switched on. */
export function googleRetry(message: string | null): boolean {
  return message === GOOGLE_MESSAGES.cancelled || message === GOOGLE_MESSAGES.failed;
}

/** signInWithOAuth failed before leaving for Google: Google not switched on, else network/server. */
export function googleStartError(msg: string): string {
  const m = (msg ?? '').toLowerCase();
  if (m.includes('provider is not enabled') || m.includes('unsupported provider')) return GOOGLE_MESSAGES.disabled;
  return tutorAuthFallback(msg);
}
