export type IpaCategory = 'monophthong' | 'diphthong' | 'consonant';

export type ConsonantVoicing = 'voiced' | 'voiceless';

export interface IpaExample {
  word: string;
  ipaUs: string;
  ipaUk: string;
  vietnamese: string;
}

export interface IpaSound {
  id: string;
  /** Ký hiệu âm IPA (không kèm dấu gạch chéo) */
  symbol: string;
  category: IpaCategory;
  /** Dành cho phụ âm: hữu thanh / vô thanh */
  voicing?: ConsonantVoicing;
  /** Đúng 3 từ ví dụ kèm IPA và nghĩa Việt */
  examples: [IpaExample, IpaExample, IpaExample];
  /** Mẹo đặt miệng ngắn gọn cho người Việt */
  mouthTip: string;
  /** Nhãn kiểm duyệt cho mẹo đặt miệng & ví dụ */
  reviewStatus: 'draft' | 'reviewed';
  /** Đường dẫn file ghi âm người thật cho âm rời (null = chờ gắn file sau) */
  humanAudioUrl: string | null;
}

export const IPA_CATEGORY_LABELS: Record<
  IpaCategory,
  { vi: string; en: string; count: number }
> = {
  monophthong: { vi: 'Nguyên âm đơn', en: 'Monophthongs', count: 12 },
  diphthong: { vi: 'Nguyên âm đôi', en: 'Diphthongs', count: 8 },
  consonant: { vi: 'Phụ âm', en: 'Consonants', count: 24 },
};
