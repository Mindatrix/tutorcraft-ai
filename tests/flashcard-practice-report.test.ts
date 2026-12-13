import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildTutorClassReport,
  createEmptyPracticeStore,
  exportPracticeJson,
  formatTutorClassReportTxt,
  hasPracticeImportBackup,
  importPracticeData,
  MAX_STUDENT_LABEL_LENGTH,
  parseAndValidatePracticeExport,
  PRACTICE_STORAGE_KEY,
  restorePracticeStoreFromBackup,
  savePracticeStore,
  type PracticeStorageLike,
} from '../src/components/flashcard/practice-storage';
import { getStreakBadgeVisual } from '../src/components/flashcard/practice-ui-helpers';

function createMemoryStorage(): PracticeStorageLike {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

test('D2: nhãn huy hiệu mốc 15 khớp biểu tượng vương miện', () => {
  const badge = getStreakBadgeVisual(15);
  assert.equal(badge.tier, 'crown15');
  assert.equal(badge.labelVi, 'Chuỗi 15+ · Vương miện');
});

test('D2: xuất/nhập tiến độ cắt nhãn <= 40 ký tự, từ chối sai định dạng/phiên bản, tự sao lưu trước khi nhập', () => {
  const mem = createMemoryStorage();
  const baseStore = createEmptyPracticeStore();
  baseStore.decks['d1'] = {
    w1: {
      wordId: 'w1',
      level: 2,
      mastered: false,
      wrongCount: 1,
      unknownCount: 0,
      lastPracticedAt: '2026-12-10T08:00:00.000Z',
    },
  };
  savePracticeStore(baseStore, mem);

  const longLabel = 'A'.repeat(45);
  const exported = exportPracticeJson(baseStore, { studentName: longLabel });
  const parsed = parseAndValidatePracticeExport(exported);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.payload.studentName?.length, MAX_STUDENT_LABEL_LENGTH);

  // Sai định dạng / sai phiên bản -> báo lỗi rõ ràng
  assert.equal(parseAndValidatePracticeExport('{bad').ok, false);
  const wrongFmt = parseAndValidatePracticeExport(
    JSON.stringify({ format: 'khac', version: 1, data: baseStore }),
  );
  assert.equal(wrongFmt.ok, false);
  const wrongVer = parseAndValidatePracticeExport(
    JSON.stringify({
      format: 'tutorcraft-flashcard-practice',
      version: 99,
      data: baseStore,
    }),
  );
  assert.equal(wrongVer.ok, false);
  if (!wrongVer.ok) assert.match(wrongVer.error, /99/);

  // Nhập chế độ thay thế -> tự động sao lưu bản cũ và khôi phục được
  const incomingStore = createEmptyPracticeStore();
  incomingStore.decks['d2'] = {
    w9: {
      wordId: 'w9',
      level: 4,
      mastered: true,
      wrongCount: 0,
      unknownCount: 0,
      lastPracticedAt: '2026-12-12T08:00:00.000Z',
    },
  };
  const incParsed = parseAndValidatePracticeExport(
    exportPracticeJson(incomingStore, { studentName: 'Bé Bo' }),
  );
  assert.equal(incParsed.ok, true);
  if (!incParsed.ok) return;

  const rep = importPracticeData(baseStore, incParsed.payload, 'replace', mem);
  assert.equal(rep.ok, true);
  assert.equal(hasPracticeImportBackup(mem), true);
  assert.ok(mem.getItem(PRACTICE_STORAGE_KEY)?.includes('w9'));

  const restored = restorePracticeStoreFromBackup(mem);
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.equal(restored.store.decks['d1']?.w1.level, 2);
  assert.equal(hasPracticeImportBackup(mem), false);
});

