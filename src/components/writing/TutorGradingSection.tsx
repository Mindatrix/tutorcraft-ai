'use client';

import { useMemo, useState } from 'react';
import {
  Award,
  GraduationCap,
  Plus,
  Tag,
  Trash2,
} from 'lucide-react';
import { isSubmissionGraded } from './error-analytics';
import {
  getErrorTagLabelVi,
  WRITING_ERROR_TAGS,
  type WritingErrorTagId,
} from './error-tags';
import { splitIntoSentences } from './grader';
import { SELF_CHECK_CRITERIA } from './prompts';
import type {
  ChecklistCriterionId,
  WritingErrorAnnotation,
  WritingSubmission,
} from './types';

interface TutorGradingSectionProps {
  mode: 'student' | 'tutor';
  submission: WritingSubmission;
  onUpdateSubmission: (
    updater: (prev: WritingSubmission) => WritingSubmission,
    statusLabel?: string,
  ) => void;
}

export default function TutorGradingSection({
  mode,
  submission,
  onUpdateSubmission,
}: TutorGradingSectionProps) {
  const [excerptInput, setExcerptInput] = useState('');
  const [selectedTags, setSelectedTags] = useState<WritingErrorTagId[]>([]);
  const [noteInput, setNoteInput] = useState('');
  const [tagFormError, setTagFormError] = useState<string | null>(null);

  const sentences = useMemo(
    () => splitIntoSentences(submission.content),
    [submission.content],
  );

  const review = submission.tutorReview;
  const annotations = review.errorAnnotations ?? [];
  const criteriaScores = review.criteriaScores ?? {};
  const graded = isSubmissionGraded(submission);

  const toggleTag = (tagId: WritingErrorTagId) => {
    setTagFormError(null);
    setSelectedTags((prev) =>
      prev.includes(tagId) ? prev.filter((t) => t !== tagId) : [...prev, tagId],
    );
  };

  const handleUpdateCriterionScore = (
    criterionId: ChecklistCriterionId,
    rawVal: string,
  ) => {
    const trimmed = rawVal.trim();
    const nextVal =
      trimmed === ''
        ? null
        : Number.isFinite(Number(trimmed))
          ? Math.max(0, Math.min(10, Number(trimmed)))
          : null;

    const nowIso = new Date().toISOString();
    onUpdateSubmission((prev) => {
      const nextCriteria = {
        ...(prev.tutorReview.criteriaScores ?? {}),
        [criterionId]: nextVal,
      };
      const numericValues = Object.values(nextCriteria).filter(
        (v): v is number => typeof v === 'number' && Number.isFinite(v),
      );
      const computedAvg =
        numericValues.length > 0
          ? Math.round(
              (numericValues.reduce((a, b) => a + b, 0) / numericValues.length) *
                10,
            ) / 10
          : prev.tutorReview.score;

      return {
        ...prev,
        tutorReview: {
          ...prev.tutorReview,
          criteriaScores: nextCriteria,
          score: computedAvg,
          reviewedAt: nowIso,
        },
      };
    }, 'Đã lưu điểm tiêu chí');
  };

  const handleAddAnnotation = () => {
    if (selectedTags.length === 0) {
      setTagFormError('Vui lòng chọn ít nhất 1 nhãn lỗi.');
      return;
    }
    const cleanExcerpt = excerptInput.trim();
    if (!cleanExcerpt) {
      setTagFormError('Vui lòng chọn hoặc nhập câu/đoạn cần gắn nhãn lỗi.');
      return;
    }

    const nowIso = new Date().toISOString();
    const nextAnnotation: WritingErrorAnnotation = {
      id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      excerpt: cleanExcerpt,
      tags: [...selectedTags],
      note: noteInput.trim(),
      createdAt: nowIso,
    };

    onUpdateSubmission(
      (prev) => ({
        ...prev,
        tutorReview: {
          ...prev.tutorReview,
          errorAnnotations: [
            ...(prev.tutorReview.errorAnnotations ?? []),
            nextAnnotation,
          ],
          reviewedAt: nowIso,
        },
      }),
      'Đã gắn nhãn lỗi',
    );

    setExcerptInput('');
    setSelectedTags([]);
    setNoteInput('');
    setTagFormError(null);
  };

  const handleRemoveAnnotation = (annotationId: string) => {
    const nowIso = new Date().toISOString();
    onUpdateSubmission(
      (prev) => ({
        ...prev,
        tutorReview: {
          ...prev.tutorReview,
          errorAnnotations: (prev.tutorReview.errorAnnotations ?? []).filter(
            (a) => a.id !== annotationId,
          ),
          reviewedAt: nowIso,
        },
      }),
      'Đã xóa nhãn lỗi',
    );
  };

  // ==================== GÓC NHÌN HỌC SINH ====================
  // Chỉ hiện kết quả bài của chính em: điểm 4 tiêu chí, nhận xét gia sư, lỗi đã đánh dấu, số lần sửa.
  // Tuyệt đối không hiện bảng xếp hạng hay tên/số liệu của học sinh khác.
  if (mode === 'student') {
    return (
      <section
        aria-label="Kết quả bài viết của em"
        className="border border-ink/15 bg-white p-4 text-[#1D1D1F] sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/15 pb-3">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-ink" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold text-ink sm:text-base">
                Kết quả bài viết của em
              </h3>
              <p className="text-xs text-[#515154]">
                Số lần chỉnh sửa: <strong className="text-[#1D1D1F]">{submission.revisionCount ?? 0}</strong>{' '}
                lần
              </p>
            </div>
          </div>

          {review.score !== null && (
            <span className="rounded-full bg-ink px-3.5 py-1.5 text-xs font-bold text-white">
              Điểm tổng: {review.score}/{review.maxScore}
            </span>
          )}
        </div>

        {!graded ? (
          <div className="mt-3 border border-dashed border-ink/25 bg-paper p-4 text-sm text-[#1D1D1F]">
            Bài viết này chưa có điểm hoặc nhận xét từ gia sư. Sau khi em hoàn
            thành và gửi bài (hoặc xuất JSON gửi gia sư), điểm theo 4 tiêu chí
            và các lỗi gia sư đánh dấu sẽ hiện ngay tại đây.
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {/* Điểm theo 4 tiêu chí */}
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-ink">
                Điểm theo 4 tiêu chí
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {SELF_CHECK_CRITERIA.map((c) => {
                  const val = criteriaScores[c.id];
                  return (
                    <div
                      key={c.id}
                      className="border border-ink/15 bg-paper px-3 py-2 text-xs"
                    >
                      <span className="block font-medium text-[#515154]">
                        {c.labelVi}
                      </span>
                      <span className="mt-0.5 block text-base font-bold tabular-nums text-ink">
                        {typeof val === 'number'
                          ? `${val}/${review.maxScore}`
                          : '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Nhận xét của gia sư */}
            <div className="border border-[#1B7A43]/35 bg-[#EAF6EE] p-3.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-ink">
                <span>Nhận xét của gia sư</span>
                {review.tutorName && <span>Gia sư: {review.tutorName}</span>}
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#1D1D1F]">
                {review.comment.trim() ||
                  'Gia sư chưa ghi thêm nhận xét bằng chữ.'}
              </p>
            </div>

            {/* Các lỗi gia sư đã đánh dấu */}
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-ink">
                Các lỗi gia sư đã đánh dấu ({annotations.length})
              </p>
              {annotations.length === 0 ? (
                <p className="mt-1.5 text-sm text-[#515154]">
                  Không có lỗi nào được đánh dấu thêm trên bài này.
                </p>
              ) : (
                <ul className="mt-2 space-y-2.5">
                  {annotations.map((ann) => (
                    <li
                      key={ann.id}
                      className="border border-ink/15 bg-paper p-3 text-sm"
                    >
                      <p className="font-medium text-ink">
                        &ldquo;{ann.excerpt}&rdquo;
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {ann.tags.map((tagId) => (
                          <span
                            key={tagId}
                            className="border border-ink/25 bg-sun/60 px-2 py-0.5 text-xs font-bold text-ink"
                          >
                            {getErrorTagLabelVi(tagId)}
                          </span>
                        ))}
                      </div>
                      {ann.note && (
                        <p className="mt-1.5 text-xs leading-relaxed text-[#3A3A3C]">
                          Ghi chú: {ann.note}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>
    );
  }

  // ==================== GÓC NHÌN GIA SƯ CHẤM & GẮN NHÃN LỖI ====================
  return (
    <section
      aria-label="Chấm bài và gắn nhãn lỗi cho gia sư"
      className="space-y-5 border border-ink/15 bg-white p-4 text-[#1D1D1F] sm:p-5"
    >
      <div className="flex items-center gap-2 border-b border-ink/15 pb-3">
        <GraduationCap className="h-5 w-5 text-ink" aria-hidden="true" />
        <div>
          <h3 className="text-sm font-bold text-ink sm:text-base">
            Gia sư chấm điểm &amp; gắn nhãn lỗi (thủ công, không AI)
          </h3>
          <p className="text-xs text-[#515154]">
            Lưu cục bộ trên máy và đi kèm khi xuất/nhập tệp JSON.
          </p>
        </div>
      </div>

      {/* Thông tin học sinh, lớp & gia sư */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label
            htmlFor="tutor-student-name"
            className="mb-1 block text-xs font-bold text-ink"
          >
            Tên học sinh
          </label>
          <input
            id="tutor-student-name"
            type="text"
            value={submission.studentName ?? ''}
            onChange={(e) =>
              onUpdateSubmission(
                (prev) => ({ ...prev, studentName: e.target.value }),
                'Đã lưu tên học sinh',
              )
            }
            placeholder="Ví dụ: Minh An"
            className="min-h-[44px] w-full border border-ink/25 bg-white px-3 text-base text-[#1D1D1F] placeholder:text-[#59595E] sm:text-sm"
          />
        </div>
        <div>
          <label
            htmlFor="tutor-class-name"
            className="mb-1 block text-xs font-bold text-ink"
          >
            Lớp
          </label>
          <input
            id="tutor-class-name"
            type="text"
            value={submission.className ?? ''}
            onChange={(e) =>
              onUpdateSubmission(
                (prev) => ({ ...prev, className: e.target.value }),
                'Đã lưu tên lớp',
              )
            }
            placeholder="Ví dụ: Lớp 6A"
            className="min-h-[44px] w-full border border-ink/25 bg-white px-3 text-base text-[#1D1D1F] placeholder:text-[#59595E] sm:text-sm"
          />
        </div>
        <div>
          <label
            htmlFor="tutor-name-input"
            className="mb-1 block text-xs font-bold text-ink"
          >
            Tên gia sư
          </label>
          <input
            id="tutor-name-input"
            type="text"
            value={review.tutorName}
            onChange={(e) =>
              onUpdateSubmission(
                (prev) => ({
                  ...prev,
                  tutorReview: {
                    ...prev.tutorReview,
                    tutorName: e.target.value,
                    reviewedAt: new Date().toISOString(),
                  },
                }),
                'Đã lưu tên gia sư',
              )
            }
            placeholder="Ví dụ: Cô Minh Anh"
            className="min-h-[44px] w-full border border-ink/25 bg-white px-3 text-base text-[#1D1D1F] placeholder:text-[#59595E] sm:text-sm"
          />
        </div>
      </div>

      {/* Điểm theo 4 tiêu chí + Điểm tổng */}
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-ink">
            Điểm theo 4 tiêu chí (thang 0 – 10)
          </p>
          <span className="text-xs font-bold text-ink">
            Điểm tổng:{' '}
            {review.score !== null ? `${review.score}/${review.maxScore}` : '—'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {SELF_CHECK_CRITERIA.map((c) => (
            <div key={c.id}>
              <label
                htmlFor={`tutor-score-${c.id}`}
                className="mb-1 block truncate text-xs font-semibold text-[#3A3A3C]"
              >
                {c.labelVi}
              </label>
              <input
                id={`tutor-score-${c.id}`}
                type="number"
                min={0}
                max={10}
                step={0.5}
                value={criteriaScores[c.id] ?? ''}
                onChange={(e) =>
                  handleUpdateCriterionScore(c.id, e.target.value)
                }
                placeholder="0–10"
                className="min-h-[44px] w-full border border-ink/25 bg-white px-2.5 text-base text-[#1D1D1F] placeholder:text-[#59595E] sm:text-sm"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Nhận xét chung */}
      <div>
        <label
          htmlFor="tutor-comment-input"
          className="mb-1 block text-xs font-bold text-ink"
        >
          Nhận xét chi tiết của gia sư
        </label>
        <textarea
          id="tutor-comment-input"
          rows={3}
          value={review.comment}
          onChange={(e) =>
            onUpdateSubmission(
              (prev) => ({
                ...prev,
                tutorReview: {
                  ...prev.tutorReview,
                  comment: e.target.value,
                  reviewedAt: new Date().toISOString(),
                },
              }),
              'Đã lưu nhận xét gia sư',
            )
          }
          placeholder="Ghi nhận điểm mạnh, lỗi cần sửa và hướng dẫn luyện tập..."
          className="w-full border border-ink/25 bg-white p-3 text-base text-[#1D1D1F] placeholder:text-[#59595E] sm:text-sm"
        />
      </div>

      {/* Khung gắn nhãn lỗi cho câu/đoạn */}
      <div className="space-y-3 border-t border-ink/15 pt-4">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink">
          <Tag className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Gắn nhãn lỗi cho câu/đoạn</span>
        </div>

        {/* Bấm nhanh câu từ bài viết để đưa vào ô trích đoạn */}
        {sentences.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs text-[#515154]">
              Chạm vào một câu trong bài để chọn nhanh:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {sentences.slice(0, 8).map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setExcerptInput(s);
                    setTagFormError(null);
                  }}
                  className="min-h-[44px] max-w-full border border-ink/20 bg-paper px-2.5 py-1.5 text-left text-xs text-ink hover:bg-sun/35"
                >
                  <span className="line-clamp-1">
                    Câu {idx + 1}: {s}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="error-excerpt-input"
            className="mb-1 block text-xs font-semibold text-ink"
          >
            Câu hoặc đoạn có lỗi
          </label>
          <input
            id="error-excerpt-input"
            type="text"
            value={excerptInput}
            onChange={(e) => {
              setExcerptInput(e.target.value);
              setTagFormError(null);
            }}
            placeholder="Dán hoặc chọn câu/đoạn cần đánh dấu..."
            className="min-h-[44px] w-full border border-ink/25 bg-white px-3 text-base text-[#1D1D1F] placeholder:text-[#59595E] sm:text-sm"
          />
        </div>

        <div>
          <p className="mb-1.5 text-xs font-semibold text-ink">
            Chọn nhãn lỗi (có thể chọn nhiều):
          </p>
          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label="Bộ nhãn lỗi"
          >
            {WRITING_ERROR_TAGS.map((tag) => {
              const active = selectedTags.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleTag(tag.id)}
                  className={`inline-flex min-h-[44px] items-center rounded-full border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-ink bg-ink text-white'
                      : 'border-ink/25 bg-white text-ink hover:bg-paper'
                  }`}
                >
                  {tag.labelVi}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor="error-note-input"
            className="mb-1 block text-xs font-semibold text-ink"
          >
            Ghi chú ngắn (tuỳ chọn)
          </label>
          <input
            id="error-note-input"
            type="text"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder="Ví dụ: Dùng quá khứ đơn vì có Yesterday..."
            className="min-h-[44px] w-full border border-ink/25 bg-white px-3 text-base text-[#1D1D1F] placeholder:text-[#59595E] sm:text-sm"
          />
        </div>

        {tagFormError && (
          <p role="alert" className="text-xs font-semibold text-[#B42318]">
            {tagFormError}
          </p>
        )}

        <button
          type="button"
          onClick={handleAddAnnotation}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-ink px-4 text-xs font-semibold text-white hover:opacity-90"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Thêm nhãn lỗi</span>
        </button>

        {/* Danh sách lỗi đã gắn trên bài */}
        {annotations.length > 0 && (
          <ul className="mt-3 space-y-2">
            {annotations.map((ann) => (
              <li
                key={ann.id}
                className="flex items-start justify-between gap-2 border border-ink/15 bg-paper p-3 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-semibold text-ink">
                    &ldquo;{ann.excerpt}&rdquo;
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {ann.tags.map((tagId) => (
                      <span
                        key={tagId}
                        className="border border-ink/20 bg-sun/60 px-2 py-0.5 font-bold text-ink"
                      >
                        {getErrorTagLabelVi(tagId)}
                      </span>
                    ))}
                  </div>
                  {ann.note && (
                    <p className="text-[#3A3A3C]">Ghi chú: {ann.note}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveAnnotation(ann.id)}
                  aria-label="Xóa nhãn lỗi này"
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[#515154] hover:bg-ink/10 hover:text-ink"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
