'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Bookmark, BookmarkCheck, Loader2, Square, Strikethrough, Volume2 } from 'lucide-react';
import type { PublicQuestion } from '../../../engine';
import { load, save } from '../../../client/storage';
import { ACCENT_NAME, ACCENT_SHORT, accentsAvailable, asAccent, canStrike, pickVoice, speechText, type Accent } from './studyTools';

// Game kit, the question step: the help buttons in the place of the skills (owner, 04/12/2026). See
// studyTools.ts. Each button is at least 44px tall and they fit side by side at 375px (icon over the
// word on a phone, side by side from `sm`). A button that does not apply is left out: "Nghe câu"
// when the browser has no English voice, "Gạch đáp án" when the question has no answers to pick from.
// "Nghe câu" waits for the browser's list of voices (it comes late, with `voiceschanged`, in Chrome),
// then reads with the US or UK voice the student picked (remembered on this device).

const ACCENT_KEY = 'tc:tts-accent';
/** How long to wait for the list of voices before deciding the browser has none. */
const VOICE_WAIT_MS = 3000;

const hasSpeech = () => typeof window !== 'undefined' && !!window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function';

// The list of voices, read once it is there and kept (the browser returns a new array on every call).
const EMPTY: SpeechSynthesisVoice[] = [];
let voiceCache: SpeechSynthesisVoice[] | null = null;
let voiceWaitOver = false;
function voicesSnapshot(): SpeechSynthesisVoice[] | null {
  if (!hasSpeech()) return EMPTY;
  if (!voiceCache) {
    const list = window.speechSynthesis.getVoices();
    if (list.length) voiceCache = list;
  }
  return voiceCache ?? (voiceWaitOver ? EMPTY : null);
}
function subscribeVoices(changed: () => void) {
  if (!hasSpeech()) return () => {};
  const synth = window.speechSynthesis;
  const onChange = () => {
    const list = synth.getVoices();
    voiceCache = list.length ? list : voiceCache;
    changed();
  };
  synth.addEventListener('voiceschanged', onChange);
  const t = window.setTimeout(() => {
    voiceWaitOver = true;
    changed();
  }, VOICE_WAIT_MS);
  return () => {
    synth.removeEventListener('voiceschanged', onChange);
    window.clearTimeout(t);
  };
}
/** null while the list is still loading; [] when there is no voice at all. */
const useVoices = () => useSyncExternalStore(subscribeVoices, voicesSnapshot, () => null);

const BASE =
  'flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-xs font-bold leading-tight ring-1 outline-none transition focus-visible:ring-2 focus-visible:ring-white disabled:opacity-40 motion-reduce:transition-none sm:flex-row sm:gap-1.5 sm:px-3 sm:text-sm';
const OFF = 'bg-slate-900/90 text-slate-100 ring-slate-600 hover:bg-slate-800';

/** "Ôn lại sau": also on the reveal (step 3), with the same marked state. */
export function MarkButton({ marked, onToggle, className = 'flex-1' }: { marked: boolean; onToggle: () => void; className?: string }) {
  return (
    <button type="button" onClick={onToggle} aria-pressed={marked} data-mark="" className={`${BASE} ${className} ${marked ? 'bg-violet-400 text-violet-950 ring-violet-200' : OFF}`}>
      {marked ? <BookmarkCheck className="h-4 w-4 shrink-0" aria-hidden /> : <Bookmark className="h-4 w-4 shrink-0" aria-hidden />}
      <span>{marked ? 'Đã đánh dấu' : 'Ôn lại sau'}</span>
    </button>
  );
}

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
  const voices = useVoices();
  const [accent, setAccent] = useState<Accent>(() => asAccent(load<unknown>(ACCENT_KEY, 'en-US')));
  const [speaking, setSpeaking] = useState<number | null>(null);
  const reading = speaking === p.question.index;
  const voice = voices ? pickVoice(voices, accent) : null;
  const accents = voices ? accentsAvailable(voices) : [];
  // The accent actually heard (the other one when the one picked is missing).
  const heard: Accent | null = voice ? (accents.find((a) => a.toLowerCase() === voice.lang.replace('_', '-').toLowerCase()) ?? null) : null;
  const loading = hasSpeech() && voices === null;
  const canListen = !!voice;

  // A new question, a lost focus or leaving the screen stops the voice.
  useEffect(() => {
    if (!hasSpeech()) return;
    return () => window.speechSynthesis.cancel();
  }, [p.question.index, p.blurred]);

  const listen = () => {
    if (!voice) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    if (reading) {
      setSpeaking(null);
      return;
    }
    const u = new SpeechSynthesisUtterance(speechText(p.question));
    u.voice = voice;
    u.lang = voice.lang.replace('_', '-');
    u.rate = 0.9;
    const idx = p.question.index;
    const done = () => setSpeaking((s) => (s === idx ? null : s));
    u.onend = done;
    u.onerror = done;
    setSpeaking(idx);
    synth.speak(u);
  };

  const switchAccent = () => {
    const nextAccent: Accent = (heard ?? accent) === 'en-US' ? 'en-GB' : 'en-US';
    setAccent(nextAccent);
    save(ACCENT_KEY, nextAccent);
    if (reading) {
      window.speechSynthesis.cancel();
      setSpeaking(null);
    }
  };

  const strike = canStrike(p.question);

  return (
    <div className="flex items-stretch gap-2" role="toolbar" aria-label="Nút trợ giúp">
      {(loading || canListen) && (
        <button type="button" onClick={listen} disabled={p.blurred || loading} aria-pressed={reading} data-listen="" className={`${BASE} flex-1 ${reading ? 'bg-sky-400 text-sky-950 ring-sky-200' : OFF}`}>
          {loading ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> : reading ? <Square className="h-4 w-4 shrink-0" aria-hidden /> : <Volume2 className="h-4 w-4 shrink-0" aria-hidden />}
          <span>{loading ? 'Đang tải giọng' : reading ? 'Dừng đọc' : 'Nghe câu'}</span>
        </button>
      )}
      {canListen && heard && (
        <button
          type="button"
          onClick={switchAccent}
          disabled={accents.length < 2}
          data-accent={heard}
          aria-label={accents.length < 2 ? `Giọng đọc ${ACCENT_NAME[heard]}; máy này chỉ có giọng này` : `Giọng đọc ${ACCENT_NAME[heard]}. Chạm để đổi sang giọng ${ACCENT_NAME[heard === 'en-US' ? 'en-GB' : 'en-US']}`}
          title={`Giọng ${ACCENT_NAME[heard]} (${heard})`}
          className={`flex min-h-11 w-14 shrink-0 flex-col items-center justify-center rounded-xl px-1 py-1.5 leading-tight ring-1 outline-none transition focus-visible:ring-2 focus-visible:ring-white disabled:cursor-default motion-reduce:transition-none ${OFF}`}
        >
          <span className="text-[10px] font-semibold text-slate-300">Giọng</span>
          <span className="text-sm font-black">{ACCENT_SHORT[heard]}</span>
        </button>
      )}
      {strike && (
        <button type="button" onClick={() => p.onStrikeMode(!p.strikeMode)} disabled={p.locked} aria-pressed={p.strikeMode} className={`${BASE} flex-1 ${p.strikeMode ? 'bg-amber-400 text-amber-950 ring-amber-200' : OFF}`}>
          <Strikethrough className="h-4 w-4 shrink-0" aria-hidden />
          <span>{p.strikeMode ? 'Đang gạch' : 'Gạch đáp án'}</span>
        </button>
      )}
      <MarkButton marked={p.marked} onToggle={p.onToggleMark} />
    </div>
  );
}
