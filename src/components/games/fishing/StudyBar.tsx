'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Bookmark, BookmarkCheck, Square, Strikethrough, Volume2 } from 'lucide-react';
import type { PublicQuestion } from '../../../engine';
import { canStrike, speechLang, speechText } from './studyTools';

// Câu Cá Trại Hè, step 2: the help buttons in the place of the skills (owner, 04/12/2026). See
// studyTools.ts. Each button is at least 44px tall; three fit side by side at 375px (icon over the
// word on a phone, side by side from `sm`). A button that does not apply is left out: "Nghe câu"
// when the browser has no voice, "Gạch đáp án" when the question has no answers to pick from.

const noop = () => () => {};
const hasVoice = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';

export interface StudyBarProps {
  question: PublicQuestion;
  /** The window lost focus (content guard): no reading aloud. */
  blurred: boolean;
  locked: boolean;
  strikeMode: boolean;
  onStrikeMode: (on: boolean) => void;
  marked: boolean;
  onToggleMark: () => void;
}

export default function StudyBar(p: StudyBarProps) {
  const voice = useSyncExternalStore(noop, hasVoice, () => false);
  const [speaking, setSpeaking] = useState<number | null>(null);
  const reading = speaking === p.question.index;

  // A new question, a lost focus or leaving the screen stops the voice.
  useEffect(() => {
    if (!voice) return;
    return () => window.speechSynthesis.cancel();
  }, [voice, p.question.index, p.blurred]);

  const listen = () => {
    if (!voice) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    if (reading) {
      setSpeaking(null);
      return;
    }
    const text = speechText(p.question);
    const u = new SpeechSynthesisUtterance(text);
    u.lang = speechLang(text);
    u.rate = 0.9;
    const idx = p.question.index;
    const done = () => setSpeaking((s) => (s === idx ? null : s));
    u.onend = done;
    u.onerror = done;
    setSpeaking(idx);
    synth.speak(u);
  };

  const strike = canStrike(p.question);
  const base = 'flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-xs font-bold leading-tight ring-1 outline-none transition focus-visible:ring-2 focus-visible:ring-white disabled:opacity-40 motion-reduce:transition-none sm:flex-row sm:gap-1.5 sm:px-3 sm:text-sm';
  const off = 'bg-slate-900/90 text-slate-100 ring-slate-600 hover:bg-slate-800';

  return (
    <div className="flex items-stretch gap-2" role="toolbar" aria-label="Nút trợ giúp">
      {voice && (
        <button type="button" onClick={listen} disabled={p.blurred} aria-pressed={reading} className={`${base} ${reading ? 'bg-sky-400 text-sky-950 ring-sky-200' : off}`}>
          {reading ? <Square className="h-4 w-4 shrink-0" aria-hidden /> : <Volume2 className="h-4 w-4 shrink-0" aria-hidden />}
          <span>{reading ? 'Dừng đọc' : 'Nghe câu'}</span>
        </button>
      )}
      {strike && (
        <button type="button" onClick={() => p.onStrikeMode(!p.strikeMode)} disabled={p.locked} aria-pressed={p.strikeMode} className={`${base} ${p.strikeMode ? 'bg-amber-400 text-amber-950 ring-amber-200' : off}`}>
          <Strikethrough className="h-4 w-4 shrink-0" aria-hidden />
          <span>{p.strikeMode ? 'Đang gạch' : 'Gạch đáp án'}</span>
        </button>
      )}
      <button type="button" onClick={p.onToggleMark} aria-pressed={p.marked} className={`${base} ${p.marked ? 'bg-violet-400 text-violet-950 ring-violet-200' : off}`}>
        {p.marked ? <BookmarkCheck className="h-4 w-4 shrink-0" aria-hidden /> : <Bookmark className="h-4 w-4 shrink-0" aria-hidden />}
        <span>{p.marked ? 'Đã đánh dấu' : 'Ôn lại sau'}</span>
      </button>
    </div>
  );
}
