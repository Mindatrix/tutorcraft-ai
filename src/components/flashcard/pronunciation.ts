/**
 * Module phát âm tiếng Anh dùng chung (Web Speech API - speechSynthesis).
 *
 * LƯU Ý DÙNG CHUNG CHO ANTI 2 (PHẦN IPA):
 * - Toàn bộ logic chọn giọng Anh–Mỹ (en-US) / Anh–Anh (en-GB), chờ sự kiện `voiceschanged`,
 *   dự phòng giọng tiếng Anh gần nhất, đọc từ và dừng đọc đều tập trung tại file này.
 * - Lựa chọn giọng của người dùng được lưu riêng ở khoá localStorage:
 *     `tutorcraft_pronunciation_pref_v1`
 *   (mặc định `en-US`), tách biệt hoàn toàn với `tutorcraft_flashcard_demo_v1` để phần IPA
 *   (Anti 2) sau này có thể dùng chung trực tiếp cùng khoá và các hàm trong file này.
 */

export type PronunciationAccent = 'en-US' | 'en-GB';

export const PRONUNCIATION_PREF_STORAGE_KEY = 'tutorcraft_pronunciation_pref_v1';
export const AUTO_READ_PREF_STORAGE_KEY = 'tutorcraft_flashcard_auto_read_v1';
export const AUTOPLAY_BLOCKED_NOTICE = 'Bấm một lần để bật tiếng';
export const DEFAULT_PRONUNCIATION_ACCENT: PronunciationAccent = 'en-US';

export interface PronunciationVoiceLike {
  name: string;
  lang: string;
  voiceURI: string;
  localService: boolean;
}

export interface PronunciationVoiceOption {
  /** Định danh ổn định để lưu lựa chọn (voiceURI hoặc name) */
  id: string;
  name: string;
  lang: string;
  localService: boolean;
  isNatural: boolean;
}

export interface PronunciationVoiceMap {
  'en-US'?: string;
  'en-GB'?: string;
}

