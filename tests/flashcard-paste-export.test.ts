import assert from 'node:assert/strict';
import test from 'node:test';
import {
  backupLibraryBeforeTextImport,
  evaluatePasteRows,
  FLASHCARD_TEXT_IMPORT_BACKUP_KEY,
  formatBackupTimeVi,
  formatDeckWordsAsText,
  getTextImportBackupInfo,
  hasTextImportBackup,
  MAX_PASTE_LINES,
  parsePastedDeckText,
  restoreLibraryFromTextImportBackup,
  type SimpleStorageLike,
} from '../src/components/flashcard/paste-import';
import { FLASHCARD_STORAGE_KEY } from '../src/components/flashcard/repository';

function createMemoryStorage(): SimpleStorageLike & { dump(): Map<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
    dump() {
      return new Map(map);
    },
  };
}

test('D1: tách dấu phẩy dự phòng (chỉ khi không có dấu tách khác) và tách ở dấu phẩy đầu tiên', () => {
  const input = [
    '',
    'apple, quả táo',
    'happy, vui vẻ, hạnh phúc, phấn khởi',
    'run - chạy, chạy bộ', // có " - " nên KHÔNG dùng dấu phẩy làm dấu tách chính
    'hello\txin chào, chào bạn', // có Tab nên KHÔNG dùng dấu phẩy
    '   ',
  ].join('\n');

  const parsed = parsePastedDeckText(input);
  assert.equal(parsed.totalNonEmptyLines, 4);
  assert.equal(parsed.rows.length, 4);

  // Dòng 1: 1 dấu phẩy -> tách bình thường, không cần xem lại
  assert.equal(parsed.rows[0].term, 'apple');
  assert.equal(parsed.rows[0].meaning, 'quả táo');
  assert.equal(parsed.rows[0].needsReview, false);

  // Dòng 2: nhiều hơn 1 dấu phẩy -> tách ở dấu phẩy đầu tiên + gắn cờ cần xem lại
  assert.equal(parsed.rows[1].term, 'happy');
  assert.equal(parsed.rows[1].meaning, 'vui vẻ, hạnh phúc, phấn khởi');
  assert.equal(parsed.rows[1].needsReview, true);
  assert.ok(parsed.rows[1].reviewReason);

  // Dòng 3: ưu tiên " - " hơn "," -> không gắn cần xem lại
  assert.equal(parsed.rows[2].term, 'run');
  assert.equal(parsed.rows[2].meaning, 'chạy, chạy bộ');
  assert.equal(parsed.rows[2].needsReview, false);

  // Dòng 4: ưu tiên Tab hơn ","
  assert.equal(parsed.rows[3].term, 'hello');
  assert.equal(parsed.rows[3].meaning, 'xin chào, chào bạn');
  assert.equal(parsed.rows[3].needsReview, false);
});

test('D1: dòng trùng, dòng trống, dòng lỗi và giới hạn 300 dòng', () => {
  const lines = [
    '',
    'cat, con mèo',
    'CAT, mèo nhà', // trùng không phân biệt hoa thường
    'dong loi khong co dau tach',
    ...Array.from({ length: 302 }, (_, i) => `word${i}, nghĩa ${i}`),
  ].join('\n');

  const parsed = parsePastedDeckText(lines);
  assert.equal(parsed.rows.length, MAX_PASTE_LINES);
  assert.equal(parsed.truncatedCount, 5);

  const evaluated = evaluatePasteRows(parsed.rows, ['cat']);
  assert.equal(evaluated[0].duplicateKind, 'both');
  assert.equal(evaluated[1].duplicateKind, 'both');
  assert.ok(evaluated[2].error !== null);
});

