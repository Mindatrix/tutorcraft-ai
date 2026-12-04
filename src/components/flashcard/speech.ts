/**
 * BẢN TẠM: sao chép cách làm từ
 * `tutorcraft-dictionary/src/components/dictionary/speech.ts`
 * để dùng trong nhánh flashcard. Sẽ gộp thành module dùng chung sau khi merge.
 */

export type SpeechAccent = 'en-US' | 'en-GB';

export interface SpeechVoiceLike {
  name: string;
  lang: string;
  voiceURI: string;
  localService: boolean;
}

export interface VoiceOption {
  /** Định danh ổn định để lưu localStorage (voiceURI hoặc name) */
  id: string;
  name: string;
  lang: string;
  localService: boolean;
  isNatural: boolean;
}

export interface VoicePreferences {
  'en-US'?: string;
  'en-GB'?: string;
}

export interface SpeakOptions {
  accent?: SpeechAccent;
  voiceId?: string;
  slow?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

export interface SpeakResult {
  ok: boolean;
  reason?: 'unsupported' | 'empty' | 'no_voice_for_accent' | 'speech_error';
  message?: string;
  usedVoice?: VoiceOption;
}

const VOICE_PREFS_STORAGE_KEY = 'tutorcraft_dictionary_voice_prefs_v1';
const ACCENT_STORAGE_KEY = 'tutorcraft_flashcard_accent_v1';

const NATURAL_KEYWORDS = [
  'natural',
  'neural',
  'enhanced',
  'premium',
  'siri',
  'online',
];

const PREFERRED_US_NAMES = [
  'samantha',
  'ava',
  'allison',
  'alex',
  'nicky',
  'zoe',
  'evan',
  'nathan',
  'tom',
  'google us english',
  'aria',
  'jenny',
  'guy',
  'andrew',
  'emma',
  'brian',
];

const PREFERRED_GB_NAMES = [
  'daniel',
  'serena',
  'kate',
  'martha',
  'arthur',
  'stephanie',
  'oliver',
  'malcolm',
  'google uk english female',
  'google uk english male',
  'sonia',
  'ryan',
  'libby',
];

const NOVELTY_VOICE_NAMES = [
  'albert',
  'bad news',
  'bahh',
  'bells',
  'boing',
  'bubbles',
  'cellos',
  'good news',
  'jester',
  'organ',
  'superstar',
  'trinoids',
  'whisper',
  'wobble',
  'zarvox',
  'fred',
  'junior',
  'kathy',
  'ralph',
  'eddy',
  'flo',
  'grandma',
  'grandpa',
  'reed',
  'rocko',
  'sandy',
  'shelley',
];

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

function normalizeLang(lang: string): string {
  return lang.trim().replace(/_/g, '-').toLowerCase();
}

export function getVoiceId(voice: SpeechVoiceLike): string {
  return voice.voiceURI || voice.name;
}

export function matchesAccentStrictly(
  voice: SpeechVoiceLike,
  accent: SpeechAccent,
): boolean {
  const norm = normalizeLang(voice.lang);
  const target = accent.toLowerCase();
  return norm === target || norm.startsWith(`${target}-`);
}

function isNoveltyVoice(nameLower: string): boolean {
  return NOVELTY_VOICE_NAMES.some((kw) => nameLower.includes(kw));
}

function isNaturalVoice(voice: SpeechVoiceLike): boolean {
  const nameLower = voice.name.toLowerCase();
  if (isNoveltyVoice(nameLower)) return false;
  if (NATURAL_KEYWORDS.some((kw) => nameLower.includes(kw))) return true;
  if (
    PREFERRED_US_NAMES.some((kw) => nameLower.includes(kw)) ||
    PREFERRED_GB_NAMES.some((kw) => nameLower.includes(kw))
  ) {
    return true;
  }
  return false;
}

function scoreVoice(voice: SpeechVoiceLike, accent: SpeechAccent): number {
  const nameLower = voice.name.toLowerCase();
  let score = 0;

  if (isNoveltyVoice(nameLower)) {
    score -= 100;
  }

  if (NATURAL_KEYWORDS.some((kw) => nameLower.includes(kw))) {
    score += 50;
  }

  const preferredList =
    accent === 'en-US' ? PREFERRED_US_NAMES : PREFERRED_GB_NAMES;
  const preferredIdx = preferredList.findIndex((kw) => nameLower.includes(kw));
  if (preferredIdx !== -1) {
    score += 40 - Math.min(preferredIdx, 20);
  }

  if (nameLower.includes('compact')) {
    score -= 5;
  }

  if (voice.localService) {
    score += 3;
  }

  return score;
}

function toVoiceOption(voice: SpeechVoiceLike): VoiceOption {
  return {
    id: getVoiceId(voice),
    name: voice.name,
    lang: voice.lang,
    localService: voice.localService,
    isNatural: isNaturalVoice(voice),
  };
}

export function getRawVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSupported()) return [];
  try {
    return window.speechSynthesis.getVoices();
  } catch {
    return [];
  }
}

