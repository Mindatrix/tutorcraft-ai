// Võ Đài Từ Vựng's words on screen: short, plain Vietnamese for children, TutorCraft's own.

export const ARENA_WORDS = {
  title: 'Võ Đài Từ Vựng',
  subtitle: 'Bản thử trên trang bộ khung: đấu với máy, câu hỏi mẫu.',
  start: 'Lên võ đài',
  foe: (name: string) => `${name} (máy)`,
  round: (n: number) => `HIỆP ${n}`,
  autoOn: 'Máy chơi thử: bật',
  autoOff: 'Máy chơi thử',
  autoNote: 'Máy trả lời thay em, để xem trọn một trận 3 hiệp.',
  leaveTitle: 'Rời võ đài?',
  leaveBody: 'Trận này dừng lại và em về sảnh. Bản thử không lưu gì.',
  frame: 'Võ Đài Từ Vựng (bản thử)',
  back: 'Về trang thử bộ khung',
  dotsLabel: (me: number, foe: number) => `Hiệp thắng: em ${me}, máy ${foe}`,
} as const;

export const ARENA_RULES = [
  '3 hiệp, mỗi hiệp mỗi bên 100 máu. Hạ đối thủ là K.O., thắng hiệp đó.',
  'Đúng: nhân vật của em ra đòn. Sai hoặc hết giờ: đối thủ đánh lại.',
  'Đúng liền 3, 5, 8, 15 câu: đòn mạnh hơn. Chuỗi giữ qua hiệp.',
  'Đánh đủ 3 hiệp (hoặc hết 20 câu). Thắng nhiều hiệp hơn là thắng trận.',
];

/** Words for a real session (PR 3): the lesson's own questions, the server's numbers. */
export const ARENA_PLAY_WORDS = {
  hit: 'Đúng rồi!',
  tooFast: 'Đúng, nhưng nhanh quá',
  miss: 'Chưa đúng',
  timeout: 'Hết giờ',
  streak: 'Chuỗi đúng',
  continueCta: 'Câu tiếp',
  start: 'Lên võ đài',
  leaveBody: 'Trận này dừng lại. Những câu em đã trả lời vẫn được tính như một lần luyện.',
  roomLeave: 'Rời phòng thì trận 1-1 này kết thúc ngay.',
  roomMiss: (kind: 'miss' | 'timeout', foeIsBot: boolean): string =>
    `${kind === 'timeout' ? 'Hết giờ.' : 'Chưa đúng.'} Trong phòng 1-1 câu sai không trừ máu em, chỉ câu đúng của ${foeIsBot ? 'Bạn Máy' : 'bạn'} mới đánh em.`,
  keep: (n: number) => (n > 0 ? `Chuỗi ${n} câu đúng vẫn giữ.` : 'Hiệp mới, cả hai bên đầy máu.'),
  roundsSpoken: (round: number, me: number, foe: number) => `Hiệp ${round}. Hiệp thắng: em ${me}, đối thủ ${foe}`,
  line: (kind: 'hit' | 'miss' | 'timeout', a: { lastHit: { amount: number; ko: boolean } | null; hp: { me: number; foe: number } }, tooFast: boolean): string => {
    if (tooFast) return 'Em trả lời nhanh quá nên đòn này không tính. Đọc kỹ câu rồi hãy chọn nhé.';
    const h = a.lastHit;
    if (kind === 'hit') return h ? (h.ko ? `Em ra đòn ${h.amount}. Đối thủ đo ván!` : `Em ra đòn ${h.amount}. Đối thủ còn ${a.hp.foe} máu.`) : 'Đúng rồi!';
    const lead = kind === 'timeout' ? 'Hết giờ, đối thủ ra đòn' : 'Đối thủ ra đòn';
    return h ? (h.ko ? `${lead} ${h.amount}. Em thua hiệp này, cố lên hiệp sau!` : `${lead} ${h.amount}. Em còn ${a.hp.me} máu.`) : `${lead}.`;
  },
} as const;
