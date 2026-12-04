import assert from 'node:assert/strict';
import test from 'node:test';
import {
  diffWords,
  gradeTypedAnswer,
  normalizeAnswerText,
} from '../src/components/ipa/dictation-grade';
import { IPA_SOUNDS } from '../src/components/ipa/ipa-data';
import {
  buildListeningSession,
  countPhonemeDifferences,
  DICTATION_ITEMS,
  FILL_BLANK_ITEMS,
  MINIMAL_PAIR_ITEMS,
  tokenizeIpaPhonemes,
  WORD_CHOICE_ITEMS,
} from '../src/components/ipa/listening-data';
import { createListeningAnswerEvent } from '../src/components/ipa/listening-events';

const VALID_IPA_IDS = new Set(IPA_SOUNDS.map((s) => s.id));

test('tokenizeIpaPhonemes splits multi-character IPA phonemes cleanly', () => {
  assert.deepEqual(tokenizeIpaPhonemes('/ʃiːp/'), ['ʃ', 'iː', 'p']);
  assert.deepEqual(tokenizeIpaPhonemes('/tʃeə/'), ['tʃ', 'eə']);
  assert.deepEqual(tokenizeIpaPhonemes('/ˈhæp.i/'), ['h', 'æ', 'p', 'i']);
  assert.deepEqual(tokenizeIpaPhonemes('/kəʊt/'), ['k', 'əʊ', 't']);
});

test('countPhonemeDifferences rejects non-minimal pairs like cat/bed', () => {
  assert.equal(countPhonemeDifferences('/kæt/', '/bed/'), 3);
  assert.equal(countPhonemeDifferences('/bæd/', '/bed/'), 1);
});

test('every minimal pair differs by EXACTLY ONE phoneme in both US and UK IPA', () => {
  assert.ok(MINIMAL_PAIR_ITEMS.length >= 12, 'expected at least 12 minimal pairs');

  for (const pair of MINIMAL_PAIR_ITEMS) {
    assert.notEqual(
      pair.wordA.word.toLowerCase(),
      pair.wordB.word.toLowerCase(),
      `${pair.id}: wordA and wordB must be different words`,
    );

    const usDiff = countPhonemeDifferences(pair.wordA.ipaUs, pair.wordB.ipaUs);
    const ukDiff = countPhonemeDifferences(pair.wordA.ipaUk, pair.wordB.ipaUk);

    assert.equal(
      usDiff,
      1,
      `${pair.id} (${pair.wordA.word} ${pair.wordA.ipaUs} vs ${pair.wordB.word} ${pair.wordB.ipaUs}): US phoneme diff must be 1, got ${usDiff}`,
    );
    assert.equal(
      ukDiff,
      1,
      `${pair.id} (${pair.wordA.word} ${pair.wordA.ipaUk} vs ${pair.wordB.word} ${pair.wordB.ipaUk}): UK phoneme diff must be 1, got ${ukDiff}`,
    );

    for (const ipaId of pair.ipaIds) {
      assert.ok(
        VALID_IPA_IDS.has(ipaId),
        `${pair.id}: invalid ipaId "${ipaId}" not found in IPA_SOUNDS`,
      );
    }
  }
});

test('every word-choice item has 4 unique words and valid IPA IDs', () => {
  assert.ok(WORD_CHOICE_ITEMS.length >= 8, 'expected at least 8 word-choice items');

  for (const item of WORD_CHOICE_ITEMS) {
    const allWords = [item.target, ...item.distractors].map((w) =>
      w.word.toLowerCase(),
    );
    assert.equal(allWords.length, 4, `${item.id}: must have 4 options`);
    assert.equal(
      new Set(allWords).size,
      4,
      `${item.id}: options must be 4 distinct words`,
    );
    assert.ok(item.ipaIds.length > 0, `${item.id}: must reference at least 1 IPA sound`);
    for (const ipaId of item.ipaIds) {
      assert.ok(
        VALID_IPA_IDS.has(ipaId),
        `${item.id}: invalid ipaId "${ipaId}" not found in IPA_SOUNDS`,
      );
    }
  }
});

test('every fill-blank item has valid sentence reconstruction, IPA IDs, and draft status', () => {
  const a2Items = FILL_BLANK_ITEMS.filter((i) => i.variant === 'a2_choice');
  const b1Items = FILL_BLANK_ITEMS.filter((i) => i.variant === 'b1_typing');
  assert.ok(a2Items.length >= 5, 'expected at least 5 A2 choice fill-blank items');
  assert.ok(b1Items.length >= 5, 'expected at least 5 B1 typing fill-blank items');

  for (const item of FILL_BLANK_ITEMS) {
    assert.equal(item.reviewStatus, 'draft');
    const rebuilt = `${item.sentenceBefore} ${item.answer.word} ${item.sentenceAfter}`
      .replace(/\s+/g, ' ')
      .trim();
    assert.equal(
      rebuilt,
      item.fullSentence,
      `${item.id}: rebuilt sentence must match fullSentence`,
    );
    for (const ipaId of item.ipaIds) {
      assert.ok(
        VALID_IPA_IDS.has(ipaId),
        `${item.id}: invalid ipaId "${ipaId}"`,
      );
    }
    if (item.variant === 'a2_choice') {
      assert.ok(item.distractors, `${item.id}: A2 item must have distractors`);
      const all = [item.answer, ...item.distractors!].map((x) =>
        x.word.toLowerCase(),
      );
      assert.equal(new Set(all).size, 4, `${item.id}: must have 4 unique options`);
    }
  }
});