function dedupeByVoiceId<T extends SpeechVoiceLike>(voices: readonly T[]): T[] {
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const voice of voices) {
    const id = getVoiceId(voice);
    if (seen.has(id)) continue;
    seen.add(id);
    unique.push(voice);
  }
  return unique;
}

/**
 * Trả về danh sách giọng khớp chính xác `en-US` hoặc `en-GB`,
 * sắp xếp theo độ tự nhiên giảm dần và lọc trùng theo mã giọng (giữ bản ưu tiên cao nhất).
 * Không bao giờ lấy giọng vùng khác.
 */
export function getVoicesForAccent(
  accent: SpeechAccent,
  rawVoices: readonly SpeechVoiceLike[] = getRawVoices(),
): VoiceOption[] {
  const sorted = rawVoices
    .filter((v) => matchesAccentStrictly(v, accent))
    .sort((a, b) => {
      const diff = scoreVoice(b, accent) - scoreVoice(a, accent);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name, 'en');
    });
  return dedupeByVoiceId(sorted).map(toVoiceOption);
}

/**
 * Liệt kê toàn bộ giọng `en-*` có trên máy (phục vụ kiểm tra/chẩn đoán).
 */
export function getAllEnglishVoices(
  rawVoices: readonly SpeechVoiceLike[] = getRawVoices(),
): VoiceOption[] {
  return dedupeByVoiceId(
    rawVoices.filter((v) => normalizeLang(v.lang).startsWith('en')),
  ).map(toVoiceOption);
}

/**
 * Chờ trình duyệt tải xong danh sách giọng (lắng nghe sự kiện `voiceschanged`).
 */
export function waitForVoices(timeoutMs = 1500): Promise<SpeechSynthesisVoice[]> {
  if (!isSpeechSupported()) return Promise.resolve([]);

  const initial = getRawVoices();
  if (initial.length > 0) return Promise.resolve(initial);

  return new Promise((resolve) => {
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.speechSynthesis.removeEventListener('voiceschanged', onChanged);
      resolve(getRawVoices());
    };

    const onChanged = () => {
      if (getRawVoices().length > 0) {
        finish();
      }
    };

    const timer = window.setTimeout(finish, timeoutMs);
    window.speechSynthesis.addEventListener('voiceschanged', onChanged);
  });
}

/**
 * Theo dõi sự kiện `voiceschanged` của trình duyệt để cập nhật danh sách giọng ngay khi sẵn sàng.
 */
export function subscribeVoices(
  callback: (voices: SpeechSynthesisVoice[]) => void,
): () => void {
  if (!isSpeechSupported()) return () => {};

  const emit = () => callback(getRawVoices());
  emit();

  window.speechSynthesis.addEventListener('voiceschanged', emit);
  return () => {
    window.speechSynthesis.removeEventListener('voiceschanged', emit);
  };
}

export function loadPreferredAccent(): SpeechAccent {
  if (typeof window === 'undefined') return 'en-US';
  try {
    const raw = window.localStorage.getItem(ACCENT_STORAGE_KEY);
    return raw === 'en-GB' ? 'en-GB' : 'en-US';
  } catch {
    return 'en-US';
  }
}

export function savePreferredAccent(accent: SpeechAccent): SpeechAccent {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ACCENT_STORAGE_KEY, accent);
    } catch {
      // Bỏ qua nếu localStorage bị chặn hoặc đầy
    }
  }
  return accent;
}

export function loadVoicePreferences(): VoicePreferences {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(VOICE_PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<VoicePreferences>;
    const prefs: VoicePreferences = {};
    if (typeof parsed['en-US'] === 'string' && parsed['en-US'].trim()) {
      prefs['en-US'] = parsed['en-US'];
    }
    if (typeof parsed['en-GB'] === 'string' && parsed['en-GB'].trim()) {
      prefs['en-GB'] = parsed['en-GB'];
    }
    return prefs;
  } catch {
    return {};
  }
}

