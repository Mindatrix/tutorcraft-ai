'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Download,
  FileText,
  Lock,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  buildErrorReportJson,
  buildErrorReportMarkdown,
  computeWritingErrorSummary,
  PRIVACY_EXPORT_WARNING_VI,
  type ErrorTimeRangeDays,
} from './error-analytics';
import { WRITING_PROMPTS } from './prompts';
import type { WritingSubmission } from './types';

interface TutorErrorSummaryPanelProps {
  submissions: readonly WritingSubmission[];
  onLoadSampleClassData: () => void;
  onExportNotice: (message: string) => void;
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function TutorErrorSummaryPanel({
  submissions,
  onLoadSampleClassData,
  onExportNotice,
}: TutorErrorSummaryPanelProps) {
  const [classFilter, setClassFilter] = useState<string>('all');
  const [promptFilter, setPromptFilter] = useState<string>('all');
  const [rangeDays, setRangeDays] = useState<ErrorTimeRangeDays>('all');

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of submissions) {
      set.add((s.className ?? '').trim() || 'Chưa xếp lớp');
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [submissions]);

  const promptOptions = useMemo(() => {
    const usedIds = new Set(submissions.map((s) => s.promptId));
    return WRITING_PROMPTS.filter((p) => usedIds.has(p.id));
  }, [submissions]);

  const activeFilter = useMemo(
    () => ({
      className: classFilter,
      promptId: promptFilter,
      rangeDays,
    }),
    [classFilter, promptFilter, rangeDays],
  );

  const summary = useMemo(
    () => computeWritingErrorSummary(submissions, WRITING_PROMPTS, activeFilter),
    [submissions, activeFilter],
  );

