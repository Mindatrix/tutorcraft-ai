'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CalendarCheck2, FileText } from 'lucide-react';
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

// Trang Dạng bài theo kỳ thi: nền sáng cố định, màu nhấn xanh ngọc đậm #0B5A5E,
// màu phụ vàng nhạt #FFF1BF, chữ tối #17292B (không dùng token đổi theo OS).

const PILL =
  'inline-flex min-h-[44px] items-center justify-center rounded-lg border px-3.5 text-[15px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B5A5E]';
const ON = 'border-[#0B5A5E] bg-[#0B5A5E] text-white';
const OFF = 'border-[#B4C7C6] bg-white text-[#17292B] hover:border-[#0B5A5E]';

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
      <span className="inline-block rounded bg-[#FFF1BF] px-1.5 py-0.5 text-xs font-semibold text-[#4D3B00]">
        {UNVERIFIED_LABEL}
      </span>
    );
  }
  return <span>{text}</span>;
}

function ExamCard({ exam }: { exam: ExamFormat }) {
  return (
    <article
      className="rounded-xl border border-[#C9D8D7] bg-white p-4 sm:p-5"
      data-exam-card={exam.id}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-[#EEF6F5] px-2 py-0.5 text-xs font-semibold text-[#0B5A5E]">
              {TRACKS[exam.huong]}
            </span>
            {exam.reviewStatus === 'draft' && <DraftBadge />}
          </div>
          <h2 className="mt-1.5 text-lg font-bold leading-snug text-[#17292B] sm:text-xl">
            {exam.ten}
          </h2>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-[#46585A]">
          <CalendarCheck2 className="h-4 w-4 shrink-0 text-[#0B5A5E]" aria-hidden="true" />
          <span>
            Xác minh: <ValueText value={formatVerifiedDate(exam.verifiedAt)} />
          </span>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-1 gap-3 border-y border-[#E3ECEB] py-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-semibold text-[#46585A]">Tổng thời gian</dt>
          <dd className="mt-0.5 text-[#17292B]">
            <ValueText value={exam.tongThoiGian} />
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-[#46585A]">Thang điểm</dt>
          <dd className="mt-0.5 text-[#17292B]">
            <ValueText value={exam.thangDiem} />
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-[#46585A]">Lệ phí</dt>
          <dd className="mt-0.5 text-[#17292B]">
            <ValueText value={exam.lePhi} />
            <span className="mt-0.5 block text-xs text-[#46585A]">{REFERENCE_NOTICE}</span>
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-[#46585A]">Lịch thi</dt>
          <dd className="mt-0.5 text-[#17292B]">
            <ValueText value={exam.lichThi} />
            <span className="mt-0.5 block text-xs text-[#46585A]">{REFERENCE_NOTICE}</span>
          </dd>
        </div>
      </dl>

      <div className="mt-4">
        <h3 className="text-sm font-bold text-[#0B5A5E]">Cấu trúc phần thi</h3>
        <div className="mt-2 overflow-x-auto rounded-lg border border-[#C9D8D7]">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="bg-[#EEF6F5] text-[#17292B]">
                <th className="px-3 py-2 font-semibold">Phần thi</th>
                <th className="whitespace-nowrap px-3 py-2 font-semibold">Số câu</th>
                <th className="whitespace-nowrap px-3 py-2 font-semibold">Thời gian</th>
              </tr>
            </thead>
            <tbody>
              {exam.phanThi.map((part) => (
                <tr key={part.ten} className="border-t border-[#E3ECEB] align-top">
                  <td className="px-3 py-2 text-[#17292B]">
                    <span className="font-medium">{part.ten}</span>
                    {part.ghiChu && (
                      <span className="mt-0.5 block text-xs text-[#46585A]">{part.ghiChu}</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-[#17292B]">
                    <ValueText value={part.soCau} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-[#17292B]">
                    <ValueText value={part.thoiGian} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {exam.ghiChu.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-[#46585A]">
          {exam.ghiChu.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}

      <p className="mt-3 text-xs text-[#46585A]">
        <span className="font-semibold text-[#17292B]">Nguồn:</span> {exam.nguon}
      </p>
    </article>
  );
}

export default function ExamFormatsPage() {
  const [track, setTrack] = useState<ExamTrackFilter>('all');
  const visibleExams = filterExamFormats(EXAM_FORMATS, track);

  return (
    <div className="min-h-screen bg-white text-[#17292B] antialiased" data-exam-formats>
      <header className="sticky top-0 z-40 h-14 border-b border-[#C9D8D7] bg-white">
        <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between gap-2 px-4 md:px-8">
          <Link
            href="/dictionary-demo?tab=ngu-phap"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-[15px] font-semibold text-[#0B5A5E] hover:bg-[#EEF6F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B5A5E]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Quay lại Ngữ pháp</span>
          </Link>
          <span className="text-[15px] font-bold text-[#17292B]">TutorCraft</span>
        </div>
      </header>

      <main className="mx-auto max-w-[960px] px-4 pb-16 pt-6 md:px-8 md:pt-8">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#0B5A5E]">
          <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Khu Ngữ pháp · Tra cứu nhanh cho gia sư</span>
        </div>
        <h1 className="mt-1 text-[28px] font-bold leading-tight text-[#17292B] md:text-4xl">
          Dạng bài theo kỳ thi
        </h1>
        <p className="mt-1.5 text-base text-[#46585A]">
          Xem nhanh cấu trúc đề, thời gian, thang điểm và lệ phí tham khảo của từng kỳ thi.
        </p>

        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-semibold text-[#46585A]">Hướng</legend>
          <div className="flex flex-wrap gap-2">
            {TRACK_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={track === f.id}
                data-exam-track={f.id}
                onClick={() => setTrack(f.id)}
                className={`${PILL} sm:px-5 ${track === f.id ? ON : OFF}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </fieldset>

        <p role="status" className="mt-6 text-sm text-[#46585A]" data-exam-count={visibleExams.length}>
          Đang hiện {visibleExams.length} kỳ thi
        </p>

        <div className="mt-3 space-y-5">
          {visibleExams.map((exam) => (
            <ExamCard key={exam.id} exam={exam} />
          ))}
        </div>

        <aside className="mt-8 rounded-xl border border-[#C9D8D7] bg-[#EEF6F5] p-4 text-sm text-[#17292B]">
          <p className="font-semibold text-[#0B5A5E]">Các kỳ thi sẽ cập nhật ở đợt sau</p>
          <p className="mt-1 text-[#46585A]">
            TOEIC, Cambridge English, Aptis, PTE và SAT chưa nằm trong đợt này; thông tin sẽ được bổ sung sau khi đối chiếu nguồn chính thức.
          </p>
        </aside>
      </main>
    </div>
  );
}
