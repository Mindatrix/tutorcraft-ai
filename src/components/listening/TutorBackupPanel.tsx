'use client';

import { useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  HardDrive,
  Upload,
  X,
} from 'lucide-react';
import {
  formatBytesVi,
  type StorageEstimateSummary,
} from './audio-db';
import {
  exportTutorBackup,
  importTutorBackup,
  parseTutorBackupJson,
  type BackupImportMode,
} from './backup';

export interface TutorBackupPanelProps {
  customLessonCount: number;
  storageSummary: StorageEstimateSummary | null;
  onImportCompleted: () => void;
  onClose: () => void;
}

function triggerJsonDownload(jsonText: string, fileName: string): void {
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function TutorBackupPanel({
  customLessonCount,
  storageSummary,
  onImportCompleted,
  onClose,
}: TutorBackupPanelProps) {
  const [importMode, setImportMode] = useState<BackupImportMode>('merge');
  const [pendingImport, setPendingImport] = useState<{
    jsonText: string;
    fileName: string;
    lessonsCount: number;
    audioCount: number;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExport = async () => {
    setErrorMessage(null);
    setWarningMessage(null);
    setStatusMessage(null);
    setIsBusy(true);

    try {
      const res = await exportTutorBackup();
      if (res.warningVi) {
        setWarningMessage(res.warningVi);
      }
      const stamp = new Date().toISOString().slice(0, 10);
      triggerJsonDownload(res.jsonText, `tutorcraft-listening-backup-${stamp}.json`);
      setStatusMessage(
        `Đã xuất file sao lưu (${formatBytesVi(res.sizeBytes)}): ${res.payload.customLessons.length} bài tự soạn và ${res.payload.audioFiles.length} file âm thanh.`,
      );
    } catch {
      setErrorMessage('Không thể xuất file sao lưu lúc này.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorMessage(null);
    setWarningMessage(null);
    setStatusMessage(null);
    setPendingImport(null);

    try {
      const jsonText = await file.text();
      const parsed = parseTutorBackupJson(jsonText);
      if (!parsed.valid) {
        setErrorMessage(parsed.error ?? 'File sao lưu không hợp lệ.');
        return;
      }

      if (importMode === 'replace') {
        // Yêu cầu xác nhận trước khi thay thế + sẽ tự sao lưu trước khi thay
        setPendingImport({
          jsonText,
          fileName: file.name,
          lessonsCount: parsed.customLessons.length,
          audioCount: parsed.audioRecords.length,
        });
        return;
      }

      setIsBusy(true);
      const res = await importTutorBackup(jsonText, 'merge');
      setIsBusy(false);
      if (!res.ok) {
        setErrorMessage(res.error ?? 'Không nhập được file sao lưu.');
        return;
      }
      onImportCompleted();
      setStatusMessage(
        `Đã thêm thành công ${res.importedLessonsCount} bài tự soạn và ${res.importedAudioCount} file âm thanh.`,
      );
    } catch {
      setIsBusy(false);
      setErrorMessage('Không đọc được file sao lưu đã chọn.');
    }
  };

  const handleConfirmReplace = async () => {
    if (!pendingImport) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setIsBusy(true);

    try {
      // Tự động xuất bản sao lưu trước khi thay thế
      const autoBackup = await exportTutorBackup();
      if (
        autoBackup.payload.customLessons.length > 0 ||
        autoBackup.payload.audioFiles.length > 0
      ) {
        triggerJsonDownload(
          autoBackup.jsonText,
          `tutorcraft-listening-auto-backup-${Date.now()}.json`,
        );
      }

      const res = await importTutorBackup(pendingImport.jsonText, 'replace');
      setPendingImport(null);
      setIsBusy(false);

      if (!res.ok) {
        setErrorMessage(res.error ?? 'Không thể thay thế dữ liệu.');
        return;
      }
      onImportCompleted();
      setStatusMessage(
        `Đã tự sao lưu bản cũ và thay thế bằng ${res.importedLessonsCount} bài tự soạn, ${res.importedAudioCount} file âm thanh.`,
      );
    } catch {
      setIsBusy(false);
      setErrorMessage('Có lỗi khi thay thế dữ liệu sao lưu.');
    }
  };

  return (
    <section
      aria-labelledby="backup-panel-heading"
      className="rounded-2xl border border-black/15 bg-[#FAFAFC] p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-2 border-b border-black/10 pb-3">
        <h2
          id="backup-panel-heading"
          className="text-base font-bold text-[#1D1D1F]"
        >
          Sao lưu &amp; Khôi phục dữ liệu gia sư
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng khung sao lưu"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-black/10 bg-white text-[#1D1D1F] hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-[#0071E3]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-[#515154]">
        Bài tự soạn và âm thanh của gia sư chỉ lưu trên trình duyệt máy này (học
        sinh dùng máy khác sẽ chưa nghe được). Hãy xuất file JSON định kỳ để lưu
        dự phòng hoặc chuyển sang máy khác.
      </p>

      {storageSummary && (
        <div className="mt-3 rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-xs text-[#515154]">
          <p className="flex flex-wrap items-center gap-1.5">
            <HardDrive className="h-4 w-4 shrink-0 text-[#0071E3]" aria-hidden="true" />
            <span>
              Hiện có <strong className="text-[#1D1D1F]">{customLessonCount}</strong> bài
              tự soạn ·{' '}
              <strong className="text-[#1D1D1F]">{storageSummary.tutorAudioCount}</strong>{' '}
              file âm thanh ({formatBytesVi(storageSummary.tutorAudioBytes)})
            </span>
          </p>
          {storageSummary.supported &&
            storageSummary.usageBytes !== null &&
            storageSummary.quotaBytes !== null && (
              <p className="mt-1 text-[11px] text-[#6E6E73]">
                Bộ nhớ trình duyệt đang dùng: {formatBytesVi(storageSummary.usageBytes)} /{' '}
                {formatBytesVi(storageSummary.quotaBytes)}
              </p>
            )}
          {storageSummary.warningVi && (
            <p role="alert" className="mt-1.5 font-semibold text-[#9A3412]">
              {storageSummary.warningVi}
            </p>
          )}
        </div>
      )}

      {/* Xuất sao lưu */}
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void handleExport()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0071E3] px-5 text-xs font-semibold text-white hover:bg-[#0076DF] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Xuất file sao lưu (.json)</span>
        </button>
      </div>

      {/* Nhập sao lưu */}
      <div className="mt-4 border-t border-black/10 pt-4">
        <p className="text-xs font-bold text-[#1D1D1F]">Nhập từ file sao lưu JSON</p>
        <div
          role="radiogroup"
          aria-label="Chọn chế độ nhập sao lưu"
          className="mt-2 flex flex-wrap gap-2"
        >
          <button
            type="button"
            role="radio"
            aria-checked={importMode === 'merge'}
            onClick={() => {
              setImportMode('merge');
              setPendingImport(null);
            }}
            className={`min-h-[44px] rounded-full border px-4 text-xs font-semibold transition-colors ${
              importMode === 'merge'
                ? 'border-[#0071E3] bg-[#EDF5FF] text-[#005BB5]'
                : 'border-black/15 bg-white text-[#515154]'
            }`}
          >
            Thêm vào dữ liệu hiện có
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={importMode === 'replace'}
            onClick={() => {
              setImportMode('replace');
              setPendingImport(null);
            }}
            className={`min-h-[44px] rounded-full border px-4 text-xs font-semibold transition-colors ${
              importMode === 'replace'
                ? 'border-[#D9531E] bg-[#FFF5F0] text-[#9A3412]'
                : 'border-black/15 bg-white text-[#515154]'
            }`}
          >
            Thay thế toàn bộ (tự sao lưu trước)
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={(e) => void handleFileSelected(e)}
          className="sr-only"
          aria-label="Chọn file JSON sao lưu bài nghe"
        />
        <button
          type="button"
          disabled={isBusy}
          onClick={() => fileInputRef.current?.click()}
          className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-black/15 bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:border-[#0071E3] hover:text-[#0071E3] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          <span>Chọn file JSON để nhập</span>
        </button>

        {/* Xác nhận trước khi Thay thế */}
        {pendingImport && (
          <div
            role="alertdialog"
            aria-label="Xác nhận thay thế toàn bộ dữ liệu gia sư"
            className="mt-3 rounded-xl border border-[#D9531E]/40 bg-[#FFF5F0] p-3.5 text-xs text-[#9A3412]"
          >
            <p className="font-bold">
              Xác nhận thay thế bằng “{pendingImport.fileName}”?
            </p>
            <p className="mt-1 leading-relaxed">
              Thao tác này sẽ xoá toàn bộ bài tự soạn và âm thanh hiện tại, rồi
              thay bằng {pendingImport.lessonsCount} bài và{' '}
              {pendingImport.audioCount} file âm thanh từ file nhập. Hệ thống sẽ
              tự động tải xuống một bản sao lưu dữ liệu cũ trước khi thay.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleConfirmReplace()}
                className="inline-flex min-h-[44px] items-center rounded-full bg-[#D9531E] px-4 text-xs font-semibold text-white hover:bg-[#B84316]"
              >
                Tự sao lưu &amp; Thay thế
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setPendingImport(null)}
                className="inline-flex min-h-[44px] items-center rounded-full border border-black/15 bg-white px-4 text-xs font-semibold text-[#1D1D1F]"
              >
                Huỷ
              </button>
            </div>
          </div>
        )}
      </div>

      {warningMessage && (
        <p
          role="status"
          className="mt-3 rounded-lg border border-[#E5C88F] bg-[#FBF5EA] px-3 py-2 text-xs font-medium text-[#7A4400]"
        >
          {warningMessage}
        </p>
      )}

      {statusMessage && (
        <p
          role="status"
          className="mt-3 rounded-lg bg-[#EBF7F1] px-3 py-2 text-xs font-medium text-[#116440]"
        >
          {statusMessage}
        </p>
      )}

      {errorMessage && (
        <p
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-lg border border-[#D9531E]/30 bg-[#FFF5F0] px-3 py-2 text-xs text-[#9A3412]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </p>
      )}
    </section>
  );
}
