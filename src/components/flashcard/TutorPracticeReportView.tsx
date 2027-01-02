'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { reportBack, validReportDeckId } from './reportLinks';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Check,
  Copy,
  Download,
  FileUp,
  Lock,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import {
  buildTutorClassReport,
  formatTutorClassReportCsv,
  formatTutorClassReportTxt,
  type RawStudentReportFile,
} from './practice-storage';
import { createMockFlashcardRepository } from './repository';
import type { Word } from './types';

function formatShortDate(iso: string | null): string {
  if (!iso) return 'Chưa có';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Chưa có';
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mo}/${d.getFullYear()}`;
}

/**
 * Màn Báo cáo gia sư cho chế độ Luyện tập Flashcard.
 * QUYỀN RIÊNG TƯ: dữ liệu học sinh CHỈ được giữ trong state React (bộ nhớ trình duyệt),
 * TUYỆT ĐỐI không lưu vào localStorage.
 */
export default function TutorPracticeReportView() {
  // ?deck=<id>: back to that deck when it is valid and exists in this browser's library.
  const deckParam = validReportDeckId(useSearchParams().get('deck'));
  const [backDeck, setBackDeck] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  // Chỉ giữ trong bộ nhớ phiên hiện tại — không ghi localStorage
  const [loadedFiles, setLoadedFiles] = useState<RawStudentReportFile[]>([]);
  const [pasteInput, setPasteInput] = useState('');
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>(
    'idle',
  );
  const [wordsById, setWordsById] = useState<
    ReadonlyMap<string, Pick<Word, 'english' | 'vietnamese'>>
  >(() => new Map());

  // Chỉ ĐỌC danh mục từ hiện có để hiển thị chữ tiếng Anh / nghĩa Việt cho wordId (không ghi gì)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const repo = createMockFlashcardRepository();
        if (deckParam && repo.getDeckById(deckParam)) setBackDeck(deckParam);
        const snap = repo.getReviewSnapshotData();
        const map = new Map<string, Pick<Word, 'english' | 'vietnamese'>>();
        for (const w of snap.words) {
          map.set(w.id, { english: w.english, vietnamese: w.vietnamese });
        }
        setWordsById(map);
      } catch {
        // Bỏ qua nếu không đọc được kho từ cục bộ
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [deckParam]);
  const back = reportBack(backDeck);

  const report = useMemo(
    () => buildTutorClassReport(loadedFiles, { wordsById }),
    [loadedFiles, wordsById],
  );

  const reportTxt = useMemo(() => formatTutorClassReportTxt(report), [report]);
  const reportCsv = useMemo(() => formatTutorClassReportCsv(report), [report]);

  const handleSelectFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const filesArray = Array.from(fileList);
    e.target.value = '';
    setPasteNotice(null);
    setCopyStatus('idle');

    const readResults: RawStudentReportFile[] = [];
    for (const file of filesArray) {
      try {
        const rawText = await file.text();
        readResults.push({ fileName: file.name, rawText });
      } catch {
        readResults.push({ fileName: file.name, rawText: '' });
      }
    }
    setLoadedFiles((prev) => [...prev, ...readResults]);
  };

  const handleAddPastedJson = () => {
    const trimmed = pasteInput.trim();
    if (!trimmed) {
      setPasteNotice('Vui lòng dán nội dung JSON trước khi thêm.');
      return;
    }
    const index = loadedFiles.length + 1;
    setLoadedFiles((prev) => [
      ...prev,
      { fileName: `Dán trực tiếp #${index}`, rawText: trimmed },
    ]);
    setPasteInput('');
    setPasteNotice(null);
    setCopyStatus('idle');
  };

  const handleCopyReport = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(reportTxt);
      } else {
        const ta = document.createElement('textarea');
        ta.value = reportTxt;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopyStatus('copied');
    } catch {
      setCopyStatus('error');
    }
  };

  const handleDownloadTxt = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([reportTxt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bao-cao-luyen-tap-${stamp}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([reportCsv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bao-cao-luyen-tap-${stamp}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-[100dvh] bg-tc-paper text-tc-ink antialiased">
      {/* Header cố định nền sáng */}
      <header className="sticky top-0 z-30 border-b border-tc-line bg-tc-card">
        <div className="mx-auto flex min-h-[56px] max-w-[1040px] items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href={back.href}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-3 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
              data-report-back={backDeck ? 'deck' : 'library'}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{back.label}</span>
            </Link>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold uppercase tracking-wider text-tc-sea-text">
                Báo cáo gia sư
              </p>
              <p className="truncate text-sm font-bold text-tc-ink">
                Tổng hợp Luyện tập cả lớp
              </p>
            </div>
          </div>

          {loadedFiles.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setLoadedFiles([]);
                setCopyStatus('idle');
              }}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-3 text-xs font-semibold text-tc-danger hover:bg-tc-danger-surface"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Xóa khỏi phiên</span>
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-[1040px] space-y-5 px-3 py-5 sm:px-6 sm:py-7">
        {/* Khung chọn nhiều file JSON / dán JSON */}
        <section
          aria-label="Nạp tệp tiến độ học sinh"
          className="space-y-4 border border-tc-line bg-tc-card p-4 sm:p-6"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="text-lg font-bold text-tc-ink sm:text-xl">
                Báo cáo tiến độ Luyện tập cho gia sư
              </h1>
              <p className="mt-1 text-sm text-tc-ash">
                Chọn nhiều tệp <code>.json</code> do học sinh xuất từ chế độ
                Luyện tập (hoặc dán từng JSON) để tổng hợp ngay trên máy.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={report.validStudentCount === 0}
                onClick={() => void handleCopyReport()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper disabled:cursor-not-allowed disabled:border-tc-line disabled:bg-tc-paper disabled:text-tc-ash"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Chép báo cáo</span>
              </button>
              <button
                type="button"
                disabled={report.validStudentCount === 0}
                onClick={handleDownloadCsv}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper disabled:cursor-not-allowed disabled:border-tc-line disabled:bg-tc-paper disabled:text-tc-ash"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Tải .csv</span>
              </button>
              <button
                type="button"
                disabled={report.validStudentCount === 0}
                onClick={handleDownloadTxt}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-4 text-xs font-bold text-tc-on-accent hover:opacity-95 disabled:cursor-not-allowed disabled:bg-tc-paper disabled:text-tc-ash"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Tải .txt</span>
              </button>
            </div>
          </div>

          <div className="flex items-start gap-2 border border-sun-deep/50 bg-tc-sea-surface px-3.5 py-2.5 text-xs font-medium text-tc-ink">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Quyền riêng tư: dữ liệu học sinh chỉ được xử lý tạm trong bộ nhớ
              trình duyệt, <strong>không lưu vào localStorage</strong> và không
              gửi đi đâu. Tải lại trang sẽ xoá sạch dữ liệu vừa nạp.
            </span>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".json,application/json"
            onChange={handleSelectFiles}
            className="sr-only"
            aria-label="Chọn nhiều tệp JSON tiến độ học sinh"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-5 text-xs font-bold text-tc-on-accent hover:opacity-95"
            >
              <FileUp className="h-4 w-4" aria-hidden="true" />
              <span>Chọn nhiều file .json</span>
            </button>
            <span className="text-xs font-semibold text-tc-ash">
              Đã nạp: {loadedFiles.length} tệp ({report.validStudentCount} hợp
              lệ)
            </span>
          </div>

          {/* Ô dán JSON trực tiếp */}
          <div className="space-y-2 border-t border-tc-line pt-3">
            <label
              htmlFor="tutor-report-paste-json"
              className="block text-xs font-bold text-tc-ink"
            >
              Hoặc dán 1 nội dung JSON học sinh gửi qua tin nhắn:
            </label>
            <textarea
              id="tutor-report-paste-json"
              rows={3}
              value={pasteInput}
              onChange={(e) => {
                setPasteInput(e.target.value);
                setPasteNotice(null);
              }}
              placeholder='Dán chuỗi JSON {"format": "tutorcraft-flashcard-practice", ...} rồi bấm Thêm'
              className="w-full border border-tc-line-strong bg-tc-card p-3 font-mono text-base text-tc-ink placeholder:text-tc-ash focus:border-tc-focus focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAddPastedJson}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Thêm JSON vào báo cáo</span>
              </button>
              {pasteNotice && (
                <span className="text-xs font-semibold text-tc-danger">
                  {pasteNotice}
                </span>
              )}
            </div>
          </div>

          {copyStatus === 'copied' && (
            <p
              role="status"
              aria-live="polite"
              className="flex items-center gap-1.5 border border-tc-success bg-tc-success-surface px-3 py-2 text-xs font-semibold text-tc-success"
            >
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Đã chép báo cáo dạng văn bản vào khay nhớ tạm!</span>
            </p>
          )}
          {copyStatus === 'error' && (
            <p
              role="alert"
              className="border border-tc-danger bg-tc-danger-surface px-3 py-2 text-xs font-semibold text-tc-danger"
            >
              Không thể chép tự động — hãy bấm &ldquo;Tải .txt&rdquo;.
            </p>
          )}
        </section>

        {/* Cảnh báo các tệp bị bỏ qua do lỗi */}
        {report.skippedFiles.length > 0 && (
          <section
            role="alert"
            aria-label="Danh sách tệp lỗi bị bỏ qua"
            className="border border-tc-danger bg-tc-danger-surface p-4 text-xs text-tc-danger"
          >
            <div className="flex items-center gap-2 font-bold">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Đã bỏ qua {report.skippedFiles.length} tệp không hợp lệ:
              </span>
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {report.skippedFiles.map((sk, idx) => (
                <li key={`${sk.fileName}-${idx}`}>
                  <strong>{sk.fileName}</strong>: {sk.error}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Trạng thái trống hoặc nội dung báo cáo */}
        {report.validStudentCount === 0 ? (
          <section className="border border-dashed border-tc-line-strong bg-tc-card p-6 text-center">
            <BarChart3
              className="mx-auto h-8 w-8 text-tc-ink"
              aria-hidden="true"
            />
            <h2 className="mt-2 text-base font-bold text-tc-ink">
              Chưa có tệp tiến độ hợp lệ nào
            </h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-tc-ash">
              Hãy chọn các tệp <code>.json</code> mà học sinh xuất ra từ mục{' '}
              <strong>Xuất tiến độ</strong> trong màn Luyện tập, hoặc dán trực
              tiếp JSON ở ô phía trên.
            </p>
          </section>
        ) : (
          <div className="space-y-5">
            {/* 1. Tóm tắt từng học sinh */}
            <section
              aria-label="Tóm tắt từng học sinh"
              className="border border-tc-line bg-tc-card p-4 sm:p-6"
            >
              <h2 className="flex items-center gap-2 text-base font-bold text-tc-ink">
                <Users className="h-4 w-4" aria-hidden="true" />
                <span>
                  1. Tóm tắt từng học sinh ({report.students.length} em)
                </span>
              </h2>
              <p className="mt-2 text-xs text-tc-ash sm:hidden">
                Vuốt ngang để xem thêm
              </p>
              <div className="mt-2 overflow-x-auto border border-tc-line sm:mt-3">
                <table className="w-full min-w-[300px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-tc-line bg-tc-paper text-tc-ash">
                      <th className="px-3 py-2.5 font-bold">Nhãn học sinh</th>
                      <th className="px-3 py-2.5 font-bold">
                        Đã học (Thuộc / Học)
                      </th>
                      <th className="px-3 py-2.5 font-bold">Tỷ lệ đúng</th>
                      <th className="px-3 py-2.5 font-bold">Luyện gần nhất</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-tc-line">
                    {report.students.map((st, idx) => (
                      <tr key={`${st.label}-${idx}`} className="bg-tc-card">
                        <td className="px-3 py-2.5 font-bold text-tc-ink">
                          <span className="flex flex-wrap items-center gap-1.5 break-words">
                            <span>{st.label}</span>
                            {!st.hasPracticed && (
                              <span className="inline-block rounded-full border border-tc-sea-line bg-tc-sea-surface px-2 py-0.5 text-[11px] font-semibold text-tc-sea-text">
                                Chưa luyện
                              </span>
                            )}
                          </span>
                          <span className="block break-all text-[11px] font-normal text-tc-ash">
                            {st.fileName}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 tabular-nums text-tc-ink">
                          <span className="font-bold text-tc-ink">
                            {st.studiedCount}
                          </span>{' '}
                          <span className="text-tc-ash">
                            (
                            <span className="font-semibold text-tc-success">
                              {st.masteredCount}
                            </span>{' '}
                            / {st.learningCount})
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-bold tabular-nums text-tc-ink">
                          {st.accuracyPercent !== null
                            ? `${st.accuracyPercent}%`
                            : 'Chưa có'}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums text-tc-ash">
                          {st.lastPracticedAt
                            ? formatShortDate(st.lastPracticedAt)
                            : 'Chưa luyện'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* 2. Bảng Từ yếu nhất cả nhóm (xếp theo số em sai) */}
            <section
              aria-label="Từ yếu nhất cả nhóm"
              className="border border-tc-line bg-tc-card p-4 sm:p-6"
            >
              <h2 className="text-base font-bold text-tc-ink">
                2. Từ yếu nhất cả nhóm ({report.weakWords.length} từ · xếp theo
                số em sai)
              </h2>
              {report.weakWords.length === 0 ? (
                <p className="mt-2 text-sm text-tc-ash">
                  Chưa ghi nhận từ nào bị sai hoặc bấm &ldquo;Chưa biết&rdquo;
                  trong các tệp đã nạp.
                </p>
              ) : (
                <div>
                  <p className="mt-2 text-xs text-tc-ash sm:hidden">
                    Vuốt ngang để xem thêm
                  </p>
                  <div className="mt-2 overflow-x-auto border border-tc-line sm:mt-3">
                    <table className="w-full min-w-[300px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-tc-line bg-tc-paper text-tc-ash">
                        <th className="px-3 py-2.5 font-bold">Từ vựng</th>
                        <th className="px-3 py-2.5 font-bold">Số em yếu</th>
                        <th className="px-3 py-2.5 font-bold">Tỷ lệ lớp</th>
                        <th className="px-3 py-2.5 font-bold">
                          Sai / Chưa biết
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-tc-line">
                      {report.weakWords.map((w) => (
                        <tr
                          key={`${w.deckId}::${w.wordId}`}
                          className="bg-tc-card"
                        >
                          <td className="px-3 py-2.5">
                            <span className="block font-bold text-tc-ink">
                              {w.english ?? w.wordId}
                            </span>
                            {w.vietnamese && (
                              <span className="block text-[11px] text-tc-ash">
                                {w.vietnamese}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-bold tabular-nums text-tc-ink">
                            {w.studentCount}/{report.validStudentCount}
                          </td>
                          <td className="px-3 py-2.5 font-bold tabular-nums text-tc-danger">
                            {w.weakStudentPercent}%
                          </td>
                          <td className="px-3 py-2.5 tabular-nums text-tc-ink">
                            {w.totalWrong} sai · {w.totalUnknown} chưa biết
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                </div>
              )}
            </section>

            {/* 3. Học sinh chưa luyện */}
            <section
              aria-label="Học sinh chưa luyện"
              className="border border-tc-line bg-tc-card p-4 sm:p-6"
            >
              <h2 className="text-base font-bold text-tc-ink">
                3. Học sinh chưa luyện ({report.unpracticedStudents.length} em)
              </h2>
              {report.unpracticedStudents.length === 0 ? (
                <p className="mt-2 text-sm text-tc-success">
                  Tất cả học sinh trong danh sách đều đã có dữ liệu luyện tập.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {report.unpracticedStudents.map((st, idx) => (
                    <li
                      key={`${st.label}-unpracticed-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 border border-tc-sea-line bg-tc-sea-surface px-3.5 py-2.5 text-xs text-tc-ink"
                    >
                      <span className="font-bold text-tc-sea-text">
                        {st.label}
                      </span>
                      <span className="break-all text-tc-ash">
                        {st.fileName}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
