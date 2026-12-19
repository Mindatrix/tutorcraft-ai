import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveHomePracticeSourceMode } from '../src/components/flashcard/home-practice/data-source';
import { buildHomePracticeReport } from '../src/components/flashcard/home-practice/home-report';
import {
  createApiTutorDataSource,
  createDemoTutorDataSource,
  createTutorHomePracticeDataSource,
} from '../src/components/flashcard/home-practice/tutor-data-source';
import {
  CUSTOM_TOPICS_STORAGE_KEY,
  type TopicStorageLike,
} from '../src/components/flashcard/topics';

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('S8b: chọn nguồn gia sư theo URL (?source=api => api, mặc định => demo)', () => {
  assert.equal(resolveHomePracticeSourceMode('api'), 'api');
  assert.equal(resolveHomePracticeSourceMode(null), 'demo');
  assert.equal(createTutorHomePracticeDataSource('demo').mode, 'demo');
  assert.equal(createTutorHomePracticeDataSource('api').mode, 'api');
});

test('S8b: loadClasses ánh xạ lớp thật, xử lý rỗng, 401 và lỗi mạng', async () => {
  let capturedCreds: RequestCredentials | undefined;
  const ds = createApiTutorDataSource({
    fetchImpl: async (input, init) => {
      assert.equal(String(input), '/api/classes');
      capturedCreds = init?.credentials;
      return makeJsonResponse({
        classes: [
          { id: 'c1', name: 'Lớp 5A', code: 'ABC123', studentCount: 12, archivedAt: null },
          { id: 'c2', name: 'Lớp cũ', code: 'OLD999', archivedAt: '2026-12-01T00:00:00.000Z' },
        ],
      });
    },
  });
  const res = await ds.loadClasses();
  assert.equal(capturedCreds, 'same-origin');
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.classes.length, 2);
    assert.equal(res.classes[1].archivedAt, '2026-12-01T00:00:00.000Z');
  }

  // Rỗng
  const emptyRes = await createApiTutorDataSource({
    fetchImpl: async () => makeJsonResponse({ classes: [] }),
  }).loadClasses();
  assert.equal(emptyRes.ok, true);
  if (emptyRes.ok) assert.deepEqual(emptyRes.classes, []);

  // 401
  const unauthRes = await createApiTutorDataSource({
    fetchImpl: async () => makeJsonResponse({ error: 'Chưa đăng nhập.' }, 401),
  }).loadClasses();
  assert.equal(unauthRes.ok, false);
  if (!unauthRes.ok) assert.equal(unauthRes.error.code, 'unauthorized');

  // Lỗi mạng
  const netRes = await createApiTutorDataSource({
    fetchImpl: async () => {
      throw new Error('offline');
    },
  }).loadClasses();
  assert.equal(netRes.ok, false);
  if (!netRes.ok) assert.equal(netRes.error.code, 'network_error');
});

