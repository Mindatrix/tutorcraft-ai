import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  MAX_AUDIO_FILE_BYTES,
  clearAllTutorAudio,
  deleteTutorAudio,
  getTutorAudio,
  listTutorAudioMeta,
  putTutorAudio,
  validateRecordedAudioBlob,
  validateUploadedAudioFile,
} from '../src/components/listening/audio-db';
import {
  BACKUP_FORMAT_VERSION,
  exportTutorBackup,
  importTutorBackup,
  parseTutorBackupJson,
} from '../src/components/listening/backup';
import {
  CUSTOM_LESSONS_STORAGE_KEY,
  loadCustomLessons,
  removeCustomLesson,
  saveCustomLessons,
  upsertCustomLesson,
} from '../src/components/listening/custom-lessons';
import { gradeDictationLesson } from '../src/components/listening/dictation';
import {
  gradeListeningAttempt,
  validateListeningDataset,
} from '../src/components/listening/grading';
import {
  LISTENING_STORAGE_KEY,
  type StorageLike,
} from '../src/components/listening/storage';
import type {
  ListeningDataset,
  ListeningLesson,
  TutorAudioRecord,
} from '../src/components/listening/types';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

/** Tạo IndexedDB giả trong bộ nhớ (đủ cho open / transaction / put / get / delete / getAll / clear). */
function createMockIdbFactory(): IDBFactory {
  const stores = new Map<string, Map<string, unknown>>();

  const schedule = (fn: () => void) => {
    queueMicrotask(fn);
  };

  return {
    open: () => {
      const openReq: Record<string, unknown> = {
        result: null,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      };

      const db = {
        objectStoreNames: {
          contains: (storeName: string) => stores.has(storeName),
        },
        createObjectStore: (storeName: string) => {
          if (!stores.has(storeName)) stores.set(storeName, new Map());
          return {};
        },
        transaction: (storeName: string) => ({
          objectStore: () => {
            if (!stores.has(storeName)) stores.set(storeName, new Map());
            const map = stores.get(storeName)!;

            const makeReq = (executor: () => unknown) => {
              const req: Record<string, unknown> = {
                result: undefined,
                error: null,
                onsuccess: null,
                onerror: null,
              };
              schedule(() => {
                try {
                  req.result = executor();
                  if (typeof req.onsuccess === 'function') {
                    (req.onsuccess as () => void)();
                  }
                } catch (err) {
                  req.error = err;
                  if (typeof req.onerror === 'function') {
                    (req.onerror as () => void)();
                  }
                }
              });
              return req;
            };

            return {
              put: (value: { lessonId: string }) =>
                makeReq(() => {
                  map.set(value.lessonId, value);
                  return value.lessonId;
                }),
              get: (key: string) => makeReq(() => map.get(key)),
              delete: (key: string) =>
                makeReq(() => {
                  map.delete(key);
                }),
              getAll: () => makeReq(() => [...map.values()]),
              clear: () =>
                makeReq(() => {
                  map.clear();
                }),
            };
          },
        }),
        close: () => {},
      };

      schedule(() => {
        openReq.result = db;
        if (typeof openReq.onupgradeneeded === 'function') {
          (openReq.onupgradeneeded as () => void)();
        }
        if (typeof openReq.onsuccess === 'function') {
          (openReq.onsuccess as () => void)();
        }
      });

      return openReq as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;
}

const SAMPLE_CUSTOM_LESSON: ListeningLesson = {
  id: 'custom-test-01',
  level: 'A1',
  order: 101,
  titleVi: 'Bài gia sư thử nghiệm',
  topicVi: 'Lớp học',
  descriptionVi: 'Bài nghe tự soạn để kiểm thử.',
  isCustom: true,
  lines: [
    { speaker: 'Gia sư', en: 'Open your book please.', vi: 'Hãy mở sách ra nhé.' },
    { speaker: 'Gia sư', en: 'Read page five.', vi: 'Đọc trang năm.' },
  ],
  questions: [
    {
      id: 'custom-test-01-q1',
      promptVi: 'Gia sư yêu cầu đọc trang mấy?',
      options: ['Trang 3', 'Trang 5', 'Trang 7', 'Trang 9'],
      correctIndex: 1,
      explanationVi: 'Câu hai nói: Read page five.',
    },
  ],
};

test('IndexedDB giả: lưu, đọc, liệt kê và xoá âm thanh gia sư theo lessonId', async () => {
  const idb = createMockIdbFactory();
  const sampleBlob = new Blob([new Uint8Array([1, 2, 3, 4, 5])], {
    type: 'audio/mpeg',
  });
  const record: TutorAudioRecord = {
    lessonId: 'a1-01-morning-routine',
    blob: sampleBlob,
    mimeType: 'audio/mpeg',
    fileName: 'morning.mp3',
    sizeBytes: sampleBlob.size,
    source: 'upload',
    updatedAt: '2026-12-09T08:00:00Z',
  };

  const putRes = await putTutorAudio(record, idb);
  assert.equal(putRes.ok, true);

  const fetched = await getTutorAudio('a1-01-morning-routine', idb);
  assert.ok(fetched);
  assert.equal(fetched.fileName, 'morning.mp3');
  assert.equal(fetched.sizeBytes, 5);

  const metaMap = await listTutorAudioMeta(idb);
  assert.equal(Object.keys(metaMap).length, 1);
  assert.equal(metaMap['a1-01-morning-routine']?.fileName, 'morning.mp3');

  assert.equal(await deleteTutorAudio('a1-01-morning-routine', idb), true);
  assert.equal(await getTutorAudio('a1-01-morning-routine', idb), null);
});

test('Vượt giới hạn 10 MB và sai định dạng bị từ chối rõ ràng bằng tiếng Việt', async () => {
  const idb = createMockIdbFactory();

  // Quá 10 MB
  const tooBig = validateUploadedAudioFile({
    name: 'long-lesson.mp3',
    type: 'audio/mpeg',
    size: MAX_AUDIO_FILE_BYTES + 1024,
  });
  assert.equal(tooBig.valid, false);
  assert.ok(tooBig.error?.includes('10 MB'));

  // Sai định dạng
  const badExt = validateUploadedAudioFile({
    name: 'video.mp4',
    type: 'video/mp4',
    size: 50_000,
  });
  assert.equal(badExt.valid, false);
  assert.ok(badExt.error?.includes('MP3, M4A hoặc WAV'));

  // Hợp lệ
  const okM4a = validateUploadedAudioFile({
    name: 'voice.m4a',
    type: 'audio/mp4',
    size: 120_000,
  });
  assert.equal(okM4a.valid, true);

  // Bản thu âm vượt 10 MB
  const bigRec = validateRecordedAudioBlob({ size: MAX_AUDIO_FILE_BYTES + 1 });
  assert.equal(bigRec.valid, false);

  // putTutorAudio chặn trực tiếp bản ghi > 10 MB
  const rejectedPut = await putTutorAudio(
    {
      lessonId: 'a1-02-fruit-shop',
      blob: new Blob(['x']),
      mimeType: 'audio/mpeg',
      fileName: 'huge.mp3',
      sizeBytes: MAX_AUDIO_FILE_BYTES + 500,
      source: 'upload',
      updatedAt: '2026-12-09T08:00:00Z',
    },
    idb,
  );
  assert.equal(rejectedPut.ok, false);
  assert.ok(rejectedPut.error?.includes('10 MB'));
});

test('Sao lưu JSON xuất/nhập hoạt động ở cả chế độ Thêm (merge) và Thay thế (replace)', async () => {
  const storage = createMemoryStorage();
  const idb = createMockIdbFactory();

  saveCustomLessons([SAMPLE_CUSTOM_LESSON], storage);
  const rawBytes = new Uint8Array([10, 20, 30, 40, 50, 60]);
  await putTutorAudio(
    {
      lessonId: SAMPLE_CUSTOM_LESSON.id,
      blob: new Blob([rawBytes], { type: 'audio/wav' }),
      mimeType: 'audio/wav',
      fileName: 'custom.wav',
      sizeBytes: rawBytes.length,
      source: 'upload',
      updatedAt: '2026-12-09T08:00:00Z',
    },
    idb,
  );

  // 1. Xuất sao lưu
  const exported = await exportTutorBackup({
    storage,
    idbFactory: idb,
    exportedAt: '2026-12-09T08:10:00Z',
  });
  assert.equal(exported.payload.version, BACKUP_FORMAT_VERSION);
  assert.equal(exported.payload.customLessons.length, 1);
  assert.equal(exported.payload.audioFiles.length, 1);
  assert.equal(exported.isLargeFile, false);

  // 2. Nhập chế độ Thêm (merge) vào máy đã có 1 bài khác
  const targetStorage = createMemoryStorage();
  const targetIdb = createMockIdbFactory();
  const existingOther: ListeningLesson = {
    ...SAMPLE_CUSTOM_LESSON,
    id: 'custom-existing-02',
    titleVi: 'Bài có sẵn trên máy đích',
  };
  saveCustomLessons([existingOther], targetStorage);

  const mergeRes = await importTutorBackup(exported.jsonText, 'merge', {
    storage: targetStorage,
    idbFactory: targetIdb,
  });
  assert.equal(mergeRes.ok, true);
  assert.equal(mergeRes.importedLessonsCount, 1);
  assert.equal(mergeRes.importedAudioCount, 1);
  assert.equal(loadCustomLessons(targetStorage).length, 2);

  const restoredAudio = await getTutorAudio(SAMPLE_CUSTOM_LESSON.id, targetIdb);
  assert.ok(restoredAudio);
  const restoredBytes = new Uint8Array(await restoredAudio.blob.arrayBuffer());
  assert.deepEqual([...restoredBytes], [...rawBytes]);

  // 3. Nhập chế độ Thay thế (replace) -> xoá bài cũ trên máy đích
  const replaceRes = await importTutorBackup(exported.jsonText, 'replace', {
    storage: targetStorage,
    idbFactory: targetIdb,
  });
  assert.equal(replaceRes.ok, true);
  const afterReplace = loadCustomLessons(targetStorage);
  assert.equal(afterReplace.length, 1);
  assert.equal(afterReplace[0]?.id, SAMPLE_CUSTOM_LESSON.id);

  // 4. File JSON sai phiên bản bị từ chối
  const badVer = parseTutorBackupJson(JSON.stringify({ version: 99, customLessons: [] }));
  assert.equal(badVer.valid, false);
});

test('Dữ liệu cũ không có audioUrl vẫn chạy, khóa localStorage cũ không đổi, bài gia sư chấm được cả trắc nghiệm và nghe chép', () => {
  assert.notEqual(CUSTOM_LESSONS_STORAGE_KEY, LISTENING_STORAGE_KEY);

  // 70 bài gốc (Beginner-C2) trong lessons.json không có audioUrl vẫn hợp lệ 100%
  const lessonsPath = path.resolve(process.cwd(), 'public/data/listening/lessons.json');
  const raw = JSON.parse(fs.readFileSync(lessonsPath, 'utf8')) as ListeningDataset;
  const check = validateListeningDataset(raw);
  assert.equal(check.valid, true);
  assert.equal(check.lessons.length, 70);
  assert.equal(check.lessons[0]?.audioUrl, undefined);

  // Bài gia sư tự soạn (gồm cả cấp C1 và C2): thêm, sửa, xoá, chấm trắc nghiệm & nghe chép
  const storage = createMemoryStorage();
  const customC1: ListeningLesson = {
    ...SAMPLE_CUSTOM_LESSON,
    id: 'custom-c1-test',
    level: 'C1',
    titleVi: 'Bài gia sư C1 thử nghiệm',
  };
  const customC2: ListeningLesson = {
    ...SAMPLE_CUSTOM_LESSON,
    id: 'custom-c2-test',
    level: 'C2',
    titleVi: 'Bài gia sư C2 thử nghiệm',
  };
  let list = upsertCustomLesson([], SAMPLE_CUSTOM_LESSON);
  list = upsertCustomLesson(list, customC1);
  list = upsertCustomLesson(list, customC2);
  saveCustomLessons(list, storage);
  const reloaded = loadCustomLessons(storage);
  assert.equal(reloaded.length, 3);
  assert.equal(reloaded.find((l) => l.id === 'custom-c1-test')?.level, 'C1');
  assert.equal(reloaded.find((l) => l.id === 'custom-c2-test')?.level, 'C2');

  const quizGradeC1 = gradeListeningAttempt(customC1, {
    'custom-test-01-q1': 1,
  });
  assert.equal(quizGradeC1.percent, 100);

  const dictGradeC2 = gradeDictationLesson(customC2, {
    0: 'open your book please',
    1: 'read page five',
  });
  assert.equal(dictGradeC2.percent, 100);

  list = removeCustomLesson(list, SAMPLE_CUSTOM_LESSON.id);
  list = removeCustomLesson(list, customC1.id);
  list = removeCustomLesson(list, customC2.id);
  saveCustomLessons(list, storage);
  assert.equal(loadCustomLessons(storage).length, 0);
});

test('Hành vi dự phòng an toàn khi IndexedDB lỗi hoặc không tồn tại (rơi về speechSynthesis)', async () => {
  const brokenIdb = {
    open: () => {
      throw new Error('IndexedDB blocked in private mode');
    },
  } as unknown as IDBFactory;

  assert.equal(await getTutorAudio('a1-01-morning-routine', brokenIdb), null);
  assert.deepEqual(await listTutorAudioMeta(brokenIdb), {});
  assert.equal(await deleteTutorAudio('a1-01-morning-routine', brokenIdb), false);
  assert.equal(await clearAllTutorAudio(brokenIdb), false);

  // Khi không có IndexedDB (null)
  assert.equal(await getTutorAudio('a1-01-morning-routine', null), null);
});
