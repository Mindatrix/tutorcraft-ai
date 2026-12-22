'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CalendarCheck2, Check, FileText } from 'lucide-react';
import { TcSiteBar } from '../ui/TcSiteBar';
import { DraftBadge } from './GrammarTopicPage';
import {
  EXAM_FORMATS,
  REFERENCE_NOTICE,
  UNVERIFIED_LABEL,
  filterExamFormats,
  type ExamFormat,
  type ExamTrackFilter,
} from './examFormats';
import { TRACKS } from './schema';

const PILL =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-tc-chip border px-3.5 text-base font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus';
const ON = 'border-tc-straw bg-tc-straw text-tc-on-straw font-semibold';
const OFF = 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper';

const TRACK_FILTERS: readonly { id: ExamTrackFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'cert', label: TRACKS.cert },
  { id: 'school', label: TRACKS.school },
];

function formatVerifiedDate(raw: string): string {
  if (raw === UNVERIFIED_LABEL) return UNVERIFIED_LABEL;
  const parts = raw.split('-');
  if (parts.length !== 3) return raw;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function ValueText({ value }: { value: string | number }) {
  const text = String(value);
  if (text.trim().toLowerCase() === UNVERIFIED_LABEL) {
    return (
      <span className="inline-block rounded-tc-chip border border-tc-sea-line bg-tc-sea-surface px-1.5 py-0.5 text-xs font-semibold text-tc-sea-text">
        {UNVERIFIED_LABEL}
      </span>
    );
  }
  return <span>{text}</span>;
}

function ExamCard({ exam }: { exam: ExamFormat }) {
  return (
    <article
      className="rounded-tc-card border border-tc-line bg-tc-card p-4 sm:p-5"
      data-exam-card={exam.id}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-tc-chip border border-tc-sea-line bg-tc-sea-surface px-2 py-0.5 text-xs font-semibold text-tc-sea-text">
              {TRACKS[exam.huong]}
            </span>
            {exam.reviewStatus === 'draft' && <DraftBadge />}
          </div>
          <h2 className="mt-1.5 text-lg font-bold leading-snug text-tc-ink sm:text-xl">
            {exam.ten}
          </h2>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-tc-ash">
          <CalendarCheck2 className="h-4 w-4 shrink-0 text-tc-sea-text" aria-hidden="true" />
          <span>
            Xác minh: <ValueText value={formatVerifiedDate(exam.verifiedAt)} />
          </span>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-1 gap-3 border-y border-tc-line py-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-semibold text-tc-ash">Tổng thời gian</dt>
          <dd className="mt-0.5 text-tc-ink">
            <ValueText value={exam.tongThoiGian} />
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-tc-ash">Thang điểm</dt>
          <dd className="mt-0.5 text-tc-ink">
            <ValueText value={exam.thangDiem} />
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-tc-ash">Lệ phí</dt>
          <dd className="mt-0.5 text-tc-ink">
            <ValueText value={exam.lePhi} />
            <span className="mt-0.5 block text-xs text-tc-ash">{REFERENCE_NOTICE}</span>
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-tc-ash">Lịch thi</dt>
          <dd className="mt-0.5 text-tc-ink">
            <ValueText value={exam.lichThi} />
            <span className="mt-0.5 block text-xs text-tc-ash">{REFERENCE_NOTICE}</span>
          </dd>
        </div>
      </dl>

      <div className="mt-4">
        <h3 className="text-sm font-bold text-tc-sea-text">Cấu trúc phần thi</h3>
        <div className="mt-2 overflow-x-auto rounded-tc-button border border-tc-line">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="bg-tc-sea-surface text-tc-sea-text">
                <th className="px-3 py-2 font-semibold">Phần thi</th>
                <th className="whitespace-nowrap px-3 py-2 font-semibold">Số câu</th>
                <th className="whitespace-nowrap px-3 py-2 font-semibold">Thời gian</th>
              </tr>
            </thead>
            <tbody>
              {exam.phanThi.map((part) => (
                <tr key={part.ten} className="border-t border-tc-line align-top">
                  <td className="px-3 py-2 text-tc-ink">
                    <span className="font-medium">{part.ten}</span>
                    {part.ghiChu && (
                      <span className="mt-0.5 block text-xs text-tc-ash">{part.ghiChu}</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-tc-ink">
                    <ValueText value={part.soCau} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-tc-ink">
                    <ValueText value={part.thoiGian} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {exam.ghiChu.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-tc-ash">
          {exam.ghiChu.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}

      <p className="mt-3 text-xs text-tc-ash">
        <span className="font-semibold text-tc-ink">Nguồn:</span> {exam.nguon}
      </p>
    </article>
  );
}

export default function ExamFormatsPage() {
  const [track, setTrack] = useState<ExamTrackFilter>('all');
  const visibleExams = filterExamFormats(EXAM_FORMATS, track);

  return (
    <div data-tc-page className="min-h-screen bg-tc-paper text-tc-ink antialiased" data-exam-formats>
      <TcSiteBar />
      <div className="border-b border-tc-line bg-tc-card">
        <div className="mx-auto flex min-h-14 max-w-[1280px] items-center justify-between gap-2 px-4 md:px-8">
          <Link
            href="/dictionary-demo?tab=ngu-phap"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-tc-button px-2 text-base font-semibold text-tc-focus hover:bg-tc-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Quay lại Ngữ pháp</span>
          </Link>
        </div>
      </div>

      <main className="mx-auto max-w-[960px] px-4 pb-16 pt-6 md:px-8 md:pt-8">
        <div className="flex items-center gap-2 text-sm font-semibold text-tc-sea-text">
          <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Khu Ngữ pháp · Tra cứu nhanh cho gia sư</span>
        </div>
        <h1 className="mt-1 text-[28px] font-bold leading-tight text-tc-ink md:text-4xl">
          Dạng bài theo kỳ thi
        </h1>
        <p className="mt-1.5 text-base text-tc-ash">
          Xem nhanh cấu trúc đề, thời gian, thang điểm và lệ phí tham khảo của từng kỳ thi.
        </p>

        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-semibold text-tc-ash">Hướng</legend>
          <div className="flex flex-wrap gap-2">
            {TRACK_FILTERS.map((f) => {
              const active = track === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={active}
                  data-exam-track={f.id}
                  onClick={() => setTrack(f.id)}
                  className={`${PILL} sm:px-5 ${active ? ON : OFF}`}
                >
                  {active && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                  <span>{f.label}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <p role="status" className="mt-6 text-sm text-tc-ash" data-exam-count={visibleExams.length}>
          Đang hiện {visibleExams.length} kỳ thi
        </p>

        <div className="mt-3 space-y-5">
          {visibleExams.map((exam) => (
            <ExamCard key={exam.id} exam={exam} />
          ))}
        </div>

        <aside className="mt-8 rounded-tc-card border border-tc-sea-line bg-tc-sea-surface p-4 text-sm text-tc-ink">
          <p className="font-semibold text-tc-sea-text">Các kỳ thi sẽ cập nhật ở đợt sau</p>
          <p className="mt-1 text-tc-ash">
            TOEIC, Cambridge English, Aptis, PTE và SAT chưa nằm trong đợt này; thông tin sẽ được bổ sung sau khi đối chiếu nguồn chính thức.
          </p>
        </aside>
      </main>
    </div>
  );
}
