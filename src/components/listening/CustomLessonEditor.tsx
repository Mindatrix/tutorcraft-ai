'use client';

import { useState } from 'react';
import { AlertCircle, Plus, Save, Trash2, Upload, X } from 'lucide-react';
import {
  formatBytesVi,
  validateUploadedAudioFile,
} from './audio-db';
import { createCustomLessonId } from './custom-lessons';
import {
  LISTENING_LEVELS,
  type ListeningLesson,
  type ListeningLevel,
  type ListeningLine,
  type ListeningQuestion,
} from './types';

export interface CustomLessonEditorProps {
  initialLesson: ListeningLesson | null;
  defaultLevel: ListeningLevel;
  onSave: (lesson: ListeningLesson, attachedAudioFile: File | null) => void;
  onCancel: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

function makeEmptyQuestion(index: number): ListeningQuestion {
  return {
    id: `q-${Date.now().toString(36)}-${index}`,
    promptVi: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    explanationVi: '',
  };
}

export default function CustomLessonEditor({
  initialLesson,
  defaultLevel,
  onSave,
  onCancel,
}: CustomLessonEditorProps) {
  const [titleVi, setTitleVi] = useState(initialLesson?.titleVi ?? '');
  const [level, setLevel] = useState<ListeningLevel>(
    initialLesson?.level ?? defaultLevel,
  );
  const [topicVi, setTopicVi] = useState(
    initialLesson?.topicVi ?? 'Bài gia sư tự soạn',
  );
  const [descriptionVi, setDescriptionVi] = useState(
    initialLesson?.descriptionVi ?? '',
  );
  const [lines, setLines] = useState<ListeningLine[]>(
    initialLesson?.lines.length
      ? initialLesson.lines.map((l) => ({ ...l }))
      : [
          { speaker: 'Gia sư', en: '', vi: '' },
          { speaker: 'Gia sư', en: '', vi: '' },
        ],
  );
  const [questions, setQuestions] = useState<ListeningQuestion[]>(
    initialLesson?.questions.length
      ? initialLesson.questions.map((q) => ({ ...q, options: [...q.options] }))
      : [makeEmptyQuestion(1)],
  );
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleAddLine = () => {
    setLines((prev) => [...prev, { speaker: 'Gia sư', en: '', vi: '' }]);
  };

  const handleRemoveLine = (idx: number) => {
    setLines((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  };

  const handleAddQuestion = () => {
    setQuestions((prev) => [...prev, makeEmptyQuestion(prev.length + 1)]);
  };

  const handleRemoveQuestion = (idx: number) => {
    setQuestions((prev) =>
      prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx),
    );
  };

  const handlePickAudio = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file) return;
    const check = validateUploadedAudioFile(file);
    if (!check.valid) {
      setErrorMessage(check.error ?? 'File âm thanh không hợp lệ.');
      return;
    }
    setErrorMessage(null);
    setAttachedFile(file);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    const cleanTitle = titleVi.trim();
    if (!cleanTitle) {
      setErrorMessage('Vui lòng nhập tên bài nghe.');
      return;
    }

    const cleanLines = lines
      .map((l) => ({
        speaker: l.speaker.trim() || 'Gia sư',
        en: l.en.trim(),
        vi: l.vi.trim(),
      }))
      .filter((l) => l.en.length > 0);

    if (cleanLines.length === 0) {
      setErrorMessage('Vui lòng nhập ít nhất 1 câu tiếng Anh cho lời thoại.');
      return;
    }

    const lessonId = initialLesson?.id ?? createCustomLessonId();
    const cleanQuestions: ListeningQuestion[] = [];
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const promptVi = q.promptVi.trim();
      const nonEmptyOptions = q.options.map((o) => o.trim()).filter(Boolean);
      if (!promptVi) {
        setErrorMessage(`Câu hỏi ${i + 1} chưa có nội dung.`);
        return;
      }
      if (nonEmptyOptions.length < 2) {
        setErrorMessage(`Câu hỏi ${i + 1} cần ít nhất 2 phương án trả lời.`);
        return;
      }
      const chosenText = (q.options[q.correctIndex] ?? '').trim();
      const mappedIndex = nonEmptyOptions.indexOf(chosenText);
      cleanQuestions.push({
        id: q.id || `${lessonId}-q${i + 1}`,
        promptVi,
        options: nonEmptyOptions,
        correctIndex: mappedIndex >= 0 ? mappedIndex : 0,
        explanationVi:
          q.explanationVi.trim() || 'Đáp án do gia sư thiết lập.',
      });
    }

    const lesson: ListeningLesson = {
      id: lessonId,
      level,
      order: initialLesson?.order ?? 100,
      titleVi: cleanTitle,
      topicVi: topicVi.trim() || 'Bài gia sư tự soạn',
      descriptionVi:
        descriptionVi.trim() || 'Bài nghe do gia sư tự soạn trên máy này.',
      isCustom: true,
      lines: cleanLines,
      questions: cleanQuestions,
    };

