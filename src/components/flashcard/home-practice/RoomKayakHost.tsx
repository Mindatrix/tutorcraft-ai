'use client';

// Đua thuyền in a 1-1 room (S2-D PR 3; on by default since PR 4b, ROOM_FLAGS.roomGameScene).
// DuelRoomView keeps the queue, ready, cancel and result screens; only "playing" is this.
// KayakRace in its class look (bot: null): no intro, no end word on the device; Đội Xanh's boat is
// mine, Đội Đỏ's the opponent's (room-kayak.ts). The timers are useRoomMatch's.

import { useMemo, useState, useSyncExternalStore } from 'react';
import KayakRace from '../../games/kayak/KayakRace';
import { readLastHero, type HeroId } from '../../games/kit/fight/heroes/heroData';
import type { AnswerPayload } from '../../AnswerPanel';
import {
  answerRoomKayak,
  castRoomKayak,
  continueRoomKayak,
  roomKayakGame,
  roomKayakProgress,
  roomKayakTeams,
  type RoomKayakGame,
} from './room-kayak';
import { HIDDEN_TAB_WARNING } from './room-tug';
import type { RoomGameHostProps } from './RoomGameHost';
import { useRoomMatch } from './useRoomMatch';

const noSubscribe = () => () => {};

export default function RoomKayakHost(props: RoomGameHostProps) {
  const { words, seed } = props.room;
  const game = useMemo(() => (seed ? roomKayakGame(words, seed) : null), [words, seed]);
  if (props.room.game !== 'kayak_rush' || !game) {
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
  return <KayakRoom {...props} game={game} />;
}

function KayakRoom({ room, dataSource, game, onFinished, onCancelled, onError, onLeave }: RoomGameHostProps & { game: RoomKayakGame }) {
  const m = useRoomMatch(room, game, { dataSource, onFinished, onCancelled, onError });
  const { play, setPlay, me, opp, oppProgress, clock, started } = m;
  const [muted, setMuted] = useState(false);
  const [music, setMusic] = useState(true);
  const storedHero = useSyncExternalStore(noSubscribe, () => readLastHero(window.localStorage), () => null);
  const heroId: HeroId = storedHero ?? 'kiem-cham';

  const display = play.feedback?.state ?? play.state;
  const mine = roomKayakProgress(game, play);
  const total = game.set.questions.length;
  const oppName = opp.isBot ? '🤖 Bạn Máy' : opp.nickname;

  const subtitles = (
    <div className="space-y-2 text-center text-sm font-semibold">
      <p className="rounded-full bg-slate-950/70 px-3 py-1.5" data-room-names>
        Đội Xanh: {me.nickname} (em) · Đội Đỏ: {oppName}
      </p>
      {!started && <p className="rounded-full bg-slate-950/70 px-3 py-1.5">Cuộc đua bắt đầu sau {Math.max(1, Math.ceil(clock.untilStartMs / 1000))} giây…</p>}
      {started && (
        <p className="rounded-full bg-slate-950/70 px-3 py-1.5">
          Còn {clock.remainingSec} giây · Em chặng {mine.correct} – {oppName} chặng {oppProgress.correct}/{total}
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
      <KayakRace
        heroId={heroId}
        foeId={heroId}
        state={display}
        before={play.state}
        question={play.question}
        feedback={play.feedback}
        total={total}
        bot={null}
        teams={roomKayakTeams(mine.correct, oppProgress.correct)}
        myTeam="A"
        tapFlow={started}
        casting={false}
        castError={null}
        onCast={() => setPlay((p) => castRoomKayak(game, p))}
        onContinue={() => setPlay((p) => continueRoomKayak(game, p))}
        timeLeft={display.timeLeft}
        freezeLeft={0}
        questionTime={display.questionTime}
        pending={false}
        blurred={m.hiddenNote}
        onAnswer={(a: AnswerPayload) => {
          if (typeof a.chosenIdx === 'number') {
            const idx = a.chosenIdx;
            setPlay((p) => answerRoomKayak(game, p, idx));
          }
        }}
        onPair={() => {}}
        reviewMarks={[]}
        onToggleReview={() => {}}
        subtitles={subtitles}
        netError={m.netError}
        halted={m.halted}
        muted={muted}
        onToggleMute={() => setMuted((x) => !x)}
        music={music}
        onToggleMusic={() => setMusic((x) => !x)}
        onLeave={onLeave}
      />
    </div>
  );
}
