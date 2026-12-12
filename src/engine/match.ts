// Class match (plan phase B): one shared match for a whole class (up to 50 students).
// Pure logic shared by the server (which decides) and the browser (which only displays):
//  - the match clock: 6 stages × 5 minutes, +2 optional stages when the tutor presses "Kéo dài",
//    paused time does not count; every device computes the same stage from the server's numbers;
//  - the tutor's state machine: lobby → running ⇄ paused → ended;
//  - stars per answer, and which play mode a class size gets (solo / class / teams).

import { GameMode } from './types';
import { CLIMB_GROUP_SIZE, type ClimbBoard, type ClimbClassResult } from './classClimb';
import type { TugBoard, TugClassResult } from './tug';
import type { RaidBoard, RaidClassResult } from './raid';
import type { RunPlan } from './runEvents';

export type MatchStatus = 'lobby' | 'running' | 'paused' | 'ended';

export const STAGE_MS = 5 * 60_000;
export const CORE_STAGES = 6;
export const EXTRA_STAGES = 2;
export const MAX_MATCH_PLAYERS = 60;

/**
 * Match lengths the tutor may pick (owner, 04/12/2026), default 10 minutes. Every stage keeps the
 * same inside (20 s intro, points of 25 s + feedback, a chốt of 3 questions, 25 s outro): a stage
 * needs at least ~125 s, so 10 minutes is 3 stages of 200 s, not 6 of 100 s.
 *   10 min = 3 × 200 s (15 questions) · 20 min = 6 × 200 s (30) · 30 min = 6 × 300 s (42).
 * "Kéo dài" still adds 2 stages of the same length.
 */
export const MATCH_MINUTES = [10, 20, 30] as const;
export type MatchMinutes = (typeof MATCH_MINUTES)[number];
export const DEFAULT_MATCH_MINUTES: MatchMinutes = 10;
export const MATCH_LENGTHS: Record<MatchMinutes, { coreStages: number; stageMs: number }> = {
  10: { coreStages: 3, stageMs: 200_000 },
  20: { coreStages: 6, stageMs: 200_000 },
  30: { coreStages: 6, stageMs: 300_000 },
};

/** The length for a tutor's pick; anything but 10, 20 or 30 (minutes, number) is null. */
export function matchLength(minutes: unknown): { minutes: MatchMinutes; coreStages: number; stageMs: number } | null {
  const m = MATCH_MINUTES.find((x) => x === minutes);
  return m ? { minutes: m, ...MATCH_LENGTHS[m] } : null;
}

/** Minutes of the core stages of a stored match (10, 20, 30; other values for older matches). */
export function matchMinutesOf(t: Pick<MatchTime, 'coreStages' | 'stageMs'>): number {
  return Math.round((t.coreStages * t.stageMs) / 60_000);
}

/** What the server stores about time. All times are server epoch milliseconds. */
export interface MatchTime {
  status: MatchStatus;
  startedAt: number | null;
  /** Set while paused. */
  pausedAt: number | null;
  /** Total paused time before the current pause. */
  pausedMs: number;
  endedAt: number | null;
  stageMs: number;
  coreStages: number;
  extraStages: number;
  /** Tutor pressed "Kéo dài": the 2 optional stages are played. */
  extended: boolean;
}

export interface MatchClock {
  status: MatchStatus;
  /** Playing time so far (pauses excluded), capped at the match length. */
  elapsedMs: number;
  /** 0 in the lobby, then 1..stageCount. */
  stage: number;
  stageCount: number;
  stageElapsedMs: number;
  stageRemainingMs: number;
  totalMs: number;
  totalRemainingMs: number;
  /** Stage 7 or 8 (only after "Kéo dài"). */
  optional: boolean;
  /** Time is up: the server ends the match at the next request. */
  over: boolean;
}

export function newMatchTime(opts: Partial<Pick<MatchTime, 'stageMs' | 'coreStages' | 'extraStages'>> = {}): MatchTime {
  return {
    status: 'lobby',
    startedAt: null,
    pausedAt: null,
    pausedMs: 0,
    endedAt: null,
    stageMs: opts.stageMs ?? STAGE_MS,
    coreStages: opts.coreStages ?? CORE_STAGES,
    extraStages: opts.extraStages ?? EXTRA_STAGES,
    extended: false,
  };
}

