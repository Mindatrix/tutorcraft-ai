'use client';

import Link from 'next/link';
import TutorShell from '../../tutor/TutorShell';
import { TcButton, tcButtonClasses } from '../../ui/TcButton';
import { TcCard } from '../../ui/TcCard';
import { TcListState } from '../../ui/TcListState';
import { usePathname, useSearchParams } from 'next/navigation';
import { tutorSignInHref } from '../../auth/safeNext';
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  Award,
  Download,
  Info,
  LogIn,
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

  // Light tutor frame (DESIGN.md, 21/12/2026): "Kết quả" lit in the tutor menu; Tải .csv is the one
  // straw button of the page.
  return (
    <TutorShell kicker={`Gia sư · ${selectedClassName}`} title="Báo cáo luyện ở nhà" current="results" wide>
        <nav aria-label="Liên quan" className="flex flex-wrap items-center gap-2">
          <Link href={TUTOR_WORKSPACE_HREF} className={tcButtonClasses({ variant: 'secondary' })}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Về Bàn làm việc</span>
          </Link>
          <Link href="/flashcard-demo" className={tcButtonClasses({ variant: 'secondary' })}>
            <span>Thư viện</span>
          </Link>
          <TcButton
            disabled={isApiMode && (classesLoading || resultsLoading || report.totalStudents === 0)}
            onClick={handleDownloadCsv}
            className="sm:ml-auto"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Tải .csv</span>
          </TcButton>
        </nav>

        {/* Nhãn rõ dữ liệu mẫu (chỉ khi ở chế độ demo) */}
        {!isApiMode && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-tc-card border border-tc-line bg-tc-card px-4 py-3 text-base text-tc-ink"
          >
            <Info className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="break-words">
              <strong className="font-semibold">Dữ liệu mẫu, chưa nối máy chủ.</strong>{' '}
              Kết quả luyện ở nhà diễn ra trong phòng riêng và{' '}
              <strong>không tính vào bảng xếp hạng trên lớp</strong>.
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
            message="Hãy tạo lớp học và thêm học sinh trước khi xem báo cáo luyện ở nhà."
            action={
              <Link href="/tutor/classes" className={tcButtonClasses({ variant: 'secondary' })}>
                Mở Lớp của tôi
              </Link>
            }
          />
        ) : (
          <>
            {/* Chọn lớp (chế độ API) */}
            {isApiMode && (
              <section
                aria-label="Chọn lớp xem báo cáo"
                className="flex flex-col gap-3 rounded-tc-card border border-tc-line bg-tc-card p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
              >
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="report-class-select"
                    className="mb-1 block text-base font-semibold text-tc-ink"
                  >
                    Chọn lớp học
                  </label>
                  <select
                    id="report-class-select"
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="min-h-[44px] h-tc-input w-full max-w-md rounded-tc-input border border-tc-line-input bg-tc-card px-3 text-base text-tc-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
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
                    className="inline-flex min-h-[44px] items-center rounded-tc-chip border border-tc-line bg-tc-paper px-3.5 text-base font-semibold text-tc-ink"
                  >
                    Luyện ở nhà: {homePracticeEnabled ? 'Đang bật' : 'Đang tắt'}
                  </span>
                  <Link href="/tutor/classes" className={tcButtonClasses({ variant: 'secondary' })}>
                    Đổi tại Lớp của tôi
                  </Link>
                </div>
              </section>
            )}

            {/* Công tắc bật/tắt Luyện ở nhà (chỉ ở chế độ demo; API đổi ở Lớp của tôi) */}
            {!isApiMode && (
              <section
                aria-label="Cài đặt luyện ở nhà cho lớp"
                className="space-y-3 rounded-tc-card border border-tc-line bg-tc-card p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-semibold text-tc-ink">
                      Cho phép luyện ở nhà cho lớp này
                    </h2>
                    <p className="mt-0.5 text-base text-tc-ash">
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
                        ? 'border-tc-sea-line bg-tc-sea-surface text-tc-sea-text'
                        : 'border-tc-line-strong bg-tc-paper text-tc-ink'
                    }`}
                  >
                    <span
                      className={`inline-block h-3 w-3 rounded-full ${
                        homePracticeEnabled ? 'bg-tc-sea-text' : 'bg-tc-ink'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{homePracticeEnabled ? 'Đang bật' : 'Đang tắt'}</span>
                  </button>
                </div>

                {!homePracticeEnabled && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 border border-tc-line-strong bg-tc-paper px-3.5 py-2.5 text-xs font-semibold text-tc-ink"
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
              <TcListState kind="loading" message={`Đang tải báo cáo luyện ở nhà của ${selectedClassName}...`} />
            ) : isApiMode && resultsError ? (
              <TcListState kind="error" title={resultsError.message} message="Kiểm tra mạng rồi bấm Thử lại." retryLabel="Thử lại" onRetry={() => setReloadTick((n) => n + 1)} />
            ) : (
              <>

        {/* Thẻ tổng quan nhanh */}
        <section
          aria-label="Tổng quan lớp"
          className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          <div className="min-w-0 rounded-tc-card border border-tc-line bg-tc-card p-3.5">
            <p className="text-xs font-semibold text-tc-ash">
              Đã luyện ở nhà
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-tc-ink">
              {report.practicedStudentCount}/{report.totalStudents}
            </p>
          </div>
          <div className="min-w-0 rounded-tc-card border border-tc-line bg-tc-card p-3.5">
            <p className="text-xs font-semibold text-tc-ash">
              Tỷ lệ đúng TB
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-tc-sea-text">
              {report.averageAccuracyPercent !== null
                ? `${report.averageAccuracyPercent}%`
                : 'Chưa có'}
            </p>
          </div>
          <div className="min-w-0 rounded-tc-card border border-tc-line bg-tc-card p-3.5">
            <p className="text-xs font-semibold text-tc-ash">
              Chưa luyện ở nhà
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-tc-ink">
              {report.unpracticedStudents.length} em
            </p>
          </div>
          <div className="min-w-0 rounded-tc-card border border-tc-line bg-tc-card p-3.5">
            <p className="flex items-center gap-1 text-xs font-semibold text-tc-ash">
              <Award className="h-3.5 w-3.5 text-tc-focus" aria-hidden="true" />
              <span>Luyện nhiều nhất</span>
            </p>
            <p className="mt-1 truncate text-base font-bold text-tc-ink">
              {report.mostActiveStudent
                ? `${report.mostActiveStudent.label} (${report.mostActiveStudent.totalAttempts} lượt)`
                : 'Chưa có'}
            </p>
          </div>
        </section>

        {/* 1. Bảng từng học sinh (có thể sắp xếp, cuộn ngang trong khung) */}
        <section
          aria-labelledby="home-report-students-heading"
          className="space-y-3 rounded-tc-card border border-tc-line bg-tc-card p-4 sm:p-6"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2
              id="home-report-students-heading"
              className="flex items-center gap-2 text-lg font-semibold text-tc-ink"
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>1. Kết quả từng học sinh ({report.students.length} em)</span>
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="home-report-sort-select"
                className="text-base font-semibold text-tc-ink"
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
                className="min-h-[44px] h-tc-input max-w-full rounded-tc-input border border-tc-line-input bg-tc-card px-3 text-base text-tc-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
              >
                <option value="practicedLessonCount">Số bài đã luyện</option>
                <option value="accuracyPercent">Tỷ lệ đúng</option>
                <option value="streakDays">Chuỗi ngày</option>
                <option value="lastPracticedAt">Lần gần nhất</option>
                <option value="label">Tên học sinh (A–Z)</option>
              </select>
              <TcButton variant="secondary" onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}>
                <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
                <span>{sortDir === 'desc' ? 'Giảm dần' : 'Tăng dần'}</span>
              </TcButton>
            </div>
          </div>

          {report.students.length === 0 ? (
            <TcListState
              kind="empty"
              title="Lớp chưa có học sinh."
              message="Thêm học sinh ở Lớp của tôi, rồi các em luyện ở nhà là kết quả hiện ở đây."
              action={
                <Link href="/tutor/classes" className={tcButtonClasses({ variant: 'secondary' })}>
                  Mở Lớp của tôi
                </Link>
              }
            />
          ) : (
          <>
          <ul
            aria-label="Danh sách tiến độ từng học sinh"
            className="space-y-3 sm:hidden"
          >
            {sortedStudents.map((st) => (
              <li
                key={st.studentId}
                className="space-y-2 rounded-tc-card border border-tc-line bg-tc-card p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-tc-ink">
                    {st.label}
                  </span>
                  {!st.hasPracticed && (
                    <span className="inline-block rounded-full border border-tc-line-strong bg-tc-paper px-2 py-0.5 text-xs font-semibold text-tc-ink">
                      Chưa luyện
                    </span>
                  )}
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 border-t border-tc-line pt-2">
                  <dt className="font-semibold text-tc-ash">Số bài (lượt)</dt>
                  <dd className="tabular-nums text-tc-ink">
                    <strong>{st.practicedLessonCount}</strong> bài{' '}
                    <span className="text-tc-ash">
                      ({st.totalAttempts} lượt)
                    </span>
                    {st.soloGames && soloReportLabel(st.soloGames) && (
                      <div className="mt-1 text-xs font-semibold text-tc-sea-text">
                        {soloReportLabel(st.soloGames)}
                      </div>
                    )}
                  </dd>
                  <dt className="font-semibold text-tc-ash">Tỷ lệ đúng</dt>
                  <dd className="font-bold tabular-nums">
                    {st.accuracyPercent === null ? (
                      <span className="text-tc-ash">Chưa có</span>
                    ) : st.accuracyPercent < 70 ? (
                      <span className="text-tc-ink">
                        {st.accuracyPercent}%
                      </span>
                    ) : (
                      <span className="text-tc-sea-text">
                        {st.accuracyPercent}%
                      </span>
                    )}
                  </dd>
                  <dt className="font-semibold text-tc-ash">Chuỗi ngày</dt>
                  <dd className="font-bold tabular-nums text-tc-ink">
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
                                    ? 'border-tc-sea-text bg-tc-sea-text'
                                    : 'border-tc-line-strong bg-tc-paper'
                                }`}
                              />
                            );
                          })}
                        </span>
                        <span className="text-xs font-medium text-tc-ash">
                          ({st.practiceDates.length}n/30n)
                        </span>
                      </div>
                    )}
                  </dd>
                  <dt className="font-semibold text-tc-ash">Lần gần nhất</dt>
                  <dd className="tabular-nums text-tc-ash">
                    {formatShortDateVi(st.lastPracticedAt)}
                  </dd>
                </dl>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto border border-tc-line sm:block">
            <table className="w-full min-w-[520px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-tc-line bg-tc-paper text-tc-ink">
                  <th className="px-3 py-2.5 font-bold">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('label')}
                      className="inline-flex min-h-[44px] items-center gap-1 font-bold text-tc-ink hover:text-tc-focus"
                    >
                      Học sinh
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-bold">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('practicedLessonCount')}
                      className="inline-flex min-h-[44px] items-center gap-1 font-bold text-tc-ink hover:text-tc-focus"
                    >
                      Số bài (lượt)
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-bold">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('accuracyPercent')}
                      className="inline-flex min-h-[44px] items-center gap-1 font-bold text-tc-ink hover:text-tc-focus"
                    >
                      Tỷ lệ đúng
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-bold">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('streakDays')}
                      className="inline-flex min-h-[44px] items-center gap-1 font-bold text-tc-ink hover:text-tc-focus"
                    >
                      Chuỗi ngày
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-bold">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('lastPracticedAt')}
                      className="inline-flex min-h-[44px] items-center gap-1 font-bold text-tc-ink hover:text-tc-focus"
                    >
                      Lần gần nhất
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-tc-line">
                {sortedStudents.map((st) => (
                  <tr key={st.studentId} className="bg-tc-card">
                    <td className="px-3 py-2.5 font-bold text-tc-ink">
                      <span>{st.label}</span>
                      {!st.hasPracticed && (
                        <span className="ml-2 inline-block rounded-full border border-tc-line-strong bg-tc-paper px-2 py-0.5 text-[11px] font-semibold text-tc-ink">
                          Chưa luyện
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-tc-ink">
                      <strong>{st.practicedLessonCount}</strong> bài{' '}
                      <span className="text-tc-ash">
                        ({st.totalAttempts} lượt)
                      </span>
                      {st.soloGames && soloReportLabel(st.soloGames) && (
                        <div className="mt-1 text-xs font-semibold text-tc-sea-text">
                          {soloReportLabel(st.soloGames)}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-bold tabular-nums">
                      {st.accuracyPercent === null ? (
                        <span className="text-tc-ash">Chưa có</span>
                      ) : st.accuracyPercent < 70 ? (
                        <span className="text-tc-ink">
                          {st.accuracyPercent}%
                        </span>
                      ) : (
                        <span className="text-tc-sea-text">
                          {st.accuracyPercent}%
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-bold tabular-nums text-tc-ink">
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
                                      ? 'border-tc-sea-text bg-tc-sea-text'
                                      : 'border-tc-line-strong bg-tc-paper'
                                  }`}
                                />
                              );
                            })}
                          </span>
                          <span className="text-[11px] font-medium text-tc-ash">
                            ({st.practiceDates.length}n/30n)
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-tc-ash">
                      {formatShortDateVi(st.lastPracticedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
          )}
        </section>

        {/* 2. Từ yếu chung của lớp (xếp theo số em sai) */}
        <section
          aria-labelledby="home-report-weak-heading"
          className="space-y-3 rounded-tc-card border border-tc-line bg-tc-card p-4 sm:p-6"
        >
          <h2
            id="home-report-weak-heading"
            className="text-lg font-semibold text-tc-ink"
          >
            2. Từ yếu chung của lớp ({report.classWeakWords.length} từ · xếp
            theo số em sai)
          </h2>

          {report.classWeakWords.length === 0 ? (
            <p className="text-sm text-tc-ash">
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
                    className="space-y-2 rounded-tc-card border border-tc-line bg-tc-card p-3.5 text-xs"
                  >
                    <div>
                      <span className="block text-sm font-bold text-tc-ink">
                        {w.en}
                      </span>
                      {w.vi && (
                        <span className="block text-xs text-tc-ash">
                          {w.vi}
                        </span>
                      )}
                    </div>
                    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 border-t border-tc-line pt-2">
                      <dt className="font-semibold text-tc-ash">
                        Số em sai
                      </dt>
                      <dd className="font-bold tabular-nums text-tc-ink">
                        {w.studentCount}/{report.totalStudents}{' '}
                        <span className="font-normal text-tc-ash">
                          ({w.studentLabels.join(', ')})
                        </span>
                      </dd>
                      <dt className="font-semibold text-tc-ash">
                        Tỷ lệ lớp
                      </dt>
                      <dd className="font-bold tabular-nums text-tc-ink">
                        {w.studentPercent}%
                      </dd>
                      <dt className="font-semibold text-tc-ash">
                        Tổng lần sai
                      </dt>
                      <dd className="tabular-nums text-tc-ink">
                        {w.totalWrong} lần
                      </dd>
                    </dl>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto border border-tc-line sm:block">
                <table className="w-full min-w-[440px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-tc-line bg-tc-paper text-tc-ink">
                    <th className="px-3 py-2.5 font-bold">Từ vựng</th>
                    <th className="px-3 py-2.5 font-bold">Số em sai</th>
                    <th className="px-3 py-2.5 font-bold">Tỷ lệ lớp</th>
                    <th className="px-3 py-2.5 font-bold">Tổng lần sai</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-tc-line">
                  {report.classWeakWords.map((w) => (
                    <tr key={w.wordId} className="bg-tc-card">
                      <td className="px-3 py-2.5">
                        <span className="block font-bold text-tc-ink">
                          {w.en}
                        </span>
                        {w.vi && (
                          <span className="block text-[11px] text-tc-ash">
                            {w.vi}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-bold tabular-nums text-tc-ink">
                        {w.studentCount}/{report.totalStudents}{' '}
                        <span className="font-normal text-tc-ash">
                          ({w.studentLabels.join(', ')})
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-bold tabular-nums text-tc-ink">
                        {w.studentPercent}%
                      </td>
                      <td className="px-3 py-2.5 tabular-nums text-tc-ink">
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
          className="space-y-3 rounded-tc-card border border-tc-line bg-tc-card p-4 sm:p-6"
        >
          <h2
            id="home-report-unpracticed-heading"
            className="text-lg font-semibold text-tc-ink"
          >
            3. Chưa luyện ở nhà ({report.unpracticedStudents.length} em)
          </h2>

          {report.unpracticedStudents.length === 0 ? (
            <p className="text-sm font-semibold text-tc-sea-text">
              Tất cả học sinh trong lớp đều đã luyện ở nhà!
            </p>
          ) : (
            <ul className="space-y-2">
              {report.unpracticedStudents.map((st) => (
                <li
                  key={st.studentId}
                  className="flex flex-wrap items-center justify-between gap-2 border border-tc-line-strong bg-tc-paper px-3.5 py-2.5 text-xs text-tc-ink"
                >
                  <span className="font-bold text-tc-ink">{st.label}</span>
                  <span className="text-tc-ash">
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
    </TutorShell>
  );
}