  const handleExportJson = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `tutorcraft-bao-cao-loi-${stamp}.json`;
    const content = buildErrorReportJson(summary, activeFilter);
    downloadTextFile(filename, content, 'application/json;charset=utf-8');
    onExportNotice(
      `Đã xuất báo cáo JSON (${filename}). Lưu ý: tệp có chứa tên học sinh — chỉ dùng nội bộ cho gia sư.`,
    );
  };

  const handleExportMarkdown = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `tutorcraft-bao-cao-loi-${stamp}.md`;
    const content = buildErrorReportMarkdown(summary, activeFilter);
    downloadTextFile(filename, content, 'text/markdown;charset=utf-8');
    onExportNotice(
      `Đã xuất báo cáo Markdown (${filename}). Lưu ý: tệp có chứa tên học sinh — chỉ dùng nội bộ cho gia sư.`,
    );
  };

  return (
    <section
      aria-label="Tổng hợp lỗi cho gia sư"
      className="space-y-5 border border-tc-line bg-tc-card p-4 text-tc-ink sm:p-6"
    >
      {/* Tiêu đề + Cảnh báo quyền riêng tư + Nút xuất báo cáo */}
      <div className="flex flex-col gap-3 border-b border-tc-line pb-4 md:flex-row md:items-start md:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-tc-ink">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Chỉ dành cho gia sư · Đếm thủ công, không AI</span>
          </p>
          <h2 className="mt-1 text-lg font-bold text-tc-ink sm:text-xl">
            Tổng hợp lỗi theo lớp &amp; theo đề
          </h2>
          <p className="mt-1 text-sm text-tc-ash">
            Đếm và xếp hạng các nhãn lỗi do gia sư gắn tay trên bài viết. Học
            sinh không nhìn thấy màn hình này.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={summary.totalSubmissions === 0}
            onClick={handleExportJson}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-3.5 text-xs font-semibold text-tc-ink hover:bg-tc-paper disabled:cursor-not-allowed disabled:border-tc-line disabled:bg-tc-paper disabled:text-tc-ash"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Xuất JSON</span>
          </button>
          <button
            type="button"
            disabled={summary.totalSubmissions === 0}
            onClick={handleExportMarkdown}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-straw px-3.5 text-xs font-semibold text-tc-on-straw hover:opacity-90 disabled:cursor-not-allowed disabled:bg-tc-paper disabled:text-tc-ash"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Xuất Markdown</span>
          </button>
        </div>
      </div>

      {/* Ghi chú quyền riêng tư cho báo cáo xuất */}
      <div className="flex items-start gap-2 border border-sun-deep/50 bg-tc-paper px-3.5 py-2.5 text-xs text-tc-ink">
        <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{PRIVACY_EXPORT_WARNING_VI}</span>
      </div>

      {/* Bộ lọc: Lớp / Đề / Khoảng thời gian */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label
            htmlFor="analytics-class-filter"
            className="mb-1 block text-xs font-bold text-tc-ink"
          >
            Lọc theo lớp
          </label>
          <select
            id="analytics-class-filter"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="min-h-[44px] w-full border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink"
          >
            <option value="all">Tất cả lớp</option>
            {classOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="analytics-prompt-filter"
            className="mb-1 block text-xs font-bold text-tc-ink"
          >
            Lọc theo đề viết
          </label>
          <select
            id="analytics-prompt-filter"
            value={promptFilter}
            onChange={(e) => setPromptFilter(e.target.value)}
            className="min-h-[44px] w-full border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink"
          >
            <option value="all">Tất cả đề</option>
            {promptOptions.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.level}] {p.titleVi}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="analytics-range-filter"
            className="mb-1 block text-xs font-bold text-tc-ink"
          >
            Khoảng thời gian
          </label>
          <select
            id="analytics-range-filter"
            value={String(rangeDays)}
            onChange={(e) => {
              const val = e.target.value;
              setRangeDays(
                val === 'all' ? 'all' : (Number(val) as 7 | 30 | 90),
              );
            }}
            className="min-h-[44px] w-full border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink"
          >
            <option value="all">Tất cả thời gian</option>
            <option value="7">7 ngày gần nhất</option>
            <option value="30">30 ngày gần nhất</option>
            <option value="90">90 ngày gần nhất</option>
          </select>
        </div>
      </div>

      {/* Trạng thái trống có hướng dẫn */}
      {summary.totalSubmissions === 0 ? (
        <div className="border border-dashed border-tc-line-strong bg-tc-paper p-6 text-center">
          <BarChart3
            className="mx-auto h-8 w-8 text-tc-ink"
            aria-hidden="true"
          />
          <h3 className="mt-2 text-base font-bold text-tc-ink">
            Chưa có dữ liệu lỗi trong phạm vi lọc
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-tc-ash">
            Hãy chuyển sang tab <strong>Gia sư chấm</strong> để gắn nhãn lỗi cho
            bài viết của học sinh, nhập tệp JSON từ lớp học, hoặc nạp thử dữ
            liệu mẫu bên dưới để xem trước báo cáo.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={onLoadSampleClassData}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-straw px-4 text-xs font-semibold text-tc-on-straw hover:opacity-90"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Nạp dữ liệu mẫu lớp học</span>
            </button>
            {(classFilter !== 'all' ||
              promptFilter !== 'all' ||
              rangeDays !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setClassFilter('all');
                  setPromptFilter('all');
                  setRangeDays('all');
                }}
                className="inline-flex min-h-[44px] items-center rounded-full border border-tc-line-strong bg-tc-card px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* 3 chỉ số tóm tắt */}
          <dl className="grid grid-cols-3 gap-2.5 border-y border-tc-line py-4 text-center sm:gap-4">
            <div>
              <dt className="text-xs text-tc-ash">Bài trong lọc</dt>
              <dd className="mt-0.5 text-xl font-bold tabular-nums text-tc-ink sm:text-2xl">
                {summary.totalSubmissions}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-tc-ash">Bài đã chấm</dt>
              <dd className="mt-0.5 text-xl font-bold tabular-nums text-tc-ink sm:text-2xl">
                {summary.gradedSubmissions}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-tc-ash">Tổng lượt nhãn lỗi</dt>
              <dd className="mt-0.5 text-xl font-bold tabular-nums text-tc-ink sm:text-2xl">
                {summary.totalErrorTags}
              </dd>
            </div>
          </dl>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* 1. Lỗi hay gặp nhất */}
            <div className="border border-tc-line bg-tc-card p-4">
              <h3 className="text-sm font-bold text-tc-ink">
                1. Lỗi hay gặp nhất (xếp giảm dần)
              </h3>
              {summary.topErrors.length === 0 ? (
                <p className="mt-2 text-sm text-tc-ash">
                  Các bài trong phạm vi lọc chưa được gắn nhãn lỗi nào.
                </p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {summary.topErrors.map((row) => (
                    <li key={row.tagId} className="space-y-1 text-sm">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold text-tc-ink">
                          {row.labelVi}
                        </span>
                        <span className="shrink-0 tabular-nums text-xs font-bold text-tc-ash">
                          {row.count} lần ({row.percent}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden bg-tc-paper">
                        <div
                          className="h-full bg-tc-straw"
                          style={{ width: `${Math.max(4, row.percent)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* 2. Học sinh cần chú ý + Đề khó nhất */}
            <div className="space-y-4">
              <div className="border border-sun-deep/50 bg-tc-paper p-4">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-tc-ink">
                  <AlertTriangle
                    className="h-4 w-4 text-tc-sea-text"
                    aria-hidden="true"
                  />
                  <span>2. Học sinh cần chú ý (lỗi lặp lại)</span>
                </h3>
                {summary.studentsNeedingAttention.length === 0 ? (
                  <p className="mt-2 text-sm text-tc-ash">
                    Chưa có học sinh nào lặp lỗi nhiều trong phạm vi lọc.
                  </p>
                ) : (
                  <ul className="mt-2.5 divide-y divide-tc-line text-sm">
                    {summary.studentsNeedingAttention.map((st) => (
                      <li
                        key={`${st.className}-${st.studentName}`}
                        className="py-2"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-1">
                          <span className="font-bold text-tc-ink">
                            {st.studentName}{' '}
                            <span className="text-xs font-normal text-tc-ash">
                              ({st.className})
                            </span>
                          </span>
                          <span className="text-xs font-bold text-tc-ink">
                            {st.totalErrors} lỗi / {st.submissionCount} bài
                          </span>
                        </div>
                        {st.repeatedTags.length > 0 && (
                          <p className="mt-0.5 text-xs text-tc-ash">
                            Lặp lại:{' '}
                            {st.repeatedTags
                              .map((t) => `${t.labelVi} (${t.count})`)
                              .join(', ')}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="border border-tc-line bg-tc-card p-4">
                <h3 className="text-sm font-bold text-tc-ink">
                  3. Đề khó nhất (nhiều lỗi trung bình nhất)
                </h3>
                {summary.hardestPrompts.length === 0 ? (
                  <p className="mt-2 text-sm text-tc-ash">
                    Chưa có dữ liệu lỗi theo đề.
                  </p>
                ) : (
                  <ul className="mt-2.5 divide-y divide-tc-line text-sm">
                    {summary.hardestPrompts.slice(0, 5).map((p) => (
                      <li
                        key={p.promptId}
                        className="flex items-baseline justify-between gap-2 py-2"
                      >
                        <span className="min-w-0 font-medium text-tc-ink">
                          <span className="mr-1.5 text-xs font-bold text-tc-ash">
                            [{p.level}]
                          </span>
                          {p.titleVi}
                        </span>
                        <span className="shrink-0 text-xs font-bold tabular-nums text-tc-ash">
                          {p.avgErrorsPerSubmission} lỗi/bài
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>

          {/* 4. Chi tiết lỗi từng em (chỉ gia sư thấy) */}
          <div className="border border-tc-line bg-tc-card p-4">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-tc-ink">
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>4. Lỗi của từng học sinh (chỉ gia sư thấy)</span>
            </h3>
            <ul className="mt-3 divide-y divide-tc-line text-sm">
              {summary.byStudent.map((st) => (
                <li
                  key={`${st.className}-${st.studentName}`}
                  className="py-2.5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-bold text-tc-ink">
                      {st.studentName}{' '}
                      <span className="text-xs font-normal text-tc-ash">
                        · {st.className} · {st.submissionCount} bài
                      </span>
                    </span>
                    <span className="text-xs font-semibold text-tc-ash">
                      Tổng {st.totalErrors} nhãn lỗi
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {st.tagCounts.length === 0 ? (
                      <span className="text-xs text-tc-ash">
                        Chưa gắn nhãn lỗi
                      </span>
                    ) : (
                      st.tagCounts.map((t) => (
                        <span
                          key={t.tagId}
                          className="border border-tc-line-strong bg-tc-paper px-2 py-0.5 text-xs font-semibold text-tc-ink"
                        >
                          {t.labelVi}: {t.count}
                        </span>
                      ))
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
