// The timers of a 1-1 room's game scene (S2-D PR 4b), as one function with no React in it, so the
// hook (useRoomMatch) and the contract test drive the very same code:
//   - the server's clock, measured once on arrival;
//   - the question's 15 s clock, one tick a second once the match has started;
//   - progress by the PR 1 rules (one request at a time, coalesced, "still here" every 1.8 s);
//   - the result once every question is done or the server's time is up (after the 1.2 s rule);
//   - a 409 reads the room and shows how it ended; a hidden tab only warns (Q4);
//   - stop() clears every timer.
// The clock, the timers and the page are passed in (the browser's in the hook, fakes in tests).

import type { RoomDataSource } from './room-data-source';
import {
  heartbeatProgress,
  nextProgressStep,
  onProgressResponse,
  serverClockOffset,
  shouldSubmitResult,
  startProgressSend,
  stopProgressForResult,
  type ProgressSync,
} from './room-play';
import { HIDDEN_TAB_WARNING, resultFromRoom, resultWaitMs, roomTugResult, tickRoomTug, type RoomTugGame, type RoomTugPlay } from './room-tug';
import type { RoomApiError, RoomResult, RoomState } from './room-types';

export const ROOM_PUMP_MS = 250;
/** How long the "don't leave the tab" note stays after coming back. */
export const HIDDEN_NOTE_MS = 6000;
export const ROOM_NET_RETRY = 'Mất kết nối, đang thử lại…';

export interface Box<T> {
  current: T;
}

/** The browser's clock, timers and page (window and document in the hook). */
export interface RoomMatchEnv {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => number;
  clearTimeout: (id: number) => void;
  setInterval: (fn: () => void, ms: number) => number;
  clearInterval: (id: number) => void;
  /** The page, for the hidden-tab warning; null where there is none (tests). */
  page: {
    visibilityState: string;
    title: string;
    addEventListener: (type: 'visibilitychange', fn: () => void) => void;
    removeEventListener: (type: 'visibilitychange', fn: () => void) => void;
  } | null;
}

export interface RoomMatchRun {
  ds: RoomDataSource;
  roomId: string;
  game: RoomTugGame;
  startsAtMs: number;
  endsAtMs: number;
  /** Shared with the caller: the play the timers read, the progress state, the clock offset, "finishing". */
  refs: { play: Box<RoomTugPlay>; sync: Box<ProgressSync>; offset: Box<number>; finishing: Box<boolean> };
  /** Read each time (the latest handlers). */
  handlers: () => {
    onFinished: (result: RoomResult) => void;
    onCancelled: (room: RoomState) => void;
    onError: (error: RoomApiError) => void;
  };
  /** What the screen shows. */
  show: {
    play: (update: (p: RoomTugPlay) => RoomTugPlay) => void;
    nowLocal: (ms: number) => void;
    offset: (ms: number) => void;
    oppProgress: (p: { answered: number; correct: number }) => void;
    netError: (msg: string | null) => void;
    halted: (msg: string) => void;
    hiddenNote: (on: boolean) => void;
  };
}

