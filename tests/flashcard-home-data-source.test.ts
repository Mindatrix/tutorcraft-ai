import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createApiHomePracticeDataSource,
  createDemoHomePracticeDataSource,
  createHomePracticeDataSource,
  resolveHomePracticeSourceMode,
} from '../src/components/flashcard/home-practice/data-source';
import type { HomeProgressStorageLike } from '../src/components/flashcard/home-practice/quick-practice';
import { buildHomeSuggestions } from '../src/components/flashcard/home-practice/suggestions';

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function createMemoryStorage(): HomeProgressStorageLike {
  const map = new Map<string, string>();
  return {
    getItem(k) {
      return map.has(k) ? (map.get(k) ?? null) : null;
    },
    setItem(k, v) {
      map.set(k, v);
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

test('S8a: resolveHomePracticeSourceMode chỉ bật api khi ?source=api, mặc định luôn là demo', () => {
  assert.equal(resolveHomePracticeSourceMode('api'), 'api');
  assert.equal(resolveHomePracticeSourceMode('  API '), 'api');
  assert.equal(resolveHomePracticeSourceMode(null), 'demo');
  assert.equal(resolveHomePracticeSourceMode(undefined), 'demo');
  assert.equal(resolveHomePracticeSourceMode(''), 'demo');
  assert.equal(resolveHomePracticeSourceMode('demo'), 'demo');
  assert.equal(resolveHomePracticeSourceMode('supabase'), 'demo');

  assert.equal(createHomePracticeDataSource('demo').mode, 'demo');
  assert.equal(createHomePracticeDataSource('api').mode, 'api');
});

test('S8a: API loadLessons ánh xạ đúng LessonSnapshot + progress map và chạy được buildHomeSuggestions', async () => {
  let capturedUrl = '';
  let capturedInit: RequestInit | undefined;
  const mockFetch: typeof fetch = async (input, init) => {
    capturedUrl = String(input);
    capturedInit = init;
    return makeJsonResponse({
      homePracticeEnabled: true,
      lessons: [
        {
          id: 'les-1',
          classId: 'cls-1',
          title: 'Động vật biển',
          topicId: 'dong-vat',
          topicName: 'Động vật',
          gameId: 'kayak',
          taughtAt: '2026-12-16T01:00:00.000Z',
          settings: { roundSize: 6 },
          words: [
            { id: 'w1', en: 'dolphin', vi: 'cá heo' },
            { id: 'w2', en: 'whale', vi: 'cá voi' },
          ],
        },
        {
          id: 'les-2',
          classId: 'cls-1',
          title: 'Bữa sáng',
          topicId: 'thuc-an',
          topicName: 'Thức ăn',
          gameId: 'fishing',
          taughtAt: '2026-12-15T01:00:00.000Z',
          settings: {},
          words: [
            { id: 'w3', en: 'bread', vi: 'bánh mì' },
            { id: 'w4', en: 'milk', vi: 'sữa' },
          ],
        },
      ],
      progress: [
        {
          lessonId: 'les-2',
          attempts: [
            { at: '2026-12-16T01:30:00.000Z', correct: 1, total: 2 },
          ],
          wrongWordIds: ['w4'],
          lastPracticedAt: '2026-12-16T01:30:00.000Z',
          completed: true,
        },
      ],
    });
  };

  const ds = createApiHomePracticeDataSource({ fetchImpl: mockFetch });
  const res = await ds.loadLessons();
  assert.equal(capturedUrl, '/api/student/lessons');
  assert.equal(capturedInit?.credentials, 'same-origin');
  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.equal(res.homePracticeEnabled, true);
  assert.equal(res.lessons.length, 2);
  assert.equal(res.lessons[0].gameId, 'kayak');
  assert.equal(res.progressByLessonId['les-2']?.attempts.length, 1);

  const suggestions = buildHomeSuggestions(
    res.lessons,
    res.progressByLessonId,
    new Date('2026-12-16T02:00:00.000Z'),
  );
  assert.deepEqual(
    suggestions.map((s) => [s.lessonId, s.kind]),
    [
      ['les-1', 'new-not-practiced'],
      ['les-2', 'low-accuracy'],
    ],
  );
});

test('S8a: API loadLessons xử lý rỗng (công tắc tắt), 401 chưa đăng nhập và lỗi mạng', async () => {
  // Công tắc tắt -> trả rỗng, không phải lỗi
  const offDs = createApiHomePracticeDataSource({
    fetchImpl: async () =>
      makeJsonResponse({ homePracticeEnabled: false, lessons: [], progress: [] }),
  });
  const offRes = await offDs.loadLessons();
  assert.equal(offRes.ok, true);
  if (offRes.ok) {
    assert.equal(offRes.homePracticeEnabled, false);
    assert.deepEqual(offRes.lessons, []);
  }

  // 401 chưa đăng nhập
  const unauthDs = createApiHomePracticeDataSource({
    fetchImpl: async () =>
      makeJsonResponse({ error: 'Phiên đăng nhập đã hết hạn.', reason: 'expired' }, 401),
  });
  const unauthRes = await unauthDs.loadLessons();
  assert.equal(unauthRes.ok, false);
  if (!unauthRes.ok) {
    assert.equal(unauthRes.error.code, 'unauthorized');
    assert.equal(unauthRes.error.status, 401);
  }

  // Lỗi mạng (fetch ném lỗi)
  const netDs = createApiHomePracticeDataSource({
    fetchImpl: async () => {
      throw new Error('offline');
    },
  });
  const netRes = await netDs.loadLessons();
  assert.equal(netRes.ok, false);
  if (!netRes.ok) {
    assert.equal(netRes.error.code, 'network_error');
  }
});

test('S8a: API submitAttempt gửi đúng payload và xử lý từng mã lỗi 403 / 404 / 409 / 429 / 401 / mạng', async () => {
  // Thành công 201
  let sentUrl = '';
  let sentBody = '';
  let sentCreds: RequestCredentials | undefined;
  const okDs = createApiHomePracticeDataSource({
    fetchImpl: async (input, init) => {
      sentUrl = String(input);
      sentBody = String(init?.body ?? '');
      sentCreds = init?.credentials;
      return makeJsonResponse(
        {
          attempt: { at: '2026-12-16T02:00:00.000Z', correct: 4, total: 5, completed: true },
          progress: {
            lessonId: 'les-1',
            attempts: [{ at: '2026-12-16T02:00:00.000Z', correct: 4, total: 5 }],
            wrongWordIds: ['w2'],
            lastPracticedAt: '2026-12-16T02:00:00.000Z',
            completed: true,
          },
        },
        201,
      );
    },
  });

  const okRes = await okDs.submitAttempt('les-1', {
    correct: 4,
    total: 5,
    wrongWordIds: ['w2'],
    completed: true,
  });
  assert.equal(sentUrl, '/api/student/lessons/les-1/attempts');
  assert.equal(sentCreds, 'same-origin');
  assert.deepEqual(JSON.parse(sentBody), {
    correct: 4,
    total: 5,
    wrongWordIds: ['w2'],
    completed: true,
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.progress.lessonId, 'les-1');
    assert.equal(okRes.progress.completed, true);
  }

  // Các mã lỗi HTTP
  const errorCases: Array<[number, Record<string, unknown>, string]> = [
    [401, { error: 'Hết phiên' }, 'unauthorized'],
    [403, { error: 'Thầy/cô đang tắt luyện ở nhà cho lớp này.' }, 'forbidden'],
    [404, { error: 'Không tìm thấy bài này.' }, 'not_found'],
    [409, { error: 'Bài đã lưu trữ nên không sửa được.' }, 'archived'],
    [429, { error: 'Quá 30 lần/giờ', retryAfterSec: 120 }, 'rate_limited'],
  ];

  for (const [status, payload, expectedCode] of errorCases) {
    const errDs = createApiHomePracticeDataSource({
      fetchImpl: async () => makeJsonResponse(payload, status),
    });
    const res = await errDs.submitAttempt('les-1', {
      correct: 1,
      total: 2,
      wrongWordIds: ['w1'],
      completed: true,
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.error.code, expectedCode);
      assert.equal(res.error.status, status);
      if (status === 429) assert.equal(res.error.retryAfterSec, 120);
    }
  }

  // Lỗi mạng khi submit
  const netErrDs = createApiHomePracticeDataSource({
    fetchImpl: async () => {
      throw new Error('network down');
    },
  });
  const netRes = await netErrDs.submitAttempt('les-1', {
    correct: 1,
    total: 2,
    wrongWordIds: ['w1'],
    completed: false,
  });
  assert.equal(netRes.ok, false);
  if (!netRes.ok) assert.equal(netRes.error.code, 'network_error');
});

test('S8a: bản demo giữ nguyên hành vi localStorage', async () => {
  const mem = createMemoryStorage();
  const ds = createDemoHomePracticeDataSource({
    storage: mem,
    now: () => new Date('2026-12-16T02:00:00.000Z'),
  });
  const before = await ds.loadLessons();
  assert.equal(before.ok, true);
  if (!before.ok) return;
  assert.equal(before.fromStorage, false);
  assert.ok(before.lessons.length >= 6);

  const sub = await ds.submitAttempt('lesson-dong-vat-01', {
    correct: 4,
    total: 5,
    wrongWordIds: ['w-dv-2'],
    completed: true,
  });
  assert.equal(sub.ok, true);

  const after = await ds.loadLessons();
  assert.equal(after.ok, true);
  if (!after.ok) return;
  assert.equal(after.fromStorage, true);
  assert.equal(after.progressByLessonId['lesson-dong-vat-01']?.attempts.length, 1);
});