export interface PronunciationPreference {
  accent: PronunciationAccent;
  voices: PronunciationVoiceMap;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface UtteranceLike {
  text: string;
  lang: string;
  rate: number;
  pitch: number;
  voice: PronunciationVoiceLike | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
}

export interface SpeechSynthesisLike {
  readonly speaking?: boolean;
  readonly pending?: boolean;
  getVoices(): PronunciationVoiceLike[];
  speak(utterance: UtteranceLike): void;
  cancel(): void;
  addEventListener?(type: 'voiceschanged', listener: () => void): void;
  removeEventListener?(type: 'voiceschanged', listener: () => void): void;
}

export interface ResolvedVoiceMatch {
  voice: PronunciationVoiceOption | null;
  rawVoice: PronunciationVoiceLike | null;
  /** true khi không có giọng đúng vùng yêu cầu và phải dùng giọng tiếng Anh gần nhất */
  usedFallback: boolean;
  /** Thông báo tiếng Việt ngắn gọn khi phải dùng giọng gần nhất hoặc không có giọng tiếng Anh */
  notice: string | null;
}

export interface SpeakPronunciationOptions {
  accent?: PronunciationAccent;
  voiceId?: string;
  slow?: boolean;
  /** true khi gọi từ chế độ "Tự đọc" để xử lý chặn autoplay nhẹ nhàng */
  isAutoRead?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onNotice?: (message: string) => void;
  onAutoplayBlocked?: () => void;
  /** Tiêm mock cho unit test */
  synth?: SpeechSynthesisLike | null;
  UtteranceCtor?: new (text: string) => UtteranceLike;
  waitVoicesTimeoutMs?: number;
}

export interface SpeakPronunciationResult {
  ok: boolean;
  reason?: 'unsupported' | 'empty' | 'no_english_voice' | 'speech_error';
  usedVoice?: PronunciationVoiceOption;
  usedFallback?: boolean;
  notice?: string;
}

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

function resolveBrowserSynth(
  injected?: SpeechSynthesisLike | null,
): SpeechSynthesisLike | null {
  if (injected !== undefined) return injected;
  if (
    typeof window === 'undefined' ||
    typeof window.speechSynthesis === 'undefined'
  ) {
    return null;
  }
  return window.speechSynthesis as unknown as SpeechSynthesisLike;
}

function resolveBrowserStorage(
  injected?: StorageLike | null,
): StorageLike | null {
  if (injected !== undefined) return injected;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function isPronunciationSupported(
  synth?: SpeechSynthesisLike | null,
  UtteranceCtor?: new (text: string) => UtteranceLike,
): boolean {
  const activeSynth = resolveBrowserSynth(synth);
  if (!activeSynth) return false;
  if (UtteranceCtor) return true;
  return (
    typeof window !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

function normalizeLang(lang: string): string {
  return lang.trim().replace(/_/g, '-').toLowerCase();
}

export function getPronunciationVoiceId(voice: PronunciationVoiceLike): string {
  return voice.voiceURI || voice.name;
}

export function matchesAccentStrictly(
  voice: PronunciationVoiceLike,
  accent: PronunciationAccent,
): boolean {
  const norm = normalizeLang(voice.lang);
  const target = accent.toLowerCase();
  return norm === target || norm.startsWith(`${target}-`);
}

export function isEnglishVoice(voice: PronunciationVoiceLike): boolean {
  const norm = normalizeLang(voice.lang);
  return norm === 'en' || norm.startsWith('en-');
}

function isNoveltyVoice(nameLower: string): boolean {
  return NOVELTY_VOICE_NAMES.some((kw) => nameLower.includes(kw));
}

function isNaturalVoice(voice: PronunciationVoiceLike): boolean {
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

function scoreVoice(
  voice: PronunciationVoiceLike,
  accent: PronunciationAccent,
): number {
  const nameLower = voice.name.toLowerCase();
  let score = 0;

  if (isNoveltyVoice(nameLower)) score -= 100;
  if (NATURAL_KEYWORDS.some((kw) => nameLower.includes(kw))) score += 50;

  const preferredList =
    accent === 'en-US' ? PREFERRED_US_NAMES : PREFERRED_GB_NAMES;
  const preferredIdx = preferredList.findIndex((kw) => nameLower.includes(kw));
  if (preferredIdx !== -1) {
    score += 40 - Math.min(preferredIdx, 20);
  }

  if (nameLower.includes('compact')) score -= 5;
  if (voice.localService) score += 3;

  return score;
}

function toVoiceOption(
  voice: PronunciationVoiceLike,
): PronunciationVoiceOption {
  return {
    id: getPronunciationVoiceId(voice),
    name: voice.name,
    lang: voice.lang,
    localService: voice.localService,
    isNatural: isNaturalVoice(voice),
  };
}

function dedupeByVoiceId<T extends PronunciationVoiceLike>(
  voices: readonly T[],
): T[] {
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const voice of voices) {
    const id = getPronunciationVoiceId(voice);
    if (seen.has(id)) continue;
    seen.add(id);
    unique.push(voice);
  }
  return unique;
}

export function getRawPronunciationVoices(
  synth?: SpeechSynthesisLike | null,
): PronunciationVoiceLike[] {
  const activeSynth = resolveBrowserSynth(synth);
  if (!activeSynth) return [];
  try {
    return activeSynth.getVoices();
  } catch {
    return [];
  }
}

/**
 * Danh sách giọng khớp chính xác en-US hoặc en-GB (đã lọc trùng mã trên Safari).
 */
export function getVoicesForPronunciationAccent(
  accent: PronunciationAccent,
  rawVoices: readonly PronunciationVoiceLike[] = getRawPronunciationVoices(),
): PronunciationVoiceOption[] {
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
 * Danh sách tất cả giọng tiếng Anh (en-*) trên máy.
 */
export function getAllEnglishPronunciationVoices(
  rawVoices: readonly PronunciationVoiceLike[] = getRawPronunciationVoices(),
): PronunciationVoiceOption[] {
  const sorted = rawVoices
    .filter(isEnglishVoice)
    .sort((a, b) => a.lang.localeCompare(b.lang, 'en') || a.name.localeCompare(b.name, 'en'));
  return dedupeByVoiceId(sorted).map(toVoiceOption);
}

/**
 * Chọn giọng đọc cho accent mong muốn:
 * 1) Ưu tiên giọng khớp chính xác `en-US` hoặc `en-GB` (tôn trọng giọng người dùng đã chọn).
 * 2) Nếu máy không có giọng vùng đó -> dự phòng bằng giọng tiếng Anh gần nhất (`en-*`)
 *    kèm thông báo nhỏ bằng tiếng Việt.
 */
export function resolvePronunciationVoice(
  accent: PronunciationAccent,
  preferredVoiceId: string | undefined,
  rawVoices: readonly PronunciationVoiceLike[] = getRawPronunciationVoices(),
): ResolvedVoiceMatch {
  const exactSorted = dedupeByVoiceId(
    rawVoices
      .filter((v) => matchesAccentStrictly(v, accent))
      .sort((a, b) => {
        const diff = scoreVoice(b, accent) - scoreVoice(a, accent);
        if (diff !== 0) return diff;
        return a.name.localeCompare(b.name, 'en');
      }),
  );

  if (exactSorted.length > 0) {
    const chosen = preferredVoiceId
      ? exactSorted.find((v) => getPronunciationVoiceId(v) === preferredVoiceId) ??
        exactSorted[0]
      : exactSorted[0];
    return {
      voice: toVoiceOption(chosen),
      rawVoice: chosen,
      usedFallback: false,
      notice: null,
    };
  }

  // Dự phòng: ưu tiên giọng chuẩn còn lại (US <-> GB), sau đó tới bất kỳ giọng en-* nào
  const otherStandardAccent: PronunciationAccent =
    accent === 'en-US' ? 'en-GB' : 'en-US';
  const fallbackPool = dedupeByVoiceId(
    rawVoices.filter(isEnglishVoice).sort((a, b) => {
      const aOther = matchesAccentStrictly(a, otherStandardAccent) ? 1 : 0;
      const bOther = matchesAccentStrictly(b, otherStandardAccent) ? 1 : 0;
      if (bOther !== aOther) return bOther - aOther;
      const diff =
        scoreVoice(b, otherStandardAccent) - scoreVoice(a, otherStandardAccent);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name, 'en');
    }),
  );

  const accentLabel =
    accent === 'en-GB' ? 'Anh–Anh (en-GB)' : 'Anh–Mỹ (en-US)';

  if (fallbackPool.length > 0) {
    const chosen = fallbackPool[0];
    const opt = toVoiceOption(chosen);
    return {
      voice: opt,
      rawVoice: chosen,
      usedFallback: true,
      notice: `Máy chưa có giọng ${accentLabel}, đang dùng giọng tiếng Anh gần nhất (${opt.name} · ${opt.lang}).`,
    };
  }

  return {
    voice: null,
    rawVoice: null,
    usedFallback: false,
    notice: `Thiết bị này chưa có giọng tiếng Anh để đọc.`,
  };
}

/**
 * Đọc lựa chọn phát âm từ khoá riêng `tutorcraft_pronunciation_pref_v1`.
 * Nếu chưa có khoá (dữ liệu cũ) hoặc JSON lỗi -> trả về mặc định `en-US`.
 */
export function loadPronunciationPreference(
  storage?: StorageLike | null,
): PronunciationPreference {
  const store = resolveBrowserStorage(storage);
  if (!store) {
    return { accent: DEFAULT_PRONUNCIATION_ACCENT, voices: {} };
  }
  try {
    const raw = store.getItem(PRONUNCIATION_PREF_STORAGE_KEY);
    if (!raw) {
      return { accent: DEFAULT_PRONUNCIATION_ACCENT, voices: {} };
    }
    const parsed = JSON.parse(raw) as Partial<PronunciationPreference> | null;
    if (!parsed || typeof parsed !== 'object') {
      return { accent: DEFAULT_PRONUNCIATION_ACCENT, voices: {} };
    }
    const accent: PronunciationAccent =
      parsed.accent === 'en-GB' || parsed.accent === 'en-US'
        ? parsed.accent
        : DEFAULT_PRONUNCIATION_ACCENT;
    const voices: PronunciationVoiceMap = {};
    if (parsed.voices && typeof parsed.voices === 'object') {
      if (typeof parsed.voices['en-US'] === 'string') {
        voices['en-US'] = parsed.voices['en-US'];
      }
      if (typeof parsed.voices['en-GB'] === 'string') {
        voices['en-GB'] = parsed.voices['en-GB'];
      }
    }
    return { accent, voices };
  } catch {
    return { accent: DEFAULT_PRONUNCIATION_ACCENT, voices: {} };
  }
}

export function savePronunciationPreference(
  pref: PronunciationPreference,
  storage?: StorageLike | null,
): PronunciationPreference {
  const normalized: PronunciationPreference = {
    accent:
      pref.accent === 'en-GB' || pref.accent === 'en-US'
        ? pref.accent
        : DEFAULT_PRONUNCIATION_ACCENT,
    voices: {
      ...(pref.voices['en-US'] ? { 'en-US': pref.voices['en-US'] } : {}),
      ...(pref.voices['en-GB'] ? { 'en-GB': pref.voices['en-GB'] } : {}),
    },
  };
  const store = resolveBrowserStorage(storage);
  if (store) {
    try {
      store.setItem(PRONUNCIATION_PREF_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Bỏ qua lỗi quota / private mode
    }
  }
  return normalized;
}

export function savePronunciationAccent(
  accent: PronunciationAccent,
  storage?: StorageLike | null,
): PronunciationPreference {
  const current = loadPronunciationPreference(storage);
  return savePronunciationPreference({ ...current, accent }, storage);
}

export function savePronunciationVoice(
  accent: PronunciationAccent,
  voiceId: string,
  storage?: StorageLike | null,
): PronunciationPreference {
  const current = loadPronunciationPreference(storage);
  return savePronunciationPreference(
    {
      ...current,
      voices: { ...current.voices, [accent]: voiceId },
    },
    storage,
  );
}

/**
 * Đọc trạng thái chế độ "Tự đọc" từ localStorage (mặc định TẮT = false).
 */
export function loadAutoReadPreference(
  storage?: StorageLike | null,
): boolean {
  const store = resolveBrowserStorage(storage);
  if (!store) return false;
  try {
    const raw = store.getItem(AUTO_READ_PREF_STORAGE_KEY);
    return raw === '1' || raw === 'true';
  } catch {
    return false;
  }
}

/**
 * Lưu trạng thái bật/tắt chế độ "Tự đọc" vào localStorage.
 */
export function saveAutoReadPreference(
  enabled: boolean,
  storage?: StorageLike | null,
): boolean {
  const normalized = Boolean(enabled);
  const store = resolveBrowserStorage(storage);
  if (store) {
    try {
      store.setItem(AUTO_READ_PREF_STORAGE_KEY, normalized ? '1' : '0');
    } catch {
      // Bỏ qua lỗi quota / private mode
    }
  }
  return normalized;
}

/**
 * Quyết định có tự đọc từ tiếng Anh khi thẻ hiện ra hay không:
 * - Chỉ đọc khi bật "Tự đọc", có nội dung tiếng Anh, không ở mặt nghĩa (isBackSide),
 *   và mã thẻ (nextCardKey) thực sự thay đổi so với lần đọc trước.
 */
export function shouldAutoReadOnCardChange(input: {
  enabled: boolean;
  previousCardKey: string | null;
  nextCardKey: string | null;
  text: string;
  isBackSide?: boolean;
}): boolean {
  if (!input.enabled) return false;
  if (input.isBackSide) return false;
  if (!input.nextCardKey || !input.text.trim()) return false;
  return input.nextCardKey !== input.previousCardKey;
}

/**
 * Chờ danh sách giọng của trình duyệt nạp xong qua sự kiện `voiceschanged`.
 */
export function waitForPronunciationVoices(
  synth?: SpeechSynthesisLike | null,
  timeoutMs = 1500,
): Promise<PronunciationVoiceLike[]> {
  const activeSynth = resolveBrowserSynth(synth);
  if (!activeSynth) return Promise.resolve([]);

  const initial = getRawPronunciationVoices(activeSynth);
  if (initial.length > 0) return Promise.resolve(initial);

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      activeSynth.removeEventListener?.('voiceschanged', onVoicesChanged);
      resolve(getRawPronunciationVoices(activeSynth));
    };

    const onVoicesChanged = () => {
      if (getRawPronunciationVoices(activeSynth).length > 0) {
        finish();
      }
    };

    activeSynth.addEventListener?.('voiceschanged', onVoicesChanged);
    const timer = setTimeout(finish, timeoutMs);
  });
}

/**
 * Theo dõi sự kiện `voiceschanged` để cập nhật danh sách giọng trên giao diện.
 */
export function subscribePronunciationVoices(
  onUpdate: (voices: PronunciationVoiceLike[]) => void,
  synth?: SpeechSynthesisLike | null,
): () => void {
  const activeSynth = resolveBrowserSynth(synth);
  if (!activeSynth) {
    onUpdate([]);
    return () => {};
  }

  const emit = () => onUpdate(getRawPronunciationVoices(activeSynth));
  emit();
  activeSynth.addEventListener?.('voiceschanged', emit);
  return () => {
    activeSynth.removeEventListener?.('voiceschanged', emit);
  };
}

export function stopPronunciation(synth?: SpeechSynthesisLike | null): void {
  const activeSynth = resolveBrowserSynth(synth);
  if (!activeSynth) return;
  try {
    activeSynth.cancel();
  } catch {
    // Bỏ qua
  }
}

/**
 * Đọc một từ / cụm từ tiếng Anh. Chỉ phát khi người dùng chủ động bấm.
 */
export async function speakPronunciation(
  text: string,
  options: SpeakPronunciationOptions = {},
): Promise<SpeakPronunciationResult> {
  const clean = text.trim();
  if (!clean) return { ok: false, reason: 'empty' };

  const activeSynth = resolveBrowserSynth(options.synth);
  const UtteranceCtor =
    options.UtteranceCtor ??
    (typeof window !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
      ? (window.SpeechSynthesisUtterance as unknown as new (
          t: string,
        ) => UtteranceLike)
      : undefined);

  if (!activeSynth || !UtteranceCtor) {
    return { ok: false, reason: 'unsupported' };
  }

  const accent = options.accent ?? DEFAULT_PRONUNCIATION_ACCENT;
  const rawVoices = await waitForPronunciationVoices(
    activeSynth,
    options.waitVoicesTimeoutMs ?? 1500,
  );
  const resolved = resolvePronunciationVoice(accent, options.voiceId, rawVoices);

  if (!resolved.voice || !resolved.rawVoice) {
    if (resolved.notice) options.onNotice?.(resolved.notice);
    return {
      ok: false,
      reason: 'no_english_voice',
      notice: resolved.notice ?? undefined,
    };
  }

  if (resolved.usedFallback && resolved.notice) {
    options.onNotice?.(resolved.notice);
  }

  try {
    activeSynth.cancel();
    const utterance = new UtteranceCtor(clean);
    utterance.voice = resolved.rawVoice;
    utterance.lang = resolved.rawVoice.lang || accent;
    utterance.rate = options.slow ? 0.72 : 0.94;
    utterance.pitch = 1;
    utterance.onstart = () => options.onStart?.();
    utterance.onend = () => options.onEnd?.();
    utterance.onerror = (ev) => {
      if (ev?.error === 'interrupted' || ev?.error === 'canceled') {
        options.onEnd?.();
        return;
      }
      if (
        ev?.error === 'not-allowed' ||
        ev?.error === 'service-not-allowed' ||
        (options.isAutoRead && ev?.error === 'audio-busy')
      ) {
        options.onAutoplayBlocked?.();
        options.onNotice?.(AUTOPLAY_BLOCKED_NOTICE);
        options.onEnd?.();
        return;
      }
      if (options.isAutoRead) {
        options.onAutoplayBlocked?.();
        options.onNotice?.(AUTOPLAY_BLOCKED_NOTICE);
        options.onEnd?.();
        return;
      }
      options.onNotice?.('Không thể phát âm trên trình duyệt lúc này.');
      options.onEnd?.();
    };
    activeSynth.speak(utterance);
    return {
      ok: true,
      usedVoice: resolved.voice,
      usedFallback: resolved.usedFallback,
      notice: resolved.notice ?? undefined,
    };
  } catch (err) {
    const isBlocked =
      options.isAutoRead ||
      (err instanceof Error && err.name === 'NotAllowedError');
    if (isBlocked) {
      options.onAutoplayBlocked?.();
      options.onNotice?.(AUTOPLAY_BLOCKED_NOTICE);
      options.onEnd?.();
      return {
        ok: false,
        reason: 'speech_error',
        notice: AUTOPLAY_BLOCKED_NOTICE,
      };
    }
    options.onNotice?.('Không thể phát âm trên trình duyệt lúc này.');
    options.onEnd?.();
    return {
      ok: false,
      reason: 'speech_error',
      notice: 'Không thể phát âm trên trình duyệt lúc này.',
    };
  }
}
