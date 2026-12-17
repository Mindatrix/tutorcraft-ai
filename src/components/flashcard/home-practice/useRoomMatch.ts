'use client';

// The timers of a 1-1 room's game scene (S2-D PR 3), for any game whose play is room-tug.ts's
// (Đua thuyền now). The same wiring as Kéo co's RoomGameHost (PR 2), kept as one hook so the next
// game reuses it; Kéo co keeps its own copy until Đạt has tried PR 2 on Preview (then it can move
// here without changing what it does).
//   - the server's clock, measured once on arrival;
//   - the question's 15 s clock, one tick a second once the match has started;
//   - progress by the PR 1 rules (one request at a time, coalesced, "still here" every 1.8 s);
//   - the result once every question is done or the server's time is up (after the 1.2 s rule);
//   - a 409 reads the room and shows how it ended; a hidden tab only warns (Q4);
//   - every timer is cleared when the scene leaves.

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { RoomDataSource } from './room-data-source';
import {
  heartbeatProgress,
  initialProgressSync,
  nextProgressStep,
  onProgressResponse,
  parseRoomTime,
  queueProgress,
  roomClock,
  serverClockOffset,
  shouldSubmitResult,
  startProgressSend,
  stopProgressForResult,
  type RoomClock,
} from './room-play';
import { HIDDEN_TAB_WARNING, resultFromRoom, resultWaitMs, roomTugProgress, roomTugResult, startRoomTug, tickRoomTug, type RoomTugGame, type RoomTugPlay } from './room-tug';
import type { RoomApiError, RoomPlayer, RoomResult, RoomState } from './room-types';

const PUMP_MS = 250;
/** How long the "don't leave the tab" note stays after coming back. */
const HIDDEN_NOTE_MS = 6000;
export const ROOM_NET_RETRY = 'Mất kết nối, đang thử lại…';

export interface RoomMatchHandlers {
  dataSource: () => RoomDataSource | null;
  onFinished: (result: RoomResult) => void;
  onCancelled: (room: RoomState) => void;
  onError: (error: RoomApiError) => void;
}

export interface RoomMatch {
  play: RoomTugPlay;
  setPlay: Dispatch<SetStateAction<RoomTugPlay>>;
  me: RoomPlayer;
  opp: RoomPlayer;
  oppProgress: { answered: number; correct: number };
  clock: RoomClock;
  /** The match has started by the server's clock (the next question may come). */
  started: boolean;
  netError: string | null;
  halted: string | null;
  hiddenNote: boolean;
}

