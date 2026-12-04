// Names in a class match (owner, 04/12/2026): a child's given name only (the name field says
// "chỉ dùng tên gọi, không ghi họ tên đầy đủ"), and a short server-side list keeps rude names off the
// tutor's projector. Whole words, with their accents, so ordinary names never match (đĩ ≠ Di).

const WORDS = new Set([
  'đụ', 'địt', 'đéo', 'lồn', 'buồi', 'cặc', 'đĩ', 'đmm', 'dmm', 'đm', 'dm', 'đcm', 'dcm', 'đkm', 'dkm',
  'vcl', 'vkl', 'clm', 'clmm', 'cmm', 'vãi', 'loz', 'lìn', 'sex', 'sexy', 'dick',
]);
/** English words caught inside a longer word too (fuckboy, shitty…). */
const PARTS = ['fuck', 'shit', 'bitch', 'cunt', 'porn', 'pussy', 'nigg'];

export const NAME_MAX = 24;

/** Same clean-up as the server applies before storing a name. */
export function cleanName(raw: unknown): string {
  return typeof raw === 'string' ? raw.normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, NAME_MAX) : '';
}

/** Why a name cannot be shown to the class, or null when it is fine. */
export function nameProblem(raw: unknown): string | null {
  const name = cleanName(raw);
  if (!name) return 'Hãy nhập tên gọi của em.';
  if (!/\p{L}/u.test(name)) return 'Tên cần có chữ cái.';
  const lower = name.toLocaleLowerCase('vi');
  const words = lower.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const squashed = words.join('');
  if (words.some((w) => WORDS.has(w)) || PARTS.some((p) => squashed.includes(p))) return 'Tên này chưa phù hợp. Em chọn tên gọi khác nhé.';
  return null;
}
