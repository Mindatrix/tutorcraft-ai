'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { tutorSignInHref } from '../../auth/safeNext';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  BarChart3,
  BookOpen,
  CalendarClock,
  Check,
  Info,
  LogIn,
  RotateCcw,
  Send,
} from 'lucide-react';
import { createMockFlashcardRepository } from '../repository';
import TopicSelector from '../TopicSelector';
import { loadCustomTopics, resolveTopicById, type Topic } from '../topics';
import {
  resolveHomePracticeSourceMode,
  type HomePracticeDataError,
} from './data-source';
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
// Cắm Cờ Đồng Làng (Chiếm Ô, PR 3): the match's length, picked here only (not in the Studio yet).
import { FIELD_MINUTE_CHOICES, FIELD_MINUTES_DEFAULT, FIELD_MINUTES_KEY } from './lesson-draft';
// Cờ vua (PR 5a): its own lines, added only.
import { CHESS_LESSON_LEVEL_CHOICES, CHESS_LESSON_LEVEL_DEFAULT, CHESS_LESSON_MINUTE_CHOICES, CHESS_LESSON_MINUTES_DEFAULT, CHESS_LESSON_NOTE, CHESS_LEVEL_KEY, CHESS_MINUTES_KEY } from './lesson-draft';
import {
  TUTOR_WORKSPACE_HREF,
  buildHomeReportHref,
  createTutorHomePracticeDataSource,
  type TutorClassItem,
  type TutorLessonItem,
} from './tutor-data-source';

