import assert from 'node:assert/strict';
import test from 'node:test';
import { IPA_SOUNDS } from '../src/components/ipa/ipa-data';
import {
  buildListeningSession,
  countPhonemeDifferences,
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

test('buildListeningSession builds valid minimal_pair and word_choice rounds', () => {
  const mpSession = buildListeningSession('minimal_pair', 8);
  assert.equal(mpSession.length, 8);
  for (const q of mpSession) {
    assert.equal(q.mode, 'minimal_pair');
    assert.equal(q.options.length, 2);
    assert.ok(q.options.some((o) => o.word === q.target.word));
  }

  const wcSession = buildListeningSession('word_choice', 8);
  assert.equal(wcSession.length, 8);
  for (const q of wcSession) {
    assert.equal(q.mode, 'word_choice');
    assert.equal(q.options.length, 4);
    assert.ok(q.options.some((o) => o.word === q.target.word));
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
