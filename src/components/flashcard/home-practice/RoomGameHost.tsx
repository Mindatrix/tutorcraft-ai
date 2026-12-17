'use client';

// The game scene of a 1-1 room (S2-D PR 2, behind ROOM_FLAGS.roomGameScene, off by default).
// DuelRoomView keeps the queue, ready, cancel and result screens; only "playing" is this.
// PR 2: Kéo co (TugFight in its class look: no intro, no early win, the rope from a board of two
// "teams" of one). Đua thuyền comes in PR 3. The rules live in room-tug.ts and room-play.ts
// (pure, tested); this file only wires them to timers, the data source and TugFight, and clears
// every timer when it leaves the screen.

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import TugFight from '../../games/tug/TugFight';
import { pickFoeHero, readLastHero, type HeroId } from '../../games/kit/fight/heroes/heroData';
import type { AnswerPayload } from '../../AnswerPanel';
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
} from './room-play';
import {
  answerRoomTug,
  castRoomTug,
  continueRoomTug,
  HIDDEN_TAB_WARNING,
  resultFromRoom,
  resultWaitMs,
  roomTugBoard,
  roomTugGame,
  roomTugProgress,
  roomTugResult,
  startRoomTug,
  tickRoomTug,
  type RoomTugGame,
} from './room-tug';
import type { RoomApiError, RoomResult, RoomState } from './room-types';

export interface RoomGameHostProps {
  /** The room once both are ready (words and seed present). */
  room: RoomState;
  /** The page's data source (read when the scene starts; DuelRoomView keeps it in a ref). */
  dataSource: () => RoomDataSource | null;
  /** The result came back (pending or final): DuelRoomView shows its result screen. */
  onFinished: (result: RoomResult) => void;
  /** The room was cancelled or expired under us. */
  onCancelled: (room: RoomState) => void;
  /** Signed out, practice turned off, the room gone, or the result refused. */
  onError: (error: RoomApiError) => void;
  /** The student chose to leave (TugFight asks first). */
  onLeave: () => void;
}

const PUMP_MS = 250;
/** How long the "don't leave the tab" note stays after coming back. */
const HIDDEN_NOTE_MS = 6000;
const NET_RETRY = 'Mất kết nối, đang thử lại…';

const noSubscribe = () => () => {};

export default function RoomGameHost(props: RoomGameHostProps) {
  const { words, seed } = props.room;
  const game = useMemo(() => (seed ? roomTugGame(words, seed) : null), [words, seed]);
  if (props.room.game !== 'tug_of_war' || !game) {
    return (
      <p role="alert" className="mx-auto max-w-md px-4 py-10 text-center text-sm text-[#515154]">
        Phòng này chưa chơi được bằng cảnh game.
      </p>
    );
  }
  return <TugRoom {...props} game={game} />;
}

function TugRoom({ room, dataSource, game, onFinished, onCancelled, onError, onLeave }: RoomGameHostProps & { game: RoomTugGame }) {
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
  const [muted, setMuted] = useState(false);
  const [music, setMusic] = useState(true);

  const storedHero = useSyncExternalStore(noSubscribe, () => readLastHero(window.localStorage), () => null);
  const heroId: HeroId = storedHero ?? 'kiem-cham';
  const foeId: HeroId = pickFoeHero(heroId, opp.seat);

  // Everything the timers read lives in refs (the timers are set once).
  const playRef = useRef(play);
  const syncRef = useRef(initialProgressSync());
  const offsetRef = useRef(0);
  const finishingRef = useRef(false);
  const handlers = useRef({ onFinished, onCancelled, onError, dataSource });
  useEffect(() => {
    handlers.current = { onFinished, onCancelled, onError, dataSource };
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

    /** The match ended without our result (a 409): read the room and show how. */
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
      if (res.error.code === 'network_error' || res.error.code === 'server_unavailable') setNetError(NET_RETRY);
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

    // The server's clock: measured once on arrival (the room we were given may be seconds old).
    const sentAt = Date.now();
    void ds.getRoom(room.id).then((r) => {
      if (!alive || !r.ok) return;
      offsetRef.current = serverClockOffset(r.data.serverNow, Date.now(), sentAt);
      setOffset(offsetRef.current);
    });

    const pumpTimer = window.setInterval(pump, PUMP_MS);
    // The question's own clock (15 s): one tick a second, once the match has started.
    const tickTimer = window.setInterval(() => {
      if (Date.now() + offsetRef.current < startsAtMs || finishingRef.current) return;
      setPlay((p) => tickRoomTug(game, p));
    }, 1000);

    // Q4: a hidden tab only warns (the 60 s rule stays on the server).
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
  const display = play.feedback?.state ?? play.state;
  const mine = roomTugProgress(game, play);
  const board = roomTugBoard(mine.correct, oppProgress.correct, game.line);
  const oppName = opp.isBot ? '🤖 Bạn Máy' : opp.nickname;

  const subtitles = (
    <div className="space-y-2 text-center text-sm font-semibold">
      <p className="rounded-full bg-slate-950/70 px-3 py-1.5" data-room-names>
        Đội Xanh: {me.nickname} (em) · Đội Đỏ: {oppName}
      </p>
      {!started && <p className="rounded-full bg-slate-950/70 px-3 py-1.5">Trận bắt đầu sau {Math.max(1, Math.ceil(clock.untilStartMs / 1000))} giây…</p>}
      {started && <p className="rounded-full bg-slate-950/70 px-3 py-1.5">Còn {clock.remainingSec} giây · Em {mine.correct} – {oppProgress.correct} {oppName}</p>}
    </div>
  );

  return (
    <>
      {hiddenNote && (
        <p role="alert" className="fixed inset-x-3 top-3 z-[40] mx-auto max-w-md rounded-2xl bg-amber-300 px-4 py-2 text-center text-sm font-semibold text-slate-950 shadow-lg" data-hidden-tab-note>
          {HIDDEN_TAB_WARNING}
        </p>
      )}
      <TugFight
        heroId={heroId}
        foeId={foeId}
        soloLine={game.line}
        state={display}
        before={play.state}
        question={play.question}
        feedback={play.feedback}
        total={game.set.questions.length}
        classMatch
        board={board}
        myTeam="A"
        tapFlow={started}
        casting={false}
        castError={null}
        onCast={() => setPlay((p) => castRoomTug(game, p))}
        onContinue={() => setPlay((p) => continueRoomTug(game, p))}
        timeLeft={display.timeLeft}
        freezeLeft={0}
        questionTime={display.questionTime}
        pending={false}
        blurred={hiddenNote}
        onAnswer={(a: AnswerPayload) => {
          if (typeof a.chosenIdx === 'number') {
            const idx = a.chosenIdx;
            setPlay((p) => answerRoomTug(game, p, idx));
          }
        }}
        onPair={() => {}}
        reviewMarks={[]}
        onToggleReview={() => {}}
        subtitles={subtitles}
        netError={netError}
        halted={halted}
        muted={muted}
        onToggleMute={() => setMuted((m) => !m)}
        music={music}
        onToggleMusic={() => setMusic((m) => !m)}
        onLeave={onLeave}
      />
    </>
  );
}