export function useRoomMatch(room: RoomState, game: RoomTugGame, h: RoomMatchHandlers): RoomMatch {
  const startsAtMs = parseRoomTime(room.startsAt) ?? 0;
  const endsAtMs = parseRoomTime(room.endsAt) ?? startsAtMs;
  const me = room.players.find((p) => p.isMe) ?? room.players[0];
  const opp = room.players.find((p) => p !== me) ?? room.players[1];

  const [play, setPlay] = useState(() => startRoomTug(game));
  const [nowLocal, setNowLocal] = useState<number | null>(null);
  const [oppProgress, setOppProgress] = useState({ answered: opp.answered, correct: opp.correct });
  const [netError, setNetError] = useState<string | null>(null);
  const [halted, setHalted] = useState<string | null>(null);
  const [hiddenNote, setHiddenNote] = useState(false);
  const [offset, setOffset] = useState(0);

  // Everything the timers read lives in refs (the timers are set once).
  const playRef = useRef(play);
  const syncRef = useRef(initialProgressSync());
  const offsetRef = useRef(0);
  const finishingRef = useRef(false);
  const handlers = useRef(h);
  useEffect(() => {
    handlers.current = h;
  });
  useEffect(() => {
    playRef.current = play;
    syncRef.current = queueProgress(syncRef.current, roomTugProgress(game, play));
  }, [play, game]);

  useEffect(() => {
    const ds = handlers.current.dataSource();
    if (!ds) return;
    let alive = true;
    const timers = new Set<number>();
    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        if (alive) fn();
      }, ms);
      timers.add(id);
    };
    const wrongIds = () => roomTugResult(game, playRef.current).wrongWordIds;

    const roomOver = async () => {
      finishingRef.current = true;
      const r = await ds.getRoom(room.id);
      if (!alive) return;
      if (!r.ok) return handlers.current.onError(r.error);
      if (r.data.status === 'cancelled' || r.data.status === 'expired') return handlers.current.onCancelled(r.data);
      handlers.current.onFinished(resultFromRoom(r.data, wrongIds()));
    };

    const submit = (why: 'all-answered' | 'time-up') => {
      finishingRef.current = true;
      syncRef.current = stopProgressForResult(syncRef.current);
      setHalted(why === 'time-up' ? 'Hết giờ! Đang nộp kết quả…' : 'Em đã xong! Đang nộp kết quả…');
      const payload = roomTugResult(game, playRef.current);
      later(async () => {
        const res = await ds.sendResult(room.id, payload);
        if (!alive) return;
        if (res.ok) return handlers.current.onFinished(res.data);
        if (res.error.code === 'wrong-status') return void roomOver();
        handlers.current.onError(res.error);
      }, resultWaitMs(startsAtMs, payload.total, Date.now() + offsetRef.current));
    };

    const sendProgress = async (progress: { answered: number; correct: number }) => {
      const res = await ds.sendProgress(room.id, progress);
      if (!alive) return;
      const out = onProgressResponse(syncRef.current, res.ok ? { ok: true } : { ok: false, error: res.error }, Date.now());
      syncRef.current = out.state;
      if (res.ok) {
        setOppProgress({ answered: res.data.opponent.answered, correct: res.data.opponent.correct });
        setNetError(null);
        return;
      }
      if (res.error.code === 'network_error' || res.error.code === 'server_unavailable') setNetError(ROOM_NET_RETRY);
      if (out.action === 'refresh-room' && !finishingRef.current) void roomOver();
      // 400 three times in a row: the match goes on without live progress; the result still goes.
      if (out.action === 'show-error' && out.state.stopped === 'no-access') handlers.current.onError(res.error);
    };

    const pump = () => {
      const local = Date.now();
      setNowLocal(local);
      if (finishingRef.current) return;
      const p = playRef.current;
      const why = shouldSubmitResult({
        answered: p.done ? game.set.questions.length : 0,
        questionCount: game.set.questions.length,
        serverNowMs: local + offsetRef.current,
        endsAtMs,
      });
      if (why) return submit(why);
      syncRef.current = heartbeatProgress(syncRef.current, local);
      const step = nextProgressStep(syncRef.current, local, { startsAtMs, endsAtMs, offsetMs: offsetRef.current });
      if (step.kind !== 'send') return;
      syncRef.current = startProgressSend(syncRef.current, local);
      void sendProgress(step.progress);
    };

    const sentAt = Date.now();
    void ds.getRoom(room.id).then((r) => {
      if (!alive || !r.ok) return;
      offsetRef.current = serverClockOffset(r.data.serverNow, Date.now(), sentAt);
      setOffset(offsetRef.current);
    });

    const pumpTimer = window.setInterval(pump, PUMP_MS);
    const tickTimer = window.setInterval(() => {
      if (Date.now() + offsetRef.current < startsAtMs || finishingRef.current) return;
      setPlay((p) => tickRoomTug(game, p));
    }, 1000);

    let noteTimer: number | null = null;
    const savedTitle = document.title;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        document.title = HIDDEN_TAB_WARNING;
        setHiddenNote(true);
        if (noteTimer !== null) window.clearTimeout(noteTimer);
        return;
      }
      document.title = savedTitle;
      noteTimer = window.setTimeout(() => setHiddenNote(false), HIDDEN_NOTE_MS);
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      alive = false;
      window.clearInterval(pumpTimer);
      window.clearInterval(tickTimer);
      if (noteTimer !== null) window.clearTimeout(noteTimer);
      timers.forEach((id) => window.clearTimeout(id));
      document.removeEventListener('visibilitychange', onVisibility);
      document.title = savedTitle;
    };
  }, [game, room.id, startsAtMs, endsAtMs]);

  const clock = roomClock(room, (nowLocal ?? startsAtMs) + offset);
  const started = nowLocal !== null && clock.phase !== 'countdown';
  return { play, setPlay, me, opp, oppProgress, clock, started, netError, halted, hiddenNote };
}
