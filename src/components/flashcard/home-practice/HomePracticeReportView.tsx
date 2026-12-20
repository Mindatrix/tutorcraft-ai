'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { tutorSignInHref } from '../../auth/safeNext';
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  Award,
  BookOpen,
  Download,
  Info,
  LogIn,
  RotateCcw,
  Users,
} from 'lucide-react';
import {
  resolveHomePracticeSourceMode,
  type HomePracticeDataError,
} from './data-source';
// Chơi một mình từ Bài (PR S3, Q9): the solo label under a student's attempts, added only.
import { soloReportLabel } from './attempt-sources';
import {
  FIXTURE_CLASS_CODE,
  FIXTURE_CLASS_SETTINGS,
  FIXTURE_CLASS_STUDENTS,
  FIXTURE_LESSONS,
  FIXTURE_NOW,
  FIXTURE_PROGRESS_BY_STUDENT,
} from './fixtures';
import {
  buildHomePracticeReport,
  formatHomePracticeReportCsv,
  toCalendarDayKey,
} from './home-report';
import {
  TUTOR_WORKSPACE_HREF,
  createTutorHomePracticeDataSource,
  type TutorClassItem,
} from './tutor-data-source';
import type {
  HomePracticeStudentRef,
  LessonProgress,
  LessonSnapshot,
} from './types';

type SortKey =
  | 'label'
  | 'practicedLessonCount'
  | 'accuracyPercent'
  | 'streakDays'
  | 'lastPracticedAt';

