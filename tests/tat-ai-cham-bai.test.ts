import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Question } from '../src/engine';
import { gradeOpenResponse, studentAiGradingOn } from '../src/server/grader';

// Tắt AI chấm bài tự luận của học sinh (Đạt, 02/01/2027): Gemini's terms do not allow an app used by
// people under 18. gradeOpenResponse calls Gemini only when STUDENT_AI_GRADING is '1'; otherwise the
// rule-based grade, with no network call, even when GEMINI_API_KEY is set.

const ESSAY = {
  id: 1,
  type: 'essay',
  question: 'Write about your best friend.',
  options: [],
  correct_idx: 0,
  min_words: 5,
  max_words: 80,
  key_points: ['friend', 'kind'],
} as unknown as Question;
const ANSWER = 'My best friend is Lan. She is kind and she helps me with homework every day.';

const saved = { key: process.env.GEMINI_API_KEY, flag: process.env.STUDENT_AI_GRADING, fetch: globalThis.fetch };
let calls = 0;

beforeEach(() => {
  calls = 0;
  process.env.GEMINI_API_KEY = 'test-key-not-real';
  // Any network call is counted and fails (the grader then falls back).
  globalThis.fetch = (async () => {
    calls += 1;
    throw new Error('no network in tests');
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = saved.fetch;
  if (saved.key === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = saved.key;
  if (saved.flag === undefined) delete process.env.STUDENT_AI_GRADING;
  else process.env.STUDENT_AI_GRADING = saved.flag;
});

describe('AI grading of students\' answers: off by default', () => {
  it('the switch is on only for "1"', () => {
    for (const v of [undefined, '', '0', 'true', 'yes', ' 1']) {
      if (v === undefined) delete process.env.STUDENT_AI_GRADING;
      else process.env.STUDENT_AI_GRADING = v;
      assert.equal(studentAiGradingOn(), false, String(v));
    }
    process.env.STUDENT_AI_GRADING = '1';
    assert.equal(studentAiGradingOn(), true);
  });

  it('a key but the switch off: the rule-based grade, and no network call', async () => {
    delete process.env.STUDENT_AI_GRADING;
    const g = await gradeOpenResponse(ESSAY, ANSWER);
    assert.equal(calls, 0, 'nothing sent to Gemini');
    assert.equal(g.by, 'fallback');
    assert.ok(g.score > 0);
    process.env.STUDENT_AI_GRADING = '0';
    await gradeOpenResponse(ESSAY, ANSWER);
    assert.equal(calls, 0, '"0" is off too');
  });

  it('the fallback\'s words to the student do not say an AI graded it', async () => {
    delete process.env.STUDENT_AI_GRADING;
    const g = await gradeOpenResponse(ESSAY, ANSWER);
    assert.doesNotMatch(g.feedback ?? '', /\bAI\b|Gemini|trí tuệ nhân tạo/i);
    // The words themselves (Đạt, 02/01/2027), and the label beside the score.
    assert.equal(g.feedback, 'Chấm tự động theo ý chính và độ dài.');
    const panel = readFileSync(join(__dirname, '..', '..', 'src/components/AnswerPanel.tsx'), 'utf8');
    assert.match(panel, /reveal\.grade\.by === 'fallback' \? 'Chấm tự động' :/);
    assert.doesNotMatch(panel, /AI bận/);
  });

  it('switched on ("1"): Gemini is asked (here it fails, so the rule-based grade still comes back)', async () => {
    process.env.STUDENT_AI_GRADING = '1';
    const g = await gradeOpenResponse(ESSAY, ANSWER);
    assert.ok(calls >= 1, 'the AI path runs only when switched on');
    assert.equal(g.by, 'fallback');
  });

  it('on, with no key: no network call', async () => {
    process.env.STUDENT_AI_GRADING = '1';
    delete process.env.GEMINI_API_KEY;
    await gradeOpenResponse(ESSAY, ANSWER);
    assert.equal(calls, 0);
  });
});
