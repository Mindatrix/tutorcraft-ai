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
