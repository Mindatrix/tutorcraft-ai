'use client';

// Võ Đài Từ Vựng in a 1-1 room (PR 4; only while config/arenaRoom.ts is on, off by default).
// DuelRoomView keeps the queue, ready, cancel and result screens; only "playing" is this.
// The play and the timers are Kéo co's (room-tug.ts through room-arena.ts, useRoomMatch and
// runRoomMatch, unchanged); the scene is Võ Đài's own (ArenaBattle in its room mode). The fight
// is drawn from the two progress counts (Q9, flat 12), Bạn Máy's as a person's (its progress is the
// server's plan), so the bars match the server's result. Nothing is kept outside this component.

import { useMemo, useState, useSyncExternalStore } from 'react';
import ArenaBattle from '../../games/arena/ArenaBattle';
import { roomArenaGame, withRoomArena, type RoomArenaGame } from '../../games/arena/room-arena';
import { readLastHero, type HeroId } from '../../games/kit/fight/heroes/heroData';
import type { AnswerPayload } from '../../AnswerPanel';
import { answerRoomTug, castRoomTug, continueRoomTug, roomTugProgress, HIDDEN_TAB_WARNING } from './room-tug';
import type { RoomGameHostProps } from './RoomGameHost';
import { useRoomMatch } from './useRoomMatch';
import { BOT_NICKNAME } from './room-types';

const noSubscribe = () => () => {};

export default function RoomArenaHost(props: RoomGameHostProps) {
  const { words, seed } = props.room;
  const game = useMemo(() => (seed ? roomArenaGame(words, seed) : null), [words, seed]);
  if (props.room.game !== 'word_arena' || !game) {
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
  return <ArenaRoom {...props} game={game} />;
}

/** The opponent's name in the fight: Bạn Máy is always shown as the computer. */
export function arenaRoomFoeName(opp: { nickname: string; isBot: boolean }): string {
  return opp.isBot ? `🤖 ${BOT_NICKNAME} (máy)` : opp.nickname;
}

function ArenaRoom({ room, dataSource, game, onFinished, onCancelled, onError, onLeave }: RoomGameHostProps & { game: RoomArenaGame }) {
  const m = useRoomMatch(room, game, { dataSource, onFinished, onCancelled, onError });
  const { play, setPlay, me, opp, oppProgress, clock, started } = m;
  const [muted, setMuted] = useState(false);
  const [music, setMusic] = useState(true);
  const storedHero = useSyncExternalStore(noSubscribe, () => readLastHero(window.localStorage), () => null);
  const heroId: HeroId = storedHero ?? 'kiem-cham';

  const total = game.set.questions.length;
  const oppName = arenaRoomFoeName(opp);
  // The opponent's right answers hit the student, Bạn Máy's as a person's (flat 12 each).
  const oppHits = oppProgress.correct;
  const state = withRoomArena(game, play.state, oppHits, opp.isBot);
  const feedback = play.feedback ? { ...play.feedback, state: withRoomArena(game, play.feedback.state, oppHits, opp.isBot) } : null;
  const display = feedback?.state ?? state;
  const mine = roomTugProgress(game, play);

  const subtitles = (
    <div className="space-y-2 text-center text-sm font-semibold">
      <p className="rounded-full bg-slate-950/75 px-3 py-1.5 text-white" data-room-names>
        {me.nickname} (em) đấu với {oppName}
      </p>
      {!started && <p className="rounded-full bg-slate-950/75 px-3 py-1.5 text-white">Trận bắt đầu sau {Math.max(1, Math.ceil(clock.untilStartMs / 1000))} giây…</p>}
      {started && (
        <p className="rounded-full bg-slate-950/75 px-3 py-1.5 text-white">
          Còn {clock.remainingSec} giây · Em đúng {mine.correct}/{total}
          {` · ${oppName} đúng ${oppProgress.correct}`}
        </p>
      )}
    </div>
  );

  return (
    <div data-game-scene>
      {m.hiddenNote && (
        <p role="alert" className="fixed inset-x-3 top-3 z-[40] mx-auto max-w-md rounded-2xl bg-amber-300 px-4 py-2 text-center text-sm font-semibold text-slate-950 shadow-lg" data-hidden-tab-note>
          {HIDDEN_TAB_WARNING}
        </p>
      )}
      <ArenaBattle
        heroId={heroId}
        state={display}
        before={state}
        question={play.question}
        feedback={feedback}
        total={total}
        tapFlow={started}
        casting={false}
        castError={null}
        onCast={() => setPlay((p) => castRoomTug(game, p))}
        onContinue={() => setPlay((p) => continueRoomTug(game, p))}
        timeLeft={display.timeLeft}
        freezeLeft={0}
        questionTime={display.questionTime}
        pending={false}
        blurred={m.hiddenNote}
        onAnswer={(a: AnswerPayload) => {
          if (typeof a.chosenIdx === 'number') {
            const idx = a.chosenIdx;
            setPlay((p) => answerRoomTug(game, p, idx));
          }
        }}
        onPair={() => {}}
        reviewMarks={[]}
        onToggleReview={() => {}}
        netError={m.netError}
        halted={m.halted}
        muted={muted}
        onToggleMute={() => setMuted((x) => !x)}
        music={music}
        onToggleMusic={() => setMusic((x) => !x)}
        onLeave={onLeave}
        room={{ foeName: oppName, foeIsBot: opp.isBot }}
        subtitles={subtitles}
      />
    </div>
  );
}