test('S8b: createLesson gửi đúng {title, topicId, game, words, settings}, archiveLesson gọi DELETE, xử lý đủ mã lỗi', async () => {
  let postedBody = '';
  let postedUrl = '';
  const okDs = createApiTutorDataSource({
    fetchImpl: async (input, init) => {
      postedUrl = String(input);
      if (init?.method === 'POST') {
        postedBody = String(init.body ?? '');
        return makeJsonResponse(
          {
            lesson: {
              id: 'les-new',
              classId: 'c1',
              title: 'Động vật biển',
              topicId: 'dong-vat',
              topicName: 'Động vật',
              game: 'kayak',
              words: [{ id: 'w1', en: 'dolphin', vi: 'cá heo' }],
              settings: { roundSize: 6 },
              taughtAt: '2026-12-16T08:00:00.000Z',
              archivedAt: null,
            },
          },
          201,
        );
      }
      if (init?.method === 'DELETE') {
        return makeJsonResponse({
          lesson: { id: 'les-new', archivedAt: '2026-12-16T09:00:00.000Z' },
        });
      }
      return makeJsonResponse({}, 404);
    },
  });

  const created = await okDs.createLesson('c1', {
    classId: 'c1',
    title: 'Động vật biển',
    topicId: 'dong-vat',
    gameId: 'kayak',
    words: [{ id: 'w1', en: 'dolphin', vi: 'cá heo' }],
    settings: { roundSize: 6 },
  });
  assert.equal(postedUrl, '/api/classes/c1/lessons');
  assert.equal(JSON.parse(postedBody).game, 'kayak');
  assert.equal(created.ok, true);
  if (created.ok) {
    assert.equal(created.lesson.id, 'les-new');
    assert.equal(created.lesson.gameId, 'kayak');
    assert.equal(created.lesson.topicName, 'Động vật');
  }

  const archived = await okDs.archiveLesson('c1', 'les-new');
  assert.equal(archived.ok, true);
  if (archived.ok) {
    assert.equal(archived.lessonId, 'les-new');
  }

  // Kiểm tra từng mã lỗi HTTP
  const errorCases: Array<[number, string]> = [
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [409, 'archived'],
    [429, 'rate_limited'],
    [503, 'server_unavailable'],
  ];
  for (const [status, code] of errorCases) {
    const errDs = createApiTutorDataSource({
      fetchImpl: async () =>
        makeJsonResponse({ error: `Lỗi ${status}` }, status),
    });
    const res = await errDs.createLesson('c1', {
      classId: 'c1',
      title: 'Test',
      topicId: 'dong-vat',
      gameId: 'practice',
      words: [{ id: 'w1', en: 'cat', vi: 'mèo' }],
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.error.code, code);
      assert.equal(res.error.status, status);
    }
  }
});

test('S8b: loadResults ánh xạ GET /api/classes/[id]/results + lessons sang buildHomePracticeReport và xử lý báo cáo rỗng', async () => {
  const ds = createApiTutorDataSource({
    fetchImpl: async (input) => {
      const url = String(input);
      if (url.includes('/results')) {
        return makeJsonResponse({
          students: [],
          lessons: [
            { id: 'L1', title: 'Động vật', topicName: 'Động vật', archivedAt: null },
          ],
          lessonResults: [
            {
              studentId: 's1',
              nickname: 'Em A',
              lessons: [
                {
                  lessonId: 'L1',
                  attempts: 2,
                  last: { at: '2026-12-16T08:00:00.000Z', correct: 4, total: 5 },
                  wrongWordIds: ['w2', 'w2'],
                  completed: true,
                },
              ],
            },
            {
              studentId: 's2',
              nickname: 'Em B',
              lessons: [
                {
                  lessonId: 'L1',
                  attempts: 0,
                  last: null,
                  wrongWordIds: [],
                  completed: false,
                },
              ],
            },
          ],
        });
      }
      return makeJsonResponse({
        homePracticeEnabled: true,
        lessons: [
          {
            id: 'L1',
            classId: 'c1',
            title: 'Động vật',
            topicId: 'dong-vat',
            topicName: 'Động vật',
            game: 'fishing',
            taughtAt: '2026-12-15T08:00:00.000Z',
            archivedAt: null,
            settings: {},
            words: [
              { id: 'w1', en: 'cat', vi: 'con mèo' },
              { id: 'w2', en: 'dolphin', vi: 'cá heo' },
            ],
          },
        ],
      });
    },
  });

  const res = await ds.loadResults('c1');
  assert.equal(res.ok, true);
  if (!res.ok) return;

  const report = buildHomePracticeReport(
    res.students,
    res.lessons,
    res.progressByStudent,
    new Date('2026-12-16T09:00:00.000Z'),
  );
  assert.equal(report.totalStudents, 2);
  assert.equal(report.practicedStudentCount, 1);
  assert.equal(report.unpracticedStudents.length, 1);
  assert.equal(report.unpracticedStudents[0].label, 'Em B');
  assert.equal(report.students[0].totalAttempts, 2);
  assert.equal(report.students[0].accuracyPercent, 80);
  assert.equal(report.classWeakWords[0].en, 'dolphin');
  assert.equal(report.classWeakWords[0].totalWrong, 2);

  // Báo cáo rỗng -> không lỗi, không NaN
  const emptyDs = createApiTutorDataSource({
    fetchImpl: async () =>
      makeJsonResponse({
        homePracticeEnabled: false,
        students: [],
        lessons: [],
        lessonResults: [],
      }),
  });
  const emptyRes = await emptyDs.loadResults('c-empty');
  assert.equal(emptyRes.ok, true);
  if (emptyRes.ok) {
    const emptyReport = buildHomePracticeReport(
      emptyRes.students,
      emptyRes.lessons,
      emptyRes.progressByStudent,
      new Date('2026-12-16T09:00:00.000Z'),
    );
    assert.equal(emptyReport.totalStudents, 0);
    assert.equal(emptyReport.averageAccuracyPercent, null);
    assert.equal(emptyReport.mostActiveStudent, null);
  }
});