export function matchClockAt(t: MatchTime, now: number): MatchClock {
  const stageCount = t.coreStages + (t.extended ? t.extraStages : 0);
  const totalMs = stageCount * t.stageMs;
  let elapsed = 0;
  if (t.startedAt != null) {
    const until = t.status === 'ended' ? t.endedAt ?? now : t.status === 'paused' ? t.pausedAt ?? now : now;
    elapsed = Math.max(0, until - t.startedAt - t.pausedMs);
  }
  const over = t.status !== 'lobby' && elapsed >= totalMs;
  elapsed = Math.min(elapsed, totalMs);
  const stage = t.status === 'lobby' ? 0 : Math.min(stageCount, Math.floor(elapsed / t.stageMs) + 1);
  const stageStart = Math.max(0, stage - 1) * t.stageMs;
  const stageElapsedMs = t.status === 'lobby' ? 0 : elapsed - stageStart;
  return {
    status: t.status,
    elapsedMs: elapsed,
    stage,
    stageCount,
    stageElapsedMs,
    stageRemainingMs: t.status === 'lobby' ? t.stageMs : Math.max(0, t.stageMs - stageElapsedMs),
    totalMs,
    totalRemainingMs: totalMs - elapsed,
    optional: stage > t.coreStages,
    over,
  };
}

export type MatchControl = 'start' | 'pause' | 'resume' | 'extend' | 'end';
export const MATCH_CONTROLS: MatchControl[] = ['start', 'pause', 'resume', 'extend', 'end'];
/** Tutor's sound switch for the whole class (C3.2), outside the clock's state machine. */
export type MatchAudioControl = 'mute' | 'unmute';
export const MATCH_AUDIO_CONTROLS: MatchAudioControl[] = ['mute', 'unmute'];

export type ControlResult = { ok: true; time: MatchTime } | { ok: false; status: number; reason: string };

const deny = (reason: string): ControlResult => ({ ok: false, status: 409, reason });

/** The tutor's buttons, in the only order they make sense. Anything else is refused. */
export function applyControl(t: MatchTime, action: MatchControl, now: number): ControlResult {
  switch (action) {
    case 'start':
      if (t.status !== 'lobby') return deny('Trận đã bắt đầu rồi.');
      return { ok: true, time: { ...t, status: 'running', startedAt: now } };
    case 'pause':
      if (t.status !== 'running') return deny('Chỉ tạm dừng được trận đang chạy.');
      return { ok: true, time: { ...t, status: 'paused', pausedAt: now } };
    case 'resume':
      if (t.status !== 'paused' || t.pausedAt == null) return deny('Trận không ở trạng thái tạm dừng.');
      return { ok: true, time: { ...t, status: 'running', pausedMs: t.pausedMs + Math.max(0, now - t.pausedAt), pausedAt: null } };
    case 'extend':
      if (t.status !== 'running' && t.status !== 'paused') return deny('Chỉ kéo dài được trận đang chơi.');
      if (t.extended) return deny('Trận đã được kéo dài.');
      return { ok: true, time: { ...t, extended: true } };
    case 'end': {
      if (t.status === 'ended') return deny('Trận đã kết thúc.');
      // A paused match ends where it was paused; a time-up match ends exactly at the limit.
      let endedAt = now;
      if (t.status === 'paused' && t.pausedAt != null) endedAt = t.pausedAt;
      else if (t.status === 'running' && t.startedAt != null) endedAt = Math.min(now, t.startedAt + t.pausedMs + matchClockAt(t, now).totalMs);
      return { ok: true, time: { ...t, status: 'ended', endedAt } };
    }
  }
}

/**
 * Server clock offset from one round trip with a single server stamp: add it to Date.now() to get
 * server time. Its error includes half the server's processing time (see clockOffsetNtp).
 */
export function clockOffset(sentAt: number, serverNow: number, receivedAt: number): number {
  return serverNow - (sentAt + receivedAt) / 2;
}

/**
 * NTP with four stamps: t0 local send, t1 server receive, t2 server send, t3 local receive. The
 * server's processing time (t2 - t1) cancels out, so a slow request (a join under load took
 * seconds, 27/10 load test) no longer skews a device's clock; only network asymmetry remains.
 */
