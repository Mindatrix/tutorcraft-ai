import rawExamFormats from '../../../content/exams/exam-formats.json';
import type { GrammarTrack } from './schema';

export type ExamTrackFilter = 'all' | GrammarTrack;

export interface ExamSection {
  ten: string;
  soCau: number | string;
  thoiGian: string;
  ghiChu?: string;
}

export interface ExamFormat {
  id: string;
  ten: string;
  huong: GrammarTrack;
  tongThoiGian: string;
  phanThi: ExamSection[];
  thangDiem: string;
  lePhi: string;
  lichThi: string;
  nguon: string;
  verifiedAt: string;
  reviewStatus: 'draft' | 'approved';
  ghiChu: string[];
}

export const EXAM_FORMATS: readonly ExamFormat[] = rawExamFormats as ExamFormat[];

export const UNVERIFIED_LABEL = 'chưa xác minh';
export const REFERENCE_NOTICE = 'Tham khảo, kiểm tại trang tổ chức thi';

export function filterExamFormats(
  items: readonly ExamFormat[],
  track: ExamTrackFilter,
): ExamFormat[] {
  if (track === 'all') return [...items];
  return items.filter((item) => item.huong === track);
}

export function sumNumericQuestions(exam: Pick<ExamFormat, 'phanThi'>): number {
  return exam.phanThi.reduce(
    (sum, part) => (typeof part.soCau === 'number' ? sum + part.soCau : sum),
    0,
  );
}

const VALID_TRACKS = new Set<string>(['cert', 'school']);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validateExamFormats(items: readonly ExamFormat[]): string[] {
  const errors: string[] = [];
  const seenIds = new Set<string>();

  for (const item of items) {
    if (!item.id || !/^[a-z0-9-]+$/.test(item.id)) {
      errors.push(`id không hợp lệ: "${item.id}"`);
    } else if (seenIds.has(item.id)) {
      errors.push(`id trùng: "${item.id}"`);
    } else {
      seenIds.add(item.id);
    }

    if (!item.ten?.trim()) errors.push(`${item.id}: thiếu ten`);
    if (!VALID_TRACKS.has(item.huong)) errors.push(`${item.id}: huong không hợp lệ (${item.huong})`);
    if (!item.tongThoiGian?.trim()) errors.push(`${item.id}: thiếu tongThoiGian`);
    if (!item.thangDiem?.trim()) errors.push(`${item.id}: thiếu thangDiem`);
    if (!item.lePhi?.trim()) errors.push(`${item.id}: thiếu lePhi`);
    if (!item.lichThi?.trim()) errors.push(`${item.id}: thiếu lichThi`);
    if (!item.nguon?.trim()) errors.push(`${item.id}: thiếu nguon`);
    if (
      !item.verifiedAt?.trim() ||
      (item.verifiedAt !== UNVERIFIED_LABEL && !ISO_DATE_RE.test(item.verifiedAt))
    ) {
      errors.push(`${item.id}: verifiedAt phải là YYYY-MM-DD hoặc "${UNVERIFIED_LABEL}"`);
    }
    if (item.reviewStatus !== 'draft' && item.reviewStatus !== 'approved') {
      errors.push(`${item.id}: reviewStatus không hợp lệ`);
    }
    if (!Array.isArray(item.phanThi) || item.phanThi.length === 0) {
      errors.push(`${item.id}: phanThi phải có ít nhất 1 phần`);
    } else {
      item.phanThi.forEach((p, idx) => {
        if (!p.ten?.trim()) errors.push(`${item.id}.phanThi[${idx}]: thiếu ten`);
        if (
          typeof p.soCau !== 'number' &&
          (typeof p.soCau !== 'string' || !p.soCau.trim())
        ) {
          errors.push(`${item.id}.phanThi[${idx}]: thiếu soCau`);
        }
        if (!p.thoiGian?.trim()) errors.push(`${item.id}.phanThi[${idx}]: thiếu thoiGian`);
      });
    }
    if (!Array.isArray(item.ghiChu)) {
      errors.push(`${item.id}: ghiChu phải là mảng`);
    }
  }

  return errors;
}
