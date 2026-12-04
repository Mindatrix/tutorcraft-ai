export type SpeechAccent = 'en-US' | 'en-GB';

export interface SpeakOptions {
  accent?: SpeechAccent;
  slow?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

function pickVoice(accent: SpeechAccent): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const exact = voices.find(
    (v) => v.lang.toLowerCase() === accent.toLowerCase(),
  );
  if (exact) return exact;

  const prefix = accent.toLowerCase().replace('-', '_');
  const normalized = voices.find((v) =>
    v.lang.toLowerCase().replace('-', '_').startsWith(prefix),
  );
  if (normalized) return normalized;

  const anyEnglish = voices.find((v) => v.lang.toLowerCase().startsWith('en'));
  return anyEnglish ?? null;
}

export function stopSpeaking(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Bỏ qua nếu trình duyệt chặn cancel khi chưa khởi tạo
  }
}

export function speakEnglish(text: string, options: SpeakOptions = {}): boolean {
  const { accent = 'en-US', slow = false, onStart, onEnd, onError } = options;

  if (!isSpeechSupported()) {
    onError?.(
      'Trình duyệt hiện tại không hỗ trợ đọc phát âm (Web Speech API).',
    );
    return false;
  }

  const trimmed = text.trim();
  if (!trimmed) return false;

  try {
    window.speechSynthesis.cancel();
    const utterance = new window.SpeechSynthesisUtterance(trimmed);
    utterance.lang = accent;
    utterance.rate = slow ? 0.72 : 0.96;
    utterance.pitch = 1;

    const voice = pickVoice(accent);
    if (voice) {
      utterance.voice = voice;
    }

    utterance.onstart = () => onStart?.();
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => {
      onEnd?.();
      onError?.('Không thể phát âm thanh lúc này. Hãy thử lại hoặc kiểm tra loa.');
    };

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onError?.('Không thể khởi tạo giọng đọc của trình duyệt.');
    return false;
  }
}
