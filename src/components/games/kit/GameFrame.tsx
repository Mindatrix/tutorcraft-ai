'use client';

import type { ReactNode, Ref } from 'react';
import { AlertTriangle, CircleHelp, LogOut, Volume2, VolumeX } from 'lucide-react';
import type { GameGuide } from '../../../config/gameGuides';
import { MarkButton } from './StudyBar';

// Game kit (owner, 04/12/2026; taken from Câu Cá Trại Hè's full screen): the parts every full-screen
// 2D game shares. The game draws its scene and picks its words; the frame, the top bar, the dialogs,
// the buttons of the tap steps and the alerts are the same everywhere.
//  - GameFrame: 100dvh inside the safe area, over the page (the page does not scroll: useBodyScrollLock);
//  - TopBar: Thoát, Câu x/N, the game's own counter (a slot), Cách chơi, Âm thanh;
//  - GuideDialog / LeaveDialog: "Cách chơi …" and "Thoát …?";
//  - QuestionStep: the question step and the reveal on top of it (scrolls on a short screen);
//  - TapButton / ContinueButton / StepFooter: the big buttons of the tap steps;
//  - BeatList, AlertNote, WaitNote, NetErrorAlert, HaltedAlert.

export function GameFrame({ bg, label, children, dialogs }: { bg: string; label: string; children: ReactNode; dialogs?: ReactNode }) {
  return (
    <div
      className={`fixed inset-0 z-[35] flex h-[100dvh] flex-col overflow-hidden ${bg} text-white`}
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)', paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)' }}
      role="application"
      aria-label={label}
    >
      <div className="relative flex min-h-0 flex-1 flex-col">{children}</div>
      {dialogs}
    </div>
  );
}

/** "Câu x/N" during a question (and its reveal), else the next question to come. */
export function questionNumber(onQuestion: boolean, questionIndex: number | null, answered: number, total: number): number {
  return onQuestion && questionIndex !== null ? questionIndex + 1 : Math.min(total, answered + 1);
}

/** `children`: the game's own counter, between "Câu x/N" and the buttons on the right (give it `ml-auto`). */
export function TopBar({ number, total, onLeave, onGuide, muted, onToggleMute, children }: { number: number; total: number; onLeave: () => void; onGuide: () => void; muted: boolean; onToggleMute: () => void; children?: ReactNode }) {
  return (
    <div className="relative z-10 flex items-center gap-1.5 px-3 pt-2 sm:gap-2 sm:px-5 sm:pt-4">
      <button type="button" onClick={onLeave} className="flex h-11 min-w-11 shrink-0 items-center gap-1.5 rounded-xl bg-slate-950/70 px-3 text-sm font-bold ring-1 ring-white/15 hover:bg-slate-900" aria-label="Thoát trận">
        <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Thoát</span>
      </button>
      <div className="flex h-11 shrink-0 items-center whitespace-nowrap rounded-xl bg-slate-950/70 px-2.5 text-sm font-black tabular-nums ring-1 ring-white/15 sm:px-3">
        Câu {number}/{total}
      </div>
      {children}
      <button type="button" onClick={onGuide} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-950/70 ring-1 ring-white/15 hover:bg-slate-900" aria-label="Cách chơi">
        <CircleHelp className="h-4 w-4" />
      </button>
      <button type="button" onClick={onToggleMute} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-950/70 ring-1 ring-white/15 hover:bg-slate-900" aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}>
        {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      </button>
    </div>
  );
}

/** `idPrefix` names the title's id (`<prefix>-guide-title`). */
export function GuideDialog({ title, guide, idPrefix, onClose }: { title: string; guide: GameGuide; idPrefix: string; onClose: () => void }) {
  const titleId = `${idPrefix}-guide-title`;
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="max-h-full w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-slate-900 p-5 text-sm ring-1 ring-white/15">
        <h2 id={titleId} className="text-lg font-black">
          {title}
        </h2>
        <p>{guide.goal}</p>
        {(
          [
            ['Điều khiển', guide.controls],
            ['Nút trợ giúp', guide.skills],
            ['Mẹo', guide.tips],
          ] as const
        ).map(([heading, list]) => (
          <div key={heading}>
            <h3 className="font-bold text-sky-300">{heading}</h3>
            <ul className="list-disc space-y-1 pl-5 text-slate-200">
              {list.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        ))}
        <button type="button" autoFocus onClick={onClose} className="w-full rounded-xl bg-sky-400 py-3 font-black text-sky-950">
          Đã hiểu
        </button>
      </div>
    </div>
  );
}

/** `body`: what leaving does, in the game's words. */
export function LeaveDialog({ title, body, idPrefix, onStay, onLeave }: { title: string; body: string; idPrefix: string; onStay: () => void; onLeave: () => void }) {
  const titleId = `${idPrefix}-leave-title`;
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="w-full max-w-sm space-y-4 rounded-2xl bg-slate-900 p-5 ring-1 ring-white/15">
        <h2 id={titleId} className="text-lg font-black">
          {title}
        </h2>
        <p className="text-sm text-slate-300">{body}</p>
        <div className="flex gap-2">
          <button type="button" autoFocus onClick={onStay} className="flex-1 rounded-xl bg-slate-700 py-3 font-bold">
            Ở lại
          </button>
          <button type="button" onClick={onLeave} className="flex-1 rounded-xl bg-rose-500 py-3 font-bold">
            Thoát
          </button>
        </div>
      </div>
    </div>
  );
}

