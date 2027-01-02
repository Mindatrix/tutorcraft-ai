import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { DictionaryLevelPayload } from '../src/components/dictionary/static-store';
import type { DictionaryEntry } from '../src/components/dictionary/types';
import {
  buildWordOfTheDayPool,
  dateKeyFromDate,
  formatDateKeyVi,
  pickWordOfTheDay,
} from '../src/components/dictionary/word-of-the-day';

const LEVELS_DIR = path.resolve(process.cwd(), 'public/data/dictionary/levels');

function makeEntry(overrides: Partial<DictionaryEntry>): DictionaryEntry {
  return {
    id: 'viwikt-sample',
    word: 'sample',
    ipa: '/ˈsæmpəl/',
    level: 'B1',
    senses: [
      {
        id: 'sample-1',
        partOfSpeech: 'noun',
        vietnamese: 'Mẫu thử',
        englishDef: 'A small part representing the whole.',
        exampleEn: 'The scientist tested a water sample from the river.',
        exampleVi: 'Nhà khoa học kiểm tra một mẫu nước lấy từ con sông.',
      },
    ],
    source: {
      name: 'Wiktionary',
      license: 'CC BY-SA 4.0',
      reviewStatus: 'draft',
    },
    ...overrides,
  };
}

test('buildWordOfTheDayPool: loc dung A2-B2 tu don, co IPA & vi du, loai cum, dict-* va 5 muc flag-remove, sap xep theo id', () => {
  const candidates: DictionaryEntry[] = [
    makeEntry({ id: 'viwikt-zebra', word: 'zebra', level: 'B2' }),
    makeEntry({ id: 'viwikt-apple', word: 'apple', level: 'A1' }), // loại: A1
    makeEntry({ id: 'viwikt-opaque', word: 'opaque', level: 'C1' }), // loại: C1
    makeEntry({ id: 'tc-phrase-get-back', word: 'get back', level: 'A2' }), // loại: cụm tc-phrase-*
    makeEntry({ id: 'viwikt-ice-cream', word: 'ice cream', level: 'A2' }), // loại: nhiều từ
    makeEntry({ id: 'dict-explore', word: 'explore', level: 'A2' }), // loại: mock dict-*
    makeEntry({ id: 'viwikt-gook', word: 'gook', level: 'B2' }), // loại: flag-remove
    makeEntry({ id: 'viwikt-iceman', word: 'iceman', level: 'B2' }), // loại: flag-remove
    makeEntry({ id: 'viwikt-chauffer', word: 'chauffer', level: 'B1' }), // loại: flag-remove
    makeEntry({ id: 'viwikt-untangled', word: 'untangled', level: 'B2' }), // loại: flag-remove
    makeEntry({ id: 'viwikt-ravish', word: 'ravish', level: 'B2' }), // loại: flag-remove
    makeEntry({ id: 'viwikt-no-ipa', word: 'noipa', level: 'B1', ipa: '' }), // loại: thiếu IPA
    makeEntry({
      id: 'viwikt-no-ex',
      word: 'noex',
      level: 'B1',
      senses: [
        {
          id: 'noex-1',
          partOfSpeech: 'noun',
          vietnamese: 'Thiếu ví dụ',
          englishDef: '',
          exampleEn: '',
          exampleVi: '',
        },
      ],
    }), // loại: thiếu ví dụ EN
    makeEntry({ id: 'viwikt-anchor', word: 'anchor', level: 'A2' }),
    makeEntry({ id: 'viwikt-breeze', word: 'breeze', level: 'B1' }),
  ];

  const pool = buildWordOfTheDayPool(candidates);
  assert.deepEqual(
    pool.map((e) => e.id),
    ['viwikt-anchor', 'viwikt-breeze', 'viwikt-zebra'],
  );

  // Đảo thứ tự đầu vào vẫn cho ra pool giống hệt nhau
  const reversedPool = buildWordOfTheDayPool([...candidates].reverse());
  assert.deepEqual(
    reversedPool.map((e) => e.id),
    pool.map((e) => e.id),
  );
});

test('dateKeyFromDate: doi ngay chinh xac quanh nua dem gio Viet Nam (UTC+7 / offset 420)', () => {
  // 2026-12-15 16:59:59 UTC == 2026-12-15 23:59:59 UTC+7
  assert.equal(dateKeyFromDate(new Date('2026-12-15T16:59:59Z')), '2026-12-15');
  // 2026-12-15 17:00:00 UTC == 2026-12-16 00:00:00 UTC+7
  assert.equal(dateKeyFromDate(new Date('2026-12-15T17:00:00Z')), '2026-12-16');
  // Qua giao thừa dương lịch theo giờ Việt Nam
  assert.equal(dateKeyFromDate(new Date('2026-12-31T16:59:59Z')), '2026-12-31');
  assert.equal(dateKeyFromDate(new Date('2026-12-31T17:00:00Z')), '2027-01-01');
  // Offset 0 (UTC)
  assert.equal(dateKeyFromDate(new Date('2026-12-15T17:00:00Z'), 0), '2026-12-15');
  assert.equal(formatDateKeyVi('2026-12-16'), '16/12/2026');
});

test('pickWordOfTheDay: tat dinh cung ngay cung tu, ngay lien tiep khong trung, pool rong an toan', () => {
  assert.equal(pickWordOfTheDay([], '2026-12-16'), null);

  const single = [makeEntry({ id: 'viwikt-only', word: 'only' })];
  assert.equal(pickWordOfTheDay(single, '2026-12-16')?.id, 'viwikt-only');

  // Kiểm tra trên pool thật từ levels/a2, b1, b2
  const realEntries: DictionaryEntry[] = [];
  for (const lv of ['a2', 'b1', 'b2']) {
    const payload = JSON.parse(
      fs.readFileSync(path.join(LEVELS_DIR, `${lv}.json`), 'utf8'),
    ) as DictionaryLevelPayload;
    realEntries.push(...payload.entries);
  }
  const realPool = buildWordOfTheDayPool(realEntries);
  assert.ok(realPool.length >= 4000, `Pool thật A2–B2 phải đủ lớn, hiện có ${realPool.length}`);

  const day1 = pickWordOfTheDay(realPool, '2026-12-16');
  const day1Again = pickWordOfTheDay(realPool, '2026-12-16');
  assert.ok(day1);
  assert.equal(day1.id, day1Again?.id, 'Cùng một ngày phải luôn trả về cùng một từ');

  // Kiểm tra 31 ngày liên tiếp không có hai ngày kề nhau trùng từ
  let prevId = '';
  for (let d = 1; d <= 31; d += 1) {
    const key = `2026-12-${String(d).padStart(2, '0')}`;
    const picked = pickWordOfTheDay(realPool, key);
    assert.ok(picked);
    if (prevId) {
      assert.notEqual(picked.id, prevId, `Hai ngày liên tiếp không được trùng từ (${key})`);
    }
    prevId = picked.id;
  }
  // Qua ranh giới năm mới 2026-12-31 -> 2027-01-01
  const jan1 = pickWordOfTheDay(realPool, '2027-01-01');
  assert.ok(jan1);
  assert.notEqual(jan1.id, prevId);
});
