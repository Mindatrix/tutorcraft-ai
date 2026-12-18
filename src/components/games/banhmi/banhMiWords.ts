// Quán Bánh Mì Từ Vựng: every word the student reads (Vietnamese, short, kind to young children).
// TutorCraft's own words; the cart's name is our own (Q3), not a real shop's.

export const BANH_MI_WORDS = {
  frame: 'Quán Bánh Mì Từ Vựng',
  title: 'Xe Bánh Mì Nhà Mình',
  subtitle: 'Đọc phiếu, chọn khay đúng, kẹp bánh cho khách!',
  start: 'Mở quầy',
  opening: 'Mở quầy nào!',
  autoOff: 'Máy chơi thử: tắt',
  autoOn: 'Máy chơi thử: bật',
  autoNote: 'Bật lên để máy tự bán một ca cho em xem.',
  back: 'Về trang thử kit',
  leaveTitle: 'Đóng quầy sớm?',
  leaveBody: 'Ca này sẽ dừng lại, các món đã làm không được lưu.',
  kind: 'Phiếu gọi món',
  promptEnVi: 'Chọn khay có nghĩa đúng',
  promptViEn: 'Chọn khay có từ tiếng Anh đúng',
  trayLabel: (n: number) => `Khay ${n}`,
  customer: (n: number, total: number) => `Khách ${n} trên ${total}`,
  item: (n: number, total: number) => `Món ${n} trên ${total}`,
  goal: (right: number, need: number) => `Mục tiêu: ${Math.min(right, need)} trên ${need}`,
  goalDone: 'Đạt mục tiêu ca!',
  seconds: (s: number) => `${s} giây`,
  right: 'Đúng rồi!',
  wrong: 'Chưa đúng',
  timeout: 'Hết giờ',
  answerWas: (text: string) => `Đáp án đúng: ${text}`,
  emptyItem: 'Món này để trống, không sao cả.',
  busy: 'Đắt khách!',
  closing: 'HẾT CA!',
  praiseTitle: 'Khách nói gì nè?',
  praiseSkip: 'Xem kết quả',
  won: 'Đắt khách! Em bán giỏi quá!',
  shiftOver: 'Hết ca rồi!',
  shiftOverNote: 'Ca sau em sẽ kẹp được nhiều món hơn nữa.',
  heartsLine: (hearts: number[]) => `Khách vui: ${hearts.map((h) => '♥'.repeat(h)).join('  ')}`,
  again: 'Bán ca nữa',
  changeLevel: 'Đổi cấp độ',
  levelNote: (s: number) => `${s} giây/món`,
  heartsLabel: (n: number) => `${n} trên 3 tim`,
  patienceLabel: 'Khách đang chờ',
} as const;

/** The lobby's three lines of rules. */
export const BANH_MI_RULES = [
  'Mỗi ca có 4 khách, mỗi khách gọi 3 món: tất cả 12 món.',
  'Đọc phiếu rồi chọn khay đúng: đúng thì nguyên liệu kẹp vào bánh, sai thì món đó để trống.',
  'Làm đúng từ 8 món trở lên là đắt khách. Sai không bị trừ gì cả!',
];

/** What each customer says at the end, by hearts (1 heart: a kind word, never a complaint). */
export const BANH_MI_PRAISE: Record<'delighted' | 'happy' | 'cheer', readonly string[]> = {
  delighted: ['Bánh giòn quá, ngon ghê!', 'Đầy nhân luôn, cảm ơn con!', 'Ngon nhất xóm đó nha!', 'Mai cô ghé tiếp nhé!'],
  happy: ['Ngon lắm, cảm ơn em!', 'Bánh thơm quá!', 'Chú ăn no rồi, cảm ơn nhé!', 'Lần sau ghé tiếp nha!'],
  cheer: ['Không sao, lần sau nhé!', 'Cố lên, em làm được mà!', 'Bánh vẫn thơm lắm đó!', 'Mai mình gặp lại nha!'],
};

/** The four customers' names (general, not real people). */
export const BANH_MI_CUSTOMER_NAMES = ['Bà cụ', 'Chú xe ôm', 'Bạn học sinh', 'Cô nhân viên'] as const;

/** Words of the real session (PR 3): the lesson's own questions, graded by the server. */
export const BANH_MI_PLAY_WORDS = {
  hit: 'Kẹp được món!',
  tooFast: 'Đúng rồi!',
  miss: 'Món này để trống',
  timeout: 'Hết giờ',
  line: (right: boolean, timedOut: boolean, item: number, total: number) =>
    right ? `Món ${item} trên ${total} đã vào bánh.` : timedOut ? 'Hết giờ rồi, món này để trống. Sai không bị trừ gì cả.' : 'Không sao, món này để trống. Sai không bị trừ gì cả.',
  tooFastLine: 'Đúng, nhưng em trả lời nhanh quá nên chuỗi giữ nguyên.',
  continueCta: 'Món tiếp theo',
  lastCta: 'Đóng quầy',
  streak: 'Chuỗi đúng',
  leaveBody: 'Ca này sẽ dừng lại và kết quả chưa được nộp.',
  lobbySubtitle: 'Bán bánh mì bằng câu hỏi của bài này: đọc phiếu, chọn đáp án đúng để kẹp bánh cho khách.',
  details: 'Xem chi tiết',
  sending: 'Máy chủ đang chấm điểm…',
} as const;
