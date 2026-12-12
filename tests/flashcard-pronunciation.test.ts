import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUTO_READ_PREF_STORAGE_KEY,
  AUTOPLAY_BLOCKED_NOTICE,
  DEFAULT_PRONUNCIATION_ACCENT,
  isPronunciationSupported,
  loadAutoReadPreference,
  loadPronunciationPreference,
  PRONUNCIATION_PREF_STORAGE_KEY,
  resolvePronunciationVoice,
  saveAutoReadPreference,
  savePronunciationAccent,
  savePronunciationVoice,
  shouldAutoReadOnCardChange,
  speakPronunciation,
  stopPronunciation,
  subscribePronunciationVoices,
  type PronunciationVoiceLike,
  type SpeechSynthesisLike,
  type StorageLike,
  type UtteranceLike,
} from '../src/components/flashcard/pronunciation';
import {
  FLASHCARD_STORAGE_KEY,
  parseSnapshotRaw,
} from '../src/components/flashcard/repository';

function createMemoryStorage(): StorageLike & { rawMap: Map<string, string> } {
  const rawMap = new Map<string, string>();
  return {
    rawMap,
    getItem(key: string) {
      return rawMap.has(key) ? (rawMap.get(key) ?? null) : null;
    },
    setItem(key: string, value: string) {
      rawMap.set(key, value);
    },
  };
}