function formatDateVi(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Chưa rõ';
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

export default function AssignLessonView() {
  const searchParams = useSearchParams();
  // PR N1: the sign-in button brings the tutor back to this page (with its ?source=api).
  const pathname = usePathname();
  const query = searchParams.toString();
  const signInHref = tutorSignInHref(`${pathname}${query ? `?${query}` : ''}`);
  const sourceMode = resolveHomePracticeSourceMode(searchParams.get('source'));
  const isApiMode = sourceMode === 'api';
  const requestedDeckId = (
    searchParams.get('deckId') ??
    searchParams.get('deck') ??
    searchParams.get('lesson') ??
    ''
  ).trim();
  const requestedClassId = (
    searchParams.get('classId') ??
    searchParams.get('class') ??
    ''
  ).trim();

  const seqRef = useRef(1);
  const [sourceDecks, setSourceDecks] = useState<readonly FixtureSourceDeck[]>(
    FIXTURE_SOURCE_DECKS,
  );
  const [deckSourceLabel, setDeckSourceLabel] = useState<
    'fixtures' | 'localStorage'
  >('fixtures');
  const [customTopics, setCustomTopics] = useState<Topic[]>([]);

  const [classes, setClasses] = useState<TutorClassItem[]>(() =>
    isApiMode
      ? []
      : FIXTURE_CLASSES.map((c) => ({
          id: c.id,
          name: c.name,
          code: c.id,
          studentCount: c.studentCount,
          archivedAt: null,
        })),
  );
  const [classesLoading, setClassesLoading] = useState<boolean>(isApiMode);
  const [classesError, setClassesError] =
    useState<HomePracticeDataError | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [selectedDeckId, setSelectedDeckId] = useState<string>(() => {
    const matched = requestedDeckId
      ? FIXTURE_SOURCE_DECKS.find((d) => d.id === requestedDeckId)
      : null;
    return matched?.id ?? FIXTURE_SOURCE_DECKS[0]?.id ?? '';
  });
  const [classId, setClassId] = useState<string>(() => {
    if (isApiMode) return requestedClassId;
    const matched = requestedClassId
      ? FIXTURE_CLASSES.find((c) => c.id === requestedClassId)
      : null;
    return matched?.id ?? FIXTURE_CLASSES[0]?.id ?? '';
  });
  const [topicId, setTopicId] = useState<string>(
    FIXTURE_SOURCE_DECKS[0]?.topicId ?? '',
  );
  const [gameId, setGameId] = useState<LessonGameId>('practice');
  const [fieldMinutes, setFieldMinutes] = useState<number>(FIELD_MINUTES_DEFAULT);
  const [chessMinutes, setChessMinutes] = useState<number>(CHESS_LESSON_MINUTES_DEFAULT);
  const [chessLevel, setChessLevel] = useState<number>(CHESS_LESSON_LEVEL_DEFAULT);
  const [title, setTitle] = useState<string>(
    (FIXTURE_SOURCE_DECKS[0]?.title ?? '').slice(0, MAX_LESSON_TITLE_LENGTH),
  );

  // Bài đã giao (demo: giữ trong bộ nhớ phiên; api: tải từ GET /api/classes/[id]/lessons)
  const [assignedLessons, setAssignedLessons] = useState<TutorLessonItem[]>(
    () =>
      isApiMode
        ? []
        : FIXTURE_LESSONS.map((l) => ({ ...l, archivedAt: null })),
  );
  const [lessonsLoading, setLessonsLoading] = useState(false);
  const [lessonsError, setLessonsError] =
    useState<HomePracticeDataError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [archivingId, setArchivingId] = useState<string | null>(null);

  const [archivedIds, setArchivedIds] = useState<Set<string>>(() => new Set());
  const [showArchived, setShowArchived] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Nạp lớp thật & chủ đề thật khi ở chế độ ?source=api
  useEffect(() => {
    if (!isApiMode) return;
    let cancelled = false;
    const ds = createTutorHomePracticeDataSource('api');
    queueMicrotask(() => {
      if (cancelled) return;
      setClassesLoading(true);
      setClassesError(null);
      void Promise.all([ds.loadClasses(), ds.loadTopics()]).then(
        ([clsRes, topicRes]) => {
          if (cancelled) return;
          setClassesLoading(false);
          if (!clsRes.ok) {
            setClassesError(clsRes.error);
            setClasses([]);
            return;
          }
          setClasses(clsRes.classes);
          const firstActive =
            clsRes.classes.find((c) => c.archivedAt === null) ??
            clsRes.classes[0];
          setClassId((prev) =>
            prev && clsRes.classes.some((c) => c.id === prev)
              ? prev
              : (firstActive?.id ?? ''),
          );
          if (topicRes.ok) {
            setCustomTopics(topicRes.customTopics);
          }
        },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [isApiMode, reloadTick]);

  // Nạp danh sách bài đã giao của lớp đang chọn khi ?source=api
  useEffect(() => {
    if (!isApiMode || !classId) return;
    let cancelled = false;
    const ds = createTutorHomePracticeDataSource('api');
    queueMicrotask(() => {
      if (cancelled) return;
      setLessonsLoading(true);
      setLessonsError(null);
      void ds.loadLessons(classId).then((res) => {
        if (cancelled) return;
        setLessonsLoading(false);
        if (!res.ok) {
          setLessonsError(res.error);
          setAssignedLessons([]);
          return;
        }
        setAssignedLessons(res.lessons);
        setArchivedIds(
          new Set(
            res.lessons.filter((l) => l.archivedAt !== null).map((l) => l.id),
          ),
        );
      });
    });
    return () => {
      cancelled = true;
    };
  }, [isApiMode, classId, reloadTick]);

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
          const picked =
            (requestedDeckId
              ? fromLocal.find((d) => d.id === requestedDeckId)
              : null) ?? fromLocal[0];
          setSelectedDeckId(picked.id);
          setTitle(picked.title.slice(0, MAX_LESSON_TITLE_LENGTH));
          setTopicId(
            resolveTopicById(picked.topicId, loadedTopics).isUnclassified
              ? ''
              : (picked.topicId ?? ''),
          );
        }
      } catch {
        // Giữ nguyên bộ thẻ mẫu dự phòng nếu không đọc được localStorage
      }
    });
    return () => {
      cancelled = true;
    };
  }, [requestedDeckId]);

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
      ...(gameId === 'chiemo' ? { settings: { roundSize: 6, direction: 'en-vi' as const, extra: { [FIELD_MINUTES_KEY]: fieldMinutes } } } : {}),
      ...(gameId === 'covua' ? { settings: { roundSize: 6, direction: 'en-vi' as const, extra: { [CHESS_MINUTES_KEY]: chessMinutes, [CHESS_LEVEL_KEY]: chessLevel } as Record<string, number> } } : {}),
    }),
    [classId, title, topicId, selectedWords, gameId, fieldMinutes, chessMinutes, chessLevel],
  );

  const validation = useMemo(
    () => validateLessonDraft(draft, customTopics),
    [draft, customTopics],
  );

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.ok || submitting) return;
    setActionError(null);
    setNotice(null);

    if (isApiMode) {
      setSubmitting(true);
      const ds = createTutorHomePracticeDataSource('api');
      const res = await ds.createLesson(classId, draft);
      setSubmitting(false);
      if (!res.ok) {
        setActionError(res.error.message);
        return;
      }
      setAssignedLessons((prev) => [res.lesson, ...prev]);
      const className =
        classes.find((c) => c.id === res.lesson.classId)?.name ??
        res.lesson.classId;
      setNotice(
        `Đã giao bài "${res.lesson.title}" (${res.lesson.words.length} từ, chủ đề ${res.lesson.topicName}) cho ${className}.`,
      );
      return;
    }

    const nextSeq = seqRef.current;
    seqRef.current += 1;
    const snapshot = buildLessonSnapshot(
      draft,
      new Date(),
      () => `lesson-giao-${nextSeq}`,
      customTopics,
    );
    setAssignedLessons((prev) => [{ ...snapshot, archivedAt: null }, ...prev]);
    const className =
      classes.find((c) => c.id === snapshot.classId)?.name ?? snapshot.classId;
    setNotice(
      `Đã giao bài "${snapshot.title}" (${snapshot.words.length} từ, chủ đề ${snapshot.topicName}) cho ${className} trong phiên hiện tại.`,
    );
  };

  const handleArchive = async (lessonId: string) => {
    setActionError(null);
    if (isApiMode) {
      setArchivingId(lessonId);
      const ds = createTutorHomePracticeDataSource('api');
      const res = await ds.archiveLesson(classId, lessonId);
      setArchivingId(null);
      if (!res.ok) {
        setActionError(res.error.message);
        return;
      }
      setAssignedLessons((prev) =>
        prev.map((l) =>
          l.id === lessonId ? { ...l, archivedAt: res.archivedAt } : l,
        ),
      );
    }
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

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === classId) ?? null,
    [classes, classId],
  );
  const currentClassName = selectedClass?.name ?? classId;
  const reportHref = isApiMode
    ? '/flashcard-demo/bao-cao-o-nha?source=api'
    : '/flashcard-demo/bao-cao-o-nha';

  return (
    <div className="min-h-[100dvh] bg-[#F5F5F7] text-[#1D1D1F] antialiased">
      {/* Header cố định nền sáng */}
      <header className="sticky top-0 z-30 border-b border-black/10 bg-white">
        <div className="mx-auto flex min-h-[56px] max-w-[1040px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Link
              href={TUTOR_WORKSPACE_HREF}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-[#1D1D1F]/25 bg-white px-3.5 text-base font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Về Bàn làm việc</span>
            </Link>
            <Link
              href="/flashcard-demo"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-black/20 bg-white px-3 text-base font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
            >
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
            href={reportHref}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-full border border-black/20 bg-[#F5F5F7] px-3.5 text-base font-semibold text-[#1D1D1F] hover:bg-[#EAEAEF]"
          >
            <span className="hidden sm:inline">Xem báo cáo ở nhà</span>
            <span className="sm:hidden">Báo cáo</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1040px] space-y-6 px-3 py-5 sm:px-6 sm:py-7">
        {/* Nhãn rõ dữ liệu mẫu (chỉ khi ở chế độ demo) */}
        {!isApiMode && (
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
              Bài được giao sẽ tạo bản chụp từ vựng cố định (sửa bộ thẻ sau
              không làm mất bài cũ) và hiển thị tạm trong phiên hiện tại.
            </p>
          </div>
        )}

        {/* Trạng thái tải / 401 / lỗi / chưa có lớp ở chế độ API */}
        {isApiMode && classesLoading ? (
          <section
            role="status"
            className="border border-black/15 bg-white p-6 text-center text-sm font-semibold text-[#515154]"
          >
            Đang tải danh sách lớp của gia sư...
          </section>
        ) : isApiMode && classesError?.code === 'unauthorized' ? (
          <section
            role="alert"
            className="space-y-4 border border-[#005BB5]/35 bg-white p-6 text-center"
          >
            <LogIn
              className="mx-auto h-8 w-8 text-[#005BB5]"
              aria-hidden="true"
            />
            <h1 className="text-lg font-bold text-[#1D1D1F]">
              Gia sư cần đăng nhập trước
            </h1>
            <p className="mx-auto max-w-md text-sm text-[#515154]">
              {classesError.message}
            </p>
            <Link
              href={signInHref}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#005BB5] px-5 text-sm font-bold text-white hover:bg-[#004A94]"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Đăng nhập tại trang Gia sư</span>
            </Link>
          </section>
        ) : isApiMode && classesError ? (
          <section
            role="alert"
            className="space-y-3 border border-[#B42318]/40 bg-[#FEF2F2] p-5 text-center"
          >
            <AlertTriangle
              className="mx-auto h-7 w-7 text-[#991B1B]"
              aria-hidden="true"
            />
            <p className="text-sm font-bold text-[#991B1B]">
              {classesError.message}
            </p>
            <button
              type="button"
              onClick={() => setReloadTick((n) => n + 1)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1D1D1F] px-5 text-xs font-bold text-white hover:opacity-95"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Thử lại</span>
            </button>
          </section>
        ) : isApiMode && classes.length === 0 ? (
          <section className="space-y-4 border border-black/15 bg-white p-6 text-center">
            <BookOpen
              className="mx-auto h-8 w-8 text-[#005BB5]"
              aria-hidden="true"
            />
            <h1 className="text-lg font-bold text-[#1D1D1F]">
              Chưa có lớp. Tạo lớp ở Lớp của tôi
            </h1>
            <p className="mx-auto max-w-md text-sm text-[#515154]">
              Hãy tạo ít nhất một lớp học rồi quay lại đây để giao bài cho lớp.
            </p>
            <Link
              href="/tutor/classes"
              className="inline-flex min-h-[44px] items-center rounded-full bg-[#005BB5] px-5 text-sm font-bold text-white hover:bg-[#004A94]"
            >
              Mở Lớp của tôi
            </Link>
          </section>
        ) : (
          <>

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
                  {isApiMode ? 'Chọn lớp học của gia sư' : 'Chọn lớp học (lớp mẫu)'}
                </label>
                <select
                  id="assign-class-select"
                  value={classId}
                  onChange={(e) => {
                    setClassId(e.target.value);
                    setShowArchived(false);
                    setNotice(null);
                    setActionError(null);
                  }}
                  className="min-h-[44px] w-full border border-black/25 bg-white px-3 text-base text-[#1D1D1F] focus:border-[#005BB5] focus:outline-none"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.archivedAt !== null ? ' (Đã lưu trữ)' : ''}
                      {typeof c.studentCount === 'number'
                        ? ` (${c.studentCount} học sinh)`
                        : ''}
                    </option>
                  ))}
                </select>
                {selectedClass?.archivedAt !== null && selectedClass && (
                  <p className="mt-1 text-xs font-semibold text-[#92400E]">
                    Lớp này đã lưu trữ — máy chủ sẽ từ chối (409) nếu thêm bài mới.
                  </p>
                )}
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
                {gameId === 'chiemo' && (
                  <div className="mt-2">
                    <label
                      htmlFor="assign-field-minutes"
                      className="mb-1 block text-xs font-bold text-[#1D1D1F]"
                    >
                      Thời lượng trận
                    </label>
                    <select
                      id="assign-field-minutes"
                      value={fieldMinutes}
                      onChange={(e) => setFieldMinutes(Number(e.target.value))}
                      className="min-h-[44px] w-full border border-black/25 bg-white px-3 text-base text-[#1D1D1F] focus:border-[#005BB5] focus:outline-none"
                    >
                      {FIELD_MINUTE_CHOICES.map((m) => (
                        <option key={m} value={m}>
                          {m} phút
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {gameId === 'covua' && (
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2" data-chess-lesson-settings>
                    <p className="text-sm font-semibold text-[#1D1D1F] sm:col-span-2">{CHESS_LESSON_NOTE}</p>
                    <div className="min-w-0">
                      <label htmlFor="assign-chess-minutes" className="mb-1 block text-xs font-bold text-[#1D1D1F]">
                        Thời lượng ván
                      </label>
                      <select
                        id="assign-chess-minutes"
                        value={chessMinutes}
                        onChange={(e) => setChessMinutes(Number(e.target.value))}
                        className="min-h-[44px] w-full border border-black/25 bg-white px-3 text-base text-[#1D1D1F] focus:border-[#005BB5] focus:outline-none"
                      >
                        {CHESS_LESSON_MINUTE_CHOICES.map((m) => (
                          <option key={m} value={m}>
                            {m} phút
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="min-w-0">
                      <label htmlFor="assign-chess-level" className="mb-1 block text-xs font-bold text-[#1D1D1F]">
                        Mức máy
                      </label>
                      <select
                        id="assign-chess-level"
                        value={chessLevel}
                        onChange={(e) => setChessLevel(Number(e.target.value))}
                        className="min-h-[44px] w-full border border-black/25 bg-white px-3 text-base text-[#1D1D1F] focus:border-[#005BB5] focus:outline-none"
                      >
                        {CHESS_LESSON_LEVEL_CHOICES.map((l) => (
                          <option key={l} value={l}>
                            Mức {l}{l === 1 ? ' (dễ nhất)' : l === 5 ? ' (khó nhất)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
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
                onCreateCustomTopic={
                  isApiMode
                    ? async (input) => {
                        const ds = createTutorHomePracticeDataSource('api');
                        const res = await ds.createTopic(input);
                        if (!res.ok) {
                          return {
                            ok: false,
                            error: res.error.message,
                            existing: res.existing,
                            canRetry:
                              res.error.code !== 'bad_request' &&
                              res.error.code !== 'archived',
                          };
                        }
                        return {
                          ok: true,
                          topic: res.topic,
                          customTopics: res.customTopics,
                        };
                      }
                    : undefined
                }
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

            {actionError && (
              <p
                role="alert"
                className="flex items-start gap-2 border border-[#B42318]/40 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#991B1B]"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{actionError}</span>
              </p>
            )}

            {notice && (
              <div
                role="status"
                aria-live="polite"
                className="flex flex-wrap items-center justify-between gap-3 border border-[#1B7A43]/40 bg-[#EAF6EE] px-3.5 py-2.5 text-sm font-semibold text-[#14532D]"
              >
                <p className="flex min-w-0 flex-1 items-start gap-2">
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{notice}</span>
                </p>
                <Link
                  href={buildHomeReportHref(isApiMode ? classId : undefined)}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[#005BB5] px-4 text-base font-bold text-white hover:bg-[#004A94]"
                >
                  <BarChart3 className="h-4 w-4" aria-hidden="true" />
                  <span>Xem kết quả</span>
                </Link>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="submit"
                disabled={!validation.ok || submitting}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#005BB5] px-6 text-sm font-bold text-white hover:bg-[#004A94] disabled:cursor-not-allowed disabled:bg-[#E5E5EA] disabled:text-[#48484A]"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? 'Đang giao bài...' : 'Giao bài'}</span>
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

          {isApiMode && lessonsLoading ? (
            <p className="py-5 text-center text-sm text-[#515154]">
              Đang tải bài đã giao của lớp...
            </p>
          ) : isApiMode && lessonsError ? (
            <div
              role="alert"
              className="space-y-2 border border-[#B42318]/40 bg-[#FEF2F2] p-4 text-center text-xs font-semibold text-[#991B1B]"
            >
              <p>{lessonsError.message}</p>
              <button
                type="button"
                onClick={() => setReloadTick((n) => n + 1)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 text-xs font-bold text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Thử lại</span>
              </button>
            </div>
          ) : visibleLessons.length === 0 ? (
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
                          disabled={archivingId === lesson.id}
                          onClick={() => void handleArchive(lesson.id)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/25 bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] disabled:cursor-not-allowed disabled:bg-[#E5E5EA] disabled:text-[#48484A]"
                        >
                          <Archive className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {archivingId === lesson.id
                              ? 'Đang lưu trữ...'
                              : 'Lưu trữ'}
                          </span>
                        </button>
                      ) : !isApiMode ? (
                        <button
                          type="button"
                          onClick={() => handleRestore(lesson.id)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#005BB5] bg-white px-4 text-xs font-semibold text-[#005BB5] hover:bg-[#EEF5FF]"
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          <span>Khôi phục</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-black/15 bg-[#F5F5F7] px-3 py-1 text-xs font-semibold text-[#515154]">
                          Đã lưu trữ
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
          </>
        )}
      </main>
    </div>
  );
}
