// Student sign-in steps, the pure part (S1 B3, owner 16/12/2026): which way the student gives their
// name after the class code (pick from the class list, or type it), the quick search over the list,
// and the PIN shape. StudentLogin.tsx renders it; tests/student-login-flow.test.ts checks it.

import { foldVi } from '../../engine/nameKey';

export const CODE_LEN = 6;
/** New PINs have 4 digits; a 6-digit PIN handed out before 16/12/2026 still signs in. */
export const PIN_LEN = 4;
export const LEGACY_PIN_LEN = 6;
/** Above this many names the list gets a search box. */
export const SEARCH_FROM = 12;

export const cleanCode = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LEN);
export const cleanPin = (v: string) => v.replace(/\D/g, '').slice(0, LEGACY_PIN_LEN);

/** A PIN that may be sent: 4 digits, or 6 for an old one. */
export function pinReady(pin: string): boolean {
  return new RegExp(`^(\\d{${PIN_LEN}}|\\d{${LEGACY_PIN_LEN}})$`).test(pin);
}

export function needsSearch(count: number): boolean {
  return count > SEARCH_FROM;
}

/** Names whose folded form (no accents, đ → d, lower case) contains the folded query. */
export function filterNicknames(names: readonly string[], query: string): string[] {
  const q = foldVi(query);
  if (!q) return [...names];
  return names.filter((n) => foldVi(n).includes(q));
}

/** What the page does after asking GET /api/student/class-roster for a class code. */
export type RosterStep =
  /** Pick a name from these buttons. */
  | { kind: 'list'; className: string; nicknames: string[] }
  /** Type the name; `note` says why there is no list (null: the tutor turned the list off). */
  | { kind: 'type'; note: string | null }
  /** The code is wrong: stay on the code step with this message (no names shown). */
  | { kind: 'bad-code'; message: string };

export const ROSTER_NOTES = {
  archived: 'Lớp đã lưu trữ. Em hỏi thầy/cô nhé!',
  busy: 'Thử lại sau ít phút. Bây giờ em gõ tên của mình nhé.',
  offline: 'Chưa tải được danh sách tên. Em gõ tên của mình nhé.',
} as const;
export const BAD_CODE = 'Mã lớp chưa đúng. Em kiểm tra lại nhé!';

/**
 * The step from the roster answer: `status` is the HTTP status, or null when the request failed
 * (no network). Anything unexpected falls back to typing the name, never to showing names.
 */
export function rosterStep(status: number | null, body: unknown): RosterStep {
  if (status === null) return { kind: 'type', note: ROSTER_NOTES.offline };
  if (status === 404) return { kind: 'bad-code', message: BAD_CODE };
  if (status === 429) return { kind: 'type', note: ROSTER_NOTES.busy };
  if (status !== 200 || !body || typeof body !== 'object') return { kind: 'type', note: ROSTER_NOTES.offline };
  const b = body as Record<string, unknown>;
  if (b.enabled === false) return { kind: 'type', note: b.archived === true ? ROSTER_NOTES.archived : null };
  const names = Array.isArray(b.nicknames) ? b.nicknames.filter((n): n is string => typeof n === 'string' && n.trim() !== '') : [];
  if (b.enabled !== true || names.length === 0) return { kind: 'type', note: null };
  return { kind: 'list', className: typeof b.className === 'string' ? b.className : '', nicknames: names };
}

// ------------------------------------------------------------------------------ the messages

/** Under the PIN box (owner 17/12/2026: new PINs have 4 digits, old 6-digit ones still work). */
export const PIN_HINT = `PIN có ${PIN_LEN} chữ số. PIN cũ có ${LEGACY_PIN_LEN} chữ số vẫn dùng được.`;
export const CODE_SHORT = `Mã lớp có ${CODE_LEN} chữ và số. Em xem lại tờ thầy/cô đưa nhé!`;

/** Why the PIN cannot be sent yet (null: it can). Short, for a child. */
export function pinProblem(pin: string): string | null {
  if (pinReady(pin)) return null;
  if (pin.length === 0) return 'Em nhập PIN nhé!';
  if (pin.length < PIN_LEN) return `PIN có ${PIN_LEN} chữ số. Em nhập đủ nhé!`;
  return `PIN có ${PIN_LEN} chữ số (PIN cũ có ${LEGACY_PIN_LEN} chữ số). Em xem lại nhé!`;
}

export const LOGIN_MESSAGES = {
  /** 401: the server never says which of code, name or PIN was wrong, so neither does this page. */
  wrong: 'Mã lớp, tên hoặc PIN chưa đúng. Em kiểm tra lại nhé!',
  locked: 'Em nhập sai nhiều lần nên tài khoản tạm khoá. Đợi một lúc hoặc nhờ thầy/cô mở khoá nhé!',
  archived: 'Lớp này đã được thầy/cô lưu trữ nên chưa vào được. Em hỏi thầy/cô nhé!',
  closed: 'Lớp này chưa mở cho em vào. Em hỏi thầy/cô nhé!',
  bad: 'Em kiểm tra lại mã lớp, tên và PIN nhé!',
  busy: 'Máy chủ đang bận. Em thử lại sau ít phút nhé!',
  offline: 'Mất mạng rồi. Em kiểm tra Wi-Fi hoặc 4G rồi thử lại nhé!',
  other: 'Chưa vào được. Em thử lại nhé!',
} as const;

