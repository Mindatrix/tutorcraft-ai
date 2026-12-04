export interface InMemoryRecording {
  /** Object URL tạm trong bộ nhớ trang (thu hồi bằng URL.revokeObjectURL khi xóa/đổi) */
  objectUrl: string;
  mimeType: string;
  durationSec: number;
  recordedAt: string;
}

export type MicErrorCode =
  | 'unsupported'
  | 'permission_denied'
  | 'no_microphone'
  | 'device_busy'
  | 'unknown';

export interface MicErrorInfo {
  code: MicErrorCode;
  message: string;
}

export function isRecordingSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof window.MediaRecorder !== 'undefined'
  );
}

export function pickSupportedAudioMimeType(): string | undefined {
  if (typeof window === 'undefined' || typeof window.MediaRecorder === 'undefined') {
    return undefined;
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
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
  return undefined;
}

export function mapMicrophoneError(err: unknown): MicErrorInfo {
  const name = err instanceof Error ? err.name : '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      code: 'permission_denied',
      message:
        'Quyền sử dụng micro đã bị từ chối. Hãy bấm biểu tượng quyền truy cập trên thanh địa chỉ trình duyệt, cho phép Micro cho trang này rồi thử lại.',
    };
  }

  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      code: 'no_microphone',
      message:
        'Không tìm thấy micro trên thiết bị. Hãy kiểm tra kết nối micro rồi thử ghi âm lại.',
    };
  }

  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      code: 'device_busy',
      message:
        'Micro đang bận hoặc bị ứng dụng khác chiếm quyền. Hãy đóng ứng dụng đó rồi thử lại.',
    };
  }

  if (name === 'SecurityError' || name === 'NotSupportedError') {
    return {
      code: 'unsupported',
      message:
        'Trình duyệt hoặc địa chỉ hiện tại không hỗ trợ truy cập micro (cần HTTPS hoặc localhost).',
    };
  }

  return {
    code: 'unknown',
    message: 'Không thể khởi động micro lúc này. Vui lòng thử lại.',
  };
}

export function revokeRecordingUrl(recording: InMemoryRecording | null): void {
  if (!recording?.objectUrl) return;
  try {
    URL.revokeObjectURL(recording.objectUrl);
  } catch {
    // Bỏ qua nếu URL đã được thu hồi trước đó
  }
}
