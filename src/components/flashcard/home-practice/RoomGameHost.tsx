'use client';

// The game scene of a 1-1 room (S2-D PR 2; on by default since PR 4b, ROOM_FLAGS.roomGameScene).
// DuelRoomView keeps the queue, ready, cancel and result screens; only "playing" is this.
// Kéo co: TugFight in its class look (no intro, no early win, the rope from a board of two
// "teams" of one). The rules live in room-tug.ts and room-play.ts (pure, tested); the timers are
// useRoomMatch's (one copy with Đua thuyền since PR 4b); this file only wires them to TugFight.

import { useMemo, useState, useSyncExternalStore } from 'react';
import RoomArenaHost from './RoomArenaHost';
import TugFight from '../../games/tug/TugFight';
import { pickFoeHero, readLastHero, type HeroId } from '../../games/kit/fight/heroes/heroData';
import type { AnswerPayload } from '../../AnswerPanel';
import type { RoomDataSource } from './room-data-source';
import {
  answerRoomTug,
  castRoomTug,
  continueRoomTug,
  HIDDEN_TAB_WARNING,
  roomTugBoard,
  roomTugGame,
  roomTugProgress,
  type RoomTugGame,
} from './room-tug';
import type { RoomApiError, RoomResult, RoomState } from './room-types';
import { useRoomMatch } from './useRoomMatch';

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

const noSubscribe = () => () => {};

export default function RoomGameHost(props: RoomGameHostProps) {
  const { words, seed } = props.room;
  const game = useMemo(() => (seed ? roomTugGame(words, seed) : null), [words, seed]);
  // Võ Đài Từ Vựng (PR 4): its own scene (shown only while its room switch is on, roomGameSceneOn).
  if (props.room.game === 'word_arena') return <RoomArenaHost {...props} />;
  if (props.room.game !== 'tug_of_war' || !game) {
    return (
      <div role="alert" className="mx-auto max-w-md space-y-3 px-4 py-10 text-center">
        <p className="text-base font-semibold text-tc-ash">
          Phòng này chưa chơi được bằng cảnh game.
        </p>
        <button
          type="button"
          onClick={props.onLeave}
          className="inline-flex min-h-12 items-center justify-center rounded-tc-button border border-tc-line-strong bg-tc-card px-5 text-base font-bold text-tc-ink hover:bg-tc-paper"
        >
          Quay lại
        </button>
      </div>
    );
  }
  return <TugRoom {...props} game={game} />;
}

function TugRoom({ room, dataSource, game, onFinished, onCancelled, onError, onLeave }: RoomGameHostProps & { game: RoomTugGame }) {
  const m = useRoomMatch(room, game, { dataSource, onFinished, onCancelled, onError });
  const { play, setPlay, me, opp, oppProgress, clock, started, netError, halted, hiddenNote } = m;
  const [muted, setMuted] = useState(false);
  const [music, setMusic] = useState(true);

  const storedHero = useSyncExternalStore(noSubscribe, () => readLastHero(window.localStorage), () => null);
  const heroId: HeroId = storedHero ?? 'kiem-cham';
  const foeId: HeroId = pickFoeHero(heroId, opp.seat);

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
    <div data-game-scene>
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
    </div>
  );
}
