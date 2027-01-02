/**
 * Bộ hằng số nhãn lỗi cho gia sư gắn tay khi chấm bài viết (KHÔNG dùng AI).
 * Chỉnh sửa hoặc bổ sung nhãn lỗi tại đây để áp dụng đồng bộ cho màn chấm và màn tổng hợp.
 */

export type WritingErrorTagId =
  | 'grammar'
  | 'vocabulary'
  | 'spelling'
  | 'organization'
  | 'ideas'
  | 'punctuation'
  | 'tense'
  | 'article';

export interface WritingErrorTagDefinition {
  id: WritingErrorTagId;
  labelVi: string;
  shortDescVi: string;
}

export const WRITING_ERROR_TAGS: readonly WritingErrorTagDefinition[] = [
  {
    id: 'grammar',
    labelVi: 'Ngữ pháp',
    shortDescVi: 'Cấu trúc câu, trật tự từ, hòa hợp chủ – vị.',
  },
  {
    id: 'vocabulary',
    labelVi: 'Từ vựng',
    shortDescVi: 'Dùng từ chưa sát nghĩa hoặc lặp từ nhiều.',
  },
  {
    id: 'spelling',
    labelVi: 'Chính tả',
    shortDescVi: 'Sai chữ cái hoặc cách viết từ tiếng Anh.',
  },
  {
    id: 'organization',
    labelVi: 'Bố cục',
    shortDescVi: 'Chia đoạn, liên kết câu hoặc mạch ý chưa rõ.',
  },
  {
    id: 'ideas',
    labelVi: 'Ý tưởng',
    shortDescVi: 'Thiếu ý chính, thiếu ví dụ hoặc chưa sát đề.',
  },
  {
    id: 'punctuation',
    labelVi: 'Dấu câu',
    shortDescVi: 'Thiếu dấu chấm, dấu phẩy hoặc viết hoa sai.',
  },
  {
    id: 'tense',
    labelVi: 'Dùng thì',
    shortDescVi: 'Chia sai thì động từ theo ngữ cảnh thời gian.',
  },
  {
    id: 'article',
    labelVi: 'Mạo từ',
    shortDescVi: 'Thiếu hoặc dùng nhầm a / an / the.',
  },
] as const;

const ERROR_TAG_MAP = new Map<WritingErrorTagId, WritingErrorTagDefinition>(
  WRITING_ERROR_TAGS.map((t) => [t.id, t]),
);

export function isValidErrorTagId(raw: unknown): raw is WritingErrorTagId {
  return typeof raw === 'string' && ERROR_TAG_MAP.has(raw as WritingErrorTagId);
}

export function getErrorTagLabelVi(id: WritingErrorTagId): string {
  return ERROR_TAG_MAP.get(id)?.labelVi ?? id;
}
