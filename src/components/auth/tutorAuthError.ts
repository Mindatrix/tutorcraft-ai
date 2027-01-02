// Tutor sign-in errors (N2, 21/12/2026): what TutorGate says when Supabase answers with something
// it does not know. Never the raw (English) text; a network or server failure gets "Thử lại".

export const TUTOR_AUTH_MESSAGES = {
  offline: 'Mất kết nối mạng nên chưa đăng nhập được. Kiểm tra mạng rồi bấm Thử lại.',
  server: 'Máy chủ đăng nhập đang bận nên chưa xử lý được. Bấm Thử lại sau ít phút.',
} as const;

/** A message already in Vietnamese (the page's own checks) is kept; anything else is said plainly. */
export function tutorAuthFallback(msg: string): string {
  const m = (msg ?? '').trim();
  if (m && /[à-ỹđ]/i.test(m)) return m;
  if (/fetch|network|timed? ?out|offline|connection|load failed/i.test(m)) return TUTOR_AUTH_MESSAGES.offline;
  return TUTOR_AUTH_MESSAGES.server;
}

/** "Thử lại" helps: a network or server failure (not a wrong password or a rule). */
export function tutorAuthRetry(message: string | null): boolean {
  return message === TUTOR_AUTH_MESSAGES.offline || message === TUTOR_AUTH_MESSAGES.server;
}