/** Starts the match's timers; returns stop(). */
export function runRoomMatch(env: RoomMatchEnv, run: RoomMatchRun): () => void {
  const { ds, roomId, game, startsAtMs, endsAtMs, refs, show } = run;
  let alive = true;
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number) => {
    const id = env.setTimeout(() => {
      timers.delete(id);
      if (alive) fn();
    }, ms);
    timers.add(id);
  };
  const wrongIds = () => roomTugResult(game, refs.play.current).wrongWordIds;

  /** The match ended without our result (a 409): read the room and show how. */
  const roomOver = async () => {
    refs.finishing.current = true;
    const r = await ds.getRoom(roomId);
    if (!alive) return;
    if (!r.ok) return run.handlers().onError(r.error);
    if (r.data.status === 'cancelled' || r.data.status === 'expired') return run.handlers().onCancelled(r.data);
    run.handlers().onFinished(resultFromRoom(r.data, wrongIds()));
  };

  const submit = (why: 'all-answered' | 'time-up') => {
    refs.finishing.current = true;
    refs.sync.current = stopProgressForResult(refs.sync.current);
    show.halted(why === 'time-up' ? 'Hết giờ! Đang nộp kết quả…' : 'Em đã xong! Đang nộp kết quả…');
    const payload = roomTugResult(game, refs.play.current);
    later(async () => {
      const res = await ds.sendResult(roomId, payload);
      if (!alive) return;
      if (res.ok) return run.handlers().onFinished(res.data);
      if (res.error.code === 'wrong-status') return void roomOver();
      run.handlers().onError(res.error);
    }, resultWaitMs(startsAtMs, payload.total, env.now() + refs.offset.current));
  };

  const sendProgress = async (progress: { answered: number; correct: number }) => {
    const res = await ds.sendProgress(roomId, progress);
    if (!alive) return;
    const out = onProgressResponse(refs.sync.current, res.ok ? { ok: true } : { ok: false, error: res.error }, env.now());
    refs.sync.current = out.state;
    if (res.ok) {
      show.oppProgress({ answered: res.data.opponent.answered, correct: res.data.opponent.correct });
      show.netError(null);
      return;
    }
    if (res.error.code === 'network_error' || res.error.code === 'server_unavailable') show.netError(ROOM_NET_RETRY);
    if (out.action === 'refresh-room' && !refs.finishing.current) void roomOver();
    // 400 three times in a row: the match goes on without live progress; the result still goes.
    if (out.action === 'show-error' && out.state.stopped === 'no-access') run.handlers().onError(res.error);
  };

  const pump = () => {
    const local = env.now();
    show.nowLocal(local);
    if (refs.finishing.current) return;
    const p = refs.play.current;
    const why = shouldSubmitResult({
      answered: p.done ? game.set.questions.length : 0,
      questionCount: game.set.questions.length,
      serverNowMs: local + refs.offset.current,
      endsAtMs,
    });
    if (why) return submit(why);
    refs.sync.current = heartbeatProgress(refs.sync.current, local);
    const step = nextProgressStep(refs.sync.current, local, { startsAtMs, endsAtMs, offsetMs: refs.offset.current });
    if (step.kind !== 'send') return;
    refs.sync.current = startProgressSend(refs.sync.current, local);
    void sendProgress(step.progress);
  };

  // The server's clock: measured once on arrival (the room we were given may be seconds old).
  const sentAt = env.now();
  void ds.getRoom(roomId).then((r) => {
    if (!alive || !r.ok) return;
    refs.offset.current = serverClockOffset(r.data.serverNow, env.now(), sentAt);
    show.offset(refs.offset.current);
  });

  const pumpTimer = env.setInterval(pump, ROOM_PUMP_MS);
  // The question's own clock (15 s): one tick a second, once the match has started.
  const tickTimer = env.setInterval(() => {
    if (env.now() + refs.offset.current < startsAtMs || refs.finishing.current) return;
    show.play((p) => tickRoomTug(game, p));
  }, 1000);

  // Q4: a hidden tab only warns (the 60 s rule stays on the server).
  const page = env.page;
  let noteTimer: number | null = null;
  const savedTitle = page?.title ?? '';
  const onVisibility = () => {
    if (!page) return;
    if (page.visibilityState === 'hidden') {
      page.title = HIDDEN_TAB_WARNING;
      show.hiddenNote(true);
      if (noteTimer !== null) env.clearTimeout(noteTimer);
      return;
    }
    page.title = savedTitle;
    noteTimer = env.setTimeout(() => show.hiddenNote(false), HIDDEN_NOTE_MS);
  };
  page?.addEventListener('visibilitychange', onVisibility);

  return () => {
    alive = false;
    env.clearInterval(pumpTimer);
    env.clearInterval(tickTimer);
    if (noteTimer !== null) env.clearTimeout(noteTimer);
    timers.forEach((id) => env.clearTimeout(id));
    if (page) {
      page.removeEventListener('visibilitychange', onVisibility);
      page.title = savedTitle;
    }
  };
}
