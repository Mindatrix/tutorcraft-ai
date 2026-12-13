'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileUp,
  Info,
  Upload,
  X,
} from 'lucide-react';
import {
  exportPracticeJson,
  importPracticeData,
  MAX_STUDENT_LABEL_LENGTH,
  parseAndValidatePracticeExport,
  type PracticeExportPayload,
  type PracticeImportMode,
  type PracticeStoreV1,
} from './practice-storage';

function formatIsoDateShort(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm} ${dd}/${mo}/${yyyy}`;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    return true;
  } catch {
    return false;
  }
}

// =========================================================================
// 1. HỘP XUẤT TIẾN ĐỘ LUYỆN TẬP
// =========================================================================

export interface ExportPracticeProgressModalProps {
  practiceStore: PracticeStoreV1;
  onClose: () => void;
}

export function ExportPracticeProgressModal({
  practiceStore,
  onClose,
}: ExportPracticeProgressModalProps) {
  const [studentLabel, setStudentLabel] = useState('');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>(
    'idle',
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const jsonOutput = useMemo(
    () =>
      exportPracticeJson(practiceStore, {
        studentName: studentLabel.trim() || undefined,
      }),
    [practiceStore, studentLabel],
  );

  const wordCount = useMemo(() => {
    let total = 0;
    for (const m of Object.values(practiceStore.decks)) {
      total += Object.keys(m).length;
    }
    return total;
  }, [practiceStore]);

  const handleDownloadJson = () => {
    const slug = studentLabel
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24);
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = slug
      ? `tien-do-luyen-tap-${slug}-${stamp}.json`
      : `tien-do-luyen-tap-${stamp}.json`;
    const blob = new Blob([jsonOutput], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(jsonOutput);
    setCopyStatus(ok ? 'copied' : 'error');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-practice-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
    >
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col border border-black/15 bg-white text-[#1D1D1F] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-black/10 bg-[#F5F5F7] px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h2
              id="export-practice-title"
              className="truncate text-base font-bold text-[#1D1D1F]"
            >
              Xuất tiến độ Luyện tập
            </h2>
            <p className="text-xs text-[#515154]">
              {Object.keys(practiceStore.decks).length} bộ · {wordCount} từ có
              tiến độ · Định dạng JSON v1
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp xuất tiến độ"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[#3A3A3C] hover:bg-black/5"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <label
                htmlFor="practice-export-student-label"
                className="font-bold text-[#1D1D1F]"
              >
                Nhãn học sinh (tuỳ chọn)
              </label>
              <span className="text-[#515154]">
                {studentLabel.trim().length}/{MAX_STUDENT_LABEL_LENGTH}
              </span>
            </div>
            <input
              id="practice-export-student-label"
              type="text"
              maxLength={MAX_STUDENT_LABEL_LENGTH}
              value={studentLabel}
              onChange={(e) => {
                setStudentLabel(e.target.value);
                setCopyStatus('idle');
              }}
              placeholder="Ví dụ: Bé Bo, Bông, HS01..."
              className="min-h-[44px] w-full border border-black/25 bg-white px-3 text-base text-[#1D1D1F] placeholder:text-[#59595E] focus:border-[#005BB5] focus:outline-none"
            />
            <p className="mt-1.5 flex items-start gap-1.5 text-xs text-[#515154]">
              <Info
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#005BB5]"
                aria-hidden="true"
              />
              <span>
                Gợi ý: hãy dùng biệt danh hoặc mã số (không cần ghi tên thật)
                để bảo vệ quyền riêng tư khi gửi file cho gia sư.
              </span>
            </p>
          </div>

          {copyStatus === 'copied' && (
            <p
              role="status"
              aria-live="polite"
              className="flex items-center gap-1.5 border border-[#1B7A43]/40 bg-[#EAF6EE] px-3 py-2 text-xs font-semibold text-[#14532D]"
            >
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Đã chép JSON tiến độ vào khay nhớ tạm!</span>
            </p>
          )}
          {copyStatus === 'error' && (
            <p
              role="alert"
              className="border border-[#B42318]/40 bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#991B1B]"
            >
              Không thể chép tự động — hãy bấm &ldquo;Tải file .json&rdquo;.
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-black/10 bg-[#F5F5F7] px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center rounded-full border border-black/20 bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:bg-[#EAEAEF]"
          >
            Đóng (Esc)
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#1D1D1F] bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:bg-[#EAEAEF]"
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
            <span>Chép clipboard</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-ink px-5 text-xs font-bold text-white hover:opacity-95"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Tải file .json</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 2. HỘP NHẬP TIẾN ĐỘ LUYỆN TẬP (CHỌN FILE / DÁN JSON + XEM TRƯỚC + XÁC NHẬN)
// =========================================================================

export interface ImportPracticeProgressModalProps {
  currentStore: PracticeStoreV1;
  onClose: () => void;
  onImported: (nextStore: PracticeStoreV1, message: string) => void;
}

export function ImportPracticeProgressModal({
  currentStore,
  onClose,
  onImported,
}: ImportPracticeProgressModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawJson, setRawJson] = useState('');
  const [sourceLabel, setSourceLabel] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [validated, setValidated] = useState<{
    payload: PracticeExportPayload;
    summary: {
      studentName: string | null;
      deckCount: number;
      wordCount: number;
      historyCount: number;
      exportedAt: string;
    };
  } | null>(null);
  const [mode, setMode] = useState<PracticeImportMode>('merge');
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const validateRawText = (text: string, label: string) => {
    setRawJson(text);
    setSourceLabel(label);
    setConfirming(false);
    if (!text.trim()) {
      setValidated(null);
      setParseError(null);
      return;
    }
    const res = parseAndValidatePracticeExport(text);
    if (!res.ok) {
      setValidated(null);
      setParseError(res.error);
      return;
    }
    setParseError(null);
    setValidated({ payload: res.payload, summary: res.summary });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      validateRawText(text, file.name);
    } catch {
      setValidated(null);
      setParseError(`Không thể đọc tệp "${file.name}".`);
    }
  };

  const handleConfirmImport = () => {
    if (!validated) return;
    const res = importPracticeData(currentStore, validated.payload, mode);
    if (!res.ok) {
      setParseError(res.error ?? 'Không thể nhập tiến độ luyện tập.');
      setConfirming(false);
      return;
    }
    onImported(
      res.store,
      mode === 'replace'
        ? `Đã thay thế tiến độ Luyện tập (${res.mergedWords} từ, đã tự sao lưu bản cũ).`
        : `Đã gộp tiến độ Luyện tập (${res.mergedWords} từ, đã tự sao lưu bản cũ).`,
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-practice-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
    >
      <div className="flex max-h-[92dvh] w-full max-w-xl flex-col border border-black/15 bg-white text-[#1D1D1F] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-black/10 bg-[#F5F5F7] px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h2
              id="import-practice-title"
              className="truncate text-base font-bold text-[#1D1D1F]"
            >
              Nhập tiến độ Luyện tập
            </h2>
            <p className="text-xs text-[#515154]">
              Chọn file .json hoặc dán JSON tiến độ (tự sao lưu trước khi ghi)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp nhập tiến độ"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[#3A3A3C] hover:bg-black/5"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileChange}
          className="sr-only"
          aria-label="Chọn tệp JSON tiến độ Luyện tập"
        />

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {!confirming ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#1D1D1F] bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                >
                  <FileUp className="h-4 w-4" aria-hidden="true" />
                  <span>Chọn file .json</span>
                </button>
                {sourceLabel && (
                  <span className="text-xs font-medium text-[#515154]">
                    Nguồn: {sourceLabel}
                  </span>
                )}
              </div>

              <div>
                <label
                  htmlFor="import-practice-textarea"
                  className="mb-1 block text-xs font-bold text-[#1D1D1F]"
                >
                  Hoặc dán nội dung JSON tại đây:
                </label>
                <textarea
                  id="import-practice-textarea"
                  rows={4}
                  value={rawJson}
                  onChange={(e) => validateRawText(e.target.value, 'Văn bản dán')}
                  placeholder='{"format": "tutorcraft-flashcard-practice", "version": 1, ...}'
                  className="w-full border border-black/25 bg-white p-3 font-mono text-base text-[#1D1D1F] placeholder:text-[#59595E] focus:border-[#005BB5] focus:outline-none"
                />
              </div>

              {parseError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 border border-[#B42318]/40 bg-[#FEF2F2] px-3 py-2.5 text-xs font-semibold text-[#991B1B]"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{parseError}</span>
                </div>
              )}

              {/* Màn xem trước sau khi kiểm tra hợp lệ */}
              {validated && (
                <div className="space-y-3 border border-[#1B7A43]/40 bg-[#EAF6EE] p-3.5 text-xs text-[#1D1D1F]">
                  <p className="font-bold text-[#14532D]">
                    Xem trước tệp tiến độ hợp lệ
                  </p>
                  <dl className="grid grid-cols-2 gap-2">
                    <div>
                      <dt className="text-[#515154]">Nhãn học sinh</dt>
                      <dd className="font-bold text-[#1D1D1F]">
                        {validated.summary.studentName ?? 'Không gắn nhãn'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#515154]">Ngày xuất</dt>
                      <dd className="font-bold text-[#1D1D1F]">
                        {formatIsoDateShort(validated.summary.exportedAt)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#515154]">Số từ có tiến độ</dt>
                      <dd className="font-bold text-[#1D1D1F]">
                        {validated.summary.wordCount} từ ({validated.summary.deckCount} bộ)
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#515154]">Lịch sử vòng</dt>
                      <dd className="font-bold text-[#1D1D1F]">
                        {validated.summary.historyCount} vòng
                      </dd>
                    </div>
                  </dl>

                  <fieldset className="space-y-2 border-t border-[#1B7A43]/25 pt-3">
                    <legend className="text-xs font-bold text-[#1D1D1F]">
                      Chọn cách nhập:
                    </legend>
                    <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 border border-black/15 bg-white px-3 py-2">
                      <input
                        type="radio"
                        name="practice-import-mode"
                        checked={mode === 'merge'}
                        onChange={() => setMode('merge')}
                        className="h-4 w-4 accent-[#1D1D1F]"
                      />
                      <span>
                        <strong className="block text-[#1D1D1F]">
                          Gộp thêm (giữ mức thuộc cao hơn)
                        </strong>
                        <span className="text-[#515154]">
                          Giữ tiến độ hiện tại và gộp thêm các từ/mức mới hơn.
                        </span>
                      </span>
                    </label>
                    <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 border border-black/15 bg-white px-3 py-2">
                      <input
                        type="radio"
                        name="practice-import-mode"
                        checked={mode === 'replace'}
                        onChange={() => setMode('replace')}
                        className="h-4 w-4 accent-[#B42318]"
                      />
                      <span>
                        <strong className="block text-[#991B1B]">
                          Thay thế toàn bộ tiến độ hiện tại
                        </strong>
                        <span className="text-[#515154]">
                          Tự động sao lưu tiến độ cũ trước khi ghi đè.
                        </span>
                      </span>
                    </label>
                  </fieldset>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3 border border-[#B45309]/40 bg-[#FFF7E0] p-4 text-sm text-[#1D1D1F]">
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]"
                  aria-hidden="true"
                />
                <div className="space-y-1.5">
                  <h3 className="font-bold text-[#1D1D1F]">
                    Xác nhận{' '}
                    {mode === 'replace'
                      ? 'thay thế tiến độ Luyện tập'
                      : 'gộp tiến độ Luyện tập'}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#1D1D1F]">
                    {mode === 'replace'
                      ? 'Toàn bộ tiến độ Luyện tập hiện có trên máy sẽ được thay bằng tệp vừa chọn. Hệ thống sẽ tự động sao lưu bản cũ trước khi ghi đè.'
                      : 'Tiến độ từ tệp vừa chọn sẽ được gộp vào tiến độ hiện có trên máy. Hệ thống sẽ tự động sao lưu bản cũ trước khi ghi.'}
                  </p>
                  {validated && (
                    <p className="text-xs font-semibold text-[#515154]">
                      Tệp: {validated.summary.studentName ?? 'Không nhãn'} ·{' '}
                      {validated.summary.wordCount} từ
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-black/10 bg-[#F5F5F7] px-4 py-3 sm:px-6">
          {!confirming ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[44px] items-center rounded-full border border-black/20 bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:bg-[#EAEAEF]"
              >
                Hủy (Esc)
              </button>
              <button
                type="button"
                disabled={!validated}
                onClick={() => setConfirming(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-ink px-5 text-xs font-bold text-white hover:opacity-95 disabled:cursor-not-allowed disabled:bg-[#E5E5EA] disabled:text-[#48484A]"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Tiếp tục nhập</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="inline-flex min-h-[44px] items-center rounded-full border border-black/20 bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:bg-[#EAEAEF]"
              >
                Quay lại
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                className={`inline-flex min-h-[44px] items-center rounded-full px-5 text-xs font-bold text-white ${
                  mode === 'replace'
                    ? 'bg-[#B42318] hover:bg-[#911B12]'
                    : 'bg-ink hover:opacity-95'
                }`}
              >
                {mode === 'replace' ? 'Xác nhận thay thế' : 'Xác nhận gộp'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
