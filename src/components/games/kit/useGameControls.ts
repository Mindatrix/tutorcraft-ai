'use client';

import { useEffect, useRef, useState } from 'react';
import type { PublicQuestion } from '../../../engine';
import { GAME_GUIDES, firstGuideVisit, markGuideSeen } from '../../../config/gameGuides';
import type { AnswerPayload } from '../../AnswerPanel';
import { toggleIn } from './studyTools';

// Game kit (owner, 04/12/2026; taken from Câu Cá Trại Hè): how a full-screen 2D game is driven.
// Steps: the scene (tap to get the next question), the question, the reveal and, in some games, a
// card after a right answer. Solo (cast flow), the scene, the reveal and the card wait for a tap; in
// a class match the server's clock does not wait and nothing waits for a tap.
// Keys: Space / Enter for the tap steps, 1–4 or A–D for an answer (or, with "Gạch đáp án" on, to
// cross it out), Esc to leave (or to close a dialog).

export type KitStep = 'scene' | 'question' | 'reveal' | 'card';

/** A tap right after a step appears does nothing (a double tap must not skip the reveal). */
export const TAP_GUARD_MS = 500;

const typing = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]');
const onButton = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.('button, a');

/**
 * "Cách chơi" (opens by itself the first time on this device) and "Thoát …?". In a class match it
 * does not open by itself (owner, 05/12/2026): the point's clock is already running; the "?" button
 * still opens it, and it opens by itself in the next solo game.
 */
export function useGameDialogs(game: string, autoGuide = true) {
  const [leaving, setLeaving] = useState(false);
  const [guideOpen, setGuideOpen] = useState(() => autoGuide && typeof window !== 'undefined' && firstGuideVisit(game));
  useEffect(() => {
    if (guideOpen) markGuideSeen(game);
  }, [guideOpen, game]);
  return { leaving, setLeaving, guideOpen, setGuideOpen, open: leaving || guideOpen, guide: GAME_GUIDES[game] };
}
export type GameDialogs = ReturnType<typeof useGameDialogs>;

/** Focus follows the step: the main button, or the question (so Enter cannot pick an answer). */
export function useStepFocus(step: KitStep, answered: number) {
  const shownAt = useRef(0);
  const cta = useRef<HTMLButtonElement>(null);
  const questionBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    shownAt.current = performance.now();
    if (step === 'question') questionBox.current?.focus({ preventScroll: true });
    else cta.current?.focus({ preventScroll: true });
  }, [step, answered]);
  const ready = () => performance.now() - shownAt.current >= TAP_GUARD_MS;
  return { cta, questionBox, ready };
}

/** "Gạch đáp án": the mode and the crossed-out answers belong to one question and go with it. */
export function useStrike(questionIndex: number) {
  const [tools, setTools] = useState<{ q: number; on: boolean; struck: number[] }>({ q: -1, on: false, struck: [] });
  const strike = tools.q === questionIndex ? tools : { q: questionIndex, on: false, struck: [] as number[] };
  return {
    on: strike.on,
    struck: strike.struck,
    setMode: (on: boolean) => setTools({ ...strike, on }),
    toggle: (i: number) => setTools({ ...strike, struck: toggleIn(strike.struck, i) }),
  };
}

export interface GameKeys {
  step: KitStep;
  dialogs: GameDialogs;
  /** Space / Enter on the scene step (solo: get the next question). */
  onSceneTap: () => void;
  /** Space / Enter on the reveal or the card (solo: move on). */
  onAdvance: () => void;
  question: PublicQuestion | null;
  pending: boolean;
  /** Answers taken away (by a skill): their keys do nothing. */
  removed: readonly number[];
  strikeOn: boolean;
  onCross: (i: number) => void;
  onAnswer: (p: AnswerPayload) => void;
}

export function useGameKeys(keys: GameKeys) {
  const live = useRef(keys);
  useEffect(() => {
    live.current = keys;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = live.current;
      if (e.key === 'Escape') {
        if (k.dialogs.open) {
          k.dialogs.setGuideOpen(false);
          k.dialogs.setLeaving(false);
        } else k.dialogs.setLeaving(true);
        return;
      }
      if (k.dialogs.open) return;
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if ((e.key === ' ' || e.key === 'Enter') && !onButton(e.target) && !typing(e.target)) {
        if (k.step === 'scene') k.onSceneTap();
        else if (k.step === 'reveal' || k.step === 'card') k.onAdvance();
        else return;
        e.preventDefault();
        return;
      }
      if (k.step === 'question' && k.question?.type === 'mcq' && !k.pending && !typing(e.target)) {
        const key = e.key.toLowerCase();
        const i = '1234'.indexOf(key) >= 0 ? '1234'.indexOf(key) : 'abcd'.indexOf(key);
        if (i >= 0 && i < (k.question.options?.length ?? 0) && !k.removed.includes(i)) {
          e.preventDefault();
          if (k.strikeOn) k.onCross(i);
          else k.onAnswer({ chosenIdx: i });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/** The page behind does not scroll while the game fills the screen. */
export function useBodyScrollLock() {
  useEffect(() => {
    const b = document.body.style;
    const before = b.overflow;
    b.overflow = 'hidden';
    return () => {
      b.overflow = before;
    };
  }, []);
}