export function saveVoicePreference(
  accent: SpeechAccent,
  voiceId: string,
): VoicePreferences {
  const current = loadVoicePreferences();
  const next: VoicePreferences = { ...current, [accent]: voiceId };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(VOICE_PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Bỏ qua nếu localStorage bị chặn hoặc đầy
    }
  }
  return next;
}

/**
 * Chọn đúng giọng cho accent yêu cầu:
 * 1. Nếu người dùng đã chọn trước đó và giọng vẫn tồn tại trong accent này -> dùng giọng đó.
 * 2. Ngược lại chọn giọng tự nhiên nhất trong đúng accent đó.
 * 3. Nếu không có giọng nào khớp accent -> trả về null (KHÔNG rơi về giọng mặc định).
 */
export function resolveVoiceForAccent<T extends SpeechVoiceLike>(
  accent: SpeechAccent,
  preferredVoiceId?: string,
  rawVoices?: readonly T[],
): T | null {
  const source = (rawVoices ?? getRawVoices()) as readonly T[];
  const candidates = dedupeByVoiceId(
    source
      .filter((v) => matchesAccentStrictly(v, accent))
      .sort((a, b) => {
        const diff = scoreVoice(b, accent) - scoreVoice(a, accent);
        if (diff !== 0) return diff;
        return a.name.localeCompare(b.name, 'en');
      }),
  );

  if (candidates.length === 0) return null;

  if (preferredVoiceId) {
    const matched = candidates.find((v) => getVoiceId(v) === preferredVoiceId);
    if (matched) return matched;
  }

  return candidates[0] ?? null;
}

export function getMissingAccentMessage(accent: SpeechAccent): string {
  return accent === 'en-GB'
    ? 'Máy hiện chưa có giọng đọc Anh–Anh (en-GB). Hệ thống không tự chuyển sang giọng khác để tránh sai phát âm.'
    : 'Máy hiện chưa có giọng đọc Anh–Mỹ (en-US). Hệ thống không tự chuyển sang giọng khác để tránh sai phát âm.';
}

export function stopSpeaking(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Bỏ qua nếu trình duyệt chặn cancel khi chưa khởi tạo
  }
}

/**
 * Đọc tiếng Anh theo đúng giọng `en-US` hoặc `en-GB`.
 * Chờ `voiceschanged` nếu danh sách giọng chưa tải; nếu không có giọng khớp accent sẽ báo rõ và KHÔNG đọc.
 */
export async function speakEnglish(
  text: string,
  options: SpeakOptions = {},
): Promise<SpeakResult> {
  const {
    accent = loadPreferredAccent(),
    voiceId,
    slow = false,
    onStart,
    onEnd,
    onError,
  } = options;

  if (!isSpeechSupported()) {
    const message =
      'Trình duyệt hiện tại không hỗ trợ đọc phát âm (Web Speech API).';
    onError?.(message);
    return { ok: false, reason: 'unsupported', message };
  }

  const trimmed = text.trim();
  if (!trimmed) {
    return { ok: false, reason: 'empty' };
  }

  const rawVoices = await waitForVoices(1500);
  const savedPrefs = loadVoicePreferences();
  const targetVoiceId = voiceId ?? savedPrefs[accent];
  const chosenVoice = resolveVoiceForAccent(accent, targetVoiceId, rawVoices);

  if (!chosenVoice) {
    const message = getMissingAccentMessage(accent);
    onError?.(message);
    return { ok: false, reason: 'no_voice_for_accent', message };
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new window.SpeechSynthesisUtterance(trimmed);
    utterance.voice = chosenVoice;
    utterance.lang = chosenVoice.lang;
    utterance.rate = slow ? 0.72 : 0.96;
    utterance.pitch = 1;

    utterance.onstart = () => onStart?.();
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => {
      onEnd?.();
      onError?.('Không thể phát âm thanh lúc này. Hãy thử lại hoặc chọn giọng khác.');
    };

    window.speechSynthesis.speak(utterance);
    return { ok: true, usedVoice: toVoiceOption(chosenVoice) };
  } catch {
    const message = 'Không thể khởi tạo giọng đọc của trình duyệt.';
    onError?.(message);
    return { ok: false, reason: 'speech_error', message };
  }
}
