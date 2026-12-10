import {
  getErrorTagLabelVi,
  type WritingErrorTagId,
} from './error-tags';
import type { WritingPrompt, WritingSubmission } from './types';

export type ErrorTimeRangeDays = 7 | 30 | 90 | 'all';

export interface ErrorAnalyticsFilter {
  className: string | 'all';
  promptId: string | 'all';
  rangeDays: ErrorTimeRangeDays;
  nowMs?: number;
}

export interface ErrorFrequencyRow {
  tagId: WritingErrorTagId;
  labelVi: string;
  count: number;
  /** Tỷ lệ phần trăm trên tổng số lượt nhãn lỗi (0–100, làm tròn 1 chữ số thập phân) */
  percent: number;
}

export interface StudentErrorBreakdown {
  studentName: string;
  className: string;
  submissionCount: number;
  totalErrors: number;
  tagCounts: Array<{
    tagId: WritingErrorTagId;
    labelVi: string;
    count: number;
  }>;
  /** Các nhãn lỗi lặp lại >= 2 lần ở cùng một học sinh */
  repeatedTags: Array<{
    tagId: WritingErrorTagId;
    labelVi: string;
    count: number;
  }>;
  needsAttention: boolean;
}

export interface PromptDifficultyRow {
  promptId: string;
  titleVi: string;
  level: string;
  submissionCount: number;
  totalErrors: number;
  avgErrorsPerSubmission: number;
}

