import { BookOpen, ExternalLink, Flag, Scale } from 'lucide-react';
import {
  CREDITS_INTRO_SENTENCES,
  DERIVATIVE_LICENSE_STATEMENT,
  DERIVATIVE_LICENSE_URL,
  DICTIONARY_CREDIT_SOURCES,
  REPORT_CONTENT_ERROR_NOTE,
  type DictionaryCreditSource,
} from './dictionary-credits-data';

export interface DictionaryCreditsSectionProps {
  sources?: readonly DictionaryCreditSource[];
}

export default function DictionaryCreditsSection({
  sources = DICTIONARY_CREDIT_SOURCES,
}: DictionaryCreditsSectionProps) {
  return (
    <section aria-labelledby="dictionary-credits-heading" className="space-y-6">
      <header className="border-b border-black/10 pb-5">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#0071E3]/25 bg-[#EDF5FF] px-3 py-1 text-base font-semibold text-[#005BB5]">
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Nguồn &amp; Giấy phép dữ liệu</span>
        </div>
        <h1
          id="dictionary-credits-heading"
          className="mt-3 text-[26px] font-bold leading-tight tracking-tight text-[#1D1D1F] sm:text-[34px]"
        >
          Ghi công dữ liệu Từ điển
        </h1>
        <p className="mt-2.5 text-base leading-relaxed text-[#515154]">
          {CREDITS_INTRO_SENTENCES}
        </p>
      </header>

      <div className="space-y-4">
        {sources.map((source) => (
          <article
            key={source.id}
            aria-labelledby={`credit-title-${source.id}`}
            className="rounded-2xl border border-black/10 bg-[#FAFAFC] p-4 sm:p-5"
          >
            <h2
              id={`credit-title-${source.id}`}
              className="text-lg font-bold leading-snug text-[#1D1D1F]"
            >
              {source.name}
            </h2>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#168052]/30 bg-[#EBF7F1] px-3 py-1 text-base font-semibold text-[#116440]">
                <Scale className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{source.licenseName}</span>
              </span>
            </div>

            <dl className="mt-4 space-y-3 text-base leading-relaxed text-[#515154]">
              {source.dataUsedVi ? (
                <div>
                  <dt className="font-semibold text-[#1D1D1F]">
                    Phần dữ liệu TutorCraft sử dụng
                  </dt>
                  <dd className="mt-0.5">{source.dataUsedVi}</dd>
                </div>
              ) : null}

              {source.modificationsVi ? (
                <div>
                  <dt className="font-semibold text-[#1D1D1F]">
                    Chỉnh sửa và biên tập bổ sung
                  </dt>
                  <dd className="mt-0.5">{source.modificationsVi}</dd>
                </div>
              ) : null}

              {source.citationText ? (
                <div>
                  <dt className="font-semibold text-[#1D1D1F]">
                    Trích dẫn theo yêu cầu nguồn
                  </dt>
                  <dd className="mt-1 break-words rounded-lg border border-black/10 bg-white px-3 py-2 font-mono text-base text-[#1D1D1F]">
                    {source.citationText}
                  </dd>
                </div>
              ) : null}

              {source.licenseNoteVi ? (
                <p className="text-base text-[#6E6E73]">{source.licenseNoteVi}</p>
              ) : null}
            </dl>

            {source.sourceUrl || source.licenseUrl ? (
              <div className="mt-4 flex flex-wrap gap-2.5 border-t border-black/10 pt-3.5">
                {source.sourceUrl ? (
                  <a
                    href={source.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/15 bg-white px-4 text-base font-semibold text-[#1D1D1F] transition-colors hover:border-[#0071E3] hover:text-[#0071E3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
                  >
                    <span className="break-all">
                      Trang gốc: {source.sourceLabel || source.sourceUrl}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>
                ) : null}

                {source.licenseUrl ? (
                  <a
                    href={source.licenseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#0071E3] px-4 text-base font-semibold text-white transition-colors hover:bg-[#0076DF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
                  >
                    <span>Xem văn bản giấy phép</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            ) : null}
          </article>
        ))}
      </div>

      {/* Phạm vi giấy phép dữ liệu phái sinh vs mã nguồn ứng dụng */}
      <div
        role="note"
        aria-label="Phạm vi giấy phép dữ liệu từ điển"
        className="rounded-2xl border border-[#168052]/30 bg-[#EBF7F1] p-4 text-base leading-relaxed text-[#116440] sm:p-5"
      >
        <p className="font-medium">
          {DERIVATIVE_LICENSE_STATEMENT}{' '}
          <a
            href={DERIVATIVE_LICENSE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#005BB5] underline underline-offset-2 hover:text-[#0071E3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
          >
            <span>Xem giấy phép CC BY-SA 4.0</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
        </p>
      </div>

      {/* Dòng cuối: Báo lỗi nội dung (ghi chú, chưa cần form) */}
      <aside
        aria-labelledby="report-error-heading"
        className="rounded-2xl border border-[#E5C88F] bg-[#FBF5EA] p-4 sm:p-5"
      >
        <div className="flex items-start gap-2.5">
          <Flag
            className="mt-0.5 h-4 w-4 shrink-0 text-[#854D00]"
            aria-hidden="true"
          />
          <div>
            <h2
              id="report-error-heading"
              className="text-base font-bold text-[#7A4400]"
            >
              Báo lỗi nội dung
            </h2>
            <p className="mt-1 text-base leading-relaxed text-[#7A4400]">
              {REPORT_CONTENT_ERROR_NOTE}
            </p>
          </div>
        </div>
      </aside>
    </section>
  );
}
