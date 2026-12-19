'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CalendarClock,
  Gamepad2,
  Info,
  LogIn,
  RotateCcw,
  Search,
  Sparkles,
  Swords,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { normalizeTopicSearch } from '../topics';
import {
  createHomePracticeDataSource,
  resolveHomePracticeSourceMode,
  type HomePracticeDataError,
} from './data-source';
import {
  FIXTURE_CLASS_CODE,
  FIXTURE_LESSONS,
  FIXTURE_NOW,
  FIXTURE_PROGRESS_BY_LESSON,
  FIXTURE_STUDENT_NAME,
} from './fixtures';
import { clearDemoHomeProgress } from './quick-practice';
import { buildDuelRoomHref } from './room-types';
// Chơi một mình từ Bài (PR S2): its own lines, added only.
import { canPlaySolo, soloPlayHref, SOLO_BUTTON_LABEL } from './solo-types';
import {
  buildHomeSuggestions,
  getLatestAccuracyPercent,
  groupByTopic,
} from './suggestions';
import type {
  HomeSuggestionKind,
  LessonProgress,
  LessonSnapshot,
} from './types';

function formatDateVi(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Chưa rõ';
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function getKindMeta(kind: HomeSuggestionKind): {
  label: string;
  badgeClass: string;
} {
  switch (kind) {
    case 'new-not-practiced':
      return {
        label: 'Bài mới học',
        badgeClass: 'border-[#005BB5]/35 bg-[#EEF5FF] text-[#004A94]',
      };
    case 'low-accuracy':
      return {
        label: 'Cần luyện thêm',
        badgeClass: 'border-[#B42318]/35 bg-[#FEF2F2] text-[#991B1B]',
      };
    case 'weak-words':
      return {
        label: 'Ôn từ yếu',
        badgeClass: 'border-[#B45309]/40 bg-[#FFF7E0] text-[#92400E]',
      };
    case 'due-review':
      return {
        label: 'Đến hạn ôn',
        badgeClass: 'border-[#1B7A43]/40 bg-[#EAF6EE] text-[#14532D]',
      };
    case 'unfinished':
      return {
        label: 'Đang làm dở',
        badgeClass: 'border-[#6D28D9]/35 bg-[#F5F3FF] text-[#5B21B6]',
      };
  }
}

interface PlaceholderModalState {
  actionLabel: string;
  lessonTitle: string;
}

export default function HomePracticeView() {
  const searchParams = useSearchParams();
  const sourceMode = resolveHomePracticeSourceMode(searchParams.get('source'));
  const isApiMode = sourceMode === 'api';

  const [searchQuery, setSearchQuery] = useState('');
  const [modal, setModal] = useState<PlaceholderModalState | null>(null);
  const [lessons, setLessons] = useState<readonly LessonSnapshot[]>(
    isApiMode ? [] : FIXTURE_LESSONS,
  );
  const [progressByLesson, setProgressByLesson] = useState<
    Readonly<Record<string, LessonProgress>>
  >(isApiMode ? {} : FIXTURE_PROGRESS_BY_LESSON);
  const [referenceNow, setReferenceNow] = useState<Date>(FIXTURE_NOW);
  const [hasCustomProgress, setHasCustomProgress] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [apiLoading, setApiLoading] = useState<boolean>(isApiMode);
  const [apiError, setApiError] = useState<HomePracticeDataError | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Nạp dữ liệu sau khi mount (an toàn SSR/hydration):
  // - demo: đọc localStorage nếu có, giữ dữ liệu mẫu ban đầu nếu chưa
  // - api: gọi GET /api/student/lessons qua HomePracticeDataSource
  useEffect(() => {
    let cancelled = false;
    const dataSource = createHomePracticeDataSource(sourceMode);

    queueMicrotask(() => {
      if (cancelled) return;
      if (sourceMode === 'api') {
        setApiLoading(true);
        setApiError(null);
      }
      void dataSource.loadLessons().then((res) => {
        if (cancelled) return;
        if (!res.ok) {
          setApiLoading(false);
          setApiError(res.error);
          setLessons([]);
          setProgressByLesson({});
          return;
        }
        setApiLoading(false);
        setApiError(null);
        setLessons(res.lessons);
        setProgressByLesson(res.progressByLessonId);
        if (sourceMode === 'api') {
          setReferenceNow(new Date());
          setHasCustomProgress(false);
        } else if (res.fromStorage) {
          setReferenceNow(new Date());
          setHasCustomProgress(true);
        } else {
          setReferenceNow(FIXTURE_NOW);
          setHasCustomProgress(false);
        }
      });
    });

    return () => {
      cancelled = true;
    };
  }, [sourceMode, reloadTick]);

  const handleResetDemoProgress = () => {
    clearDemoHomeProgress();
    setLessons(FIXTURE_LESSONS);
    setProgressByLesson(FIXTURE_PROGRESS_BY_LESSON);
    setReferenceNow(FIXTURE_NOW);
    setHasCustomProgress(false);
    setResetNotice('Đã xóa tiến độ mẫu trên trình duyệt và khôi phục dữ liệu ban đầu.');
  };

  useEffect(() => {
    if (!modal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modal]);

  const lessonById = useMemo(() => {
    const map = new Map<string, LessonSnapshot>();
    for (const l of lessons) {
      map.set(l.id, l);
    }
    return map;
  }, [lessons]);

  const suggestions = useMemo(
    () => buildHomeSuggestions(lessons, progressByLesson, referenceNow),
    [lessons, progressByLesson, referenceNow],
  );

  const filteredLessons = useMemo(() => {
    const needle = normalizeTopicSearch(searchQuery);
    if (!needle) return lessons;
    return lessons.filter((lesson) => {
      const hay = normalizeTopicSearch(`${lesson.title} ${lesson.topicName}`);
      return hay.includes(needle);
    });
  }, [lessons, searchQuery]);

  const buildQuickPracticeHref = (lessonId: string, weakOnly: boolean) => {
    const qs = new URLSearchParams({ lessonId });
    if (weakOnly) qs.set('mode', 'weak');
    if (isApiMode) qs.set('source', 'api');
    return `/flashcard-demo/luyen-nhanh?${qs.toString()}`;
  };

  const groupedLessons = useMemo(
    () => groupByTopic(filteredLessons),
    [filteredLessons],
  );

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
                Luyện lại bài ở nhà
              </p>
              <p className="truncate text-sm font-bold text-[#1D1D1F]">
                {isApiMode
                  ? 'Bài của tôi'
                  : `Bài của tôi · ${FIXTURE_STUDENT_NAME}`}
              </p>
            </div>
          </div>

          <span className="max-w-[120px] shrink-0 truncate rounded-full border border-black/15 bg-[#F5F5F7] px-3 py-1 text-xs font-bold text-[#1D1D1F] sm:max-w-none">
            {isApiMode ? 'Chế độ API' : `Lớp ${FIXTURE_CLASS_CODE}`}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-[1040px] space-y-6 px-3 py-5 sm:px-6 sm:py-7">
        {/* Nhãn rõ dữ liệu mẫu (chỉ ở chế độ demo) */}
        {!isApiMode && (
          <div
            role="status"
            className="flex flex-col gap-2.5 border border-[#B45309]/45 bg-[#FFF7E0] px-4 py-3 text-xs font-semibold text-[#1D1D1F] sm:flex-row sm:items-center sm:justify-between sm:text-sm"
          >
            <div className="flex items-start gap-2.5">
              <Info
                className="mt-0.5 h-4 w-4 shrink-0 text-[#92400E]"
                aria-hidden="true"
              />
              <p className="break-words">
                <strong className="text-[#92400E]">
                  Dữ liệu mẫu — chưa nối máy chủ.
                </strong>{' '}
                Màn hình này hiển thị dữ liệu giả của học sinh{' '}
                <strong>{FIXTURE_STUDENT_NAME}</strong>
                {hasCustomProgress
                  ? ' (đã cập nhật theo lượt Luyện nhanh của em).'
                  : ' để xem trước giao diện và 5 luật đề xuất.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetDemoProgress}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#92400E]/45 bg-white px-3.5 text-xs font-bold text-[#92400E] hover:bg-[#FEF3C7]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Xóa tiến độ mẫu</span>
            </button>
          </div>
        )}

        {resetNotice && (
          <p
            role="status"
            aria-live="polite"
            className="border border-[#1B7A43]/40 bg-[#EAF6EE] px-4 py-2.5 text-xs font-semibold text-[#14532D]"
          >
            {resetNotice}
          </p>
        )}

        {/* Trạng thái tải / lỗi / trống ở chế độ API */}
        {isApiMode && apiLoading ? (
          <section
            role="status"
            className="border border-black/15 bg-white p-6 text-center text-sm font-semibold text-[#515154]"
          >
            Đang tải bài học và tiến độ của em...
          </section>
        ) : isApiMode && apiError?.code === 'unauthorized' ? (
          <section
            role="alert"
            className="space-y-4 border border-[#005BB5]/35 bg-white p-6 text-center"
          >
            <LogIn
              className="mx-auto h-8 w-8 text-[#005BB5]"
              aria-hidden="true"
            />
            <h1 className="text-lg font-bold text-[#1D1D1F]">
              Đăng nhập bằng mã lớp trước
            </h1>
            <p className="mx-auto max-w-md text-sm text-[#515154]">
              {apiError.message}
            </p>
            <Link
              href="/student/login"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#005BB5] px-5 text-sm font-bold text-white hover:bg-[#004A94]"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Đăng nhập học sinh</span>
            </Link>
          </section>
        ) : isApiMode && apiError ? (
          <section
            role="alert"
            className="space-y-3 border border-[#B42318]/40 bg-[#FEF2F2] p-5 text-center"
          >
            <AlertTriangle
              className="mx-auto h-7 w-7 text-[#991B1B]"
              aria-hidden="true"
            />
            <p className="text-sm font-bold text-[#991B1B]">
              {apiError.message}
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
        ) : isApiMode && lessons.length === 0 ? (
          <section className="space-y-2 border border-black/15 bg-white p-6 text-center">
            <BookOpen
              className="mx-auto h-8 w-8 text-[#005BB5]"
              aria-hidden="true"
            />
            <h1 className="text-lg font-bold text-[#1D1D1F]">
              Gia sư chưa bật Luyện ở nhà hoặc chưa giao bài
            </h1>
            <p className="mx-auto max-w-md text-sm text-[#515154]">
              Khi thầy/cô bật Luyện ở nhà và giao bài cho lớp, bài của em sẽ
              hiện ngay tại đây.
            </p>
          </section>
        ) : (
          <>

        {/* KHU 1: ĐỀ XUẤT CHO BẠN */}
        <section
          aria-labelledby="home-suggestions-heading"
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles
                className="h-5 w-5 shrink-0 text-[#005BB5]"
                aria-hidden="true"
              />
              <h1
                id="home-suggestions-heading"
                className="text-lg font-bold text-[#1D1D1F] sm:text-xl"
              >
                Đề xuất cho bạn ({suggestions.length})
              </h1>
            </div>
            <p className="text-xs font-medium text-[#515154]">
              Sắp theo thứ tự nên ôn trước
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {suggestions.map((sug) => {
              const lesson = lessonById.get(sug.lessonId);
              if (!lesson) return null;
              const kindMeta = getKindMeta(sug.kind);

              return (
                <article
                  key={`${sug.kind}-${sug.lessonId}`}
                  className="flex min-w-0 flex-col justify-between gap-4 border border-black/15 bg-white p-4 sm:p-5"
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${kindMeta.badgeClass}`}
                      >
                        {kindMeta.label}
                      </span>
                      <span className="inline-flex items-center rounded-full border border-black/15 bg-[#F5F5F7] px-2.5 py-0.5 text-xs font-semibold text-[#1D1D1F]">
                        {sug.topicName}
                      </span>
                      <span className="text-xs font-semibold text-[#515154]">
                        {lesson.words.length} từ
                      </span>
                    </div>

                    <h2 className="break-words text-base font-bold text-[#1D1D1F]">
                      {lesson.title}
                    </h2>

                    <p className="text-sm leading-relaxed text-[#3A3A3C]">
                      {sug.reason}
                    </p>

                    {sug.kind === 'weak-words' &&
                      sug.weakWords &&
                      sug.weakWords.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {sug.weakWords.map((w) => (
                            <span
                              key={w.wordId}
                              className="inline-flex items-center gap-1 rounded border border-[#B45309]/30 bg-[#FFF7E0] px-2 py-1 text-xs font-semibold text-[#1D1D1F]"
                            >
                              <span>{w.en}</span>
                              {w.vi && (
                                <span className="font-normal text-[#515154]">
                                  ({w.vi})
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                      )}
                  </div>

                  {/* 3 nút hành động: Luyện nhanh chạy thật, 2 nút còn lại giữ khung */}
                  <div className="flex flex-wrap gap-2 border-t border-black/10 pt-3">
                    <Link
                      href={buildQuickPracticeHref(
                        lesson.id,
                        sug.kind === 'weak-words',
                      )}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#005BB5] px-3.5 text-xs font-bold text-white hover:bg-[#004A94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005BB5] focus-visible:ring-offset-2"
                    >
                      <Zap className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Luyện nhanh</span>
                    </Link>
                    {(() => {
                      const duelHref = buildDuelRoomHref(
                        lesson.id,
                        lesson.gameId,
                        sourceMode,
                      );
                      if (!duelHref) return null;
                      return (
                        <Link
                          href={duelHref}
                          aria-label={`Đấu với bạn bài ${lesson.title}`}
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full border border-[#005BB5] bg-[#EEF5FF] px-3.5 text-xs font-bold text-[#004A94] hover:bg-[#DCEBFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005BB5] focus-visible:ring-offset-2"
                        >
                          <Swords
                            className="h-4 w-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Đấu với bạn</span>
                        </Link>
                      );
                    })()}
                    {/* Chơi một mình (PR S2): 3 game một người, cờ bật, Bài ≥ 4 từ; còn lại giữ khung cũ */}
                    {canPlaySolo(lesson, sourceMode) && soloPlayHref(lesson.id) ? (
                      <Link
                        href={soloPlayHref(lesson.id)!}
                        aria-label={`${SOLO_BUTTON_LABEL} bài ${lesson.title}`}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full border border-[#1D1D1F] bg-white px-3.5 text-xs font-bold text-[#1D1D1F] hover:bg-[#F5F5F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005BB5] focus-visible:ring-offset-2"
                      >
                        <Gamepad2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{SOLO_BUTTON_LABEL}</span>
                      </Link>
                    ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setModal({
                          actionLabel: 'Chơi game (đấu máy)',
                          lessonTitle: lesson.title,
                        })
                      }
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full border border-[#1D1D1F] bg-white px-3.5 text-xs font-bold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                    >
                      <Gamepad2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Chơi game (đấu máy)</span>
                    </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setModal({
                          actionLabel: 'Tạo phòng',
                          lessonTitle: lesson.title,
                        })
                      }
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-black/25 bg-white px-3.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                    >
                      <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Tạo phòng</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* KHU 2: BÀI CỦA TÔI (NHÓM THEO CHỦ ĐỀ) */}
        <section
          aria-labelledby="my-lessons-heading"
          className="space-y-4 border border-black/15 bg-white p-4 sm:p-6"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <BookOpen
                className="h-5 w-5 shrink-0 text-[#005BB5]"
                aria-hidden="true"
              />
              <h2
                id="my-lessons-heading"
                className="text-lg font-bold text-[#1D1D1F]"
              >
                Bài của tôi ({filteredLessons.length})
              </h2>
            </div>

            <div className="relative w-full sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#515154]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Tìm bài học theo tên hoặc chủ đề"
                placeholder="Tìm bài hoặc chủ đề (vd: dong vat)..."
                className="min-h-[44px] w-full rounded-full border border-black/25 bg-white pl-9 pr-11 text-base text-[#1D1D1F] placeholder:text-[#59595E] focus:border-[#005BB5] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa từ khóa tìm bài"
                  className="absolute right-0 top-1/2 inline-flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-full text-[#3A3A3C] hover:bg-black/5"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {groupedLessons.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#515154]">
              Không tìm thấy bài học nào khớp với &ldquo;{searchQuery}&rdquo;.
            </p>
          ) : (
            <div className="space-y-5">
              {groupedLessons.map((group) => (
                <div key={group.topicId} className="space-y-2">
                  <div className="flex items-center justify-between border-b border-black/15 pb-1.5">
                    <h3 className="text-sm font-bold text-[#004A94]">
                      {group.topicName}
                    </h3>
                    <span className="text-xs font-semibold text-[#515154]">
                      {group.items.length} bài
                    </span>
                  </div>

                  <ul className="divide-y divide-black/10 border border-black/10">
                    {group.items.map((lesson) => {
                      const prog = progressByLesson[lesson.id];
                      const acc = getLatestAccuracyPercent(prog);

                      return (
                        <li
                          key={lesson.id}
                          className="flex flex-col gap-2 bg-white px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="break-words text-sm font-bold text-[#1D1D1F]">
                              {lesson.title}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#515154]">
                              <span className="font-semibold text-[#1D1D1F]">
                                {lesson.topicName}
                              </span>
                              <span>{lesson.words.length} từ</span>
                              <span className="inline-flex items-center gap-1">
                                <CalendarClock
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>Học ngày {formatDateVi(lesson.taughtAt)}</span>
                              </span>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-bold tabular-nums ${
                                acc === null
                                  ? 'border-black/20 bg-[#F5F5F7] text-[#3A3A3C]'
                                  : acc < 70
                                    ? 'border-[#B42318]/35 bg-[#FEF2F2] text-[#991B1B]'
                                    : 'border-[#1B7A43]/35 bg-[#EAF6EE] text-[#14532D]'
                              }`}
                            >
                              {acc !== null ? `Gần nhất: ${acc}%` : 'Chưa luyện'}
                            </span>
                            <Link
                              href={buildQuickPracticeHref(lesson.id, false)}
                              className="inline-flex min-h-[44px] items-center rounded-full border border-[#1D1D1F] bg-white px-3.5 text-xs font-bold text-[#1D1D1F] hover:bg-[#F5F5F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005BB5] focus-visible:ring-offset-2"
                            >
                              Luyện nhanh
                            </Link>
                            {(() => {
                              const duelHref = buildDuelRoomHref(
                                lesson.id,
                                lesson.gameId,
                                sourceMode,
                              );
                              if (!duelHref) return null;
                              return (
                                <Link
                                  href={duelHref}
                                  aria-label={`Đấu với bạn bài ${lesson.title}`}
                                  className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-[#005BB5] bg-[#EEF5FF] px-3.5 text-xs font-bold text-[#004A94] hover:bg-[#DCEBFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005BB5] focus-visible:ring-offset-2"
                                >
                                  <Swords
                                    className="h-3.5 w-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>Đấu với bạn</span>
                                </Link>
                              );
                            })()}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
          </>
        )}
      </main>

      {/* Modal thông báo khung "Sẽ nối ở bước sau" */}
      {modal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="home-placeholder-modal-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
        >
          <div className="w-full max-w-md border border-black/15 bg-white p-5 text-[#1D1D1F] shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <h2
                id="home-placeholder-modal-title"
                className="text-base font-bold text-[#1D1D1F]"
              >
                Sẽ nối ở bước sau
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Đóng thông báo"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[#3A3A3C] hover:bg-black/5"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#3A3A3C]">
              Nút <strong>{modal.actionLabel}</strong> cho bài{' '}
              <strong>&ldquo;{modal.lessonTitle}&rdquo;</strong> là khung xem
              trước trên dữ liệu mẫu. Tính năng chạy thật sẽ được nối khi hoàn
              thiện máy chủ ở bước S1.
            </p>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="inline-flex min-h-[44px] items-center rounded-full bg-[#1D1D1F] px-5 text-xs font-bold text-white hover:opacity-95"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
