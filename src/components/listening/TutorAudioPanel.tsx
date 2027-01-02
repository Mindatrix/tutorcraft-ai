'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  HardDrive,
  Mic,
  RotateCcw,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  deleteTutorAudio,
  formatBytesVi,
  putTutorAudio,
  validateRecordedAudioBlob,
  validateUploadedAudioFile,
  type StorageEstimateSummary,
} from './audio-db';
import type { TutorAudioMeta, TutorAudioRecord } from './types';

export interface TutorAudioPanelProps {
  lessonId: string;
  currentAudio: TutorAudioMeta | null;
  previewObjectUrl: string | null;
  storageSummary: StorageEstimateSummary | null;
  onAudioChanged: (record: TutorAudioRecord | null) => void;
}

function pickSupportedRecorderMime(): string {
  if (typeof window === 'undefined' || typeof window.MediaRecorder === 'undefined') {
    return '';
  }
  const candidates = [
    'audio/mp4',
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (
      typeof window.MediaRecorder.isTypeSupported === 'function' &&
      window.MediaRecorder.isTypeSupported(mime)
    ) {
      return mime;
    }
  }
  return '';
}

export default function TutorAudioPanel({
  lessonId,
  currentAudio,
  previewObjectUrl,
  storageSummary,
  onAudioChanged,
}: TutorAudioPanelProps) {
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [isBusy, setIsBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);

  const stopRecordingResources = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recorderRef.current = null;
    setIsRecording(false);
  };

  useEffect(() => {
    return () => {
      try {
        if (recorderRef.current && recorderRef.current.state !== 'inactive') {
          recorderRef.current.stop();
        }
      } catch {
        // Bỏ qua lỗi khi unmount
      }
      stopRecordingResources();
    };
  }, []);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorMessage(null);
    setStatusMessage(null);

    const check = validateUploadedAudioFile(file);
    if (!check.valid) {
      setErrorMessage(check.error ?? 'File âm thanh không hợp lệ.');
      return;
    }

    setIsBusy(true);
    const record: TutorAudioRecord = {
      lessonId,
      blob: file,
      mimeType: file.type || 'audio/mpeg',
      fileName: file.name,
      sizeBytes: file.size,
      source: 'upload',
      updatedAt: new Date().toISOString(),
    };

    const res = await putTutorAudio(record);
    setIsBusy(false);

    if (!res.ok) {
      setErrorMessage(res.error ?? 'Không lưu được file âm thanh vào máy.');
      return;
    }

    onAudioChanged(record);
    setStatusMessage(
      `Đã lưu file "${file.name}" (${formatBytesVi(file.size)}) cho bài này.`,
    );
  };

  const handleStartRecording = async () => {
    setErrorMessage(null);
    setStatusMessage(null);

    if (
      typeof window === 'undefined' ||
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof window.MediaRecorder === 'undefined'
    ) {
      setErrorMessage(
        'Trình duyệt này không hỗ trợ thu âm trực tiếp (MediaRecorder). Bạn vẫn có thể đính file MP3/M4A/WAV từ máy.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = pickSupportedRecorderMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        stopRecordingResources();

        const check = validateRecordedAudioBlob(blob);
        if (!check.valid) {
          setErrorMessage(check.error ?? 'Bản thu âm không hợp lệ.');
          return;
        }

        const ext = finalMime.includes('mp4')
          ? 'm4a'
          : finalMime.includes('ogg')
            ? 'ogg'
            : 'webm';
        const record: TutorAudioRecord = {
          lessonId,
          blob,
          mimeType: finalMime,
          fileName: `thu-am-${lessonId}.${ext}`,
          sizeBytes: blob.size,
          source: 'recording',
          updatedAt: new Date().toISOString(),
        };

        setIsBusy(true);
        const res = await putTutorAudio(record);
        setIsBusy(false);

        if (!res.ok) {
          setErrorMessage(res.error ?? 'Không lưu được bản thu âm vào máy.');
          return;
        }

        onAudioChanged(record);
        setStatusMessage(
          `Đã lưu bản thu âm (${formatBytesVi(blob.size)}). Khi bấm Nghe bài sẽ phát bản thu này.`,
        );
      };

      recorder.onerror = () => {
        stopRecordingResources();
        setErrorMessage('Có lỗi trong lúc thu âm. Vui lòng thử lại.');
      };

      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      stopRecordingResources();
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorMessage(
          'Bạn đã từ chối quyền dùng micro. Hãy cấp quyền micro trong cài đặt trình duyệt rồi thử thu lại.',
        );
      } else if (name === 'NotFoundError') {
        setErrorMessage('Không tìm thấy micro trên thiết bị này.');
      } else {
        setErrorMessage('Không thể mở micro trên thiết bị này. Vui lòng thử lại.');
      }
    }
  };

  const handleStopRecording = () => {
    try {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      } else {
        stopRecordingResources();
      }
    } catch {
      stopRecordingResources();
    }
  };

  const handleDeleteAudio = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsBusy(true);
    const ok = await deleteTutorAudio(lessonId);
    setIsBusy(false);
    if (!ok) {
      setErrorMessage('Không xoá được âm thanh. Vui lòng thử lại.');
      return;
    }
    onAudioChanged(null);
    setStatusMessage('Đã xoá âm thanh gia sư. Bài nghe sẽ quay về giọng máy (en-US).');
  };

  return (
    <div className="mt-4 rounded-xl border border-tc-line bg-tc-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wide text-tc-ink">
          Âm thanh của gia sư (lưu trên máy này)
        </h2>
        {currentAudio && (
          <span className="rounded-full bg-tc-success-surface px-2.5 py-0.5 text-[11px] font-semibold text-tc-success">
            Đang dùng âm thanh gia sư ({formatBytesVi(currentAudio.sizeBytes)})
          </span>
        )}
      </div>

      {/* Ghi chú rõ phạm vi lưu trữ cục bộ */}
      <p className="mt-2 rounded-lg border border-tc-sea-line bg-tc-sea-surface px-3 py-2 text-xs leading-relaxed text-tc-sea-text">
        Âm thanh này chỉ nằm trên máy này, học sinh dùng máy khác sẽ chưa nghe được.
        Giới hạn tối đa 10 MB mỗi bài (MP3, M4A, WAV hoặc thu âm trực tiếp).
      </p>

      {/* Nút đính file và thu âm */}
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept=".mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/wav,audio/x-m4a"
          onChange={(e) => void handleFileChange(e)}
          className="sr-only"
          aria-label="Chọn file âm thanh MP3, M4A hoặc WAV từ máy"
        />
        <button
          type="button"
          disabled={isBusy || isRecording}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line bg-tc-card px-4 text-xs font-semibold text-tc-ink transition-colors hover:border-tc-sea-line hover:text-tc-sea-text disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          <span>Đính file (MP3/M4A/WAV)</span>
        </button>

        {!isRecording ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleStartRecording()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-straw px-4 text-xs font-semibold text-tc-on-straw transition-colors hover:bg-tc-straw disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
          >
            {currentAudio ? (
              <>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Thu lại</span>
              </>
            ) : (
              <>
                <Mic className="h-4 w-4" aria-hidden="true" />
                <span>Thu âm trực tiếp</span>
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStopRecording}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-danger-surface px-4 text-xs font-semibold text-tc-danger transition-colors hover:bg-tc-danger-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
          >
            <Square className="h-4 w-4" aria-hidden="true" />
            <span>Dừng thu ({recordSeconds}s)</span>
          </button>
        )}

        {currentAudio && !isRecording && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleDeleteAudio()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-danger bg-tc-danger-surface px-4 text-xs font-semibold text-tc-sea-text transition-colors hover:bg-tc-danger-surface disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Xoá âm thanh</span>
          </button>
        )}
      </div>

      {/* Nghe thử bản thu / file */}
      {currentAudio && previewObjectUrl && (
        <div className="mt-3 rounded-lg border border-tc-line bg-tc-paper p-3">
          <p className="truncate text-xs font-medium text-tc-ink">
            Nghe thử: {currentAudio.fileName} ({formatBytesVi(currentAudio.sizeBytes)})
          </p>
          <audio
            controls
            src={previewObjectUrl}
            aria-label="Nghe thử âm thanh gia sư đã lưu"
            className="mt-2 w-full"
          />
        </div>
      )}

      {statusMessage && (
        <p
          role="status"
          className="mt-3 rounded-lg bg-tc-success-surface px-3 py-2 text-xs font-medium text-tc-success"
        >
          {statusMessage}
        </p>
      )}

      {errorMessage && (
        <p
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-lg border border-tc-danger bg-tc-danger-surface px-3 py-2 text-xs text-tc-sea-text"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </p>
      )}

      {/* Dung lượng đang dùng */}
      {storageSummary && (
        <div className="mt-3 border-t border-tc-line pt-2.5 text-[11px] text-tc-ash">
          <p className="flex flex-wrap items-center gap-1.5">
            <HardDrive className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Âm thanh gia sư: <strong className="text-tc-ink">{storageSummary.tutorAudioCount} bài</strong> (
              {formatBytesVi(storageSummary.tutorAudioBytes)})
            </span>
            {storageSummary.supported &&
              storageSummary.usageBytes !== null &&
              storageSummary.quotaBytes !== null && (
                <span>
                  · Bộ nhớ trình duyệt: {formatBytesVi(storageSummary.usageBytes)} /{' '}
                  {formatBytesVi(storageSummary.quotaBytes)}
                </span>
              )}
          </p>
          {storageSummary.warningVi && (
            <p role="alert" className="mt-1.5 font-medium text-tc-sea-text">
              {storageSummary.warningVi}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