export interface WritingErrorSummary {
  totalSubmissions: number;
  gradedSubmissions: number;
  totalErrorTags: number;
  topErrors: ErrorFrequencyRow[];
  byStudent: StudentErrorBreakdown[];
  studentsNeedingAttention: StudentErrorBreakdown[];
  hardestPrompts: PromptDifficultyRow[];
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function getSubmissionTimestamp(sub: WritingSubmission): number {
  const candidates = [
    sub.tutorReview.reviewedAt,
    sub.updatedAt,
    sub.createdAt,
  ];
  for (const iso of candidates) {
    if (!iso) continue;
    const ms = Date.parse(iso);
    if (Number.isFinite(ms)) return ms;
  }
  return NaN;
}

export function isSubmissionGraded(sub: WritingSubmission): boolean {
  const r = sub.tutorReview;
  const hasCriteria = Boolean(
    r.criteriaScores &&
      Object.values(r.criteriaScores).some(
        (v) => typeof v === 'number' && Number.isFinite(v),
      ),
  );
  const hasErrors = Boolean(r.errorAnnotations && r.errorAnnotations.length > 0);
  return (
    r.score !== null ||
    hasCriteria ||
    hasErrors ||
    r.comment.trim().length > 0
  );
}

/**
 * Tổng hợp lỗi thuần túy bằng phép đếm và sắp xếp (KHÔNG dùng AI).
 * Chỉ đếm các nhãn lỗi do gia sư gắn tay trên các bài khớp bộ lọc lớp / đề / thời gian.
 */
export function computeWritingErrorSummary(
  submissions: readonly WritingSubmission[],
  prompts: readonly WritingPrompt[],
  filter: ErrorAnalyticsFilter,
): WritingErrorSummary {
  const nowMs = filter.nowMs ?? Date.now();
  const cutoffMs =
    filter.rangeDays === 'all'
      ? Number.NEGATIVE_INFINITY
      : nowMs - filter.rangeDays * MS_PER_DAY;

  const promptsById = new Map<string, WritingPrompt>(
    prompts.map((p) => [p.id, p]),
  );

  const filtered = submissions.filter((sub) => {
    const subClass = (sub.className ?? '').trim() || 'Chưa xếp lớp';
    if (filter.className !== 'all' && subClass !== filter.className) {
      return false;
    }
    if (filter.promptId !== 'all' && sub.promptId !== filter.promptId) {
      return false;
    }
    if (filter.rangeDays !== 'all') {
      const ts = getSubmissionTimestamp(sub);
      if (!Number.isFinite(ts) || ts < cutoffMs || ts > nowMs) {
        return false;
      }
    }
    return true;
  });

  if (filtered.length === 0) {
    return {
      totalSubmissions: 0,
      gradedSubmissions: 0,
      totalErrorTags: 0,
      topErrors: [],
      byStudent: [],
      studentsNeedingAttention: [],
      hardestPrompts: [],
    };
  }

  let gradedSubmissions = 0;
  let totalErrorTags = 0;
  const globalTagCounts = new Map<WritingErrorTagId, number>();

  const studentAcc = new Map<
    string,
    {
      studentName: string;
      className: string;
      submissionCount: number;
      totalErrors: number;
      tags: Map<WritingErrorTagId, number>;
    }
  >();

  const promptAcc = new Map<
    string,
    {
      promptId: string;
      titleVi: string;
      level: string;
      submissionCount: number;
      totalErrors: number;
    }
  >();

  for (const sub of filtered) {
    if (isSubmissionGraded(sub)) {
      gradedSubmissions += 1;
    }

    const annotations = sub.tutorReview.errorAnnotations ?? [];
    const subTagIds: WritingErrorTagId[] = [];
    for (const ann of annotations) {
      for (const tagId of ann.tags) {
        subTagIds.push(tagId);
        totalErrorTags += 1;
        globalTagCounts.set(tagId, (globalTagCounts.get(tagId) ?? 0) + 1);
      }
    }

    const studentName = (sub.studentName ?? '').trim() || 'Học sinh chưa ghi tên';
    const className = (sub.className ?? '').trim() || 'Chưa xếp lớp';
    const studentKey = `${className}::${studentName.toLowerCase()}`;
    const existingStudent = studentAcc.get(studentKey) ?? {
      studentName,
      className,
      submissionCount: 0,
      totalErrors: 0,
      tags: new Map<WritingErrorTagId, number>(),
    };
    existingStudent.submissionCount += 1;
    existingStudent.totalErrors += subTagIds.length;
    for (const tagId of subTagIds) {
      existingStudent.tags.set(tagId, (existingStudent.tags.get(tagId) ?? 0) + 1);
    }
    studentAcc.set(studentKey, existingStudent);

    const promptMeta = promptsById.get(sub.promptId);
    const existingPrompt = promptAcc.get(sub.promptId) ?? {
      promptId: sub.promptId,
      titleVi: promptMeta?.titleVi ?? sub.promptId,
      level: promptMeta?.level ?? '—',
      submissionCount: 0,
      totalErrors: 0,
    };
    existingPrompt.submissionCount += 1;
    existingPrompt.totalErrors += subTagIds.length;
    promptAcc.set(sub.promptId, existingPrompt);
  }

  const topErrors: ErrorFrequencyRow[] = Array.from(globalTagCounts.entries())
    .map(([tagId, count]) => ({
      tagId,
      labelVi: getErrorTagLabelVi(tagId),
      count,
      percent:
        totalErrorTags > 0 ? round1((count / totalErrorTags) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count || a.labelVi.localeCompare(b.labelVi, 'vi'));

  const byStudent: StudentErrorBreakdown[] = Array.from(studentAcc.values())
    .map((st) => {
      const tagCounts = Array.from(st.tags.entries())
        .map(([tagId, count]) => ({
          tagId,
          labelVi: getErrorTagLabelVi(tagId),
          count,
        }))
        .sort(
          (a, b) => b.count - a.count || a.labelVi.localeCompare(b.labelVi, 'vi'),
        );
      const repeatedTags = tagCounts.filter((t) => t.count >= 2);
      return {
        studentName: st.studentName,
        className: st.className,
        submissionCount: st.submissionCount,
        totalErrors: st.totalErrors,
        tagCounts,
        repeatedTags,
        needsAttention: repeatedTags.length > 0 || st.totalErrors >= 3,
      };
    })
    .sort(
      (a, b) =>
        b.totalErrors - a.totalErrors ||
        b.repeatedTags.length - a.repeatedTags.length ||
        a.studentName.localeCompare(b.studentName, 'vi'),
    );

  const studentsNeedingAttention = byStudent.filter((s) => s.needsAttention);

  const hardestPrompts: PromptDifficultyRow[] = Array.from(promptAcc.values())
    .filter((p) => p.totalErrors > 0)
    .map((p) => ({
      ...p,
      avgErrorsPerSubmission: round1(p.totalErrors / Math.max(1, p.submissionCount)),
    }))
    .sort(
      (a, b) =>
        b.avgErrorsPerSubmission - a.avgErrorsPerSubmission ||
        b.totalErrors - a.totalErrors ||
        a.titleVi.localeCompare(b.titleVi, 'vi'),
    );

  return {
    totalSubmissions: filtered.length,
    gradedSubmissions,
    totalErrorTags,
    topErrors,
    byStudent,
    studentsNeedingAttention,
    hardestPrompts,
  };
}

export const PRIVACY_EXPORT_WARNING_VI =
  'LƯU Ý QUYỀN RIÊNG TƯ: Báo cáo này có chứa tên học sinh và lỗi chi tiết của từng em — chỉ dùng cho gia sư, không chia sẻ công khai hoặc gửi cho học sinh khác.';

export function buildErrorReportJson(
  summary: WritingErrorSummary,
  filter: ErrorAnalyticsFilter,
  nowIso: string = new Date().toISOString(),
): string {
  return JSON.stringify(
    {
      format: 'tutorcraft-writing-error-report',
      version: 1,
      exportedAt: nowIso,
      containsStudentNames: true,
      privacyNote: PRIVACY_EXPORT_WARNING_VI,
      filter: {
        className: filter.className,
        promptId: filter.promptId,
        rangeDays: filter.rangeDays,
      },
      summary,
    },
    null,
    2,
  );
}

export function buildErrorReportMarkdown(
  summary: WritingErrorSummary,
  filter: ErrorAnalyticsFilter,
  nowIso: string = new Date().toISOString(),
): string {
  const lines: string[] = [
    '# Báo cáo tổng hợp lỗi Luyện viết (dành cho gia sư)',
    '',
    `> **${PRIVACY_EXPORT_WARNING_VI}**`,
    '',
    `- Thời điểm xuất: ${nowIso}`,
    `- Lớp: ${filter.className === 'all' ? 'Tất cả lớp' : filter.className}`,
    `- Đề viết: ${filter.promptId === 'all' ? 'Tất cả đề' : filter.promptId}`,
    `- Khoảng thời gian: ${filter.rangeDays === 'all' ? 'Tất cả' : `${filter.rangeDays} ngày gần nhất`}`,
    `- Tổng số bài: ${summary.totalSubmissions} (đã chấm: ${summary.gradedSubmissions})`,
    `- Tổng lượt nhãn lỗi: ${summary.totalErrorTags}`,
    '',
    '## 1. Lỗi hay gặp nhất',
  ];

  if (summary.topErrors.length === 0) {
    lines.push('- Chưa có nhãn lỗi nào trong phạm vi lọc.');
  } else {
    summary.topErrors.forEach((row, idx) => {
      lines.push(
        `${idx + 1}. **${row.labelVi}**: ${row.count} lần (${row.percent}%)`,
      );
    });
  }

  lines.push('', '## 2. Học sinh cần chú ý (lỗi lặp lại)');
  if (summary.studentsNeedingAttention.length === 0) {
    lines.push('- Chưa có học sinh nào có lỗi lặp lại.');
  } else {
    for (const st of summary.studentsNeedingAttention) {
      const repText = st.repeatedTags
        .map((t) => `${t.labelVi} (${t.count})`)
        .join(', ');
      lines.push(
        `- **${st.studentName}** (${st.className}): ${st.totalErrors} lỗi / ${st.submissionCount} bài${repText ? ` — lặp nhiều: ${repText}` : ''}`,
      );
    }
  }

  lines.push('', '## 3. Đề khó nhất (nhiều lỗi trung bình nhất)');
  if (summary.hardestPrompts.length === 0) {
    lines.push('- Chưa có dữ liệu lỗi theo đề.');
  } else {
    summary.hardestPrompts.forEach((p, idx) => {
      lines.push(
        `${idx + 1}. **${p.titleVi}** (${p.level}): ${p.avgErrorsPerSubmission} lỗi/bài (${p.totalErrors} lỗi / ${p.submissionCount} bài)`,
      );
    });
  }

  lines.push('', '## 4. Chi tiết lỗi từng học sinh (chỉ gia sư xem)');
  if (summary.byStudent.length === 0) {
    lines.push('- Chưa có dữ liệu học sinh.');
  } else {
    for (const st of summary.byStudent) {
      const breakdown =
        st.tagCounts.length > 0
          ? st.tagCounts.map((t) => `${t.labelVi}: ${t.count}`).join(', ')
          : 'Không có lỗi được gắn nhãn';
      lines.push(
        `- **${st.studentName}** (${st.className}) — ${st.submissionCount} bài, ${st.totalErrors} lỗi: ${breakdown}`,
      );
    }
  }

  return lines.join('\n');
}
