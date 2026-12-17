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