class MockUtterance implements UtteranceLike {
  text: string;
  lang = '';
  rate = 1;
  pitch = 1;
  voice: PronunciationVoiceLike | null = null;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((event: { error?: string }) => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

function createMockSynth(initialVoices: PronunciationVoiceLike[] = []) {
  let voices = [...initialVoices];
  const listeners = new Set<() => void>();
  const spoken: UtteranceLike[] = [];
  let cancelCount = 0;

  const synth: SpeechSynthesisLike = {
    getVoices: () => voices,
    speak(u: UtteranceLike) {
      spoken.push(u);
      u.onstart?.();
    },
    cancel() {
      cancelCount += 1;
    },
    addEventListener(_type, fn) {
      listeners.add(fn);
    },
    removeEventListener(_type, fn) {
      listeners.delete(fn);
    },
  };

  return {
    synth,
    spoken,
    getCancelCount: () => cancelCount,
    emitVoices(nextVoices: PronunciationVoiceLike[]) {
      voices = [...nextVoices];
      for (const fn of listeners) fn();
    },
  };
}

const SAMPLE_VOICES: PronunciationVoiceLike[] = [
  { name: 'Samantha', lang: 'en-US', voiceURI: 'us-samantha', localService: true },
  { name: 'Daniel', lang: 'en-GB', voiceURI: 'gb-daniel', localService: true },
  { name: 'Karen', lang: 'en-AU', voiceURI: 'au-karen', localService: true },
  { name: 'Linh', lang: 'vi-VN', voiceURI: 'vi-linh', localService: true },
];

test('Lưu và đọc lựa chọn giọng tại khoá riêng tutorcraft_pronunciation_pref_v1, mặc định en-US, không đụng dữ liệu flashcard cũ', () => {
  const store = createMemoryStorage();
  // Dữ liệu cũ không hề có khoá tutorcraft_pronunciation_pref_v1
  store.setItem(
    FLASHCARD_STORAGE_KEY,
    JSON.stringify({ folders: [], decks: [], words: [], deckWords: [] }),
  );

  const initial = loadPronunciationPreference(store);
  assert.equal(initial.accent, DEFAULT_PRONUNCIATION_ACCENT);
  assert.equal(initial.accent, 'en-US');

  // Lưu lựa chọn en-GB và giọng cụ thể
  savePronunciationAccent('en-GB', store);
  savePronunciationVoice('en-GB', 'gb-daniel', store);

  const reloaded = loadPronunciationPreference(store);
  assert.equal(reloaded.accent, 'en-GB');
  assert.equal(reloaded.voices['en-GB'], 'gb-daniel');
  assert.ok(store.rawMap.has(PRONUNCIATION_PREF_STORAGE_KEY));

  // Khoá flashcard cũ không bị thay đổi và vẫn đọc hợp lệ
  const parsedFlashcard = parseSnapshotRaw(store.getItem(FLASHCARD_STORAGE_KEY));
  assert.equal(parsedFlashcard.health.ok, true);
});

test('Không tự đọc khi khởi tạo / theo dõi voiceschanged; chỉ đọc khi bấm và dừng được bằng stopPronunciation', async () => {
  const mock = createMockSynth([]);

  let receivedCount = 0;
  const unsub = subscribePronunciationVoices((list) => {
    receivedCount = list.length;
  }, mock.synth);

  // Nạp giọng trễ qua sự kiện voiceschanged -> KHÔNG tự động phát âm
  mock.emitVoices(SAMPLE_VOICES);
  assert.equal(receivedCount, SAMPLE_VOICES.length);
  assert.equal(mock.spoken.length, 0);
  unsub();

  // Chỉ khi người dùng bấm nghe -> speakPronunciation mới gọi synth.speak
  let started = false;
  const res = await speakPronunciation('ecosystem', {
    accent: 'en-GB',
    synth: mock.synth,
    UtteranceCtor: MockUtterance,
    onStart: () => {
      started = true;
    },
  });

  assert.equal(res.ok, true);
  assert.equal(started, true);
  assert.equal(mock.spoken.length, 1);
  assert.equal(mock.spoken[0].text, 'ecosystem');
  assert.equal(mock.spoken[0].voice?.name, 'Daniel');
  assert.equal(res.usedFallback, false);

  // Dừng đọc khi bấm lại / chuyển thẻ / rời trang
  const cancelsBefore = mock.getCancelCount();
  stopPronunciation(mock.synth);
  assert.equal(mock.getCancelCount(), cancelsBefore + 1);
});

test('Chờ voiceschanged khi danh sách giọng nạp trễ, dự phòng giọng tiếng Anh gần nhất kèm thông báo nhỏ, và ẩn an toàn khi không hỗ trợ', async () => {
  // Khi trình duyệt không hỗ trợ speechSynthesis -> isPronunciationSupported = false, không ném lỗi
  assert.equal(isPronunciationSupported(null), false);
  const unsupportedRes = await speakPronunciation('hello', {
    synth: null,
    UtteranceCtor: MockUtterance,
  });
  assert.equal(unsupportedRes.ok, false);
  assert.equal(unsupportedRes.reason, 'unsupported');

  // Máy chỉ có giọng en-AU (thiếu cả en-US lẫn en-GB), nạp trễ qua voiceschanged
  const delayedMock = createMockSynth([]);
  let noticeMsg = '';
  const speakPromise = speakPronunciation('habitat', {
    accent: 'en-GB',
    synth: delayedMock.synth,
    UtteranceCtor: MockUtterance,
    waitVoicesTimeoutMs: 500,
    onNotice: (m) => {
      noticeMsg = m;
    },
  });

  // Giả lập sự kiện voiceschanged đến sau 20ms
  setTimeout(() => {
    delayedMock.emitVoices([
      { name: 'Karen', lang: 'en-AU', voiceURI: 'au-karen', localService: true },
      { name: 'Linh', lang: 'vi-VN', voiceURI: 'vi-linh', localService: true },
    ]);
  }, 20);

  const res = await speakPromise;
  assert.equal(res.ok, true);
  assert.equal(res.usedFallback, true);
  assert.equal(res.usedVoice?.name, 'Karen');
  assert.match(noticeMsg, /en-GB|gần nhất/i);

  // Kiểm tra hàm thuần resolvePronunciationVoice
  const fallbackMatch = resolvePronunciationVoice('en-US', undefined, [
    { name: 'Daniel', lang: 'en-GB', voiceURI: 'gb-daniel', localService: true },
  ]);
  assert.equal(fallbackMatch.usedFallback, true);
  assert.equal(fallbackMatch.voice?.name, 'Daniel');
  assert.ok(fallbackMatch.notice);
});

test('Chế độ Tự đọc: lưu trạng thái trong localStorage (mặc định TẮT), chỉ đọc khi thẻ đổi và nhắc khi bị chặn autoplay', async () => {
  const store = createMemoryStorage();
  // Mặc định TẮT khi chưa từng lưu
  assert.equal(loadAutoReadPreference(store), false);

  saveAutoReadPreference(true, store);
  assert.equal(store.rawMap.has(AUTO_READ_PREF_STORAGE_KEY), true);
  assert.equal(loadAutoReadPreference(store), true);

  saveAutoReadPreference(false, store);
  assert.equal(loadAutoReadPreference(store), false);

  // Logic đọc khi thẻ đổi
  assert.equal(
    shouldAutoReadOnCardChange({
      enabled: false,
      previousCardKey: null,
      nextCardKey: 'turn-1',
      text: 'ecosystem',
      isBackSide: false,
    }),
    false,
  );
  // Bật Tự đọc + thẻ mới hiện ra -> đọc
  assert.equal(
    shouldAutoReadOnCardChange({
      enabled: true,
      previousCardKey: null,
      nextCardKey: 'turn-1',
      text: 'ecosystem',
      isBackSide: false,
    }),
    true,
  );
  // Lật sang mặt nghĩa của cùng thẻ -> KHÔNG đọc lại
  assert.equal(
    shouldAutoReadOnCardChange({
      enabled: true,
      previousCardKey: 'turn-1',
      nextCardKey: 'turn-1',
      text: 'ecosystem',
      isBackSide: true,
    }),
    false,
  );
  // Thẻ mới hiện ra khi đang mở sẵn mặt nghĩa -> KHÔNG đọc
  assert.equal(
    shouldAutoReadOnCardChange({
      enabled: true,
      previousCardKey: 'turn-1',
      nextCardKey: 'turn-2',
      text: 'habitat',
      isBackSide: true,
    }),
    false,
  );
  // Chuyển sang thẻ mới (mặt trước) -> đọc
  assert.equal(
    shouldAutoReadOnCardChange({
      enabled: true,
      previousCardKey: 'turn-1',
      nextCardKey: 'turn-2',
      text: 'habitat',
      isBackSide: false,
    }),
    true,
  );

  // Giả lập trình duyệt chặn tự phát âm thanh (not-allowed) -> hiện nhắc "Bấm một lần để bật tiếng", không báo lỗi
  const blockedSynth: SpeechSynthesisLike = {
    getVoices: () => SAMPLE_VOICES,
    speak(u: UtteranceLike) {
      u.onerror?.({ error: 'not-allowed' });
    },
    cancel() {},
  };
  let noticeText = '';
  let blockedCallbackFired = false;
  await speakPronunciation('habitat', {
    accent: 'en-US',
    isAutoRead: true,
    synth: blockedSynth,
    UtteranceCtor: MockUtterance,
    onNotice: (m) => {
      noticeText = m;
    },
    onAutoplayBlocked: () => {
      blockedCallbackFired = true;
    },
  });

  assert.equal(blockedCallbackFired, true);
  assert.equal(noticeText, AUTOPLAY_BLOCKED_NOTICE);
  assert.equal(noticeText, 'Bấm một lần để bật tiếng');
});
