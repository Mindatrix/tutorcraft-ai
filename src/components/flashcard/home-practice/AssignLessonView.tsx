'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  BookOpen,
  CalendarClock,
  Check,
  Info,
  RotateCcw,
  Send,
} from 'lucide-react';
import { createMockFlashcardRepository } from '../repository';
import TopicSelector from '../TopicSelector';
import { loadCustomTopics, resolveTopicById, type Topic } from '../topics';
import {
  FIXTURE_CLASSES,
  FIXTURE_LESSONS,
  FIXTURE_SOURCE_DECKS,
  type FixtureSourceDeck,
} from './fixtures';
import {
  buildLessonSnapshot,
  getLessonGameLabel,
  LESSON_GAME_OPTIONS,
  MAX_LESSON_TITLE_LENGTH,
  MAX_LESSON_WORDS,
  validateLessonDraft,
  type LessonGameId,
} from './lesson-draft';
import type { LessonSnapshot } from './types';

function formatDateVi(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Chưa rõ';
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

export default function AssignLessonView() {
  const seqRef = useRef(1);
  const [sourceDecks, setSourceDecks] = useState<readonly FixtureSourceDeck[]>(
    FIXTURE_SOURCE_DECKS,
  );
  const [deckSourceLabel, setDeckSourceLabel] = useState<
    'fixtures' | 'localStorage'
  >('fixtures');
  const [customTopics, setCustomTopics] = useState<Topic[]>([]);

  const [selectedDeckId, setSelectedDeckId] = useState<string>(
    FIXTURE_SOURCE_DECKS[0]?.id ?? '',
  );
  const [classId, setClassId] = useState<string>(FIXTURE_CLASSES[0]?.id ?? '');
  const [topicId, setTopicId] = useState<string>(
    FIXTURE_SOURCE_DECKS[0]?.topicId ?? '',
  );
  const [gameId, setGameId] = useState<LessonGameId>('practice');
  const [title, setTitle] = useState<string>(
    (FIXTURE_SOURCE_DECKS[0]?.title ?? '').slice(0, MAX_LESSON_TITLE_LENGTH),
  );

  // Bài đã giao chỉ giữ trong bộ nhớ phiên (chưa nối máy chủ)
  const [assignedLessons, setAssignedLessons] = useState<LessonSnapshot[]>(() => [
    ...FIXTURE_LESSONS,
  ]);
  const [archivedIds, setArchivedIds] = useState<Set<string>>(() => new Set());
  const [showArchived, setShowArchived] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Nạp bộ thẻ từ kho localStorage hiện có (nếu có) + chủ đề riêng sau khi hydrate
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const loadedTopics = loadCustomTopics();
      setCustomTopics(loadedTopics);

      try {
        const repo = createMockFlashcardRepository();
        const summaries = repo.listDeckSummaries({
          search: '',
          folderFilter: 'all',
          sortBy: 'updated_desc',
        });
        if (summaries.length > 0) {
          const fromLocal: FixtureSourceDeck[] = summaries.map((s) => {
            const items = repo.getDeckWords(s.deck.id);
            return {
              id: s.deck.id,
              title: s.deck.title,
              topicId: s.deck.topicId,
              words: items.map(({ word }) => ({
                id: word.id,
                en: word.english,
                vi: word.vietnamese,
                ...(word.ipa ? { ipa: word.ipa } : {}),
                ...(word.exampleEn ? { exampleEn: word.exampleEn } : {}),
              })),
            };
          });
          setSourceDecks(fromLocal);
          setDeckSourceLabel('localStorage');
          const first = fromLocal[0];
          setSelectedDeckId(first.id);
          setTitle(first.title.slice(0, MAX_LESSON_TITLE_LENGTH));
          setTopicId(
            resolveTopicById(first.topicId, loadedTopics).isUnclassified
              ? ''
              : (first.topicId ?? ''),
          );
        }
      } catch {
        // Giữ nguyên bộ thẻ mẫu dự phòng nếu không đọc được localStorage
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedDeck = useMemo(
    () => sourceDecks.find((d) => d.id === selectedDeckId) ?? null,
    [sourceDecks, selectedDeckId],
  );

  const selectedWords = useMemo(
    () => selectedDeck?.words ?? [],
    [selectedDeck],
  );

  const handleSelectDeck = (nextDeckId: string) => {
    setSelectedDeckId(nextDeckId);
    setNotice(null);
    const found = sourceDecks.find((d) => d.id === nextDeckId);
    if (!found) return;
    setTitle(found.title.slice(0, MAX_LESSON_TITLE_LENGTH));
    const resolved = resolveTopicById(found.topicId, customTopics);
    setTopicId(resolved.isUnclassified ? '' : resolved.id);
  };

  const draft = useMemo(
    () => ({
      classId,
      title,
      topicId,
      words: selectedWords,
      gameId,
      settings: { roundSize: 6, direction: 'en-vi' as const },
    }),
    [classId, title, topicId, selectedWords, gameId],
  );

  const validation = useMemo(
    () => validateLessonDraft(draft, customTopics),
    [draft, customTopics],
  );

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.ok) return;
    const nextSeq = seqRef.current;
    seqRef.current += 1;
    const snapshot = buildLessonSnapshot(
      draft,
      new Date(),
      () => `lesson-giao-${nextSeq}`,
      customTopics,
    );
    setAssignedLessons((prev) => [snapshot, ...prev]);
    const className =
      FIXTURE_CLASSES.find((c) => c.id === snapshot.classId)?.name ??
      snapshot.classId;
    setNotice(
      `Đã giao bài "${snapshot.title}" (${snapshot.words.length} từ, chủ đề ${snapshot.topicName}) cho ${className} trong phiên hiện tại.`,
    );
  };

  const handleArchive = (lessonId: string) => {
    setArchivedIds((prev) => {
      const next = new Set(prev);
      next.add(lessonId);
      return next;
    });
  };

  const handleRestore = (lessonId: string) => {
    setArchivedIds((prev) => {
      const next = new Set(prev);
      next.delete(lessonId);
      return next;
    });
  };

  const classLessons = useMemo(
    () => assignedLessons.filter((l) => l.classId === classId),
    [assignedLessons, classId],
  );
  const activeClassLessons = useMemo(
    () => classLessons.filter((l) => !archivedIds.has(l.id)),
    [classLessons, archivedIds],
  );
  const archivedClassLessons = useMemo(
    () => classLessons.filter((l) => archivedIds.has(l.id)),
    [classLessons, archivedIds],
  );
  const visibleLessons = showArchived
    ? archivedClassLessons
    : activeClassLessons;

  const currentClassName =
    FIXTURE_CLASSES.find((c) => c.id === classId)?.name ?? classId;

  return (
    <div className="min-h-[100dvh] bg-[#F5F5F7] text-[#1D1D1F] antialiased">
      {/* Header cố định nền sáng */}
      <header className="sticky top-0 z-30 border-b border-black/10 bg-white">
        <div className="mx-auto flex min-h-[56px] max-w-[1040px] items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/flashcard-demo"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-black/20 bg-white px-3 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Thư viện</span>
            </Link>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold uppercase tracking-wider text-[#005BB5]">
                Gia sư
              </p>
              <p className="truncate text-sm font-bold text-[#1D1D1F]">
                Giao bài cho lớp
              </p>
            </div>
          </div>

          <Link
            href="/flashcard-demo/bao-cao-o-nha"
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-full border border-black/20 bg-[#F5F5F7] px-3.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#EAEAEF]"
          >
            <span className="hidden sm:inline">Xem báo cáo ở nhà</span>
            <span className="sm:hidden">Báo cáo</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1040px] space-y-6 px-3 py-5 sm:px-6 sm:py-7">
        {/* Nhãn rõ dữ liệu mẫu */}
        <div
          role="status"
          className="flex items-start gap-2.5 border border-[#B45309]/45 bg-[#FFF7E0] px-4 py-3 text-xs font-semibold text-[#1D1D1F] sm:text-sm"
        >
          <Info
            className="mt-0.5 h-4 w-4 shrink-0 text-[#92400E]"
            aria-hidden="true"
          />
          <p className="break-words">
            <strong className="text-[#92400E]">
              Dữ liệu mẫu — chưa nối máy chủ.
            </strong>{' '}
            Bài được giao sẽ tạo bản chụp từ vựng cố định (sửa bộ thẻ sau không
            làm mất bài cũ) và hiển thị tạm trong phiên hiện tại.
          </p>
        </div>

        {/* Biểu mẫu Giao bài */}
        <section
          aria-labelledby="assign-lesson-form-heading"
          className="border border-black/15 bg-white p-4 sm:p-6"
        >
          <div className="mb-4">
            <h1
              id="assign-lesson-form-heading"
              className="text-lg font-bold text-[#1D1D1F] sm:text-xl"
            >
              Giao bài luyện tập mới cho lớp
            </h1>
            <p className="mt-1 text-xs text-[#515154]">
              Nguồn bộ thẻ:{' '}
              <strong>
                {deckSourceLabel === 'localStorage'
                  ? `Kho bộ thẻ trên trình duyệt (${sourceDecks.length} bộ)`
                  : `Bộ thẻ mẫu (${sourceDecks.length} bộ)`}
              </strong>
            </p>
          </div>

          <form onSubmit={handleAssignSubmit} className="space-y-5" noValidate>
            {/* 1. Chọn bộ thẻ & Chọn lớp */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="assign-source-deck"
                  className="mb-1 block text-xs font-bold text-[#1D1D1F]"
                >
                  Chọn bộ thẻ có sẵn
                </label>
                <select
                  id="assign-source-deck"
                  value={selectedDeckId}
                  onChange={(e) => handleSelectDeck(e.target.value)}
                  className="min-h-[44px] w-full border border-black/25 bg-white px-3 text-base text-[#1D1D1F] focus:border-[#005BB5] focus:outline-none"
                >
                  {sourceDecks.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title} ({d.words.length} từ)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="assign-class-select"
                  className="mb-1 block text-xs font-bold text-[#1D1D1F]"
                >
                  Chọn lớp học (lớp mẫu)
                </label>
                <select
                  id="assign-class-select"
                  value={classId}
                  onChange={(e) => {
                    setClassId(e.target.value);
                    setShowArchived(false);
                    setNotice(null);
                  }}
                  className="min-h-[44px] w-full border border-black/25 bg-white px-3 text-base text-[#1D1D1F] focus:border-[#005BB5] focus:outline-none"
                >
                  {FIXTURE_CLASSES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.studentCount} học sinh)
                    </option>
                  ))}
                </select>
                {validation.errors.classId && (
                  <p className="mt-1 text-xs font-semibold text-[#991B1B]">
                    {validation.errors.classId}
                  </p>
                )}
              </div>
            </div>

            {/* 2. Tiêu đề bài giao & Chọn game */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <div className="mb-1 flex items-center justify-between text-xs">
                  <label
                    htmlFor="assign-lesson-title"
                    className="font-bold text-[#1D1D1F]"
                  >
                    Tiêu đề bài giao (bắt buộc)
                  </label>
                  <span
                    className={
                      title.trim().length > MAX_LESSON_TITLE_LENGTH
                        ? 'font-bold text-[#991B1B]'
                        : 'text-[#515154]'
                    }
                  >
                    {title.trim().length}/{MAX_LESSON_TITLE_LENGTH}
                  </span>
                </div>
                <input
                  id="assign-lesson-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setNotice(null);
                  }}
                  placeholder="Ví dụ: Ôn tập từ vựng Động vật - Tuần 3"
                  className="min-h-[44px] w-full border border-black/25 bg-white px-3 text-base text-[#1D1D1F] placeholder:text-[#59595E] focus:border-[#005BB5] focus:outline-none"
                />
                {validation.errors.title && (
                  <p
                    role="alert"
                    className="mt-1 text-xs font-semibold text-[#991B1B]"
                  >
                    {validation.errors.title}
                  </p>
                )}
              </div>

              <div className="sm:col-span-5">
                <label
                  htmlFor="assign-game-select"
                  className="mb-1 block text-xs font-bold text-[#1D1D1F]"
                >
                  Game / chế độ luyện
                </label>
                <select
                  id="assign-game-select"
                  value={gameId}
                  onChange={(e) => setGameId(e.target.value as LessonGameId)}
                  className="min-h-[44px] w-full border border-black/25 bg-white px-3 text-base text-[#1D1D1F] focus:border-[#005BB5] focus:outline-none"
                >
                  {LESSON_GAME_OPTIONS.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>
                {validation.errors.gameId && (
                  <p
                    role="alert"
                    className="mt-1 text-xs font-semibold text-[#991B1B]"
                  >
                    {validation.errors.gameId}
                  </p>
                )}
              </div>
            </div>

            {/* 3. Chọn chủ đề bằng TopicSelector (bắt buộc) */}
            <div>
              <TopicSelector
                topicId={topicId}
                onChangeTopicId={(nextId) => {
                  setTopicId(nextId);
                  setNotice(null);
                }}
                customTopics={customTopics}
                onCustomTopicsChange={setCustomTopics}
                compact
                idPrefix="assign-lesson-topic"
              />
              {validation.errors.topicId && (
                <p
                  role="alert"
                  className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#991B1B]"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{validation.errors.topicId}</span>
                </p>
              )}
            </div>

            {/* 4. Xem trước số từ */}
            <div className="space-y-2 border border-black/15 bg-[#F5F5F7] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#1D1D1F]">
                  Xem trước từ vựng sẽ chụp vào bài
                </span>
                <span
                  className={`font-bold tabular-nums ${
                    validation.errors.words
                      ? 'text-[#991B1B]'
                      : 'text-[#14532D]'
                  }`}
                >
                  {selectedWords.length}/{MAX_LESSON_WORDS} từ
                </span>
              </div>

              {selectedWords.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedWords.slice(0, 6).map((w) => (
                    <span
                      key={w.id}
                      className="inline-flex items-center gap-1 rounded border border-black/15 bg-white px-2.5 py-1 text-xs text-[#1D1D1F]"
                    >
                      <strong className="font-semibold">{w.en || '(thiếu)'}</strong>
                      <span className="text-[#515154]">
                        – {w.vi || '(thiếu)'}
                      </span>
                    </span>
                  ))}
                  {selectedWords.length > 6 && (
                    <span className="inline-flex items-center px-2 py-1 text-xs font-semibold text-[#515154]">
                      +{selectedWords.length - 6} từ nữa
                    </span>
                  )}
                </div>
              )}

              {validation.errors.words && (
                <p
                  role="alert"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#991B1B]"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{validation.errors.words}</span>
                </p>
              )}
            </div>

            {notice && (
              <p
                role="status"
                aria-live="polite"
                className="flex items-start gap-2 border border-[#1B7A43]/40 bg-[#EAF6EE] px-3.5 py-2.5 text-xs font-semibold text-[#14532D]"
              >
                <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{notice}</span>
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="submit"
                disabled={!validation.ok}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#005BB5] px-6 text-sm font-bold text-white hover:bg-[#004A94] disabled:cursor-not-allowed disabled:bg-[#E5E5EA] disabled:text-[#48484A]"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Giao bài</span>
              </button>
            </div>
          </form>
        </section>

        {/* Danh sách Bài đã giao của lớp (chỉ trong bộ nhớ) */}
        <section
          aria-labelledby="assigned-lessons-heading"
          className="space-y-4 border border-black/15 bg-white p-4 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpen
                className="h-5 w-5 shrink-0 text-[#005BB5]"
                aria-hidden="true"
              />
              <h2
                id="assigned-lessons-heading"
                className="text-base font-bold text-[#1D1D1F] sm:text-lg"
              >
                Bài đã giao của {currentClassName} ({activeClassLessons.length})
              </h2>
            </div>

            {archivedClassLessons.length > 0 && (
              <button
                type="button"
                onClick={() => setShowArchived((v) => !v)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/20 bg-white px-3.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
              >
                <Archive className="h-4 w-4" aria-hidden="true" />
                <span>
                  {showArchived
                    ? `Xem bài đang mở (${activeClassLessons.length})`
                    : `Đã lưu trữ (${archivedClassLessons.length})`}
                </span>
              </button>
            )}
          </div>

          {visibleLessons.length === 0 ? (
            <p className="border border-dashed border-black/20 bg-[#F5F5F7] p-5 text-center text-sm text-[#515154]">
              {showArchived
                ? 'Chưa có bài nào trong mục lưu trữ.'
                : `Chưa có bài nào được giao cho ${currentClassName}. Hãy điền biểu mẫu ở trên rồi bấm "Giao bài".`}
            </p>
          ) : (
            <ul className="divide-y divide-black/10 border border-black/10">
              {visibleLessons.map((lesson) => {
                const isArchived = archivedIds.has(lesson.id);
                return (
                  <li
                    key={lesson.id}
                    className="flex flex-col gap-3 bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-full border border-[#005BB5]/30 bg-[#EEF5FF] px-2.5 py-0.5 text-xs font-bold text-[#004A94]">
                          {lesson.topicName}
                        </span>
                        <span className="inline-flex items-center rounded-full border border-black/15 bg-[#F5F5F7] px-2.5 py-0.5 text-xs font-semibold text-[#1D1D1F]">
                          {getLessonGameLabel(lesson.gameId)}
                        </span>
                      </div>

                      <p className="break-words text-sm font-bold text-[#1D1D1F]">
                        {lesson.title}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#515154]">
                        <span>{lesson.words.length} từ</span>
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Ngày giao: {formatDateVi(lesson.taughtAt)}</span>
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {!isArchived ? (
                        <button
                          type="button"
                          onClick={() => handleArchive(lesson.id)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/25 bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                        >
                          <Archive className="h-4 w-4" aria-hidden="true" />
                          <span>Lưu trữ</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRestore(lesson.id)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#005BB5] bg-white px-4 text-xs font-semibold text-[#005BB5] hover:bg-[#EEF5FF]"
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          <span>Khôi phục</span>
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
