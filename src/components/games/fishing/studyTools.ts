import type { AnswerReveal, PublicQuestion } from '../../../engine';

// Câu Cá Trại Hè, the three help buttons under the answers (owner, 04/12/2026), in place of the
// skills and MP in this game only (the engine still has them; other games keep them):
//  - Nghe câu: the browser's own voice reads the question; a gap is read as "blank".
//  - Gạch đáp án: a mode where tapping an answer crosses it out (or back) instead of answering.
//  - Ôn lại sau: mark the question; the result screen lists the marked ones with the right answer
//    and the explanation the reveal already showed. Kept in this game only (memory, not saved).
// Nothing here is sent to the server, and the grading and the clock are not touched.

/** A gap in the text: three or more underscores, or a cloze slot {{n}}. */
const GAP = /_{3,}|\{\{\s*\d+\s*\}\}/g;

/** What "Nghe câu" reads: the question (and, by format, the sentence it works on), gaps as "blank".
 *  A reading passage is not read: reading it is the task. */
export function speechText(q: Pick<PublicQuestion, 'type' | 'question' | 'clozeText' | 'source'>): string {
  const parts = [q.question];
  if (q.type === 'cloze' && q.clozeText) parts.push(q.clozeText);
  if (q.type === 'transform' && q.source) parts.push(q.source);
  return parts
    .map((t) => t.replace(GAP, ' blank ').replace(/\s+/g, ' ').replace(/\s+([.,!?;:])/g, '$1').trim())
    .filter(Boolean)
    .map((t) => (/[.!?:]$/.test(t) ? t : `${t}.`))
    .join(' ');
}

/** The voice's language: Vietnamese when the text has Vietnamese letters, else English. */
export function speechLang(text: string): 'vi-VN' | 'en-US' {
  return /[ăâđêôơưạảãàáặẳẵằắậẩẫầấẹẻẽèéệểễềếịỉĩìíọỏõòóộổỗồốợởỡờớụủũùúựửữừứỵỷỹỳý]/i.test(text) ? 'vi-VN' : 'en-US';
}

/** Crossing answers out only makes sense where there are answers to pick from. */
export function canStrike(q: Pick<PublicQuestion, 'type' | 'options'>): boolean {
  return q.type === 'mcq' && (q.options?.length ?? 0) > 1;
}

/** Add `i` if it is missing, take it out if it is there (order kept). */
export function toggleIn(list: readonly number[], i: number): number[] {
  return list.includes(i) ? list.filter((x) => x !== i) : [...list, i];
}

export interface ReviewItem {
  question: PublicQuestion;
  /** The reveal the student saw after answering; null if the answer never came back. */
  reveal: AnswerReveal | null;
}

/** The right answer, in lines, as the reveal gave it. Empty when there is nothing to show. */
export function reviewAnswer(q: Pick<PublicQuestion, 'type' | 'options'>, r: AnswerReveal | null): string[] {
  if (!r) return [];
  switch (q.type) {
    case 'mcq': {
      const opt = q.options?.[r.correctIdx];
      return opt !== undefined ? [`${String.fromCharCode(65 + r.correctIdx)}. ${opt}`] : [];
    }
    case 'matching':
      return (r.pairs ?? []).map((p) => `${p.left} → ${p.right}`);
    case 'cloze':
      return (r.solution ?? []).map((s, i) => `Ô ${i + 1}: ${s}`);
    case 'reorder':
      return r.solution?.[0] ? [r.solution[0]] : [];
    default:
      return (r.solution ?? []).filter((s) => s.trim().length > 0);
  }
}

/** The marked questions, in the order they were played, with what the reveal showed. */
export function reviewList(marked: readonly number[], log: Readonly<Record<number, ReviewItem>>): ReviewItem[] {
  return [...marked]
    .sort((a, b) => a - b)
    .map((i) => log[i])
    .filter((x): x is ReviewItem => !!x);
}
