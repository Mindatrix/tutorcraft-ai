// Tutor password rules (owner, 08/12/2026). The real Supabase project asks for at least one
// lower-case letter, one upper-case letter, one digit and one special character. The pages check the
// same thing before sending, and Supabase's English refusals are put into plain Vietnamese here.

export const PASSWORD_MIN = 8;
/** The special characters Supabase accepts for its "each kind" rule. */
export const PASSWORD_SPECIALS = '!@#$%^&*()_+-=[]{};\':"|<>?,./`~';

export const PASSWORD_RULES = `Mật khẩu cần ít nhất ${PASSWORD_MIN} ký tự, có đủ: chữ thường (a–z), chữ HOA (A–Z), số (0–9) và một ký tự đặc biệt như ! @ # $ % & *.`;

/** What is missing from a new password, in Vietnamese, or null when it follows the rules. */
export function passwordProblem(pw: string): string | null {
  const missing: string[] = [];
  if (!/[a-z]/.test(pw)) missing.push('chữ thường');
  if (!/[A-Z]/.test(pw)) missing.push('chữ HOA');
  if (!/[0-9]/.test(pw)) missing.push('số');
  if (![...pw].some((c) => PASSWORD_SPECIALS.includes(c))) missing.push('ký tự đặc biệt (như ! @ # $)');
  const short = pw.length < PASSWORD_MIN;
  if (!short && !missing.length) return null;
  const parts = [short ? `cần ít nhất ${PASSWORD_MIN} ký tự` : '', missing.length ? `còn thiếu ${missing.join(', ')}` : ''].filter(Boolean);
  return `Mật khẩu ${parts.join(' và ')}.`;
}

/** Supabase password refusals in plain Vietnamese; null when the message is about something else. */
export function translatePasswordError(message: string): string | null {
  const m = message.toLowerCase();
  if (m.includes('at least one character of each')) return `Mật khẩu chưa đủ mạnh. ${PASSWORD_RULES}`;
  const len = /at least (\d+) characters/.exec(m);
  if (len && m.includes('password')) return `Mật khẩu cần ít nhất ${len[1]} ký tự. ${PASSWORD_RULES}`;
  if (m.includes('known to be weak') || m.includes('pwned') || m.includes('easy to guess')) return 'Mật khẩu này đã bị lộ hoặc quá dễ đoán. Hãy chọn mật khẩu khác.';
  if (m.includes('should be different') || m.includes('same password') || m.includes('same as the old')) return 'Mật khẩu mới cần khác mật khẩu cũ.';
  if (m.includes('weak') && m.includes('password')) return `Mật khẩu chưa đủ mạnh. ${PASSWORD_RULES}`;
  return null;
}

const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIGITS = '0123456789';

/**
 * A random password that passes the rules: at least one of each kind, then the rest from all of
 * them, shuffled. Give it a secure source (node:crypto randomInt on the server / in scripts).
 */
export function strongPassword(randomInt: (max: number) => number, length = 24): string {
  const n = Math.max(length, 20);
  const all = LOWER + UPPER + DIGITS + PASSWORD_SPECIALS;
  const pick = (set: string) => set[randomInt(set.length)];
  const chars = [pick(LOWER), pick(UPPER), pick(DIGITS), pick(PASSWORD_SPECIALS)];
  while (chars.length < n) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