/** "Thử nhanh quá" with the wait: from Retry-After when the server sends one, else about a minute. */
export function tooManyMessage(retryAfterSec: number | null): string {
  if (retryAfterSec === null || !Number.isFinite(retryAfterSec) || retryAfterSec <= 0) return 'Em thử nhanh quá. Đợi khoảng 1 phút rồi thử lại nhé!';
  if (retryAfterSec < 60) return `Em thử nhanh quá. Đợi ${Math.ceil(retryAfterSec)} giây rồi thử lại nhé!`;
  return `Em thử nhanh quá. Đợi ${Math.ceil(retryAfterSec / 60)} phút rồi thử lại nhé!`;
}

/** Retry-After in seconds (a number of seconds or an HTTP date), else null. */
export function retryAfterSeconds(header: string | null | undefined, nowMs: number): number | null {
  if (!header) return null;
  const n = Number(header.trim());
  if (Number.isFinite(n)) return n > 0 ? n : null;
  const at = Date.parse(header);
  return Number.isFinite(at) && at > nowMs ? (at - nowMs) / 1000 : null;
}

/**
 * The message for a failed POST /api/student/login: `status` is the HTTP status, or null when the
 * request never got an answer. 423 keeps the server's text (it says how many minutes are left).
 */
export function loginErrorMessage(status: number | null, body: unknown, retryAfterSec: number | null = null): string {
  const b = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  if (status === null) return LOGIN_MESSAGES.offline;
  if (status === 401) return LOGIN_MESSAGES.wrong;
  if (status === 423) return typeof b.error === 'string' && b.error.trim() ? b.error.trim() : LOGIN_MESSAGES.locked;
  if (status === 429) return tooManyMessage(retryAfterSec);
  if (status === 403) return b.archived === true ? LOGIN_MESSAGES.archived : LOGIN_MESSAGES.closed;
  if (status === 400) return LOGIN_MESSAGES.bad;
  if (status >= 500) return LOGIN_MESSAGES.busy;
  return LOGIN_MESSAGES.other;
}

// ------------------------------------------------------------------------------ PR N1: no silent failure

/**
 * The login answered "ok" but this browser did not keep the sign-in (cookies blocked, a private
 * window that drops them, an in-app browser): said under the PIN box instead of a silent return
 * to step 1.
 */
export const COOKIE_LOST = 'Đăng nhập đúng rồi nhưng trình duyệt chưa lưu lại được. Em thử tải lại trang, tắt chế độ ẩn danh, hoặc bật cookie cho trang này rồi thử lại nhé!';
/** "Của em" could not ask who is signed in (no network, a server error, too many tries). */
export const ME_MESSAGES = {
  offline: LOGIN_MESSAGES.offline,
  busy: LOGIN_MESSAGES.busy,
  tooMany: 'Em thử nhanh quá. Đợi một chút rồi bấm Thử lại nhé!',
} as const;

/** A failed login for the page: the message, and whether a "Thử lại" button helps (network, server). */
export function loginFailure(status: number | null, body: unknown, retryAfterSec: number | null = null): { message: string; retry: boolean; clearPin: boolean } {
  const message = loginErrorMessage(status, body, retryAfterSec);
  const retry = status === null || status >= 500;
  // A wrong PIN is typed again; after a network or server error (or "too fast") the PIN stays for Thử lại.
  return { message, retry, clearPin: !retry && status !== 429 };
}

/** What GET /api/student/me said: `status` null = no answer. Never a silent return to the sign-in page. */
export type MeStep =
  | { kind: 'in'; me: Record<string, unknown> }
  /** Signed out for a reason the sign-in page explains (?reason=). */
  | { kind: 'out'; reason: string }
  /** No sign-in on this browser. */
  | { kind: 'none' }
  /** Could not tell: say so, with "Thử lại". */
  | { kind: 'error'; message: string };

export function meStep(status: number | null, body: unknown): MeStep {
  if (status === null) return { kind: 'error', message: ME_MESSAGES.offline };
  if (status === 429) return { kind: 'error', message: ME_MESSAGES.tooMany };
  if (status !== 200 || !body || typeof body !== 'object') return { kind: 'error', message: ME_MESSAGES.busy };
  const b = body as Record<string, unknown>;
  if (b.me && typeof b.me === 'object') return { kind: 'in', me: b.me as Record<string, unknown> };
  if (typeof b.reason === 'string' && b.reason) return { kind: 'out', reason: b.reason };
  return { kind: 'none' };
}

/** GET /api/student/me as a MeStep (the fetch is passed in, so tests can fake it). */
export async function askMe(fetchFn: typeof fetch = fetch): Promise<MeStep> {
  let res: Response;
  try {
    res = await fetchFn('/api/student/me', { cache: 'no-store' });
  } catch {
    return meStep(null, null);
  }
  const body = await res.json().catch(() => null);
  return meStep(res.status, body);
}
