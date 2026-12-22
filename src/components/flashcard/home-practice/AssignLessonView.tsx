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
import TutorShell from '../../tutor/TutorShell';
import { TcButton, tcButtonClasses } from '../../ui/TcButton';
import { TcCard } from '../../ui/TcCard';
import { TcListState } from '../../ui/TcListState';
import { TcTextInput } from '../../ui/TcTextInput';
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
  // The topic error waits until Giao bài is pressed or the topic box is left (not on first open).
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [topicTouched, setTopicTouched] = useState(false);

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
    if (submitting) return;
    if (!validation.ok) {
      setSubmitAttempted(true);
      return;
    }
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

  // Light tutor frame (DESIGN.md, 21/12/2026): one straw button (Giao bài), the rest secondary.
  const SELECT =
    'min-h-[44px] h-tc-input w-full min-w-0 rounded-tc-input border border-tc-line-input bg-tc-card px-3 text-base text-tc-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus';
  const FIELD_LABEL = 'mb-1 block text-base font-semibold text-tc-ink';
  const FIELD_ERROR = 'mt-1 flex items-start gap-1.5 text-base font-semibold text-tc-ink';
  const showTopicError = Boolean(validation.errors.topicId) && (submitAttempted || topicTouched);

  return (
    <TutorShell kicker="Gia sư" title="Giao bài cho lớp" current="lessons" wide>
      <nav aria-label="Liên quan" className="flex flex-wrap items-center gap-2">
        <Link href={TUTOR_WORKSPACE_HREF} className={tcButtonClasses({ variant: 'secondary' })}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Về Bàn làm việc</span>
        </Link>
        <Link href="/flashcard-demo" className={tcButtonClasses({ variant: 'secondary' })}>
          <span>Thư viện</span>
        </Link>
        <Link href={reportHref} className={tcButtonClasses({ variant: 'secondary' })}>
          <span>Xem báo cáo ở nhà</span>
        </Link>
      </nav>

      {/* Nhãn rõ dữ liệu mẫu (chỉ khi ở chế độ demo) */}
      {!isApiMode && (
        <div role="status" className="flex items-start gap-2.5 rounded-tc-card border border-tc-line bg-tc-card px-4 py-3 text-base text-tc-ink">
          <Info className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="break-words">
            <strong className="font-semibold">Dữ liệu mẫu, chưa nối máy chủ.</strong>{' '}
            Bài được giao sẽ tạo bản chụp từ vựng cố định (sửa bộ thẻ sau không làm mất bài cũ) và hiển thị tạm trong phiên hiện tại.
          </p>
        </div>
      )}

      {/* Trạng thái tải / 401 / lỗi / chưa có lớp ở chế độ API */}
      {isApiMode && classesLoading ? (
        <TcListState kind="loading" message="Đang tải danh sách lớp của gia sư..." />
      ) : isApiMode && classesError?.code === 'unauthorized' ? (
        <TcCard as="section" role="alert" className="space-y-4 text-center">
          <LogIn className="mx-auto h-8 w-8" aria-hidden="true" />
          <h2 className="text-lg font-semibold">Gia sư cần đăng nhập trước</h2>
          <p className="mx-auto max-w-md text-base text-tc-ash">{classesError.message}</p>
          <Link href={signInHref} className={tcButtonClasses({ variant: 'secondary' })}>
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Đăng nhập tại trang Gia sư</span>
          </Link>
        </TcCard>
      ) : isApiMode && classesError ? (
        <TcListState kind="error" title={classesError.message} message="Kiểm tra mạng rồi bấm Thử lại." retryLabel="Thử lại" onRetry={() => setReloadTick((n) => n + 1)} />
      ) : isApiMode && classes.length === 0 ? (
        <TcListState
          kind="empty"
          title="Chưa có lớp. Tạo lớp ở Lớp của tôi"
          message="Hãy tạo ít nhất một lớp học rồi quay lại đây để giao bài cho lớp."
          action={
            <Link href="/tutor/classes" className={tcButtonClasses({ variant: 'secondary' })}>
              Mở Lớp của tôi
            </Link>
          }
        />
      ) : (
        <>
          {/* Biểu mẫu Giao bài */}
          <TcCard as="section" aria-labelledby="assign-lesson-form-heading">
            <div className="mb-4">
              <h2 id="assign-lesson-form-heading" className="text-xl font-semibold">
                Giao bài luyện tập mới cho lớp
              </h2>
              <p className="mt-1 text-base text-tc-ash">
                Nguồn bộ thẻ:{' '}
                <strong className="font-semibold text-tc-ink">
                  {deckSourceLabel === 'localStorage'
                    ? `Kho bộ thẻ trên trình duyệt (${sourceDecks.length} bộ)`
                    : `Bộ thẻ mẫu (${sourceDecks.length} bộ)`}
                </strong>
              </p>
            </div>

            <form onSubmit={handleAssignSubmit} className="space-y-5" noValidate>
              {/* 1. Chọn bộ thẻ & Chọn lớp */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <label htmlFor="assign-source-deck" className={FIELD_LABEL}>
                    Chọn bộ thẻ có sẵn
                  </label>
                  <select id="assign-source-deck" value={selectedDeckId} onChange={(e) => handleSelectDeck(e.target.value)} className={SELECT}>
                    {sourceDecks.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title} ({d.words.length} từ)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="min-w-0">
                  <label htmlFor="assign-class-select" className={FIELD_LABEL}>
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
                    className={SELECT}
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.archivedAt !== null ? ' (Đã lưu trữ)' : ''}
                        {typeof c.studentCount === 'number' ? ` (${c.studentCount} học sinh)` : ''}
                      </option>
                    ))}
                  </select>
                  {selectedClass?.archivedAt !== null && selectedClass && (
                    <p className="mt-1 text-base text-tc-ash">Lớp này đã lưu trữ, máy chủ sẽ không nhận bài mới cho lớp này.</p>
                  )}
                  {validation.errors.classId && (
                    <p role="alert" className={FIELD_ERROR}>
                      <AlertTriangle className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{validation.errors.classId}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* 2. Tiêu đề bài giao & Chọn game */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                <div className="min-w-0 sm:col-span-7">
                  <TcTextInput
                    id="assign-lesson-title"
                    label="Tiêu đề bài giao (bắt buộc)"
                    hint={`${title.trim().length}/${MAX_LESSON_TITLE_LENGTH} ký tự`}
                    error={validation.errors.title}
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      setNotice(null);
                    }}
                    placeholder="Ví dụ: Ôn tập từ vựng Động vật - Tuần 3"
                  />
                </div>

                <div className="min-w-0 sm:col-span-5">
                  <label htmlFor="assign-game-select" className={FIELD_LABEL}>
                    Game / chế độ luyện
                  </label>
                  <select id="assign-game-select" value={gameId} onChange={(e) => setGameId(e.target.value as LessonGameId)} className={SELECT}>
                    {LESSON_GAME_OPTIONS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                  {validation.errors.gameId && (
                    <p role="alert" className={FIELD_ERROR}>
                      <AlertTriangle className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{validation.errors.gameId}</span>
                    </p>
                  )}
                  {gameId === 'chiemo' && (
                    <div className="mt-2">
                      <label htmlFor="assign-field-minutes" className={FIELD_LABEL}>
                        Thời lượng trận
                      </label>
                      <select id="assign-field-minutes" value={fieldMinutes} onChange={(e) => setFieldMinutes(Number(e.target.value))} className={SELECT}>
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
                      <p className="text-base font-semibold text-tc-ink sm:col-span-2">{CHESS_LESSON_NOTE}</p>
                      <div className="min-w-0">
                        <label htmlFor="assign-chess-minutes" className="mb-1 block text-base font-semibold text-tc-ink">
                          Thời lượng ván
                        </label>
                        <select
                          id="assign-chess-minutes"
                          value={chessMinutes}
                          onChange={(e) => setChessMinutes(Number(e.target.value))}
                          className="min-h-[44px] h-tc-input w-full min-w-0 rounded-tc-input border border-tc-line-input bg-tc-card px-3 text-base text-tc-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                        >
                          {CHESS_LESSON_MINUTE_CHOICES.map((m) => (
                            <option key={m} value={m}>
                              {m} phút
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="min-w-0">
                        <label htmlFor="assign-chess-level" className="mb-1 block text-base font-semibold text-tc-ink">
                          Mức máy
                        </label>
                        <select
                          id="assign-chess-level"
                          value={chessLevel}
                          onChange={(e) => setChessLevel(Number(e.target.value))}
                          className="min-h-[44px] h-tc-input w-full min-w-0 rounded-tc-input border border-tc-line-input bg-tc-card px-3 text-base text-tc-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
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

              {/* 3. Chọn chủ đề bằng TopicSelector (bắt buộc). Lỗi chỉ hiện sau khi bấm Giao bài
                  hoặc sau khi rời khỏi ô chủ đề, không hiện ngay khi mở trang. */}
              <div
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setTopicTouched(true);
                }}
              >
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
                              canRetry: res.error.code !== 'bad_request' && res.error.code !== 'archived',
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
                {showTopicError && (
                  <p role="alert" data-topic-error className={FIELD_ERROR}>
                    <AlertTriangle className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{validation.errors.topicId}</span>
                  </p>
                )}
              </div>

              {/* 4. Xem trước số từ */}
              <div className="space-y-2 rounded-tc-card border border-tc-line bg-tc-paper p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-base">
                  <span className="font-semibold text-tc-ink">Xem trước từ vựng sẽ chụp vào bài</span>
                  <span className="font-semibold tabular-nums text-tc-ink">
                    {selectedWords.length}/{MAX_LESSON_WORDS} từ
                  </span>
                </div>

                {selectedWords.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedWords.slice(0, 6).map((w) => (
                      <span key={w.id} className="inline-flex max-w-full items-center gap-1 rounded-tc-chip border border-tc-line bg-tc-card px-2.5 py-1 text-base text-tc-ink">
                        <strong className="font-semibold">{w.en || '(thiếu)'}</strong>
                        <span className="text-tc-ash">– {w.vi || '(thiếu)'}</span>
                      </span>
                    ))}
                    {selectedWords.length > 6 && (
                      <span className="inline-flex items-center px-2 py-1 text-base text-tc-ash">+{selectedWords.length - 6} từ nữa</span>
                    )}
                  </div>
                )}

                {validation.errors.words && (
                  <p role="alert" className={FIELD_ERROR}>
                    <AlertTriangle className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{validation.errors.words}</span>
                  </p>
                )}
              </div>

              {actionError && (
                <p role="alert" className="flex items-start gap-2 rounded-tc-card border-2 border-tc-ink bg-tc-card px-3.5 py-2.5 text-base font-semibold text-tc-ink">
                  <AlertTriangle className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{actionError}</span>
                </p>
              )}

              {notice && (
                <div role="status" aria-live="polite" className="flex flex-wrap items-center justify-between gap-3 rounded-tc-card border border-tc-line bg-tc-paper px-3.5 py-2.5 text-base text-tc-ink">
                  <p className="flex min-w-0 flex-1 items-start gap-2">
                    <Check className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{notice}</span>
                  </p>
                  <Link href={buildHomeReportHref(isApiMode ? classId : undefined)} className={tcButtonClasses({ variant: 'secondary' })}>
                    <BarChart3 className="h-4 w-4" aria-hidden="true" />
                    <span>Xem kết quả</span>
                  </Link>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                <TcButton type="submit" loading={submitting} loadingLabel="Đang giao bài...">
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>Giao bài</span>
                </TcButton>
              </div>
            </form>
          </TcCard>

          {/* Danh sách Bài đã giao của lớp */}
          <TcCard as="section" aria-labelledby="assigned-lessons-heading" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <BookOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
                <h2 id="assigned-lessons-heading" className="break-words text-lg font-semibold">
                  Bài đã giao của {currentClassName} ({activeClassLessons.length})
                </h2>
              </div>

              {archivedClassLessons.length > 0 && (
                <TcButton variant="secondary" onClick={() => setShowArchived((v) => !v)}>
                  <Archive className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {showArchived ? `Xem bài đang mở (${activeClassLessons.length})` : `Đã lưu trữ (${archivedClassLessons.length})`}
                  </span>
                </TcButton>
              )}
            </div>

            {isApiMode && lessonsLoading ? (
              <TcListState kind="loading" message="Đang tải bài đã giao của lớp..." />
            ) : isApiMode && lessonsError ? (
              <TcListState kind="error" title={lessonsError.message} message="Kiểm tra mạng rồi bấm Thử lại." retryLabel="Thử lại" onRetry={() => setReloadTick((n) => n + 1)} />
            ) : visibleLessons.length === 0 ? (
              <TcListState
                kind="empty"
                title={showArchived ? 'Chưa có bài nào trong mục lưu trữ.' : `Chưa có bài nào được giao cho ${currentClassName}.`}
                message={showArchived ? 'Bài bạn lưu trữ sẽ hiện ở đây.' : 'Điền biểu mẫu ở trên rồi bấm "Giao bài".'}
              />
            ) : (
              <ul className="divide-y divide-tc-line rounded-tc-card border border-tc-line">
                {visibleLessons.map((lesson) => {
                  const isArchived = archivedIds.has(lesson.id);
                  return (
                    <li key={lesson.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex max-w-full items-center rounded-tc-chip border border-tc-line bg-tc-paper px-2.5 py-0.5 text-base text-tc-ink">
                            {lesson.topicName}
                          </span>
                          <span className="inline-flex max-w-full items-center rounded-tc-chip border border-tc-line bg-tc-card px-2.5 py-0.5 text-base text-tc-ink">
                            {getLessonGameLabel(lesson.gameId)}
                          </span>
                        </div>

                        <p className="break-words text-base font-semibold text-tc-ink">{lesson.title}</p>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base text-tc-ash">
                          <span>{lesson.words.length} từ</span>
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="h-4 w-4" aria-hidden="true" />
                            <span>Ngày giao: {formatDateVi(lesson.taughtAt)}</span>
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {!isArchived ? (
                          <TcButton variant="secondary" loading={archivingId === lesson.id} loadingLabel="Đang lưu trữ..." onClick={() => void handleArchive(lesson.id)}>
                            <Archive className="h-4 w-4" aria-hidden="true" />
                            <span>Lưu trữ</span>
                          </TcButton>
                        ) : !isApiMode ? (
                          <TcButton variant="secondary" onClick={() => handleRestore(lesson.id)}>
                            <RotateCcw className="h-4 w-4" aria-hidden="true" />
                            <span>Khôi phục</span>
                          </TcButton>
                        ) : (
                          <span className="inline-flex items-center rounded-tc-chip border border-tc-line bg-tc-paper px-3 py-1 text-base text-tc-ash">Đã lưu trữ</span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </TcCard>
        </>
      )}
    </TutorShell>
  );
}