test('D1: sao lưu vào tutorcraft_flashcard_backup_v1 (chỉ giữ bản gần nhất) và hoàn tác khôi phục nguyên trạng', () => {
  const mem = createMemoryStorage();
  const v1 = JSON.stringify({ decks: [{ id: 'd1', title: 'Bản gốc' }], words: [] });
  const v2 = JSON.stringify({ decks: [{ id: 'd1', title: 'Bản sau lần 1' }], words: [] });
  const v3 = JSON.stringify({ decks: [{ id: 'd1', title: 'Bản sau lần 2' }], words: [] });

  assert.equal(hasTextImportBackup(mem), false);

  mem.setItem(FLASHCARD_STORAGE_KEY, v1);
  const b1 = backupLibraryBeforeTextImport(mem, undefined, '2026-12-11T08:30:00.000Z');
  assert.equal(b1.ok, true);
  assert.equal(hasTextImportBackup(mem), true);
  const info1 = getTextImportBackupInfo(mem);
  assert.equal(info1.exists, true);
  assert.equal(info1.backedUpAt, '2026-12-11T08:30:00.000Z');
  assert.ok(formatBackupTimeVi(info1.backedUpAt)?.includes(':'));

  // Nhập lần 1 -> ghi v2, rồi nhập lần 2 -> ghi đè bản sao lưu gần nhất thành v2
  mem.setItem(FLASHCARD_STORAGE_KEY, v2);
  assert.equal(backupLibraryBeforeTextImport(mem, undefined, '2026-12-11T09:00:00.000Z').ok, true);
  mem.setItem(FLASHCARD_STORAGE_KEY, v3);

  // Huỷ xác nhận (không gọi restore): dữ liệu hiện tại (v3) và bản sao lưu đều không đổi
  assert.equal(mem.getItem(FLASHCARD_STORAGE_KEY), v3);
  assert.equal(hasTextImportBackup(mem), true);

  // Xác nhận hoàn tác -> khôi phục về v2 và xoá cờ backup
  const restored = restoreLibraryFromTextImportBackup(mem);
  assert.equal(restored.ok, true);
  assert.equal(mem.getItem(FLASHCARD_STORAGE_KEY), v2);
  assert.equal(hasTextImportBackup(mem), false);
});

test('D1 bổ sung: bản sao lưu cũ không có trường thời gian vẫn đọc và khôi phục bình thường', () => {
  const mem = createMemoryStorage();
  const legacyRaw = JSON.stringify({ decks: [{ id: 'd-old', title: 'Bản cũ không có timestamp' }], words: [] });
  const currentRaw = JSON.stringify({ decks: [{ id: 'd-new', title: 'Bản mới' }], words: [] });

  mem.setItem(FLASHCARD_STORAGE_KEY, currentRaw);
  // Ghi trực tiếp chuỗi JSON cũ (không bọc wrapper thời gian)
  mem.setItem(FLASHCARD_TEXT_IMPORT_BACKUP_KEY, legacyRaw);

  const info = getTextImportBackupInfo(mem);
  assert.equal(info.exists, true);
  assert.equal(info.backedUpAt, null);
  assert.equal(formatBackupTimeVi(info.backedUpAt), null);

  const restored = restoreLibraryFromTextImportBackup(mem);
  assert.equal(restored.ok, true);
  assert.equal(mem.getItem(FLASHCARD_STORAGE_KEY), legacyRaw);
  assert.equal(hasTextImportBackup(mem), false);
});

test('D1: xuất (Tab & dấu phẩy) rồi nhập lại ra đúng dữ liệu ban đầu, kể cả dòng có dấu phẩy và dấu ngoặc kép', () => {
  const original = [
    { english: 'apple', vietnamese: 'quả táo' },
    { english: 'happy, joyful', vietnamese: 'vui vẻ, hạnh phúc' },
    { english: 'say "hello"', vietnamese: 'nói "xin chào", chào hỏi' },
    { english: 'river', vietnamese: 'dòng sông' },
  ];

  // 1) Round-trip định dạng Tab (mặc định)
  const tabOut = formatDeckWordsAsText(original, 'tab');
  assert.equal(tabOut.lineCount, 4);
  assert.equal(tabOut.quotedLineCount, 0);
  const tabReparsed = parsePastedDeckText(tabOut.text);
  assert.equal(tabReparsed.rows.length, 4);
  original.forEach((item, idx) => {
    assert.equal(tabReparsed.rows[idx].term, item.english);
    assert.equal(tabReparsed.rows[idx].meaning, item.vietnamese);
    assert.equal(tabReparsed.rows[idx].parseError, null);
  });

  // 2) Round-trip định dạng dấu phẩy (CSV bọc ngoặc kép cho ô chứa dấu phẩy / ngoặc kép)
  const commaOut = formatDeckWordsAsText(original, 'comma');
  assert.equal(commaOut.lineCount, 4);
  assert.equal(commaOut.quotedLineCount, 2); // dòng 2 và dòng 3 có dấu phẩy / ngoặc kép
  const commaReparsed = parsePastedDeckText(commaOut.text);
  assert.equal(commaReparsed.rows.length, 4);
  original.forEach((item, idx) => {
    assert.equal(commaReparsed.rows[idx].term, item.english);
    assert.equal(commaReparsed.rows[idx].meaning, item.vietnamese);
    assert.equal(commaReparsed.rows[idx].parseError, null);
    assert.equal(commaReparsed.rows[idx].needsReview, false);
  });
});
