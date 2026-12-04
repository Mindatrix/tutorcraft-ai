// Đua thuyền, full screen (owner, 04/12/2026): the words of each step. Kept here, not in
// config/gameTerms: that table also renames "Boss" and "HP" in the engine's text, and the race has no
// boss to rename.

export const KAYAK_WORDS = {
  title: 'Đua thuyền Kayak',
  /** Step 1: the river. */
  paddleCta: 'Chạm để chèo',
  paddleHint: 'hoặc nhấn Space / Enter',
  paddling: 'Đang chèo ra…',
  /** The tap did not reach the server: the turn is kept. */
  paddleError: 'Mất kết nối, chưa chèo được. Lượt này vẫn giữ nguyên, bấm Thử lại.',
  /** Class match: the class's next question has not opened yet. */
  waitNext: 'Chờ cả lớp tới câu tiếp theo…',
  /** Step 3: right, wrong, time-out. */
  hit: 'Đúng rồi, chèo mạnh!',
  miss: 'Sai rồi, thuyền chao đảo!',
  timeout: 'Hết giờ, thuyền đứng yên!',
  continueCta: 'Chạm để tiếp tục',
  /** "Thoát": solo, and in a class match (the team races on). */
  leaveTitle: 'Rời cuộc đua?',
  leaveSolo: 'Cuộc đua dừng ở chặng này. Bạn có thể vào lại để đua tiếp khi phiên còn hiệu lực.',
  leaveClass: 'Thuyền của bạn dừng ở chặng này, đội vẫn đua tiếp. Bạn có thể vào lại để đua cùng đội khi trận còn chạy.',
  me: 'Bạn',
} as const;