/** Story beats (newest first, at most two). `overScene`: on the scene step, over the picture. */
export function BeatList({ beats, overScene }: { beats: string[]; overScene?: boolean }) {
  if (overScene) {
    return (
      <div className="relative z-10 mx-3 mt-2 space-y-1.5 sm:mx-5 sm:max-w-xl" aria-live="polite">
        {beats.slice(0, 2).map((b) => (
          <div key={b} className="rounded-xl bg-emerald-950/95 px-3 py-2 text-sm text-emerald-100 ring-1 ring-emerald-500/50">
            {b}
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-1.5">
      {beats.slice(0, 2).map((b) => (
        <div key={b} className="rounded-xl bg-emerald-950 px-3 py-2 text-sm text-emerald-100 ring-1 ring-emerald-500/50">
          {b}
        </div>
      ))}
    </div>
  );
}

/** The scene step's main button (cast, paddle…). */
export function TapButton({ ref, onClick, disabled, children }: { ref?: Ref<HTMLButtonElement>; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 text-lg font-black text-amber-950 shadow-[0_6px_0_#b45309] outline-none transition active:translate-y-1 active:shadow-[0_2px_0_#b45309] focus-visible:ring-4 focus-visible:ring-white disabled:opacity-70 motion-reduce:transition-none"
    >
      {children}
    </button>
  );
}

/** A warning under the scene (e.g. the cast did not reach the server). */
export function AlertNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex items-center gap-2 rounded-xl bg-amber-950/95 px-3 py-2 text-sm font-semibold text-amber-200 ring-1 ring-amber-500/60">
      <AlertTriangle className="h-4 w-4 shrink-0" /> {children}
    </p>
  );
}

/** Class match: nothing to tap, the next question comes by itself. */
export function WaitNote({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-slate-950/80 px-4 py-4 text-center font-bold text-slate-200 ring-1 ring-white/15">{children}</p>;
}

/** The question step (and the reveal over it). `boxRef` takes the focus on the question. */
export function QuestionStep({ boxRef, banner, beats, netError, onRetry, children }: { boxRef: Ref<HTMLDivElement>; banner?: ReactNode; beats: string[]; netError: string | null; onRetry?: () => void; children: ReactNode }) {
  return (
    <div className="relative z-10 min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-2 sm:px-5">
      <div ref={boxRef} tabIndex={-1} className="mx-auto flex min-h-full max-w-3xl flex-col gap-3 outline-none sm:justify-center sm:py-4">
        {banner}
        {beats.length > 0 && <BeatList beats={beats} />}
        {children}
        {netError && (
          <div role="alert" className="flex items-center justify-between gap-2 rounded-xl bg-amber-950 p-3 text-sm text-amber-200 ring-1 ring-amber-500/60">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" /> {netError}
            </span>
            {onRetry && (
              <button type="button" onClick={onRetry} className="shrink-0 rounded-lg bg-amber-400 px-3 py-1 font-bold text-amber-950">
                Thử lại
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Under the reveal (and any step after it): "Ôn lại sau" (`mark`, on the reveal) and, solo, the
 * button that moves on (`onContinue`). Class match: no button, the step moves on by itself.
 */
export function StepFooter({ mark, ctaRef, onContinue, label }: { mark: { marked: boolean; onToggle: () => void } | null; ctaRef: Ref<HTMLButtonElement>; onContinue: (() => void) | null; label: string }) {
  if (!mark && !onContinue) return null;
  return (
    <div className="relative z-10 flex items-stretch gap-2 px-3 pb-3 sm:mx-auto sm:w-full sm:max-w-xl sm:pb-6">
      {mark && <MarkButton marked={mark.marked} onToggle={mark.onToggle} className={onContinue ? 'w-28 shrink-0 sm:w-40' : 'ml-auto w-36'} />}
      {onContinue && (
        <button
          ref={ctaRef}
          type="button"
          onClick={onContinue}
          className="flex h-14 min-w-0 flex-1 items-center justify-center rounded-2xl bg-sky-400 text-lg font-black text-sky-950 shadow-[0_6px_0_#0369a1] outline-none transition active:translate-y-1 active:shadow-[0_2px_0_#0369a1] focus-visible:ring-4 focus-visible:ring-white motion-reduce:transition-none sm:h-16"
        >
          {label}
        </button>
      )}
    </div>
  );
}

/** The session is over on the server: nothing more can be played. */
export function HaltedAlert({ message }: { message: string }) {
  return (
    <div role="alert" className="absolute inset-x-3 bottom-24 z-20 flex items-center justify-between gap-2 rounded-xl bg-rose-950 p-3 text-sm text-rose-200 ring-1 ring-rose-500/60 sm:mx-auto sm:max-w-xl">
      <span className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" /> {message} Trận này không thể chơi tiếp.
      </span>
      <button type="button" onClick={() => window.location.reload()} className="shrink-0 rounded-lg bg-rose-500 px-3 py-1 font-bold text-white">
        Vào lại
      </button>
    </div>
  );
}
