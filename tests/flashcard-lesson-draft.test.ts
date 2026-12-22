import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLessonSnapshot,
  LESSON_GAME_OPTIONS,
  MAX_LESSON_TITLE_LENGTH,
  MAX_LESSON_WORDS,
  validateLessonDraft,
  type LessonDraft,
} from '../src/components/flashcard/home-practice/lesson-draft';
import type { LessonWordSnapshot } from '../src/components/flashcard/home-practice/types';
import { UNCLASSIFIED_TOPIC_ID, type Topic } from '../src/components/flashcard/topics';

const NOW = new Date('2026-12-16T01:00:00.000Z');

function makeWords(count: number): LessonWordSnapshot[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `w-${idx + 1}`,
    en: `word${idx + 1}`,
    vi: `nghĩa ${idx + 1}`,
  }));
}

function makeValidDraft(overrides: Partial<LessonDraft> = {}): LessonDraft {
  return {
    classId: 'LOP-5A-MAU',
    title: 'Động vật quanh em',
    topicId: 'dong-vat',
    words: makeWords(5),
    gameId: 'fishing',
    settings: { roundSize: 6, direction: 'en-vi' },
    ...overrides,
  };
}

test('S6a: kiểm tra biên tiêu đề (rỗng, 80 ký tự hợp lệ, 81 ký tự báo lỗi)', () => {
  const emptyRes = validateLessonDraft(makeValidDraft({ title: '   ' }));
  assert.equal(emptyRes.ok, false);
  assert.ok(emptyRes.errors.title);

  const exact80 = 'A'.repeat(MAX_LESSON_TITLE_LENGTH);
  const res80 = validateLessonDraft(makeValidDraft({ title: exact80 }));
  assert.equal(res80.ok, true);
  assert.equal(res80.errors.title, undefined);

  const over81 = 'A'.repeat(MAX_LESSON_TITLE_LENGTH + 1);
  const res81 = validateLessonDraft(makeValidDraft({ title: over81 }));
  assert.equal(res81.ok, false);
  assert.ok(res81.errors.title);
});

test('S6a: kiểm tra biên số từ (0 từ, 200 từ hợp lệ, 201 từ lỗi, từ thiếu en/vi lỗi)', () => {
  const zeroRes = validateLessonDraft(makeValidDraft({ words: [] }));
  assert.equal(zeroRes.ok, false);
  assert.ok(zeroRes.errors.words);

  const res200 = validateLessonDraft(
    makeValidDraft({ words: makeWords(MAX_LESSON_WORDS) }),
  );
  assert.equal(res200.ok, true);
  assert.equal(res200.errors.words, undefined);

  const res201 = validateLessonDraft(
    makeValidDraft({ words: makeWords(MAX_LESSON_WORDS + 1) }),
  );
  assert.equal(res201.ok, false);
  assert.ok(res201.errors.words);

  const missingEn = validateLessonDraft(
    makeValidDraft({
      words: [
        { id: 'w1', en: 'cat', vi: 'con mèo' },
        { id: 'w2', en: '   ', vi: 'con chó' },
      ],
    }),
  );
  assert.equal(missingEn.ok, false);
  assert.ok(missingEn.errors.words);

  const missingVi = validateLessonDraft(
    makeValidDraft({
      words: [{ id: 'w1', en: 'cat', vi: '' }],
    }),
  );
  assert.equal(missingVi.ok, false);
  assert.ok(missingVi.errors.words);
});

