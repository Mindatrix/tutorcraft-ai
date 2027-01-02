// Sign-in "next=" (PR N1, 20/12/2026): a sign-in button carries the page being worked on, and the
// sign-in page goes back there afterwards. Only a path of this site is accepted: never another
// site (open redirect: "//evil.com", "https://evil.com", "/\\evil.com", "javascript:…").

const BASE = 'http://tutorcraft.invalid';
const NEXT_MAX = 512;

/** The page to go back to after signing in: a path of this site ("/a/b?x=1#y"), else null. */
export function safeNextPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s || s.length > NEXT_MAX) return null;
  // One leading slash, then not a second slash or a backslash (browsers read "/\" as "//").
  if (s[0] !== '/' || s[1] === '/' || s[1] === '\\') return null;
  // No backslash and no control characters anywhere (tabs and newlines are dropped by URL parsers).
  if (/[\\\u0000-\u001f\u007f]/.test(s)) return null;
  let u: URL;
  try {
    u = new URL(s, BASE);
  } catch {
    return null;
  }
  if (u.origin !== BASE) return null;
  return `${u.pathname}${u.search}${u.hash}`;
}

/** Where the tutor signs in (the Studio's sign-in form), carrying `current` when it is a path of this site. */
export const TUTOR_SIGN_IN = '/tutor/create';

export function tutorSignInHref(current: string): string {
  const next = safeNextPath(current);
  return next && next !== TUTOR_SIGN_IN ? `${TUTOR_SIGN_IN}?next=${encodeURIComponent(next)}` : TUTOR_SIGN_IN;
}

/** The page to open once signed in, from the sign-in page's own query string (null: stay). */
export function nextFromSearch(search: string): string | null {
  const next = safeNextPath(new URLSearchParams(search).get('next'));
  return next && next.split(/[?#]/)[0] !== TUTOR_SIGN_IN ? next : null;
}