    onSave(lesson, attachedFile);
  };

  return (
    <section
      aria-labelledby="custom-lesson-editor-heading"
      className="rounded-2xl border border-tc-line bg-tc-card p-4 sm:p-6"
    >
      <div className="flex items-center justify-between gap-3 border-b border-tc-line pb-3">
        <h1
          id="custom-lesson-editor-heading"
          className="text-lg font-bold text-tc-ink sm:text-xl"
        >
          {initialLesson ? 'Sửa bài nghe gia sư' : 'Tạo bài nghe mới'}
        </h1>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Đóng trình soạn bài nghe"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-tc-line bg-tc-paper text-tc-ink hover:bg-tc-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <p className="mt-3 rounded-lg border border-tc-sea-line bg-tc-sea-surface px-3 py-2 text-xs text-tc-sea-text">
        Bài tự soạn và âm thanh đính kèm chỉ lưu trên máy này. Bạn có thể chấm
        trắc nghiệm và nghe chép chính tả như bài có sẵn.
      </p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-5">
        {/* Thông tin chung */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="custom-lesson-title"
              className="block text-xs font-semibold text-tc-ink"
            >
              Tên bài nghe *
            </label>
            <input
              id="custom-lesson-title"
              type="text"
              value={titleVi}
              onChange={(e) => setTitleVi(e.target.value)}
              placeholder="Ví dụ: Hội thoại gọi món buổi sáng"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink focus:border-tc-focus focus:outline-2 focus:outline-tc-focus"
            />
          </div>

          <div>
            <label
              htmlFor="custom-lesson-level"
              className="block text-xs font-semibold text-tc-ink"
            >
              Cấp độ *
            </label>
            <select
              id="custom-lesson-level"
              value={level}
              onChange={(e) => setLevel(e.target.value as ListeningLevel)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink focus:border-tc-focus focus:outline-2 focus:outline-tc-focus"
            >
              {LISTENING_LEVELS.map((lv) => (
                <option key={lv} value={lv}>
                  {lv}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="custom-lesson-topic"
              className="block text-xs font-semibold text-tc-ink"
            >
              Chủ đề
            </label>
            <input
              id="custom-lesson-topic"
              type="text"
              value={topicVi}
              onChange={(e) => setTopicVi(e.target.value)}
              placeholder="Ví dụ: Giao tiếp hằng ngày"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink focus:border-tc-focus focus:outline-2 focus:outline-tc-focus"
            />
          </div>

          <div>
            <label
              htmlFor="custom-lesson-desc"
              className="block text-xs font-semibold text-tc-ink"
            >
              Mô tả ngắn
            </label>
            <input
              id="custom-lesson-desc"
              type="text"
              value={descriptionVi}
              onChange={(e) => setDescriptionVi(e.target.value)}
              placeholder="Mô tả nội dung bài nghe..."
              className="mt-1 min-h-[44px] w-full rounded-xl border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink focus:border-tc-focus focus:outline-2 focus:outline-tc-focus"
            />
          </div>
        </div>

        {/* File âm thanh tuỳ chọn */}
        <div className="rounded-xl border border-tc-line bg-tc-paper p-3.5">
          <p className="text-xs font-semibold text-tc-ink">
            Âm thanh đính kèm (tuỳ chọn · tối đa 10 MB)
          </p>
          <p className="mt-0.5 text-xs text-tc-ash">
            Nếu để trống, bài sẽ dùng giọng đọc máy (en-US). Bạn cũng có thể thu
            âm trực tiếp sau khi lưu bài.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border border-tc-line bg-tc-card px-4 text-xs font-semibold text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text">
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Chọn file MP3/M4A/WAV</span>
              <input
                type="file"
                accept=".mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/wav,audio/x-m4a"
                onChange={handlePickAudio}
                className="sr-only"
              />
            </label>
            {attachedFile && (
              <span className="text-xs font-medium text-tc-success">
                Đã chọn: {attachedFile.name} ({formatBytesVi(attachedFile.size)})
              </span>
            )}
          </div>
        </div>

        {/* Danh sách câu thoại */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-tc-ink">
              Danh sách câu thoại ({lines.length} câu) *
            </h2>
            <button
              type="button"
              onClick={handleAddLine}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line bg-tc-card px-3.5 text-xs font-semibold text-tc-sea-text hover:bg-tc-sea-surface focus-visible:outline-2 focus-visible:outline-tc-focus"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Thêm câu</span>
            </button>
          </div>

          {lines.map((line, idx) => (
            <div
              key={`edit-line-${idx}`}
              className="space-y-2 rounded-xl border border-tc-line bg-tc-paper p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-tc-sea-text">
                  Câu {idx + 1}
                </span>
                {lines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveLine(idx)}
                    aria-label={`Xoá câu ${idx + 1}`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full text-tc-sea-text hover:bg-tc-danger-surface"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <input
                type="text"
                value={line.speaker}
                onChange={(e) => {
                  const val = e.target.value;
                  setLines((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, speaker: val } : item,
                    ),
                  );
                }}
                aria-label={`Nhân vật câu ${idx + 1}`}
                placeholder="Nhân vật (vd: Gia sư, Lan)"
                className="min-h-[44px] w-full rounded-lg border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink focus:border-tc-focus focus:outline-2 focus:outline-tc-focus"
              />
              <input
                type="text"
                value={line.en}
                onChange={(e) => {
                  const val = e.target.value;
                  setLines((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, en: val } : item,
                    ),
                  );
                }}
                aria-label={`Câu tiếng Anh số ${idx + 1}`}
                placeholder="Câu tiếng Anh (dùng cho phát âm và chấm nghe chép) *"
                className="min-h-[44px] w-full rounded-lg border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink focus:border-tc-focus focus:outline-2 focus:outline-tc-focus"
              />
              <input
                type="text"
                value={line.vi}
                onChange={(e) => {
                  const val = e.target.value;
                  setLines((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, vi: val } : item,
                    ),
                  );
                }}
                aria-label={`Bản dịch tiếng Việt câu ${idx + 1}`}
                placeholder="Bản dịch tiếng Việt (hiện khi xem lại)"
                className="min-h-[44px] w-full rounded-lg border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink focus:border-tc-focus focus:outline-2 focus:outline-tc-focus"
              />
            </div>
          ))}
        </div>

        {/* Danh sách câu hỏi trắc nghiệm */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-tc-ink">
              Câu hỏi trắc nghiệm ({questions.length} câu) *
            </h2>
            <button
              type="button"
              onClick={handleAddQuestion}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line bg-tc-card px-3.5 text-xs font-semibold text-tc-sea-text hover:bg-tc-sea-surface focus-visible:outline-2 focus-visible:outline-tc-focus"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Thêm câu hỏi</span>
            </button>
          </div>

          {questions.map((q, qIdx) => (
            <div
              key={q.id}
              className="space-y-2.5 rounded-xl border border-tc-line bg-tc-paper p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-tc-ink">
                  Câu hỏi {qIdx + 1}
                </span>
                {questions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveQuestion(qIdx)}
                    aria-label={`Xoá câu hỏi ${qIdx + 1}`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full text-tc-sea-text hover:bg-tc-danger-surface"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <input
                type="text"
                value={q.promptVi}
                onChange={(e) => {
                  const val = e.target.value;
                  setQuestions((prev) =>
                    prev.map((item, i) =>
                      i === qIdx ? { ...item, promptVi: val } : item,
                    ),
                  );
                }}
                aria-label={`Nội dung câu hỏi ${qIdx + 1}`}
                placeholder="Nhập câu hỏi tiếng Việt *"
                className="min-h-[44px] w-full rounded-lg border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink focus:border-tc-focus focus:outline-2 focus:outline-tc-focus"
              />

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {OPTION_LETTERS.map((letter, oIdx) => (
                  <div key={`${q.id}-o-${oIdx}`} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name={`correct-${q.id}`}
                      checked={q.correctIndex === oIdx}
                      onChange={() =>
                        setQuestions((prev) =>
                          prev.map((item, i) =>
                            i === qIdx ? { ...item, correctIndex: oIdx } : item,
                          ),
                        )
                      }
                      aria-label={`Đặt đáp án ${letter} là đúng cho câu hỏi ${qIdx + 1}`}
                      className="h-5 w-5 shrink-0 accent-tc-success"
                    />
                    <input
                      type="text"
                      value={q.options[oIdx] ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setQuestions((prev) =>
                          prev.map((item, i) => {
                            if (i !== qIdx) return item;
                            const nextOpts = [...item.options];
                            while (nextOpts.length <= oIdx) nextOpts.push('');
                            nextOpts[oIdx] = val;
                            return { ...item, options: nextOpts };
                          }),
                        );
                      }}
                      aria-label={`Phương án ${letter} cho câu hỏi ${qIdx + 1}`}
                      placeholder={`Đáp án ${letter}${oIdx < 2 ? ' *' : ''}`}
                      className="min-h-[44px] w-full rounded-lg border border-tc-line-strong bg-tc-card px-2.5 text-base text-tc-ink focus:border-tc-focus focus:outline-2 focus:outline-tc-focus"
                    />
                  </div>
                ))}
              </div>

              <input
                type="text"
                value={q.explanationVi}
                onChange={(e) => {
                  const val = e.target.value;
                  setQuestions((prev) =>
                    prev.map((item, i) =>
                      i === qIdx ? { ...item, explanationVi: val } : item,
                    ),
                  );
                }}
                aria-label={`Giải thích cho câu hỏi ${qIdx + 1}`}
                placeholder="Giải thích ngắn (tuỳ chọn)"
                className="min-h-[44px] w-full rounded-lg border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink focus:border-tc-focus focus:outline-2 focus:outline-tc-focus"
              />
            </div>
          ))}
        </div>

        {errorMessage && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-tc-danger bg-tc-danger-surface px-4 py-3 text-sm font-medium text-tc-sea-text"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-tc-line pt-4">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-[44px] items-center rounded-full border border-tc-line bg-tc-card px-5 text-sm font-semibold text-tc-ink hover:bg-tc-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
          >
            Huỷ
          </button>
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-straw px-6 text-sm font-semibold text-tc-on-straw hover:bg-tc-straw focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>Lưu bài nghe</span>
          </button>
        </div>
      </form>
    </section>
  );
}