test('S6a: kiểm tra thiếu chủ đề, chủ đề không hợp lệ, game không hợp lệ và lớp rỗng', () => {
  const noTopic = validateLessonDraft(makeValidDraft({ topicId: '' }));
  assert.equal(noTopic.ok, false);
  assert.ok(noTopic.errors.topicId);

  const unclassifiedTopic = validateLessonDraft(
    makeValidDraft({ topicId: UNCLASSIFIED_TOPIC_ID }),
  );
  assert.equal(unclassifiedTopic.ok, false);
  assert.ok(unclassifiedTopic.errors.topicId);

  const unknownTopic = validateLessonDraft(
    makeValidDraft({ topicId: 'chu-de-khong-ton-tai' }),
  );
  assert.equal(unknownTopic.ok, false);
  assert.ok(unknownTopic.errors.topicId);

  const badGame = validateLessonDraft(makeValidDraft({ gameId: 'game-la' }));
  assert.equal(badGame.ok, false);
  assert.ok(badGame.errors.gameId);

  const noClass = validateLessonDraft(makeValidDraft({ classId: '' }));
  assert.equal(noClass.ok, false);
  assert.ok(noClass.errors.classId);

  // Mọi gameId trong LESSON_GAME_OPTIONS đều hợp lệ (bao gồm kayak - Đua thuyền)
  const kayakOption = LESSON_GAME_OPTIONS.find((g) => g.id === 'kayak');
  assert.ok(kayakOption);
  assert.equal(kayakOption.label, 'Đua thuyền');
  for (const g of LESSON_GAME_OPTIONS) {
    assert.equal(validateLessonDraft(makeValidDraft({ gameId: g.id })).ok, true);
  }

  // Tạo snapshot với gameId = 'kayak', tuần tự hóa lưu/đọc lại JSON không lỗi
  const kayakSnap = buildLessonSnapshot(
    makeValidDraft({ gameId: 'kayak' }),
    NOW,
    () => 'lesson-kayak-01',
  );
  assert.equal(kayakSnap.gameId, 'kayak');
  const roundTripped = JSON.parse(JSON.stringify(kayakSnap)) as typeof kayakSnap;
  assert.deepEqual(roundTripped, kayakSnap);
});

test('S6a: buildLessonSnapshot chụp đúng words, topicName, giữ bất biến khi sửa nguồn và ném lỗi khi không hợp lệ', () => {
  const sourceWords: LessonWordSnapshot[] = [
    { id: 'w1', en: '  dolphin  ', vi: '  cá heo ', ipa: '/ˈdɒl.fɪn/' },
    { id: 'w2', en: 'turtle', vi: 'con rùa' },
  ];
  const customTopics: Topic[] = [
    {
      id: 'rieng-sinh-vat-bien',
      name: 'Sinh vật biển',
      groupId: 'tu-vung-doi-song',
      isCustom: true,
    },
  ];
  const draft = makeValidDraft({
    title: '  Bài biển xanh  ',
    topicId: 'rieng-sinh-vat-bien',
    words: sourceWords,
    gameId: 'tug',
  });

  const snap1 = buildLessonSnapshot(
    draft,
    NOW,
    () => 'lesson-snap-01',
    customTopics,
  );
  const snap2 = buildLessonSnapshot(
    draft,
    NOW,
    () => 'lesson-snap-01',
    customTopics,
  );

  // Tính bất biến: cùng đầu vào -> cùng đầu ra
  assert.deepEqual(snap1, snap2);
  assert.equal(snap1.id, 'lesson-snap-01');
  assert.equal(snap1.title, 'Bài biển xanh');
  assert.equal(snap1.topicId, 'rieng-sinh-vat-bien');
  assert.equal(snap1.topicName, 'Sinh vật biển');
  assert.equal(snap1.taughtAt, NOW.toISOString());
  assert.equal(snap1.words[0].en, 'dolphin');
  assert.equal(snap1.words[0].vi, 'cá heo');
  assert.equal(snap1.words[0].ipa, '/ˈdɒl.fɪn/');

  // Sửa mảng words gốc sau khi chụp KHÔNG làm đổi snapshot
  sourceWords[0].en = 'MODIFIED';
  sourceWords.push({ id: 'w3', en: 'shark', vi: 'cá mập' });
  assert.equal(snap1.words.length, 2);
  assert.equal(snap1.words[0].en, 'dolphin');

  // Bản nháp không hợp lệ -> ném lỗi tiếng Việt
  assert.throws(
    () => buildLessonSnapshot(makeValidDraft({ topicId: '' }), NOW, () => 'x'),
    /chủ đề/i,
  );
});