test('every dictation item has short kid-friendly sentence, valid IPA IDs, and draft status', () => {
  assert.ok(DICTATION_ITEMS.length >= 8, 'expected at least 8 dictation items');
  for (const item of DICTATION_ITEMS) {
    assert.equal(item.reviewStatus, 'draft');
    const wordCount = item.sentence.trim().split(/\s+/).length;
    assert.ok(
      wordCount >= 4 && wordCount <= 12,
      `${item.id}: sentence should be 4-12 words, got ${wordCount}`,
    );
    for (const ipaId of item.ipaIds) {
      assert.ok(
        VALID_IPA_IDS.has(ipaId),
        `${item.id}: invalid ipaId "${ipaId}"`,
      );
    }
  }
});

test('normalizeAnswerText ignores case, extra spaces, trailing punctuation, and curly apostrophes', () => {
  assert.equal(
    normalizeAnswerText("   It’s   SUNNY and warm today!!  "),
    "it's sunny and warm today",
  );
  assert.equal(
    normalizeAnswerText("Don‘t forget..."),
    "don't forget",
  );
});

test('gradeTypedAnswer grades flexible typing and produces accurate word-by-word diff', () => {
  // Exact match ignoring case, spaces, trailing period, and curly apostrophe
  const ok = gradeTypedAnswer(
    "It's sunny and warm today.",
    "  it’s   sunny  AND warm today ",
  );
  assert.equal(ok.isCorrect, true);
  assert.ok(ok.tokens.every((t) => t.kind === 'equal'));

  // Wrong single word
  const wrongWord = gradeTypedAnswer(
    'The green apple is sweet.',
    'The green orange is sweet',
  );
  assert.equal(wrongWord.isCorrect, false);
  assert.ok(
    wrongWord.tokens.some(
      (t) => t.kind === 'wrong' && t.expected === 'apple' && t.actual === 'orange',
    ),
  );

  // Missing word
  const missing = diffWords('My blue book is on the desk.', 'My book is on the desk');
  assert.ok(missing.some((t) => t.kind === 'missing' && t.expected === 'blue'));

  // Extra word
  const extra = diffWords('The green apple is sweet.', 'The very green apple is sweet');
  assert.ok(extra.some((t) => t.kind === 'extra' && t.actual === 'very'));
});

test('buildListeningSession builds valid rounds for all 4 modes', () => {
  const mpSession = buildListeningSession('minimal_pair', 8);
  assert.equal(mpSession.length, 8);
  for (const q of mpSession) {
    assert.equal(q.mode, 'minimal_pair');
    assert.equal(q.inputKind, 'choice');
    assert.equal(q.options?.length, 2);
    assert.ok(q.options?.some((o) => o.word === q.expectedAnswer));
  }

  const wcSession = buildListeningSession('word_choice', 8);
  assert.equal(wcSession.length, 8);
  for (const q of wcSession) {
    assert.equal(q.mode, 'word_choice');
    assert.equal(q.inputKind, 'choice');
    assert.equal(q.options?.length, 4);
    assert.ok(q.options?.some((o) => o.word === q.expectedAnswer));
  }

  const fbA2 = buildListeningSession('fill_blank', {
    count: 6,
    fillBlankVariant: 'a2_choice',
  });
  assert.equal(fbA2.length, 6);
  for (const q of fbA2) {
    assert.equal(q.mode, 'fill_blank');
    assert.equal(q.inputKind, 'choice');
    assert.equal(q.options?.length, 4);
  }

  const fbB1 = buildListeningSession('fill_blank', {
    count: 6,
    fillBlankVariant: 'b1_typing',
  });
  assert.equal(fbB1.length, 6);
  for (const q of fbB1) {
    assert.equal(q.mode, 'fill_blank');
    assert.equal(q.inputKind, 'typing');
    assert.equal(q.options, undefined);
  }

  const dtSession = buildListeningSession('dictation', 6);
  assert.equal(dtSession.length, 6);
  for (const q of dtSession) {
    assert.equal(q.mode, 'dictation');
    assert.equal(q.inputKind, 'typing');
  }
});

test('createListeningAnswerEvent produces valid local answer_event shape', () => {
  const ev = createListeningAnswerEvent({
    wordId: 'mp-bad-bed:bad',
    exerciseMode: 'minimal_pair',
    ipaIds: ['ipa-ae', 'ipa-e'],
    targetWord: 'bad',
    selectedWord: 'bed',
    accentUsed: 'en-US',
    replayCount: 2,
    isCorrect: false,
    durationMs: 1850,
  });

  assert.equal(ev.source, 'ipa_listening');
  assert.equal(ev.questionType, 'listening');
  assert.equal(ev.isCorrect, false);
  assert.equal(ev.durationMs, 1850);
  assert.deepEqual(ev.ipaIds, ['ipa-ae', 'ipa-e']);
  assert.equal(ev.assignmentId, null);
  assert.ok(ev.id.startsWith('lae-'));
});