test('S8b: bản demo gia sư giữ nguyên hành vi cũ', async () => {
  const demo = createDemoTutorDataSource({
    now: () => new Date('2026-12-16T09:00:00.000Z'),
  });
  const classes = await demo.loadClasses();
  assert.equal(classes.ok, true);
  if (classes.ok) assert.ok(classes.classes.length >= 3);

  const results = await demo.loadResults('LOP-5A-MAU');
  assert.equal(results.ok, true);
  if (results.ok) assert.equal(results.students.length, 4);
});

test('S8c: createTopic bản API gọi POST /api/topics + tải lại GET /api/topics, xử lý 400/401/409/429/503/mạng', async () => {
  const calls: Array<{ method: string; url: string; creds?: RequestCredentials; body?: string }> = [];
  const okDs = createApiTutorDataSource({
    fetchImpl: async (input, init) => {
      const method = init?.method ?? 'GET';
      const url = String(input);
      calls.push({
        method,
        url,
        creds: init?.credentials,
        body: typeof init?.body === 'string' ? init.body : undefined,
      });
      if (method === 'POST' && url === '/api/topics') {
        return makeJsonResponse(
          {
            topic: {
              id: 'custom-ab23cd45',
              name: 'Sinh vật biển',
              groupId: 'tu-vung-doi-song',
              isCustom: true,
            },
          },
          201,
        );
      }
      if (method === 'GET' && url === '/api/topics') {
        return makeJsonResponse({
          topics: [
            { id: 'dong-vat', name: 'Động vật', groupId: 'tu-vung-doi-song' },
            {
              id: 'custom-ab23cd45',
              name: 'Sinh vật biển',
              groupId: 'tu-vung-doi-song',
              isCustom: true,
            },
          ],
        });
      }
      return makeJsonResponse({}, 404);
    },
  });

  const created = await okDs.createTopic({
    name: '  Sinh vật biển  ',
    groupId: 'tu-vung-doi-song',
  });
  assert.equal(created.ok, true);
  if (created.ok) {
    assert.equal(created.topic.id, 'custom-ab23cd45');
    assert.equal(created.topic.name, 'Sinh vật biển');
    assert.equal(created.customTopics?.length, 1);
    assert.equal(created.customTopics?.[0].id, 'custom-ab23cd45');
  }
  assert.equal(calls.length, 2);
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].url, '/api/topics');
  assert.equal(calls[0].creds, 'same-origin');
  assert.deepEqual(JSON.parse(calls[0].body ?? '{}'), {
    name: 'Sinh vật biển',
    groupId: 'tu-vung-doi-song',
  });
  assert.equal(calls[1].method, 'GET');
  assert.equal(calls[1].url, '/api/topics');

  // 409 trùng tên kèm existing topic
  const dupDs = createApiTutorDataSource({
    fetchImpl: async () =>
      makeJsonResponse(
        {
          error: 'Đã có chủ đề "Động vật".',
          existing: { id: 'dong-vat', name: 'Động vật', groupId: 'tu-vung-doi-song' },
        },
        409,
      ),
  });
  const dupRes = await dupDs.createTopic({
    name: 'dong vat',
    groupId: 'tu-vung-doi-song',
  });
  assert.equal(dupRes.ok, false);
  if (!dupRes.ok) {
    assert.equal(dupRes.error.code, 'archived');
    assert.equal(dupRes.error.status, 409);
    assert.equal(dupRes.existing?.id, 'dong-vat');
  }

  // Các mã lỗi 400, 401, 429, 503
  const errCases: Array<[number, string]> = [
    [400, 'bad_request'],
    [401, 'unauthorized'],
    [429, 'rate_limited'],
    [503, 'server_unavailable'],
  ];
  for (const [status, code] of errCases) {
    const res = await createApiTutorDataSource({
      fetchImpl: async () =>
        makeJsonResponse({ error: `Lỗi ${status}` }, status),
    }).createTopic({ name: 'Test', groupId: 'on-thi' });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.error.code, code);
      assert.equal(res.error.status, status);
    }
  }

  // Lỗi mạng
  const netRes = await createApiTutorDataSource({
    fetchImpl: async () => {
      throw new Error('offline');
    },
  }).createTopic({ name: 'Test', groupId: 'on-thi' });
  assert.equal(netRes.ok, false);
  if (!netRes.ok) assert.equal(netRes.error.code, 'network_error');
});

