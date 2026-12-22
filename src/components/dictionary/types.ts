import type { CefrLevel, PartOfSpeech } from '../flashcard/types';

export type ReviewStatus = 'draft' | 'reviewed';

export interface DictionarySourceMeta {
  /** Nguồn dữ liệu (dự kiến: Wiktionary / kaikki.org, Open English WordNet, CEFR-J) */
  name: string;
  /** Giấy phép sử dụng (ví dụ: CC BY-SA 4.0, MIT, hoặc Nội bộ TutorCraft) */
  license: string;
  /** Nhãn kiểm duyệt nội dung */
  reviewStatus: ReviewStatus;
  /** Ghi chú nguồn tham chiếu tương lai */
  plannedPipeline?: string;
}

export interface DictionarySense {
  id: string;
  partOfSpeech: PartOfSpeech;
  /** Phiên âm IPA chuẩn Mỹ riêng cho nét nghĩa này (chỉ ghi khi khác IPA cấp mục từ) */
  ipa?: string;
  /** Phiên âm IPA chuẩn Anh riêng cho nét nghĩa này (chỉ ghi khi khác ipaUk cấp mục từ) */
  ipaUk?: string;
  vietnamese: string;
  englishDef: string;
  exampleEn: string;
  exampleVi: string;
}

export interface DictionaryEntry {
  id: string;
  word: string;
  /** Phiên âm IPA chuẩn Mỹ (dùng mặc định khi lưu sang flashcard) */
  ipa: string;
  /** Phiên âm IPA chuẩn Anh (nếu khác biệt hoặc muốn hiển thị song song) */
  ipaUk?: string;
  level: CefrLevel;
  senses: DictionarySense[];
  relatedWords?: string[];
  source: DictionarySourceMeta;
  /** Đánh dấu mục đã được viết lại qua lớp nội dung (vẫn giữ reviewStatus: 'draft' chờ gia sư duyệt). */
  contentOrigin?: 'ai-rewrite';
}

export interface DictionarySuggestion {
  word: string;
  ipa: string;
  partOfSpeech: PartOfSpeech;
  vietnamese: string;
  level: CefrLevel;
}

export interface HistoryItem {
  word: string;
  ipa: string;
  vietnamese: string;
  level: CefrLevel;
  lookedUpAt: string;
}

export interface ComponentWordMatch {
  token: string;
  matchedViaLemma?: string;
  suggestion: DictionarySuggestion;
}

export type LookupResult =
  | {
      status: 'found';
      query: string;
      entry: DictionaryEntry;
      /** Nếu khớp qua biến thể (vd: went -> go, children -> child), lưu cặp gốc để hiển thị thông báo rõ. */
      matchedViaLemma?: {
        original: string;
        lemma: string;
      };
    }
  | {
      status: 'not_found';
      query: string;
      suggestions: DictionarySuggestion[];
      /** Các từ thành phần tìm thấy trong kho khi truy vấn là cụm nhiều từ chưa có. */
      componentMatches?: ComponentWordMatch[];
    }
  | {
      status: 'error';
      query: string;
      message: string;
    };

export const PART_OF_SPEECH_LABELS: Record<PartOfSpeech, { vi: string; en: string }> = {
  noun: { vi: 'Danh từ', en: 'noun' },
  verb: { vi: 'Động từ', en: 'verb' },
  adjective: { vi: 'Tính từ', en: 'adjective' },
  adverb: { vi: 'Trạng từ', en: 'adverb' },
  phrase: { vi: 'Cụm từ', en: 'phrase' },
  preposition: { vi: 'Giới từ', en: 'preposition' },
  conjunction: { vi: 'Liên từ', en: 'conjunction' },
  other: { vi: 'Khác', en: 'other' },
};

export const CEFR_LEVELS: CefrLevel[] = [
  'Beginner',
  'A1',
  'A2',
  'B1',
  'B2',
  'C1',
  'C2',
];
