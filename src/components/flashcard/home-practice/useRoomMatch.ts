'use client';

// The timers of a 1-1 room's game scene, for every game whose play is room-tug.ts's: Kéo co
// (RoomGameHost) and Đua thuyền (RoomKayakHost), one copy since S2-D PR 4b. The timers themselves
// are runRoomMatch's (room-match-driver.ts, no React, driven by the contract test too); this hook
// only holds what the screen shows and starts/stops them with the scene.

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { RoomDataSource } from './room-data-source';
import { runRoomMatch, type RoomMatchEnv } from './room-match-driver';
import { initialProgressSync, parseRoomTime, queueProgress, roomClock, type RoomClock } from './room-play';
import { roomTugProgress, startRoomTug, type RoomTugGame, type RoomTugPlay } from './room-tug';
import type { RoomApiError, RoomPlayer, RoomResult, RoomState } from './room-types';

export { ROOM_NET_RETRY } from './room-match-driver';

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
    const env: RoomMatchEnv = {
      now: () => Date.now(),
      setTimeout: (fn, ms) => window.setTimeout(fn, ms),
      clearTimeout: (id) => window.clearTimeout(id),
      setInterval: (fn, ms) => window.setInterval(fn, ms),
      clearInterval: (id) => window.clearInterval(id),
      page: document,
    };
    return runRoomMatch(env, {
      ds,
      roomId: room.id,
      game,
      startsAtMs,
      endsAtMs,
      refs: { play: playRef, sync: syncRef, offset: offsetRef, finishing: finishingRef },
      handlers: () => handlers.current,
      show: {
        play: setPlay,
        nowLocal: setNowLocal,
        offset: setOffset,
        oppProgress: setOppProgress,
        netError: setNetError,
        halted: setHalted,
        hiddenNote: setHiddenNote,
      },
    });
  }, [game, room.id, startsAtMs, endsAtMs]);

  const clock = roomClock(room, (nowLocal ?? startsAtMs) + offset);
  const started = nowLocal !== null && clock.phase !== 'countdown';
  return { play, setPlay, me, opp, oppProgress, clock, started, netError, halted, hiddenNote };
}