function formatShortDateVi(iso: string | null): string {
  if (!iso) return 'Chưa luyện';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Chưa luyện';
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

export default function HomePracticeReportView() {
  const searchParams = useSearchParams();
  // N2: the sign-in button brings the tutor back to this page (next=, own paths only).
  const pathname = usePathname();
  const signInQuery = searchParams.toString();
  const signInHref = tutorSignInHref(`${pathname}${signInQuery ? `?${signInQuery}` : ''}`);
  const sourceMode = resolveHomePracticeSourceMode(searchParams.get('source'));
  const isApiMode = sourceMode === 'api';

  const [homePracticeEnabled, setHomePracticeEnabled] = useState(
    FIXTURE_CLASS_SETTINGS.homePracticeEnabled,
  );
  const [sortKey, setSortKey] = useState<SortKey>('practicedLessonCount');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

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

  const [resultsLoading, setResultsLoading] = useState(false);
  const [resultsError, setResultsError] =
    useState<HomePracticeDataError | null>(null);
  const [apiStudents, setApiStudents] = useState<HomePracticeStudentRef[]>([]);
  const [apiLessons, setApiLessons] = useState<LessonSnapshot[]>([]);
  const [apiProgressByStudent, setApiProgressByStudent] = useState<
    Record<string, Record<string, LessonProgress>>
  >({});
  const [referenceNow, setReferenceNow] = useState<Date>(FIXTURE_NOW);
  const [reloadTick, setReloadTick] = useState(0);

  // Nạp danh sách lớp thật khi ?source=api
  useEffect(() => {
    if (!isApiMode) return;
    let cancelled = false;
    const ds = createTutorHomePracticeDataSource('api');
    queueMicrotask(() => {
      if (cancelled) return;
      setClassesLoading(true);
      setClassesError(null);
      void ds.loadClasses().then((res) => {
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

  // Nạp báo cáo lớp thật khi chọn lớp ở chế độ ?source=api
  useEffect(() => {
    if (!isApiMode || !selectedClassId) return;
    let cancelled = false;
    const ds = createTutorHomePracticeDataSource('api');
    queueMicrotask(() => {
      if (cancelled) return;
      setResultsLoading(true);
      setResultsError(null);
      void ds.loadResults(selectedClassId).then((res) => {
        if (cancelled) return;
        setResultsLoading(false);
        if (!res.ok) {
          setResultsError(res.error);
          setApiStudents([]);
          setApiLessons([]);
          setApiProgressByStudent({});
          return;
        }
        setHomePracticeEnabled(res.homePracticeEnabled);
        setApiStudents(res.students);
        setApiLessons(res.lessons);
        setApiProgressByStudent(res.progressByStudent);
        setReferenceNow(new Date());
      });
    });
    return () => {
      cancelled = true;
    };
  }, [isApiMode, selectedClassId, reloadTick]);

  const report = useMemo(
    () =>
      isApiMode
        ? buildHomePracticeReport(
            apiStudents,
            apiLessons,
            apiProgressByStudent,
            referenceNow,
            { timezoneOffsetMinutes: 420 },
          )
        : buildHomePracticeReport(
            FIXTURE_CLASS_STUDENTS,
            FIXTURE_LESSONS,
            FIXTURE_PROGRESS_BY_STUDENT,
            FIXTURE_NOW,
          ),
    [isApiMode, apiStudents, apiLessons, apiProgressByStudent, referenceNow],
  );

  // 7 ngày gần nhất (cũ -> mới) để chấm nhẹ vào ô "Chuỗi ngày" từ practiceDates
  const recent7Days = useMemo(() => {
    const baseMs = (isApiMode ? referenceNow : FIXTURE_NOW).getTime();
    const tz = isApiMode ? 420 : 0;
    const days: { key: string; shortLabel: string }[] = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const key = toCalendarDayKey(baseMs - offset * 24 * 60 * 60 * 1000, tz);
      const [, mm, dd] = key.split('-');
      days.push({ key, shortLabel: `${dd}/${mm}` });
    }
    return days;
  }, [isApiMode, referenceNow]);

  const selectedClassName = isApiMode
    ? (classes.find((c) => c.id === selectedClassId)?.name ?? 'Chưa chọn lớp')
    : `Lớp ${FIXTURE_CLASS_CODE}`;

  const sortedStudents = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...report.students].sort((a, b) => {
      switch (sortKey) {
        case 'label':
          return dir * a.label.localeCompare(b.label, 'vi');
        case 'practicedLessonCount':
          return (
            dir * (a.practicedLessonCount - b.practicedLessonCount) ||
            a.label.localeCompare(b.label, 'vi')
          );
        case 'accuracyPercent': {
          const av = a.accuracyPercent ?? -1;
          const bv = b.accuracyPercent ?? -1;
          return dir * (av - bv) || a.label.localeCompare(b.label, 'vi');
        }
        case 'streakDays':
          return (
            dir * (a.streakDays - b.streakDays) ||
            a.label.localeCompare(b.label, 'vi')
          );
        case 'lastPracticedAt': {
          const am = a.lastPracticedAt ? Date.parse(a.lastPracticedAt) : 0;
          const bm = b.lastPracticedAt ? Date.parse(b.lastPracticedAt) : 0;
          return dir * (am - bm) || a.label.localeCompare(b.label, 'vi');
        }
      }
    });
  }, [report.students, sortKey, sortDir]);

  const handleToggleSort = (nextKey: SortKey) => {
    if (sortKey === nextKey) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(nextKey);
      setSortDir(nextKey === 'label' ? 'asc' : 'desc');
    }
  };

  const handleDownloadCsv = () => {
    const csv = formatHomePracticeReportCsv(report);
    const stamp = referenceNow.toISOString().slice(0, 10);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bao-cao-luyen-o-nha-${stamp}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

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
                Báo cáo gia sư
              </p>
              <p className="truncate text-sm font-bold text-[#1D1D1F]">
                Luyện ở nhà · {selectedClassName}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isApiMode && (classesLoading || resultsLoading || report.totalStudents === 0)}
            onClick={handleDownloadCsv}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 text-base font-bold text-white hover:opacity-95 disabled:cursor-not-allowed disabled:bg-[#E5E5EA] disabled:text-[#48484A]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Tải .csv</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1040px] space-y-5 px-3 py-5 sm:px-6 sm:py-7">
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
              Kết quả luyện ở nhà diễn ra trong phòng riêng và{' '}
              <strong>không tính vào bảng xếp hạng trên lớp</strong>.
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
              Hãy tạo lớp học và thêm học sinh trước khi xem báo cáo luyện ở nhà.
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
            {/* Chọn lớp (chế độ API) */}
            {isApiMode && (
              <section
                aria-label="Chọn lớp xem báo cáo"
                className="flex flex-col gap-3 border border-black/15 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
              >
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="report-class-select"
                    className="mb-1 block text-xs font-bold text-[#1D1D1F]"
                  >
                    Chọn lớp học
                  </label>
                  <select
                    id="report-class-select"
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="min-h-[44px] w-full max-w-md border border-black/25 bg-white px-3 text-base text-[#1D1D1F] focus:border-[#005BB5] focus:outline-none"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.archivedAt !== null ? ' (Đã lưu trữ)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex min-h-[44px] items-center rounded-full border px-3.5 text-xs font-bold ${
                      homePracticeEnabled
                        ? 'border-[#1B7A43] bg-[#EAF6EE] text-[#14532D]'
                        : 'border-[#B42318] bg-[#FEF2F2] text-[#991B1B]'
                    }`}
                  >
                    Luyện ở nhà: {homePracticeEnabled ? 'Đang bật' : 'Đang tắt'}
                  </span>
                  <Link
                    href="/tutor/classes"
                    className="inline-flex min-h-[44px] items-center rounded-full border border-black/20 bg-[#F5F5F7] px-3.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#EAEAEF]"
                  >
                    Đổi tại Lớp của tôi
                  </Link>
                </div>
              </section>
            )}

            {/* Công tắc bật/tắt Luyện ở nhà (chỉ ở chế độ demo; API đổi ở Lớp của tôi) */}
            {!isApiMode && (
              <section
                aria-label="Cài đặt luyện ở nhà cho lớp"
                className="space-y-3 border border-black/15 bg-white p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h1 className="text-base font-bold text-[#1D1D1F] sm:text-lg">
                      Cho phép luyện ở nhà cho lớp này
                    </h1>
                    <p className="mt-0.5 text-xs text-[#515154]">
                      Mặc định bật. Gia sư có thể tắt bất cứ lúc nào cho từng lớp.
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={homePracticeEnabled}
                    onClick={() => setHomePracticeEnabled((v) => !v)}
                    className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border px-4 text-xs font-bold transition ${
                      homePracticeEnabled
                        ? 'border-[#1B7A43] bg-[#EAF6EE] text-[#14532D]'
                        : 'border-[#B42318] bg-[#FEF2F2] text-[#991B1B]'
                    }`}
                  >
                    <span
                      className={`inline-block h-3 w-3 rounded-full ${
                        homePracticeEnabled ? 'bg-[#14532D]' : 'bg-[#991B1B]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{homePracticeEnabled ? 'Đang bật' : 'Đang tắt'}</span>
                  </button>
                </div>

                {!homePracticeEnabled && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 border border-[#B42318]/40 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#991B1B]"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      Khi tắt, học sinh của lớp {FIXTURE_CLASS_CODE} sẽ không
                      thấy phần Luyện ở nhà trên thiết bị của các em. (Trạng
                      thái hiện chỉ thử trong bộ nhớ, chưa lưu máy chủ.)
                    </span>
                  </div>
                )}
              </section>
            )}

            {isApiMode && resultsLoading ? (
              <section
                role="status"
                className="border border-black/15 bg-white p-6 text-center text-sm font-semibold text-[#515154]"
              >
                Đang tải báo cáo luyện ở nhà của {selectedClassName}...
              </section>
            ) : isApiMode && resultsError ? (
              <section
                role="alert"
                className="space-y-3 border border-[#B42318]/40 bg-[#FEF2F2] p-5 text-center"
              >
                <p className="text-sm font-bold text-[#991B1B]">
                  {resultsError.message}
                </p>
                <button
                  type="button"
                  onClick={() => setReloadTick((n) => n + 1)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1D1D1F] px-5 text-xs font-bold text-white"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Thử lại</span>
                </button>
              </section>
            ) : (
              <>

        {/* Thẻ tổng quan nhanh */}
        <section
          aria-label="Tổng quan lớp"
          className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          <div className="min-w-0 border border-black/15 bg-white p-3.5">
            <p className="text-xs font-semibold text-[#515154]">
              Đã luyện ở nhà
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#1D1D1F]">
              {report.practicedStudentCount}/{report.totalStudents}
            </p>
          </div>
          <div className="min-w-0 border border-black/15 bg-white p-3.5">
            <p className="text-xs font-semibold text-[#515154]">
              Tỷ lệ đúng TB
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#14532D]">
              {report.averageAccuracyPercent !== null
                ? `${report.averageAccuracyPercent}%`
                : 'Chưa có'}
            </p>
          </div>
          <div className="min-w-0 border border-black/15 bg-white p-3.5">
            <p className="text-xs font-semibold text-[#515154]">
              Chưa luyện ở nhà
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#92400E]">
              {report.unpracticedStudents.length} em
            </p>
          </div>
          <div className="min-w-0 border border-black/15 bg-white p-3.5">
            <p className="flex items-center gap-1 text-xs font-semibold text-[#515154]">
              <Award className="h-3.5 w-3.5 text-[#005BB5]" aria-hidden="true" />
              <span>Luyện nhiều nhất</span>
            </p>
            <p className="mt-1 truncate text-base font-bold text-[#1D1D1F]">
              {report.mostActiveStudent
                ? `${report.mostActiveStudent.label} (${report.mostActiveStudent.totalAttempts} lượt)`
                : 'Chưa có'}
            </p>
          </div>
        </section>

        {/* 1. Bảng từng học sinh (có thể sắp xếp, cuộn ngang trong khung) */}
        <section
          aria-labelledby="home-report-students-heading"
          className="space-y-3 border border-black/15 bg-white p-4 sm:p-6"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2
              id="home-report-students-heading"
              className="flex items-center gap-2 text-base font-bold text-[#1D1D1F]"
            >
              <Users className="h-4 w-4 text-[#005BB5]" aria-hidden="true" />
              <span>1. Kết quả từng học sinh ({report.students.length} em)</span>
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="home-report-sort-select"
                className="text-xs font-semibold text-[#515154]"
              >
                Sắp xếp:
              </label>
              <select
                id="home-report-sort-select"
                value={sortKey}
                onChange={(e) => {
                  const next = e.target.value as SortKey;
                  setSortKey(next);
                  setSortDir(next === 'label' ? 'asc' : 'desc');
                }}
                className="min-h-[44px] max-w-full border border-black/25 bg-white px-3 text-base text-[#1D1D1F] focus:border-[#005BB5] focus:outline-none"
              >
                <option value="practicedLessonCount">Số bài đã luyện</option>
                <option value="accuracyPercent">Tỷ lệ đúng</option>
                <option value="streakDays">Chuỗi ngày</option>
                <option value="lastPracticedAt">Lần gần nhất</option>
                <option value="label">Tên học sinh (A–Z)</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
                }
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-black/25 bg-white px-3 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
              >
                <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{sortDir === 'desc' ? 'Giảm dần' : 'Tăng dần'}</span>
              </button>
            </div>
          </div>

          <ul
            aria-label="Danh sách tiến độ từng học sinh"
            className="space-y-3 sm:hidden"
          >
            {sortedStudents.map((st) => (
              <li
                key={st.studentId}
                className="space-y-2 border border-black/15 bg-white p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#1D1D1F]">
                    {st.label}
                  </span>
                  {!st.hasPracticed && (
                    <span className="inline-block rounded-full border border-[#B45309]/40 bg-[#FFF7E0] px-2 py-0.5 text-xs font-semibold text-[#92400E]">
                      Chưa luyện
                    </span>
                  )}
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 border-t border-black/10 pt-2">
                  <dt className="font-semibold text-[#515154]">Số bài (lượt)</dt>
                  <dd className="tabular-nums text-[#1D1D1F]">
                    <strong>{st.practicedLessonCount}</strong> bài{' '}
                    <span className="text-[#515154]">
                      ({st.totalAttempts} lượt)
                    </span>
                    {st.soloGames && soloReportLabel(st.soloGames) && (
                      <div className="mt-1 text-xs font-semibold text-[#004A94]">
                        {soloReportLabel(st.soloGames)}
                      </div>
                    )}
                  </dd>
                  <dt className="font-semibold text-[#515154]">Tỷ lệ đúng</dt>
                  <dd className="font-bold tabular-nums">
                    {st.accuracyPercent === null ? (
                      <span className="text-[#515154]">Chưa có</span>
                    ) : st.accuracyPercent < 70 ? (
                      <span className="text-[#991B1B]">
                        {st.accuracyPercent}%
                      </span>
                    ) : (
                      <span className="text-[#14532D]">
                        {st.accuracyPercent}%
                      </span>
                    )}
                  </dd>
                  <dt className="font-semibold text-[#515154]">Chuỗi ngày</dt>
                  <dd className="font-bold tabular-nums text-[#1D1D1F]">
                    <div>{st.streakDays} ngày</div>
                    {st.practiceDates && st.practiceDates.length > 0 && (
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <span
                          className="inline-flex items-center gap-0.5"
                          aria-label={`Đã luyện ${st.practiceDates.length} ngày trong 30 ngày gần nhất`}
                        >
                          {recent7Days.map((day) => {
                            const active = st.practiceDates?.includes(day.key);
                            return (
                              <span
                                key={day.key}
                                title={`${day.shortLabel}: ${active ? 'Đã luyện' : 'Chưa luyện'}`}
                                className={`inline-block h-2.5 w-2.5 shrink-0 rounded-[2px] border ${
                                  active
                                    ? 'border-[#14532D] bg-[#14532D]'
                                    : 'border-[#8E8E93] bg-[#F2F2F7]'
                                }`}
                              />
                            );
                          })}
                        </span>
                        <span className="text-xs font-medium text-[#515154]">
                          ({st.practiceDates.length}n/30n)
                        </span>
                      </div>
                    )}
                  </dd>
                  <dt className="font-semibold text-[#515154]">Lần gần nhất</dt>
                  <dd className="tabular-nums text-[#515154]">
                    {formatShortDateVi(st.lastPracticedAt)}
                  </dd>
                </dl>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto border border-black/10 sm:block">
            <table className="w-full min-w-[520px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-black/10 bg-[#F5F5F7] text-[#3A3A3C]">
                  <th className="px-3 py-2.5 font-bold">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('label')}
                      className="inline-flex min-h-[44px] items-center gap-1 font-bold text-[#1D1D1F] hover:text-[#005BB5]"
                    >
                      Học sinh
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-bold">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('practicedLessonCount')}
                      className="inline-flex min-h-[44px] items-center gap-1 font-bold text-[#1D1D1F] hover:text-[#005BB5]"
                    >
                      Số bài (lượt)
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-bold">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('accuracyPercent')}
                      className="inline-flex min-h-[44px] items-center gap-1 font-bold text-[#1D1D1F] hover:text-[#005BB5]"
                    >
                      Tỷ lệ đúng
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-bold">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('streakDays')}
                      className="inline-flex min-h-[44px] items-center gap-1 font-bold text-[#1D1D1F] hover:text-[#005BB5]"
                    >
                      Chuỗi ngày
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-bold">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('lastPracticedAt')}
                      className="inline-flex min-h-[44px] items-center gap-1 font-bold text-[#1D1D1F] hover:text-[#005BB5]"
                    >
                      Lần gần nhất
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {sortedStudents.map((st) => (
                  <tr key={st.studentId} className="bg-white">
                    <td className="px-3 py-2.5 font-bold text-[#1D1D1F]">
                      <span>{st.label}</span>
                      {!st.hasPracticed && (
                        <span className="ml-2 inline-block rounded-full border border-[#B45309]/40 bg-[#FFF7E0] px-2 py-0.5 text-[11px] font-semibold text-[#92400E]">
                          Chưa luyện
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-[#1D1D1F]">
                      <strong>{st.practicedLessonCount}</strong> bài{' '}
                      <span className="text-[#515154]">
                        ({st.totalAttempts} lượt)
                      </span>
                      {st.soloGames && soloReportLabel(st.soloGames) && (
                        <div className="mt-1 text-xs font-semibold text-[#004A94]">
                          {soloReportLabel(st.soloGames)}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-bold tabular-nums">
                      {st.accuracyPercent === null ? (
                        <span className="text-[#515154]">Chưa có</span>
                      ) : st.accuracyPercent < 70 ? (
                        <span className="text-[#991B1B]">
                          {st.accuracyPercent}%
                        </span>
                      ) : (
                        <span className="text-[#14532D]">
                          {st.accuracyPercent}%
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-bold tabular-nums text-[#1D1D1F]">
                      <div>{st.streakDays} ngày</div>
                      {st.practiceDates && st.practiceDates.length > 0 && (
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <span
                            className="inline-flex items-center gap-0.5"
                            aria-label={`Đã luyện ${st.practiceDates.length} ngày trong 30 ngày gần nhất`}
                          >
                            {recent7Days.map((day) => {
                              const active = st.practiceDates?.includes(
                                day.key,
                              );
                              return (
                                <span
                                  key={day.key}
                                  title={`${day.shortLabel}: ${active ? 'Đã luyện' : 'Chưa luyện'}`}
                                  className={`inline-block h-2.5 w-2.5 shrink-0 rounded-[2px] border ${
                                    active
                                      ? 'border-[#14532D] bg-[#14532D]'
                                      : 'border-[#8E8E93] bg-[#F2F2F7]'
                                  }`}
                                />
                              );
                            })}
                          </span>
                          <span className="text-[11px] font-medium text-[#515154]">
                            ({st.practiceDates.length}n/30n)
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-[#515154]">
                      {formatShortDateVi(st.lastPracticedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 2. Từ yếu chung của lớp (xếp theo số em sai) */}
        <section
          aria-labelledby="home-report-weak-heading"
          className="space-y-3 border border-black/15 bg-white p-4 sm:p-6"
        >
          <h2
            id="home-report-weak-heading"
            className="text-base font-bold text-[#1D1D1F]"
          >
            2. Từ yếu chung của lớp ({report.classWeakWords.length} từ · xếp
            theo số em sai)
          </h2>

          {report.classWeakWords.length === 0 ? (
            <p className="text-sm text-[#515154]">
              Chưa ghi nhận từ nào bị sai trong lớp.
            </p>
          ) : (
            <>
              <ul
                aria-label="Danh sách từ yếu chung của lớp"
                className="space-y-3 sm:hidden"
              >
                {report.classWeakWords.map((w) => (
                  <li
                    key={w.wordId}
                    className="space-y-2 border border-black/15 bg-white p-3.5 text-xs"
                  >
                    <div>
                      <span className="block text-sm font-bold text-[#1D1D1F]">
                        {w.en}
                      </span>
                      {w.vi && (
                        <span className="block text-xs text-[#515154]">
                          {w.vi}
                        </span>
                      )}
                    </div>
                    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 border-t border-black/10 pt-2">
                      <dt className="font-semibold text-[#515154]">
                        Số em sai
                      </dt>
                      <dd className="font-bold tabular-nums text-[#1D1D1F]">
                        {w.studentCount}/{report.totalStudents}{' '}
                        <span className="font-normal text-[#515154]">
                          ({w.studentLabels.join(', ')})
                        </span>
                      </dd>
                      <dt className="font-semibold text-[#515154]">
                        Tỷ lệ lớp
                      </dt>
                      <dd className="font-bold tabular-nums text-[#991B1B]">
                        {w.studentPercent}%
                      </dd>
                      <dt className="font-semibold text-[#515154]">
                        Tổng lần sai
                      </dt>
                      <dd className="tabular-nums text-[#1D1D1F]">
                        {w.totalWrong} lần
                      </dd>
                    </dl>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto border border-black/10 sm:block">
                <table className="w-full min-w-[440px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-black/10 bg-[#F5F5F7] text-[#3A3A3C]">
                    <th className="px-3 py-2.5 font-bold">Từ vựng</th>
                    <th className="px-3 py-2.5 font-bold">Số em sai</th>
                    <th className="px-3 py-2.5 font-bold">Tỷ lệ lớp</th>
                    <th className="px-3 py-2.5 font-bold">Tổng lần sai</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/10">
                  {report.classWeakWords.map((w) => (
                    <tr key={w.wordId} className="bg-white">
                      <td className="px-3 py-2.5">
                        <span className="block font-bold text-[#1D1D1F]">
                          {w.en}
                        </span>
                        {w.vi && (
                          <span className="block text-[11px] text-[#515154]">
                            {w.vi}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-bold tabular-nums text-[#1D1D1F]">
                        {w.studentCount}/{report.totalStudents}{' '}
                        <span className="font-normal text-[#515154]">
                          ({w.studentLabels.join(', ')})
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-bold tabular-nums text-[#991B1B]">
                        {w.studentPercent}%
                      </td>
                      <td className="px-3 py-2.5 tabular-nums text-[#1D1D1F]">
                        {w.totalWrong} lần
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </section>

        {/* 3. Chưa luyện ở nhà */}
        <section
          aria-labelledby="home-report-unpracticed-heading"
          className="space-y-3 border border-black/15 bg-white p-4 sm:p-6"
        >
          <h2
            id="home-report-unpracticed-heading"
            className="text-base font-bold text-[#1D1D1F]"
          >
            3. Chưa luyện ở nhà ({report.unpracticedStudents.length} em)
          </h2>

          {report.unpracticedStudents.length === 0 ? (
            <p className="text-sm font-semibold text-[#14532D]">
              Tất cả học sinh trong lớp đều đã luyện ở nhà!
            </p>
          ) : (
            <ul className="space-y-2">
              {report.unpracticedStudents.map((st) => (
                <li
                  key={st.studentId}
                  className="flex flex-wrap items-center justify-between gap-2 border border-[#B45309]/35 bg-[#FFF7E0] px-3.5 py-2.5 text-xs text-[#1D1D1F]"
                >
                  <span className="font-bold text-[#92400E]">{st.label}</span>
                  <span className="text-[#515154]">
                    Chưa có lượt luyện ở nhà nào
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