export function clockOffsetNtp(t0: number, t1: number, t2: number, t3: number): { offset: number; delay: number } {
  return { offset: (t1 - t0 + (t2 - t3)) / 2, delay: Math.max(0, t3 - t0 - Math.max(0, t2 - t1)) };
}

/**
 * Stars for one answer (1–3 when correct, 0 when wrong), by accuracy and speed:
 * fast (≤ 40% of the time limit) = 3, normal (≤ 75%) = 2, slow = 1. Graded answers (essays,
 * rewrites…) count as correct from 0.5 and lose a star below 0.85.
 */
export function answerStars(a: { correct: boolean; score?: number | null; timeMs: number; limitMs: number }): number {
  if (!a.correct) return 0;
  const limit = Math.max(1, a.limitMs);
  let stars = a.timeMs <= limit * 0.4 ? 3 : a.timeMs <= limit * 0.75 ? 2 : 1;
  if (typeof a.score === 'number' && a.score < 0.85) stars = Math.max(1, stars - 1);
  return stars;
}

/** How a class plays together. */
export type PlayMode =
  /** One student: plays the hero; the herd / the other team are computer-controlled. */
  | 'solo'
  /** Everyone in one shared world, scored as one class (in groups when large). */
  | 'class'
  /** Two teams against each other. */
  | 'teams';

export interface PlayPlan {
  mode: PlayMode;
  /** Students per group / squad (0 = no groups). */
  groupSize: number;
  /** Computer-controlled opponents (none in the current games; kept in the saved plan). */
  bots: number;
  /** Share of students in the first team. */
  teamRatio: number;
  /** Side-by-side lanes (always 1 in the current games; kept in the saved plan). */
  lanes: number;
}

/**
 * Play mode by class size: one student plays solo; Đua thuyền and Câu cá (owner, 07/12/2026): two
 * teams; other games (Đấu Boss): the whole class together.
 */
export function playPlanFor(game: GameMode | string | null | undefined, players: number): PlayPlan {
  const n = Math.max(0, Math.floor(players));
  const base: PlayPlan = { mode: 'class', groupSize: 0, bots: 0, teamRatio: 0.5, lanes: 1 };
  switch (game) {
    case GameMode.KAYAK_RUSH_3D:
    case GameMode.RIVER_FISHING:
    // Kéo co (09/12/2026): two teams balanced by skill, the rope at the gap of their means (tug.ts).
    case GameMode.TUG_OF_WAR:
      return n <= 1 ? { ...base, mode: 'solo' } : { ...base, mode: 'teams' };
    // Leo núi cả lớp (09/12/2026): one mountain for the whole class, in rope teams (classClimb.ts).
    case GameMode.MOUNTAIN_CLIMB:
      return n <= 1 ? { ...base, mode: 'solo' } : { ...base, groupSize: CLIMB_GROUP_SIZE };
    // Đại chiến Boss (09/12/2026): no teams, the whole class against one Boss (raid.ts).
    case GameMode.BOSS_RAID:
      return n <= 1 ? { ...base, mode: 'solo' } : base;
    default:
      return n <= 1 ? { ...base, mode: 'solo' } : base;
  }
}

// ---------------------------------------------------------------------------------------------
// What travels to the devices. The server signs every broadcast (ECDSA P-256); devices drop
// anything unsigned, from another match, or older than what they already have (seq).

export const matchTopic = (matchId: string) => `match:${matchId}`;
export const MATCH_EVENT = 'm';

export type MatchMessageType =
  /** Status / time changed (start, pause, resume, extend): full view in `d`. */
  | 'state'
  /** A new stage began (once per stage): { stage, eventId }. */
  | 'stage'
  /** Scoreboard, at most every ~2 s while students answer. */
  | 'scores'
  /** Someone joined or left: { player, left? }. */
  | 'roster'
  /** Time up or ended by the tutor: { result, time }. */
  | 'ended'
  /** C4.14 class rescue: a classmate is asked to help (or the rescue worked / failed). */
  | 'rescue'
  /** Class Boss (06/12/2026): a student brought a boss down / ran out of HP: { events, name? }. */
  | 'boss';

