import { safeNextPath, tutorSignInHref } from '../components/auth/safeNext';

// Cổng đăng nhập (Đạt, 23/12/2026): with REQUIRE_LOGIN_GATE on (server only, off by default), a guest
// sees only the cover page, the intro pages and the ways in (tutor sign-in, student sign-in, joining a
// match by code). Every other page needs a session of the right kind; without one, proxy.ts redirects
// to the sign-in page with next= (the page to come back to). Pure functions only: no network, no
// database, no Node API, so proxy.ts stays light and this file is tested as a table.
//
// What the gate reads is only whether a session cookie exists:
//  - student: tc_student, the HttpOnly cookie of the class sign-in (src/server/studentAccounts.ts);
//  - tutor: tc_tutor=1, a marker the browser sets when Supabase has a tutor session (the session
//    itself lives in the browser's storage, out of the server's reach; src/client/tutorMark.ts).
// The cookies are never checked for validity here: the pages and the API routes keep checking the
// real rights exactly as before (a forged marker only reaches a page that then asks to sign in).

export const LOGIN_GATE_ENV = 'REQUIRE_LOGIN_GATE';
export const TUTOR_MARK_COOKIE = 'tc_tutor';
export const STUDENT_COOKIE = 'tc_student';
export const STUDENT_SIGN_IN = '/student/login';

/** On only for "1", "true", "on" or "yes" (any case); anything else, or unset, is off. */
export function loginGateOn(value: string | undefined): boolean {
  return /^(?:1|true|on|yes)$/i.test((value ?? '').trim());
}

/** public: anyone; learner: a student or a tutor session; tutor: a tutor session. */
export type RouteKind = 'public' | 'learner' | 'tutor';

const PUBLIC_EXACT = new Set([
  '/',
  '/privacy',
  '/terms',
  '/credits',
  '/gioi-thieu',
  // Ways in: the tutor sign-in (the Studio's form, with ?dang-ky=1 and ?next=) and the password reset
  // link from the email (the tutor is not signed in yet when it opens).
  '/tutor/create',
  '/tutor/reset-password',
  // Students: Góc học sinh (join by code, demo), the class sign-in, the code page.
  '/student',
  '/student/login',
  '/student/play',
]);

const PUBLIC_PREFIX = [
  '/gioi-thieu/',
  // Each API route checks its own rights (tutor token, student cookie, match/battle token, cron key);
  // the rate limits of proxy.ts stay in front of them.
  '/api/',
  // Next.js files, the dev overlay, well-known files, the dev 3D library, the public/ folders.
  '/_next/',
  '/__nextjs',
  '/.well-known/',
  '/dev-assets/',
  '/audio/',
  '/characters/',
  '/data/',
  '/home/',
];

/** Self-study and the student's pages after the class sign-in (Đạt: a student or a tutor session). */
const LEARNER_EXACT = new Set([
  '/student/me',
  '/flashcard-demo',
  '/flashcard-demo/review',
  '/flashcard-demo/bai-cua-toi',
  '/flashcard-demo/phong-cua-lop',
  '/flashcard-demo/dau-voi-ban',
  '/flashcard-demo/luyen-nhanh',
  '/dictionary-demo',
  '/ipa-demo',
  '/listening-demo',
  '/writing-demo',
]);

const LEARNER_PREFIX = ['/student/lessons/', '/flashcard-demo/deck/', '/flashcard-demo/edit/', '/dictionary-demo/', '/ipa-demo/'];

/**
 * The path as the router will see it, for the decision only: percent-decoded, "\" read as "/",
 * repeated slashes joined, "." and ".." resolved (never above the root), lower case, no trailing
 * slash. null when it cannot be decoded (the caller then treats it as private).
 */
export function normalizeGatePath(raw: string): string | null {
  let s: string;
  try {
    s = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (/[\u0000-\u001f\u007f]/.test(s)) return null;
  const out: string[] = [];
  for (const part of s.replace(/\\/g, '/').split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part.toLowerCase());
  }
  return `/${out.join('/')}`;
}

/** Which session a path needs. Anything not known to be public or a learner page needs a tutor. */
export function routeKind(rawPath: string): RouteKind {
  const p = normalizeGatePath(rawPath);
  if (p === null) return 'tutor';
  if (PUBLIC_EXACT.has(p) || PUBLIC_PREFIX.some((x) => p.startsWith(x))) return 'public';
  // A file at the root of the site (/sw.js, /favicon.ico, /manifest.webmanifest, /robots.txt,
  // /icon.svg…): no page lives there (app/ has no dynamic route at the root).
  if (/^\/[^/]+\.[a-z0-9]+$/.test(p)) return 'public';
  // /student/<battle id>: joining a match by its link, like /student/play?code=.
  if (/^\/student\/[^/]+$/.test(p) && p !== '/student/me' && p !== '/student/lessons') return 'public';
  if (LEARNER_EXACT.has(p) || LEARNER_PREFIX.some((x) => p.startsWith(x))) return 'learner';
  return 'tutor';
}

/** The student sign-in, carrying the page to come back to when it is a path of this site. */
export function studentSignInHref(current: string): string {
  const next = safeNextPath(current);
  return next && next.split(/[?#]/)[0] !== STUDENT_SIGN_IN ? `${STUDENT_SIGN_IN}?next=${encodeURIComponent(next)}` : STUDENT_SIGN_IN;
}

export type GateInput = {
  /** REQUIRE_LOGIN_GATE is on. */
  on: boolean;
  pathname: string;
  /** "?a=1" or "". */
  search: string;
  hasTutor: boolean;
  hasStudent: boolean;
};

export type GateDecision = { action: 'pass' } | { action: 'redirect'; to: string };

/**
 * Let the request through, or send it to the right sign-in page with next=. Off: always through.
 * Never redirects a public path, so the sign-in pages themselves can never loop.
 */
export function gateDecision({ on, pathname, search, hasTutor, hasStudent }: GateInput): GateDecision {
  if (!on) return { action: 'pass' };
  const kind = routeKind(pathname);
  if (kind === 'public') return { action: 'pass' };
  if (kind === 'learner' && (hasStudent || hasTutor)) return { action: 'pass' };
  if (kind === 'tutor' && hasTutor) return { action: 'pass' };
  const here = `${pathname}${search}`;
  return { action: 'redirect', to: kind === 'learner' ? studentSignInHref(here) : tutorSignInHref(here) };
}

/** Whether a cookie of that name with a value is in the Cookie header (value never read further). */
export function hasCookie(header: string | null | undefined, name: string): boolean {
  if (!header) return false;
  return header.split(';').some((c) => {
    const at = c.indexOf('=');
    return at > 0 && c.slice(0, at).trim() === name && c.slice(at + 1).trim() !== '';
  });
}
