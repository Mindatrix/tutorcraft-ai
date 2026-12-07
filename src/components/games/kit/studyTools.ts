import type { AnswerReveal, PublicQuestion } from '../../../engine';

// Game kit (shared by the full-screen 2D games; first used in Câu Cá Trại Hè, owner 04/12/2026): the
// three help buttons under the answers, in place of the skills and MP in these games (the engine still
// has them; the other games keep them):
//  - Nghe câu: the browser's own voice reads the question; a gap is read as "blank".
//  - Gạch đáp án: a mode where tapping an answer crosses it out (or back) instead of answering.
//  - Ôn lại sau: mark the question; the result screen lists the marked ones with the right answer
//    and the explanation the reveal already showed. Kept for one game only (memory, not saved).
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

/** "Nghe câu" speaks English only (owner, 04/12/2026): the student picks US or UK; nothing else is
 *  ever used as a fallback but another English voice. */
export type Accent = 'en-US' | 'en-GB';
export const ACCENTS: readonly Accent[] = ['en-US', 'en-GB'];
export const ACCENT_NAME: Record<Accent, string> = { 'en-US': 'Anh-Mỹ', 'en-GB': 'Anh-Anh' };
export const ACCENT_SHORT: Record<Accent, string> = { 'en-US': 'US', 'en-GB': 'UK' };

/** The parts of a SpeechSynthesisVoice used here. */
export interface VoiceLike {
  lang: string;
  name: string;
  default?: boolean;
}

const langOf = (v: VoiceLike) => v.lang.replace('_', '-').toLowerCase();
const isEnglish = (v: VoiceLike) => langOf(v) === 'en' || langOf(v).startsWith('en-');

/** A saved choice read back from storage: anything else is US. */
export function asAccent(x: unknown): Accent {
  return x === 'en-GB' ? 'en-GB' : 'en-US';
}

/** Which of US / UK this browser can speak. */
export function accentsAvailable(voices: readonly VoiceLike[]): Accent[] {
  return ACCENTS.filter((a) => voices.some((v) => langOf(v) === a.toLowerCase()));
}

/** The voice to read with: the accent asked for, else the other one, else any English voice; never
 *  a voice in another language (then null, and the button is not shown). */
export function pickVoice<V extends VoiceLike>(voices: readonly V[], accent: Accent): V | null {
  const best = (list: V[]) => list.find((v) => v.default) ?? list[0] ?? null;
  const of = (a: Accent) => voices.filter((v) => langOf(v) === a.toLowerCase());
  const other: Accent = accent === 'en-US' ? 'en-GB' : 'en-US';
  return best(of(accent)) ?? best(of(other)) ?? best(voices.filter(isEnglish));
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