test('D2: buildTutorClassReport gộp nhiều học sinh, phân biệt nhãn trùng, bỏ qua file lỗi rõ tên, xử lý không có dữ liệu', () => {
  // 1) Không có dữ liệu
  const emptyReport = buildTutorClassReport([]);
  assert.equal(emptyReport.validStudentCount, 0);
  assert.deepEqual(emptyReport.students, []);
  assert.deepEqual(emptyReport.weakWords, []);
  assert.deepEqual(emptyReport.skippedFiles, []);

  // 2) Nhiều học sinh có nhãn trùng ("Bé Bo") + 1 file hỏng + 1 file sai phiên bản
  const st1 = createEmptyPracticeStore();
  st1.decks['d1'] = {
    w1: { wordId: 'w1', level: 4, mastered: true, wrongCount: 0, unknownCount: 0, lastPracticedAt: '2026-12-12T09:00:00.000Z' },
    w2: { wordId: 'w2', level: 1, mastered: false, wrongCount: 3, unknownCount: 1, lastPracticedAt: '2026-12-12T09:05:00.000Z' },
  };
  st1.history = [
    {
      id: 'h1',
      deckId: 'd1',
      startedAt: '2026-12-12T09:00:00.000Z',
      finishedAt: '2026-12-12T09:05:00.000Z',
      durationMs: 60_000,
      totalTurns: 10,
      correctCount: 8,
      wrongCount: 2,
      unknownCount: 0,
      closeCount: 0,
      maxStreak: 5,
      wordCount: 2,
    },
  ];

  const st2 = createEmptyPracticeStore();
  st2.decks['d1'] = {
    w2: { wordId: 'w2', level: 0, mastered: false, wrongCount: 2, unknownCount: 0, lastPracticedAt: '2026-12-11T10:00:00.000Z' },
    w3: { wordId: 'w3', level: 0, mastered: false, wrongCount: 0, unknownCount: 0, lastPracticedAt: null },
  };

  const report = buildTutorClassReport(
    [
      { fileName: 'bo-1.json', rawText: exportPracticeJson(st1, { studentName: 'Bé Bo' }) },
      { fileName: 'bo-2.json', rawText: exportPracticeJson(st2, { studentName: 'Bé Bo' }) },
      { fileName: 'hong.json', rawText: '{invalid-json' },
      {
        fileName: 'sai-ver.json',
        rawText: JSON.stringify({ format: 'tutorcraft-flashcard-practice', version: 2, data: st1 }),
      },
    ],
    {
      wordsById: new Map([
        ['w1', { english: 'sun', vietnamese: 'mặt trời' }],
        ['w2', { english: 'glacier', vietnamese: 'sông băng' }],
      ]),
    },
  );

  assert.equal(report.validStudentCount, 2);
  assert.equal(report.skippedFiles.length, 2);
  assert.equal(report.skippedFiles[0].fileName, 'hong.json');
  assert.equal(report.skippedFiles[1].fileName, 'sai-ver.json');

  // Phân biệt nhãn trùng
  assert.equal(report.students[0].label, 'Bé Bo (#1)');
  assert.equal(report.students[1].label, 'Bé Bo (#2)');
  assert.equal(report.students[0].masteredCount, 1);
  assert.equal(report.students[0].learningCount, 1);
  assert.equal(report.students[0].accuracyPercent, 80);
  assert.equal(report.students[1].unlearnedCount, 1);

  // Từ yếu nhất cả lớp: w2 (glacier), cả 2/2 học sinh (100%)
  assert.equal(report.weakWords[0].wordId, 'w2');
  assert.equal(report.weakWords[0].english, 'glacier');
  assert.equal(report.weakWords[0].studentCount, 2);
  assert.equal(report.weakWords[0].weakStudentPercent, 100);
  assert.equal(report.weakWords[0].totalWrong, 5);

  const txt = formatTutorClassReportTxt(report);
  assert.match(txt, /Bé Bo \(#1\)/);
  assert.match(txt, /glacier/);
  assert.match(txt, /hong\.json/);
});
