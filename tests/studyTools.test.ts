import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AnswerReveal, PublicQuestion } from '../src/engine';
import { accentsAvailable, asAccent, canStrike, pickVoice, reviewAnswer, reviewList, speechText, toggleIn } from '../src/components/games/fishing/studyTools';

// Câu Cá Trại Hè help buttons (owner, 04/12/2026): Nghe câu, Gạch đáp án, Ôn lại sau.

const q = (x: Partial<PublicQuestion>): PublicQuestion => ({ id: 1, index: 0, type: 'mcq', question: 'Q', difficulty: 'easy', topic: 't', ...x });
const r = (x: Partial<AnswerReveal>): AnswerReveal => ({ questionId: 1, type: 'mcq', correctIdx: -1, chosenIdx: 0, ...x });

test('Nghe câu reads a gap as "blank"; a reading passage is not read', () => {
  assert.equal(speechText(q({ question: 'She _____ to school every day.' })), 'She blank to school every day.');
  assert.equal(speechText(q({ question: 'I ___ and you ____.' })), 'I blank and you blank.');
  assert.equal(speechText(q({ type: 'cloze', question: 'Fill in the gaps.', clozeText: 'We {{1}} at {{ 2 }}.' })), 'Fill in the gaps. We blank at blank.');
  assert.equal(speechText(q({ type: 'transform', question: 'Rewrite.', source: 'He is tall.' })), 'Rewrite. He is tall.');
  assert.equal(speechText(q({ type: 'reading', question: 'Main idea?', passage: 'Long text' })), 'Main idea?');
  assert.equal(speechText(q({ question: 'Pick the word' })), 'Pick the word.');
});

test('Gạch đáp án: only where there are answers to pick; a tap crosses out and back', () => {
  assert.equal(canStrike(q({ options: ['a', 'b', 'c', 'd'] })), true);
  assert.equal(canStrike(q({ type: 'essay' })), false);
  assert.equal(canStrike(q({ options: [] })), false);
  assert.deepEqual(toggleIn([], 2), [2]);
  assert.deepEqual(toggleIn([2, 0], 2), [0]);
  assert.deepEqual(toggleIn([0], 3), [0, 3]);
});

test('Ôn lại sau: marked questions in play order, with the right answer the reveal gave', () => {
  const mcq = q({ index: 4, options: ['goes', 'go', 'going', 'gone'] });
  assert.deepEqual(reviewAnswer(mcq, r({ correctIdx: 0, explanation: 'he/she/it + s' })), ['A. goes']);
  assert.deepEqual(reviewAnswer(mcq, null), []);
  assert.deepEqual(reviewAnswer(q({ type: 'cloze' }), r({ type: 'cloze', solution: ['eat', 'seven'] })), ['Ô 1: eat', 'Ô 2: seven']);
  assert.deepEqual(reviewAnswer(q({ type: 'reorder' }), r({ type: 'reorder', solution: ['I like tea', 'alt'] })), ['I like tea']);
  assert.deepEqual(reviewAnswer(q({ type: 'matching' }), r({ type: 'matching', pairs: [{ left: 'cat', right: 'mèo' }] })), ['cat → mèo']);
  assert.deepEqual(reviewAnswer(q({ type: 'essay' }), r({ type: 'essay', solution: ['Point 1', ' '] })), ['Point 1']);
  const log = { 4: { question: mcq, reveal: null }, 1: { question: q({ index: 1 }), reveal: null } };
  // Marked out of order, one never answered (no entry): listed by question order, unanswered left out.
  assert.deepEqual(reviewList([4, 9, 1], log).map((x) => x.question.index), [1, 4]);
  assert.deepEqual(reviewList([], log), []);
});

test('Nghe câu: English voices only, US or UK as picked, the other accent before any other English', () => {
  const v = (lang: string, name: string, def = false) => ({ lang, name, default: def });
  const all = [v('vi-VN', 'Linh', true), v('en-GB', 'Daniel'), v('en_US', 'Samantha'), v('en-US', 'Alex', true), v('en-AU', 'Karen'), v('fr-FR', 'Thomas')];
  assert.deepEqual(accentsAvailable(all), ['en-US', 'en-GB']);
  assert.equal(pickVoice(all, 'en-US')?.name, 'Alex', 'the default US voice');
  assert.equal(pickVoice(all, 'en-GB')?.name, 'Daniel');
  // No UK voice: the US one, never Vietnamese or French.
  const noUk = all.filter((x) => x.lang !== 'en-GB');
  assert.deepEqual(accentsAvailable(noUk), ['en-US']);
  assert.equal(pickVoice(noUk, 'en-GB')?.lang.replace('_', '-'), 'en-US');
  // Neither US nor UK: another English voice; no English at all: none.
  assert.equal(pickVoice([v('vi-VN', 'Linh', true), v('en-AU', 'Karen')], 'en-US')?.name, 'Karen');
  assert.equal(pickVoice([v('vi-VN', 'Linh', true), v('fr-FR', 'Thomas')], 'en-GB'), null);
  assert.equal(pickVoice([], 'en-US'), null);
  // The saved choice.
  assert.equal(asAccent('en-GB'), 'en-GB');
  assert.equal(asAccent('vi-VN'), 'en-US');
  assert.equal(asAccent(null), 'en-US');
});
