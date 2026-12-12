import type { ListeningLine, ListeningRate } from './types';

export interface EnglishVoiceStatus {
  supported: boolean;
  voicesLoaded: boolean;
  hasEnglishVoice: boolean;
  selectedVoice: SpeechSynthesisVoice | null;
}

export function isListeningSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * Chọn giọng đọc tiếng Anh ưu tiên en-US (không rơi sang giọng ngôn ngữ khác).
 */
export function pickEnglishUsVoice(
  voices: SpeechSynthesisVoice[],
): SpeechSynthesisVoice | null {
  const normalized = voices.filter((v) =>
    v.lang.toLowerCase().replace('_', '-').startsWith('en'),
  );
  if (normalized.length === 0) return null;

  const usVoices = normalized.filter((v) =>
    v.lang.toLowerCase().replace('_', '-').startsWith('en-us'),
  );
  const pool = usVoices.length > 0 ? usVoices : normalized;

  const preferred =
    pool.find((v) => /natural|neural|samantha|ava|aria|google us english/i.test(v.name)) ??
    pool.find((v) => v.default) ??
    pool[0];

  return preferred ?? null;
}

export function subscribeListeningVoices(
  onUpdate: (voices: SpeechSynthesisVoice[]) => void,
): () => void {
  if (!isListeningSpeechSupported()) return () => {};
  const synth = window.speechSynthesis;

  const emit = () => {
    try {
      onUpdate(synth.getVoices());
    } catch {
      onUpdate([]);
    }
  };

  emit();
  synth.addEventListener?.('voiceschanged', emit);
  return () => {
    synth.removeEventListener?.('voiceschanged', emit);
  };
}

export function stopListeningSpeech(): void {
  if (!isListeningSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Bỏ qua lỗi từ trình duyệt nếu hàng đợi đã trống
  }
}

export interface SequencePlaybackOptions {
  lines: ListeningLine[];
  startIndex: number;
  rate: ListeningRate;
  voice: SpeechSynthesisVoice | null;
  onLineStart: (index: number) => void;
  onComplete: () => void;
  onError: (message: string) => void;
}

/**
 * Phát tuần tự các câu thoại từ `startIndex` bằng speechSynthesis (lang en-US).
 * Trả về hàm cancel để dừng sạch khi đổi tốc độ ngay giữa bài hoặc thoát bài.
 */
export function playListeningSequence(options: SequencePlaybackOptions): () => void {
  const { lines, startIndex, rate, voice, onLineStart, onComplete, onError } = options;

  if (!isListeningSpeechSupported()) {
    onError('Trình duyệt hiện không hỗ trợ đọc giọng nói.');
    return () => {};
  }

  let cancelled = false;
  const synth = window.speechSynthesis;

  const speakAt = (index: number) => {
    if (cancelled) return;
    if (index < 0 || index >= lines.length) {
      onComplete();
      return;
    }

    onLineStart(index);
    const utterance = new SpeechSynthesisUtterance(lines[index].en);
    utterance.lang = 'en-US';
    utterance.rate = rate;
    if (voice) {
      utterance.voice = voice;
    }

    utterance.onend = () => {
      if (cancelled) return;
      speakAt(index + 1);
    };

    utterance.onerror = (event) => {
      if (cancelled) return;
      // Bỏ qua lỗi "interrupted" / "canceled" do người dùng chủ động dừng hoặc đổi tốc độ
      if (event.error === 'interrupted' || event.error === 'canceled') return;
      onError('Không thể phát âm thanh trên thiết bị này. Bạn có thể xem lời thoại bên dưới.');
    };

    try {
      synth.speak(utterance);
    } catch {
      if (!cancelled) {
        onError('Không thể phát âm thanh trên thiết bị này. Bạn có thể xem lời thoại bên dưới.');
      }
    }
  };

  stopListeningSpeech();
  speakAt(startIndex);

  return () => {
    cancelled = true;
    stopListeningSpeech();
  };
}