/** What the projector says about a class Boss event (no name when a student runs out of HP). */
export interface BossNews {
  /** 'respawn': a boss went down and a new one came; 'revive': someone ran out of HP and was healed. */
  events: ('respawn' | 'revive')[];
  /** Who brought the boss down (only with 'respawn'). */
  name?: string;
}

/** The message a student sees when the tutor asked them to leave the match. */
export const KICKED_MESSAGE = 'Gia sư đã mời em ra khỏi trận này. Em không vào lại trận này được.';

export interface MatchMessage<T = unknown> {
  /** Match id: a message for another match is ignored. */
  m: string;
  /** Message number, increasing per match. */
  s: number;
  t: MatchMessageType;
  /** Server time when sent (ms). */
  at: number;
  d: T;
}

/** On the wire: the exact JSON string that was signed, and its signature (base64url, r‖s). */
export interface SignedMatchMessage {
  b: string;
  g: string;
}

export interface MatchPlayerView {
  id: string;
  nickname: string;
  avatar: string;
  team: string | null;
  grp: number | null;
  species: string | null;
  color: string | null;
  /** Seen by the server in the last 45 s. */
  online: boolean;
  left: boolean;
  /** The tutor asked this student to leave (owner, 06/12/2026): no way back into this match. */
  kicked?: boolean;
}

export interface MatchScores {
  /** Stars per player id. */
  players: Record<string, number>;
  /** Correct answers per player id. */
  correct: Record<string, number>;
  /** Stars per team (empty when not playing in teams). */
  teams: Record<string, number>;
  /** Who just answered right (newest first, at most 5). */
  recent: string[];
  /**
   * Leo núi cả lớp: the class's mountain, aggregate only. In a climb room `players`, `correct` and
   * `recent` are left empty: nobody's height goes to the other devices (classClimb.ts).
   */
  climb?: ClimbBoard;
  /**
   * Kéo co: the rope and the two teams' means, aggregate only. In a tug room `players`, `correct`
   * and `recent` are left empty: nobody's own count goes to the other devices (tug.ts).
   */
  tug?: TugBoard;
  /**
   * Đại chiến Boss: the class Boss (HP, form, the class's hits), aggregate only. In a raid room
   * `players`, `correct` and `recent` are left empty: nobody's hits go to the other devices (raid.ts).
   */
  raid?: RaidBoard;
}

export interface ClassResult {
  kind: 'class';
  /** Stars per team (sum). */
  teams: Record<string, number>;
  /** Right answers per team (sum) and members per team (who left still count): the means decide. */
  correct?: Record<string, number>;
  members?: Record<string, number>;
  /** Mean right answers per member, then mean stars, else 'draw' (teams.ts pickTeamWinner). */
  winner: string | 'draw' | null;
  /** Câu cá (owner, 07/12/2026): Cá khủng each team landed (classFishing.ts bigFishByTeam). */
  bigFish?: Record<string, number>;
  totalStars: number;
  top: { id: string; nickname: string; stars: number }[];
  /** Leo núi cả lớp: the winner, who reached the top, the best rope team, the class's mountain. */
  climb?: ClimbClassResult;
  /** Kéo co: the rope at the end, whether it crossed a win line, the winning team (or a draw). */
  tug?: TugClassResult;
  /** Đại chiến Boss: the class Boss at the end, down or got away. `top` is empty in a raid room. */
  raid?: RaidClassResult;
}

export type MatchResult = ClassResult;

export interface MatchView {
  id: string;
  status: MatchStatus;
  game: string | null;
  scenarioId: string | null;
  level: number;
  time: MatchTime;
  /** Server clock when this view was built, i.e. just before the reply (NTP t2). */
  serverNow: number;
  /** Server clock when the request arrived (NTP t1): with serverNow, processing time cancels out. */
  serverRecv?: number;
  runPlan: RunPlan | null;
  play: PlayPlan | null;
  roster: MatchPlayerView[];
  scores: MatchScores;
  seq: number;
  result: MatchResult | null;
  /** The tutor muted the whole class. */
  muted: boolean;
}

export interface MatchMe {
  id: string;
  team: string | null;
  grp: number | null;
  species: string | null;
  color: string | null;
  stars: number;
  correct: number;
  answered: number;
}

