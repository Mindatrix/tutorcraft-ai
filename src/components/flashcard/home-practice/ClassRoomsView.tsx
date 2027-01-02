'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { tutorSignInHref } from '../../auth/safeNext';
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Bot,
  Info,
  LogIn,
  RotateCcw,
  Swords,
  User,
} from 'lucide-react';
import {
  resolveHomePracticeSourceMode,
  type HomePracticeDataError,
} from './data-source';
import { FIXTURE_CLASS_CODE } from './fixtures';
import { createRoomDataSource, FIXTURE_CLASS_ROOMS } from './room-data-source';
import {
  getDuelGameLabel,
  getRoomCancelReasonMessage,
  type ClassRoomSummary,
  type RoomApiError,
  type RoomStatus,
} from './room-types';
import {
  TUTOR_WORKSPACE_HREF,
  createTutorHomePracticeDataSource,
  type TutorClassItem,
} from './tutor-data-source';

type FilterTab = 'all' | 'open' | 'finished';

function formatTimeVi(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Chưa rõ';
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} ${dd}/${mo}`;
}

function getStatusMeta(status: RoomStatus): { label: string; cls: string } {
  switch (status) {
    case 'playing':
      return {
        label: 'Đang chơi',
        cls: 'border-tc-success bg-tc-success-surface text-tc-success',
      };
    case 'waiting':
    case 'ready':
      return {
        label: 'Chờ sẵn sàng',
        cls: 'border-tc-sea-line bg-tc-sea-surface text-tc-sea-text',
      };
    case 'finished':
      return {
        label: 'Vừa xong',
        cls: 'border-tc-line-strong bg-tc-paper text-tc-ash',
      };
    case 'cancelled':
    case 'expired':
      return {
        label: 'Đã hủy',
        cls: 'border-tc-danger bg-tc-danger-surface text-tc-danger',
      };
  }
}

export default function ClassRoomsView() {
  const searchParams = useSearchParams();
  // N2: the sign-in button brings the tutor back to this page (next=, own paths only).
  const pathname = usePathname();
  const signInQuery = searchParams.toString();
  const signInHref = tutorSignInHref(`${pathname}${signInQuery ? `?${signInQuery}` : ''}`);
  const sourceMode = resolveHomePracticeSourceMode(searchParams.get('source'));
  const isApiMode = sourceMode === 'api';

  const [filter, setFilter] = useState<FilterTab>('all');
  const [classes, setClasses] = useState<TutorClassItem[]>([]);
  const requestedClassId = (
    searchParams.get('classId') ??
    searchParams.get('class') ??
    ''
  ).trim();
  const [selectedClassId, setSelectedClassId] = useState(requestedClassId);
  const [classesLoading, setClassesLoading] = useState<boolean>(isApiMode);
  const [classesError, setClassesError] =
    useState<HomePracticeDataError | null>(null);

  const [rooms, setRooms] = useState<readonly ClassRoomSummary[]>(
    isApiMode ? [] : FIXTURE_CLASS_ROOMS,
  );
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [roomsError, setRoomsError] = useState<RoomApiError | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!isApiMode) return;
    let cancelled = false;
    const tutorDs = createTutorHomePracticeDataSource('api');
    queueMicrotask(() => {
      if (cancelled) return;
      setClassesLoading(true);
      setClassesError(null);
      void tutorDs.loadClasses().then((res) => {
        if (cancelled) return;
        setClassesLoading(false);
        if (!res.ok) {
          setClassesError(res.error);
          setClasses([]);
          return;
        }
        setClasses(res.classes);
        const firstActive =
          res.classes.find((c) => c.archivedAt === null) ?? res.classes[0];
        setSelectedClassId((prev) =>
          prev && res.classes.some((c) => c.id === prev)
            ? prev
            : (firstActive?.id ?? ''),
        );
      });
    });
    return () => {
      cancelled = true;
    };
  }, [isApiMode, reloadTick]);

  useEffect(() => {
    if (!isApiMode || !selectedClassId) return;
    let cancelled = false;
    const roomDs = createRoomDataSource('api');
    queueMicrotask(() => {
      if (cancelled) return;
      setRoomsLoading(true);
      setRoomsError(null);
      void roomDs.listClassRooms(selectedClassId).then((res) => {
        if (cancelled) return;
        setRoomsLoading(false);
        if (!res.ok) {
          setRoomsError(res.error);
          setRooms([]);
          return;
        }
        setRooms(res.data);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [isApiMode, selectedClassId, reloadTick]);

  const filteredRooms = useMemo(() => {
    if (filter === 'open') {
      return rooms.filter(
        (r) =>
          r.status === 'waiting' ||
          r.status === 'ready' ||
          r.status === 'playing',
      );
    }
    if (filter === 'finished') {
      return rooms.filter((r) => r.status === 'finished');
    }
    return rooms;
  }, [rooms, filter]);

  const openCount = rooms.filter(
    (r) =>
      r.status === 'waiting' || r.status === 'ready' || r.status === 'playing',
  ).length;
  const finishedCount = rooms.filter((r) => r.status === 'finished').length;
  const classTitle = isApiMode
    ? (classes.find((c) => c.id === selectedClassId)?.name ?? 'Chưa chọn lớp')
    : `Lớp ${FIXTURE_CLASS_CODE}`;

  return (
    <div className="min-h-[100dvh] bg-tc-paper text-tc-ink antialiased">
      {/* Header cố định nền sáng */}
      <header className="sticky top-0 z-30 border-b border-tc-line bg-tc-card">
        <div className="mx-auto flex min-h-[56px] max-w-[1040px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Link
              href={TUTOR_WORKSPACE_HREF}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-3.5 text-base font-semibold text-tc-ink hover:bg-tc-paper"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Về Bàn làm việc</span>
            </Link>
            <Link
              href="/flashcard-demo"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-3 text-base font-semibold text-tc-ink hover:bg-tc-paper"
            >
              <span>Thư viện</span>
            </Link>
            {/* Nút quay về (02/01/2027): the tutor's class list, always shown. */}
            <Link
              href="/tutor/classes"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-3 text-base font-semibold text-tc-ink hover:bg-tc-paper"
              data-rooms-classes
            >
              <span>Lớp của tôi</span>
            </Link>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold uppercase tracking-wider text-tc-sea-text">
                Gia sư · Phòng 1-1
              </p>
              <p className="truncate text-sm font-bold text-tc-ink">
                Phòng của {classTitle}
              </p>
            </div>
          </div>

          <Link
            href={
              isApiMode
                ? '/flashcard-demo/dau-voi-ban?source=api'
                : '/flashcard-demo/dau-voi-ban'
            }
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-tc-accent px-3.5 text-base font-bold text-tc-on-accent hover:bg-tc-accent"
          >
            <Swords className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Thử màn Đấu với bạn</span>
            <span className="sm:hidden">Đấu 1-1</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1040px] space-y-5 px-3 py-5 sm:px-6 sm:py-7">
        {/* Nhãn rõ dữ liệu mẫu (chỉ khi không có ?source=api) */}
        {!isApiMode && (
          <div
            role="status"
            className="flex items-start gap-2.5 border border-tc-sea-line bg-tc-sea-surface px-4 py-3 text-xs font-semibold text-tc-ink sm:text-sm"
          >
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-tc-sea-text"
              aria-hidden="true"
            />
            <p className="break-words">
              <strong className="text-tc-sea-text">
                Dữ liệu mẫu — chưa nối máy chủ.
              </strong>{' '}
              Bảng hiển thị các phòng 1-1 đang mở và vừa xong của lớp; phòng đấu
              với máy luôn ghi rõ <strong>Bạn Máy (Bot)</strong>.
            </p>
          </div>
        )}

        {isApiMode && classesLoading ? (
          <section
            role="status"
            className="border border-tc-line bg-tc-card p-6 text-center text-sm font-semibold text-tc-ash"
          >
            Đang tải danh sách lớp của gia sư...
          </section>
        ) : isApiMode && classesError?.code === 'unauthorized' ? (
          <section
            role="alert"
            className="space-y-4 border border-tc-sea-line bg-tc-card p-6 text-center"
          >
            <LogIn
              className="mx-auto h-8 w-8 text-tc-sea-text"
              aria-hidden="true"
            />
            <h1 className="text-lg font-bold text-tc-ink">
              Gia sư cần đăng nhập trước
            </h1>
            <p className="text-sm text-tc-ash">{classesError.message}</p>
            <Link
              href={signInHref}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-tc-accent px-5 text-sm font-bold text-tc-on-accent hover:bg-tc-accent"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Đăng nhập tại trang Gia sư</span>
            </Link>
          </section>
        ) : isApiMode && classesError ? (
          <section
            role="alert"
            className="space-y-3 border border-tc-danger bg-tc-danger-surface p-5 text-center"
          >
            <AlertTriangle
              className="mx-auto h-7 w-7 text-tc-danger"
              aria-hidden="true"
            />
            <p className="text-sm font-bold text-tc-danger">
              {classesError.message}
            </p>
            <button
              type="button"
              onClick={() => setReloadTick((n) => n + 1)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-5 text-xs font-bold text-tc-on-accent"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Thử lại</span>
            </button>
          </section>
        ) : isApiMode && classes.length === 0 ? (
          <section className="space-y-4 border border-tc-line bg-tc-card p-6 text-center">
            <BookOpen
              className="mx-auto h-8 w-8 text-tc-sea-text"
              aria-hidden="true"
            />
            <h1 className="text-lg font-bold text-tc-ink">
              Chưa có lớp. Tạo lớp ở Lớp của tôi
            </h1>
            <Link
              href="/tutor/classes"
              className="inline-flex min-h-[44px] items-center rounded-full bg-tc-accent px-5 text-sm font-bold text-tc-on-accent hover:bg-tc-accent"
            >
              Mở Lớp của tôi
            </Link>
          </section>
        ) : (
          <>
            {isApiMode && (
              <section className="border border-tc-line bg-tc-card p-4">
                <label
                  htmlFor="class-rooms-select"
                  className="mb-1 block text-xs font-bold text-tc-ink"
                >
                  Chọn lớp học
                </label>
                <select
                  id="class-rooms-select"
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="min-h-[44px] w-full max-w-md border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </section>
            )}

            <section className="space-y-4 border border-tc-line bg-tc-card p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-base font-bold text-tc-ink sm:text-lg">
                  Danh sách phòng 1-1 của lớp ({filteredRooms.length})
                </h1>

                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['all', `Tất cả (${rooms.length})`],
                      ['open', `Đang mở (${openCount})`],
                      ['finished', `Vừa xong (${finishedCount})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={filter === key}
                      onClick={() => setFilter(key)}
                      className={`min-h-[44px] rounded-full border px-3.5 text-xs font-bold ${
                        filter === key
                          ? 'border-tc-line-strong bg-tc-accent text-tc-on-accent'
                          : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {isApiMode && roomsLoading ? (
                <p
                  role="status"
                  aria-live="polite"
                  className="py-6 text-center text-sm text-tc-ash"
                >
                  Đang tải danh sách phòng của lớp...
                </p>
              ) : isApiMode && roomsError ? (
                <div
                  role="alert"
                  className="space-y-2 border border-tc-danger bg-tc-danger-surface p-4 text-center text-xs font-semibold text-tc-danger"
                >
                  <p>{roomsError.message}</p>
                  <button
                    type="button"
                    onClick={() => setReloadTick((n) => n + 1)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-4 text-xs font-bold text-tc-on-accent"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Thử lại</span>
                  </button>
                </div>
              ) : filteredRooms.length === 0 ? (
                <div className="space-y-1 py-6 text-center">
                  <p className="text-sm font-semibold text-tc-ink">
                    Chưa có phòng 1-1 nào trong mục này.
                  </p>
                  <p className="text-xs text-tc-ash">
                    Khi học sinh tạo phòng đấu 1-1 trong lớp, danh sách sẽ hiện tại đây.
                  </p>
                </div>
              ) : (
                <>
                  <ul
                    aria-label="Danh sách phòng 1-1"
                    className="space-y-3 sm:hidden"
                  >
                    {filteredRooms.map((r) => {
                      const statusMeta = getStatusMeta(r.status);
                      const [p1, p2] = r.players;
                      return (
                        <li
                          key={r.id}
                          className="space-y-2 border border-tc-line bg-tc-card p-3.5 text-xs"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="block text-sm font-bold text-tc-ink">
                                {r.lessonTitle}
                              </span>
                              <span className="block text-xs text-tc-ash">
                                {r.topicName} · {r.questionCount} câu
                              </span>
                            </div>
                            <span
                              className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusMeta.cls}`}
                            >
                              {statusMeta.label}
                            </span>
                          </div>
                          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 border-t border-tc-line pt-2">
                            <dt className="font-semibold text-tc-ash">
                              Trò chơi
                            </dt>
                            <dd className="font-semibold text-tc-ink">
                              {getDuelGameLabel(r.game)}
                            </dd>
                            <dt className="font-semibold text-tc-ash">
                              Hai người chơi
                            </dt>
                            <dd>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 font-bold text-tc-ink">
                                  <User
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  <span>{p1?.nickname}</span>
                                </span>
                                <span className="text-tc-ash">vs</span>
                                <span className="inline-flex items-center gap-1 font-bold text-tc-ink">
                                  {p2?.isBot ? (
                                    <Bot
                                      className="h-4 w-4 text-tc-sea-text"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <User
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span>
                                    {p2?.nickname}
                                    {p2?.isBot ? ' (Máy)' : ''}
                                  </span>
                                </span>
                              </div>
                            </dd>
                            <dt className="font-semibold text-tc-ash">
                              Tỷ số
                            </dt>
                            <dd className="font-bold tabular-nums text-tc-ink">
                              {p1?.correct ?? 0} – {p2?.correct ?? 0}
                              {r.status === 'finished' && (
                                <span className="ml-2 font-semibold text-tc-success">
                                  {r.winnerSeat === 1
                                    ? `(Thắng: ${p1?.nickname ?? 'Ghế 1'})`
                                    : r.winnerSeat === 2
                                      ? `(Thắng: ${p2?.nickname ?? 'Ghế 2'})`
                                      : r.winnerSeat === null
                                        ? '(Hòa)'
                                        : ''}
                                </span>
                              )}
                            </dd>
                            <dt className="font-semibold text-tc-ash">
                              Thời gian
                            </dt>
                            <dd className="tabular-nums text-tc-ash">
                              {formatTimeVi(r.finishedAt ?? r.createdAt)}
                            </dd>
                          </dl>
                          {(r.status === 'cancelled' ||
                            r.status === 'expired') &&
                            r.cancelReason && (
                              <p className="break-words text-xs text-tc-danger">
                                {getRoomCancelReasonMessage(r.cancelReason)}
                              </p>
                            )}
                        </li>
                      );
                    })}
                  </ul>
                  <div className="hidden overflow-x-auto border border-tc-line sm:block">
            <table className="w-full min-w-[580px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-tc-line bg-tc-paper text-tc-ash">
                  <th className="px-3 py-2.5 font-bold">Bài học & Chủ đề</th>
                  <th className="px-3 py-2.5 font-bold">Trò chơi</th>
                  <th className="px-3 py-2.5 font-bold">Hai người chơi</th>
                  <th className="px-3 py-2.5 font-bold">Tỷ số</th>
                  <th className="px-3 py-2.5 font-bold">Trạng thái</th>
                  <th className="px-3 py-2.5 font-bold">Thời gian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-tc-line">
                {filteredRooms.map((r) => {
                  const statusMeta = getStatusMeta(r.status);
                  const [p1, p2] = r.players;
                  return (
                    <tr key={r.id} className="bg-tc-card">
                      <td className="px-3 py-3">
                        <span className="block font-bold text-tc-ink">
                          {r.lessonTitle}
                        </span>
                        <span className="block text-[11px] text-tc-ash">
                          {r.topicName} · {r.questionCount} câu
                        </span>
                      </td>
                      <td className="px-3 py-3 font-semibold text-tc-ink">
                        {getDuelGameLabel(r.game)}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 font-bold text-tc-ink">
                            <User className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{p1?.nickname}</span>
                          </span>
                          <span className="text-tc-ash">vs</span>
                          <span className="inline-flex items-center gap-1 font-bold text-tc-ink">
                            {p2?.isBot ? (
                              <Bot
                                className="h-4 w-4 text-tc-sea-text"
                                aria-hidden="true"
                              />
                            ) : (
                              <User
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            )}
                            <span>
                              {p2?.nickname}
                              {p2?.isBot ? ' (Máy)' : ''}
                            </span>
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-bold tabular-nums text-tc-ink">
                        {p1?.correct ?? 0} – {p2?.correct ?? 0}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusMeta.cls}`}
                        >
                          {statusMeta.label}
                        </span>
                        {r.status === 'finished' && (
                          <span className="mt-1 block text-[11px] font-semibold text-tc-success">
                            {r.winnerSeat === 1
                              ? `Thắng: ${p1?.nickname ?? 'Ghế 1'}`
                              : r.winnerSeat === 2
                                ? `Thắng: ${p2?.nickname ?? 'Ghế 2'}`
                                : r.winnerSeat === null
                                  ? 'Hòa'
                                  : ''}
                          </span>
                        )}
                        {(r.status === 'cancelled' || r.status === 'expired') &&
                          r.cancelReason && (
                            <span className="mt-1 block max-w-[220px] break-words text-[11px] text-tc-danger">
                              {getRoomCancelReasonMessage(r.cancelReason)}
                            </span>
                          )}
                      </td>
                      <td className="px-3 py-3 tabular-nums text-tc-ash">
                        {formatTimeVi(r.finishedAt ?? r.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
                </table>
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