test('S8c: createTopic bản demo vẫn lưu vào localStorage (tutorcraft_flashcard_topics_custom_v1)', async () => {
  const map = new Map<string, string>();
  const storage: TopicStorageLike = {
    getItem: (k) => (map.has(k) ? (map.get(k) ?? null) : null),
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
  const demo = createDemoTutorDataSource({ storage });
  const created = await demo.createTopic({
    name: 'Khoa học vui',
    groupId: 'tu-vung-doi-song',
  });
  assert.equal(created.ok, true);
  assert.ok(map.get(CUSTOM_TOPICS_STORAGE_KEY)?.includes('Khoa học vui'));
});

test('S8d: loadResults đọc streakDays và practiceDates thật từ server (chuỗi 0, chuỗi dài, bỏ ngày, bản cũ thiếu trường, practiceDates rỗng)', async () => {
  const mockFetch: typeof fetch = async (input) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url === '/api/classes/cls-s8d/results') {
      return makeJsonResponse({
        homePracticeEnabled: true,
        lessons: [
          {
            id: 'l-1',
            classId: 'cls-s8d',
            title: 'Động vật',
            topicId: 'dong-vat',
            topicName: 'Động vật',
            game: 'practice',
            taughtAt: '2026-12-01T08:00:00.000Z',
            words: [{ id: 'w1', en: 'cat', vi: 'con mèo' }],
          },
        ],
        lessonResults: [
          // 1) Chuỗi 0, practiceDates rỗng
          {
            studentId: 's-zero',
            nickname: 'Em 0',
            streakDays: 0,
            practiceDates: [],
            lessons: [],
          },
          // 2) Chuỗi dài 12 ngày (trước đây chỉ tính tối đa 1 vì chỉ có last.at)
          {
            studentId: 's-long',
            nickname: 'Em Dài',
            streakDays: 12,
            practiceDates: [
              '2026-12-16',
              '2026-12-15',
              '2026-12-14',
              '2026-12-13',
              '2026-12-12',
              '2026-12-11',
              '2026-12-10',
              '2026-12-09',
              '2026-12-08',
              '2026-12-07',
              '2026-12-06',
              '2026-12-05',
            ],
            lessons: [
              {
                lessonId: 'l-1',
                attempts: 4,
                completed: true,
                wrongWordIds: [],
                last: {
                  at: '2026-12-16T08:00:00.000Z',
                  correct: 1,
                  total: 1,
                },
              },
            ],
          },
          // 3) Bỏ ngày giữa chừng (chuỗi 2, có thêm ngày cũ hơn)
          {
            studentId: 's-gap',
            nickname: 'Em Bỏ Ngày',
            streakDays: 2,
            practiceDates: [
              '2026-12-16',
              '2026-12-15',
              '2026-12-12',
              '2026-12-11',
            ],
            lessons: [
              {
                lessonId: 'l-1',
                attempts: 2,
                completed: true,
                wrongWordIds: ['w1'],
                last: {
                  at: '2026-12-16T07:00:00.000Z',
                  correct: 0,
                  total: 1,
                },
              },
            ],
          },
          // 4) Bản server cũ: thiếu cả streakDays lẫn practiceDates -> fallback không lỗi
          {
            studentId: 's-legacy',
            nickname: 'Em Bản Cũ',
            lessons: [
              {
                lessonId: 'l-1',
                attempts: 1,
                completed: true,
                wrongWordIds: [],
                last: {
                  at: '2026-12-16T06:00:00.000Z',
                  correct: 1,
                  total: 1,
                },
              },
            ],
          },
          // 5) Chỉ có practiceDates (hôm nay chưa luyện -> đếm từ hôm qua = 3)
          {
            studentId: 's-dates-only',
            nickname: 'Em Hôm Qua',
            practiceDates: ['2026-12-15', '2026-12-14', '2026-12-13', '2026-12-10'],
            lessons: [],
          },
        ],
      });
    }
    return makeJsonResponse({ error: 'Not found' }, 404);
  };

  const api = createApiTutorDataSource({ fetchImpl: mockFetch });
  const loaded = await api.loadResults('cls-s8d');
  assert.equal(loaded.ok, true);
  if (!loaded.ok) return;

  const now = new Date('2026-12-16T10:00:00.000Z'); // 17:00 giờ VN (UTC+7)
  const report = buildHomePracticeReport(
    loaded.students,
    loaded.lessons,
    loaded.progressByStudent,
    now,
    { timezoneOffsetMinutes: 420 },
  );

  const byId = new Map(report.students.map((s) => [s.studentId, s]));

  // 1) Chuỗi 0 + practiceDates rỗng
  assert.equal(byId.get('s-zero')?.streakDays, 0);
  assert.deepEqual(byId.get('s-zero')?.practiceDates, []);
  assert.equal(byId.get('s-zero')?.hasPracticed, false);

  // 2) Chuỗi dài 12 ngày từ server
  assert.equal(byId.get('s-long')?.streakDays, 12);
  assert.equal(byId.get('s-long')?.practiceDates?.length, 12);
  assert.equal(byId.get('s-long')?.practiceDates?.[0], '2026-12-16');

  // 3) Bỏ ngày giữa chừng
  assert.equal(byId.get('s-gap')?.streakDays, 2);
  assert.deepEqual(byId.get('s-gap')?.practiceDates, [
    '2026-12-16',
    '2026-12-15',
    '2026-12-12',
    '2026-12-11',
  ]);

  // 4) Bản cũ thiếu 2 trường -> fallback tính từ last.at = 1 ngày, không lỗi
  assert.equal(byId.get('s-legacy')?.streakDays, 1);
  assert.deepEqual(byId.get('s-legacy')?.practiceDates, ['2026-12-16']);

  // 5) Chỉ có practiceDates (hôm nay chưa luyện, hôm qua + 2 ngày trước) -> 3 ngày
  assert.equal(byId.get('s-dates-only')?.streakDays, 3);
  assert.equal(byId.get('s-dates-only')?.hasPracticed, true);
});
