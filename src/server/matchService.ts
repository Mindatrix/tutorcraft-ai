import { playableMatchGame } from '../config/gameFlags';
import { randomUUID } from 'node:crypto';
import {
  AVATAR_COLORS,
  GameMode,
  MATCH_AUDIO_CONTROLS,
  MATCH_CONTROLS,
  avatarColor,
  avatarTemplate,
  suggestLook,
  MAX_MATCH_PLAYERS,
  applyControl,
  balanceTeams,
  isGameMode,
  STORY_GAMES,
  matchClockAt,
  matchTopic,
  normalizeLevel,
  planRun,
  playPlanFor,
  resolveGameMode,
  splitGroups,
  hashString,
  RESCUE,
  newRescueState,
  openRescue,
  questionType,
  rescueAnswer,
  rescueExpire,
  scheduleAt,
  schedulePlanFor,
  type RescueEvent,
  type RescueState,
  type ClassResult,
  type MatchControl,
  type MatchMe,
  type MatchMessageType,
  type MatchPlayerView,
  type MatchResult,
  type MatchScores,
  type MatchTime,
  type MatchView,
  type PlayPlan,
  DEFAULT_MATCH_MINUTES,
  matchLength,
  pickTeamWinner,
  bigFishByTeam,
  bigFishNow,
  bigFishPeak,
  classQuestionTotal,
  addSummit,
  climbBoard,
  climbClassResult,
  mountainHeight,
  type SummitEntry,
  tugBoard,
  tugClassResult,
  tugLine,
  raidBoard,
  raidClassHp,
  raidClassResult,
  type TeamId,
  cleanName,
  nameProblem,
  matchMinutesOf,
  KICKED_MESSAGE,
  type BossNews,
} from '../engine';
import type { LoadedBattle } from './battles';
import { isArenaGame } from '../engine/gameModes';
import { isBanhMiGame } from '../engine/gameModes';
// Cắm Cờ Đồng Làng (Chiếm Ô, PR 3): its own lines, added only.
import { isFieldClaimGame } from '../engine/gameModes';
import { isChessGame } from '../engine/gameModes';
import { matchPublicKey, type Broadcaster, type MatchPublicKey } from './matchBroadcast';
import { MatchStoreError, timeOf, type MatchRow, type MatchStore, type PlayerRow, type ScoreRow } from './matchStore';
import type { RewardService } from './rewardService';
import { isAccountKey } from './studentLink';

// Class matches (plan phase B2): the server owns the clock, the teams, the scores and the rules;
// devices only draw what they are told. No timers run on the server (Vercel functions sleep):
// every request first "advances" the match — ends it when time is up, announces a new stage
// once — so whoever asks next sees the right state.

/** Võ Đài Từ Vựng has no class match yet (Q14, PR 3b): the reply's code and words. */
export const ARENA_NO_CLASS = { code: 'arena-no-class', message: 'Võ Đài Từ Vựng chưa có trận cả lớp. Em chơi một mình nhé.' } as const;
/** Quán Bánh Mì Từ Vựng has no class match (plan, PR 3b): the reply's code and words. */
export const BANH_MI_NO_CLASS = { code: 'banh-mi-no-class', message: 'Quán Bánh Mì Từ Vựng chưa có trận cả lớp. Em mở quầy một mình nhé!' } as const;

/** Cắm Cờ Đồng Làng has no class match yet (team matches come in PR 5): the reply's code and words. */
export const FIELD_CLAIM_NO_CLASS = { code: 'chiem-o-no-class', message: 'Cắm Cờ Đồng Làng chưa có trận cả lớp. Em chơi một mình với Bạn Máy nhé!' } as const;

/** Cờ vua has no class match in its first version (Q15): the reply's code and words. */
export const CHESS_NO_CLASS = { code: 'co-vua-no-class', message: 'Cờ vua chưa có trận cả lớp. Em chơi một mình với Bạn Máy nhé!' } as const;

/** Chơi một mình từ Bài (PR S1): a lesson's hidden battle never opens a class match. */
export const SOLO_NO_CLASS = { code: 'solo-no-class', message: 'Trận chơi một mình của Bài không mở được trận cả lớp.' } as const;

export class MatchError extends Error {
  /** Extra fields for the JSON reply (e.g. a suggested free look). */
  constructor(public status: number, message: string, public extra?: Record<string, unknown>) {
    super(message);
  }
}

export interface StudentSession {
  id: string;
  battleId: string;
  studentKey: string;
  nickname: string;
  avatar: string;
  /** A session tried as Võ Đài Từ Vựng (PR 3b): no class match for it. */
  arena?: boolean;
  /** A session tried as Quán Bánh Mì Từ Vựng (PR 3b): no class match for it. */
  banhMi?: boolean;
  /** A session tried as Cắm Cờ Đồng Làng (Chiếm Ô PR 3): no class match for it. */
  fieldClaim?: boolean;
  /** A session tried as Cờ vua (PR 4a; set by the session in PR 4b): no class match for it. */
  chess?: boolean;
}

export interface MatchDeps {
  store: MatchStore;
  broadcaster: Broadcaster;
  loadBattle(id: string): Promise<LoadedBattle | null>;
  /** Opens a student's sealed session token; throws (401/404) when it is not valid. */
  session(token: unknown): Promise<StudentSession>;
  /** Scenario tags and fish species (fishing "fish of the day"), null when unknown. */
  scenario?(id: string): Promise<{ tags: string[]; species: string[] } | null>;
  now?: () => number;
  /** Scoreboard broadcasts at most this often per match. */
  throttleMs?: number;
  /** C4 coins (class rescue, gift box, golden challenge). Without it those pay nothing. */
  rewards?: RewardService;
  /**
   * The match just ended (time up or the tutor ended it), once. The wiring stores every student's
   * result on the server from here (owner, 03/11), so nothing waits for the browsers.
   */
  onEnded?(info: { matchId: string; time: MatchTime; seedKey: string; players: { sessionId: string | null; skill: number }[] }): void;
}

/** C4.14 a rescue as the class sees it: who helps whom, and the helper's question (no answer key). */
export interface RescueBroadcast {
  events: RescueEvent[];
  question?: { id: number; question: string; options: string[] } | null;
}

export interface ChannelInfo {
  topic: string;
  event: string;
  publicKey: MatchPublicKey;
}

export interface StudentMatch {
  view: MatchView;
  me: MatchMe;
  channel: ChannelInfo;
}

export interface TutorPlayer extends MatchPlayerView {
  stars: number;
  correct: number;
  answered: number;
  skill: number;
  lastSeenAt: number;
  /** Signed in with a class account (acct:<id>): the result is kept under that student. */
  account: boolean;
}

const ONLINE_MS = 45_000;

/**
 * A student the tutor asked to leave (owner, 06/12/2026), kept in matches.state.kicked: neither
 * that session nor that student key can join the match again. What they played stays (the result
 * is stored at the end like everyone's; a team's mean still counts them, like a student who left).
 */
interface KickRecord {
  playerId: string;
  sessionId: string | null;
  studentKey: string;
  at: number;
}
const kickedOf = (m: MatchRow): KickRecord[] => {
  const list = (m.state as { kicked?: unknown }).kicked;
  return Array.isArray(list) ? (list as KickRecord[]) : [];
};
/**
 * Câu cá cả lớp (round 2b): each team's highest Cá khủng count before a late join lowered its mean,
 * in matches.state.bigFishPeak; the final result never shows fewer (classFishing.ts bigFishPeak).
 */
const peakOf = (m: MatchRow): Record<string, number> | null => {
  const v = (m.state as { bigFishPeak?: unknown }).bigFishPeak;
  return v && typeof v === 'object' ? (v as Record<string, number>) : null;
};
/**
 * Leo núi cả lớp (classClimb.ts), in matches.state.climb: the class mountain's height, fixed at the
 * start from the core time's questions ("Thêm giờ" keeps the same mountain, owner 10/12/2026), and
 * who reached the top, in order. Steps themselves are match_players.stars in a climb room. Rooms
 * started before 10/12 also stored `heightExtended`; it is not read any more.
 */
interface ClimbRoomState {
  height: number;
  summit: SummitEntry[];
}
const climbStateOf = (m: MatchRow): ClimbRoomState | null => {
  if (m.game !== GameMode.MOUNTAIN_CLIMB) return null;
  const c = (m.state as { climb?: Partial<ClimbRoomState> }).climb ?? {};
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  return { height: num(c.height), summit: Array.isArray(c.summit) ? (c.summit as SummitEntry[]) : [] };
};
/** The class mountain (the same after "Thêm giờ"), null outside a climb room. */
const climbHeightOf = (m: MatchRow): number | null => climbStateOf(m)?.height ?? null;
/**
 * Kéo co cả lớp (tug.ts), in matches.state.tug: the win line, fixed at the start from the core
 * question total, and the team that crossed it (the match ended then). The rope itself comes from
 * match_players.correct (each team's mean right answers).
 */
interface TugRoomState {
  line: number;
  crossed: TeamId | null;
  /** Players whose session the anti-cheat flagged: they never pull the rope (10/12/2026). */
  out: string[];
}
const tugStateOf = (m: MatchRow): TugRoomState | null => {
  if (m.game !== GameMode.TUG_OF_WAR) return null;
  const t = (m.state as { tug?: Partial<TugRoomState> }).tug ?? {};
  const line = typeof t.line === 'number' && Number.isFinite(t.line) ? Math.max(1, Math.floor(t.line)) : 1;
  return { line, crossed: t.crossed === 'A' || t.crossed === 'B' ? t.crossed : null, out: Array.isArray(t.out) ? t.out.filter((x): x is string => typeof x === 'string') : [] };
};
/**
 * Đại chiến Boss cả lớp (raid.ts), in matches.state.raid: the class Boss's HP, fixed at the start
 * from the students playing then and the core question total ("Thêm giờ" gives time, not HP); the
 * players whose session the anti-cheat flagged (their hits never count); when the Boss went down
 * (the match ended then). The hits themselves are match_players.stars in a raid room.
 */
interface RaidRoomState {
  maxHp: number;
  players: number;
  out: string[];
  downAt: number | null;
}
const raidStateOf = (m: MatchRow): RaidRoomState | null => {
  if (m.game !== GameMode.BOSS_RAID) return null;
  const r = (m.state as { raid?: Partial<RaidRoomState> }).raid ?? {};
  const num = (v: unknown, min: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.floor(v)) : min);
  return { maxHp: num(r.maxHp, 1), players: num(r.players, 0), out: Array.isArray(r.out) ? r.out.filter((x): x is string => typeof x === 'string') : [], downAt: typeof r.downAt === 'number' ? r.downAt : null };
};
/** What a room's scoreboard is: the class mountain, the rope, the class Boss, or the usual counts. */
type RoomBoard = { climb: number } | { tug: TugRoomState } | { raid: RaidRoomState } | null;
const roomBoardOf = (m: MatchRow): RoomBoard => {
  const h = climbHeightOf(m);
  if (h !== null) return { climb: h };
  const t = tugStateOf(m);
  if (t) return { tug: t };
  const r = raidStateOf(m);
  return r ? { raid: r } : null;
};
const STATE_RETRIES = 8;
/** Team names in a two-team match (Đua thuyền, Câu cá): stored in match_players.team. */
const TEAM_NAMES = ['A', 'B'] as const;
function endsAtOf(t: MatchTime): number | null {
  if (t.startedAt == null || t.status !== 'running') return null;
  return t.startedAt + t.pausedMs + (t.coreStages + (t.extended ? t.extraStages : 0)) * t.stageMs;
}

const timePatch = (t: MatchTime) => ({
  status: t.status,
  startedAt: t.startedAt,
  pausedAt: t.pausedAt,
  pausedMs: t.pausedMs,
  endedAt: t.endedAt,
  extended: t.extended,
  endsAt: endsAtOf(t),
});

/**
 * The store as this service sees it: a class room whose game is switched off (config/gameFlags) or
 * was deleted (06/12/2026) reads as a room without a game (game null), so a room opened before keeps
 * working without that world's rules.
 */
function playableStore(raw: MatchStore): MatchStore {
  const fix = (m: MatchRow | null): MatchRow | null => (m && m.game !== null && playableMatchGame(m.game) === null ? { ...m, game: null } : m);
  return new Proxy(raw, {
    get(target, key) {
      const v = Reflect.get(target, key, target);
      if (typeof v !== 'function') return v;
      if (key === 'get' || key === 'forBattle' || key === 'update' || key === 'create') return async (...args: unknown[]) => fix(await v.apply(target, args));
      return v.bind(target);
    },
  });
}

export function createMatchService(deps: MatchDeps) {
  const store = playableStore(deps.store);
  const now = deps.now ?? Date.now;
  const throttleMs = deps.throttleMs ?? 2000;
  const channel = (id: string): ChannelInfo => ({ topic: matchTopic(id), event: 'm', publicKey: matchPublicKey() });

  async function send(m: MatchRow, t: MatchMessageType, d: unknown, seq?: number) {
    const s = seq ?? (await store.nextSeq(m.id));
    await deps.broadcaster.send({ m: m.id, s, t, at: now(), d });
    return s;
  }

  // ---------------------------------------------------------------------------------------- views

  const rosterEntry = (p: PlayerRow, at: number, kicked = false): MatchPlayerView => ({
    id: p.id,
    nickname: p.nickname,
    avatar: p.avatar,
    team: p.team,
    grp: p.grp,
    species: p.species,
    color: p.color,
    online: p.leftAt == null && at - p.lastSeenAt < ONLINE_MS,
    left: p.leftAt != null,
    ...(kicked ? { kicked: true } : {}),
  });

  /**
   * The scoreboard every device gets. A climb room sends the class's mountain only (no student's
   * height, nobody named: classClimb.ts); a tug room the rope and the two teams' means (tug.ts).
   */
  function scoresOf(players: (ScoreRow & { grp?: number | null })[], at: number, room: RoomBoard = null): MatchScores {
    if (room && 'climb' in room) return { players: {}, correct: {}, teams: {}, recent: [], climb: climbBoard(players.map((p) => ({ id: p.id, grp: p.grp ?? null, stars: p.stars })), room.climb) };
    // Kéo co: the rope and the two teams' means only (tug.ts).
    if (room && 'tug' in room) return { players: {}, correct: {}, teams: {}, recent: [], tug: tugBoard(players.map((p) => ({ id: p.id, team: p.team, correct: p.correct })), room.tug.line, room.tug.out) };
    // Đại chiến Boss: the class Boss only (raid.ts): nobody's hits, nobody named.
    if (room && 'raid' in room) return { players: {}, correct: {}, teams: {}, recent: [], raid: raidBoard(players.map((p) => ({ id: p.id, stars: p.stars })), room.raid.maxHp, room.raid.out) };
    const out: MatchScores = { players: {}, correct: {}, teams: {}, recent: [] };
    for (const p of players) {
      out.players[p.id] = p.stars;
      out.correct[p.id] = p.correct;
      if (p.team) out.teams[p.team] = (out.teams[p.team] ?? 0) + p.stars;
    }
    out.recent = players
      .filter((p) => p.lastCorrectAt != null && at - p.lastCorrectAt < 5000)
      .sort((a, b) => (b.lastCorrectAt ?? 0) - (a.lastCorrectAt ?? 0))
      .slice(0, 5)
      .map((p) => p.id);
    return out;
  }

  function viewOf(m: MatchRow, players: PlayerRow[], at: number, recv?: number): MatchView {
    const kicked = new Set(kickedOf(m).map((k) => k.playerId));
    return {
      id: m.id,
      status: m.status,
      game: m.game,
      scenarioId: m.scenarioId,
      level: m.level,
      time: timeOf(m),
      // Stamped when the reply is built (after the database work), not when the request came in:
      // devices take their clock offset from it (27/10 load test: a slow join skewed one by 4 s).
      serverNow: now(),
      ...(recv !== undefined ? { serverRecv: recv } : {}),
      runPlan: m.runPlan,
      play: m.play,
      roster: players.map((p) => rosterEntry(p, at, kicked.has(p.id))),
      scores: scoresOf(players, at, roomBoardOf(m)),
      seq: m.seq,
      result: (m.result as MatchResult | null) ?? null,
      muted: !!m.muted,
    };
  }

  function meOf(p: PlayerRow): MatchMe {
    return { id: p.id, team: p.team, grp: p.grp, species: p.species, color: p.color, stars: p.stars, correct: p.correct, answered: p.answered };
  }

  // --------------------------------------------------------------------------- teams and results

  function assignAtStart(m: MatchRow, players: PlayerRow[]) {
    const play = playPlanFor(m.game, players.length);
    const patches = new Map<string, { team: string | null; grp: number | null }>(players.map((p) => [p.id, { team: null, grp: null }]));
    const groups = (list: PlayerRow[]) => {
      if (play.groupSize > 0) splitGroups(list, play.groupSize).forEach((g, i) => g.forEach((p) => (patches.get(p.id)!.grp = i + 1)));
    };
    if (play.mode === 'teams') {
      balanceTeams(players, play.teamRatio).forEach((list, i) => {
        list.forEach((p) => (patches.get(p.id)!.team = TEAM_NAMES[i]));
        groups(list);
      });
    } else groups(players);
    return { play, patches: [...patches.entries()].map(([id, patch]) => ({ id, patch })) };
  }

  /** A student who joins after the start: the team below its share, then the smallest group. */
  function assignLate(m: MatchRow, players: PlayerRow[]): { team: string | null; grp: number | null } {
    const play = m.play ?? playPlanFor(m.game, players.length + 1);
    let team: string | null = null;
    let pool = players;
    if (play.mode === 'teams') {
      const first = players.filter((p) => p.team === TEAM_NAMES[0]).length;
      team = first < Math.round((players.length + 1) * play.teamRatio) ? TEAM_NAMES[0] : TEAM_NAMES[1];
      pool = players.filter((p) => p.team === team);
    }
    if (play.groupSize <= 0) return { team, grp: null };
    const counts = new Map<number, number>();
    for (const p of pool) if (p.grp != null) counts.set(p.grp, (counts.get(p.grp) ?? 0) + 1);
    const open = [...counts.entries()].filter(([, n]) => n < play.groupSize + 1).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    return { team, grp: open[0]?.[0] ?? Math.max(0, ...counts.keys()) + 1 };
  }

  function classResult(players: PlayerRow[], game: string | null, peak: Record<string, number> | null = null, climb: { height: number; summit: SummitEntry[] } | null = null, tug: TugRoomState | null = null, raid: RaidRoomState | null = null): ClassResult {
    const teams: Record<string, number> = {};
    const correct: Record<string, number> = {};
    const members: Record<string, number> = {};
    for (const p of players) {
      if (!p.team) continue;
      teams[p.team] = (teams[p.team] ?? 0) + p.stars;
      correct[p.team] = (correct[p.team] ?? 0) + p.correct;
      members[p.team] = (members[p.team] ?? 0) + 1;
    }
    const names = Object.keys(teams);
    let winner: ClassResult['winner'] = null;
    if (names.length === 2) {
      // Owner, 04/12/2026: mean right answers per member, then mean stars, else a draw — the same
      // rule as the tutor's screen and the Chia sẻ board (pickTeamWinner).
      const tally = (n: string) => ({ team: n, members: members[n], correct: correct[n], stars: teams[n] });
      winner = pickTeamWinner(tally(names[0]), tally(names[1]));
    }
    // Kéo co (09/12/2026): the rope decides (crossed, else the lean; level = draw), not the stars.
    const tugResult = tug ? tugClassResult(players.map((p) => ({ id: p.id, team: p.team, correct: p.correct })), tug.line, tug.crossed, tug.out) : null;
    if (tugResult && names.length === 2) winner = tugResult.winner;
    // Đại chiến Boss (09/12/2026): the class against one Boss; no list of names, even at the end.
    const raidResult = raid ? raidClassResult(players.map((p) => ({ id: p.id, stars: p.stars })), raid.maxHp, raid.out, raid.downAt) : null;
    return {
      kind: 'class',
      teams,
      correct,
      members,
      winner,
      // Câu cá cả lớp (07/12/2026): the Cá khủng each team landed, from the same totals.
      // Never fewer than the most a team had before a late join lowered its mean (round 2b).
      ...(game === GameMode.RIVER_FISHING && names.length === 2 ? { bigFish: bigFishPeak(peak, bigFishByTeam(correct, members)) } : {}),
      totalStars: raidResult ? raidResult.board.dealt : players.reduce((s, p) => s + p.stars, 0),
      top: raidResult ? [] : [...players].sort((a, b) => b.stars - a.stars || b.correct - a.correct).slice(0, 5).map((p) => ({ id: p.id, nickname: p.nickname, stars: p.stars })),
      ...(tugResult ? { tug: tugResult } : {}),
      ...(raidResult ? { raid: raidResult } : {}),
      ...(climb ? { climb: climbClassResult(players.map((p) => ({ id: p.id, nickname: p.nickname, grp: p.grp, stars: p.stars, lastCorrectAt: p.lastCorrectAt })), climb.height, climb.summit) } : {}),
    };
  }

  // ------------------------------------------------------------------- state changes (CAS loops)

  const rescueOf = (m: MatchRow): RescueState => (m.state as { rescue?: RescueState }).rescue ?? newRescueState();

  /** C4.14 apply a class-rescue step (optimistic loop on the match state), then tell the class. */
  async function rescueStep(m: MatchRow, fn: (s: RescueState) => { state: RescueState; events: RescueEvent[] }, question?: RescueBroadcast['question']): Promise<{ m: MatchRow; events: RescueEvent[] }> {
    let cur = m;
    for (let i = 0; i < STATE_RETRIES; i++) {
      const before = rescueOf(cur);
      const r = fn(before);
      if (r.state === before) return { m: cur, events: r.events };
      const up = await store.update(cur.id, { state: { ...cur.state, rescue: r.state as unknown as Record<string, unknown> }, stateVersion: cur.stateVersion + 1 }, { stateVersion: cur.stateVersion });
      if (up) {
        if (r.events.length) await send(up, 'rescue', { events: r.events, ...(question ? { question } : {}) } satisfies RescueBroadcast);
        return { m: up, events: r.events };
      }
      const fresh = await store.get(cur.id);
      if (!fresh) throw new MatchError(404, 'Không tìm thấy trận.');
      cur = fresh;
      await new Promise((res) => setTimeout(res, 15 + Math.random() * 40 * (i + 1)));
    }
    throw new MatchError(409, 'Trận đang bận, thử lại.');
  }

  /** The rescue question: an easy multiple-choice one of the battle, chosen by the request id. */
  async function rescueQuestion(m: MatchRow, requestId: string) {
    const battle = await deps.loadBattle(m.battleId);
    const mcq = (battle?.questions ?? []).filter((q) => questionType(q) === 'mcq' && q.options.length >= 2);
    const easy = mcq.filter((q) => q.difficulty === 'easy');
    const pool = easy.length ? easy : mcq;
    return pool.length ? pool[hashString(`${m.seedKey}:${requestId}`) % pool.length] : null;
  }

  /**
   * C4.14 after a wrong answer: the 3rd wrong in a row inside one stage opens a rescue for a
   * classmate. `wrongAt` = server times of the trailing wrong answers (from the session log).
   */
  async function maybeRescue(matchId: string, playerId: string, wrongAt: number[], at: number) {
    if (wrongAt.length < RESCUE.wrongInRow) return null;
    let m = await store.get(matchId);
    if (!m || m.status !== 'running') return null;
    const t = timeOf(m);
    const stage = matchClockAt(t, at).stage;
    if (matchClockAt(t, wrongAt[wrongAt.length - RESCUE.wrongInRow]).stage !== stage) return null;
    const s = rescueOf(m);
    if (s.helped.includes(`${playerId}:${stage}`)) return null;
    const players = await store.players(matchId);
    const mates = players.map((p) => rosterEntry(p, at));
    const requestId = `r-${playerId}-${stage}`;
    const q = await rescueQuestion(m, requestId);
    if (!q) return null;
    m = (await rescueStep(m, (cur) => {
      const expired = rescueExpire(cur, at);
      const opened = openRescue(expired.state, { needy: playerId, stage, at, qid: q.id }, mates, m!.seedKey);
      return { state: opened.state, events: [...expired.events, ...opened.events] };
    }, { id: q.id, question: q.question, options: q.options })).m;
    return m;
  }

  /**
   * Câu cá cả lớp, just before a student joins late (round 2b): keep each team's Cá khủng count now,
   * the most it can have shown (right answers only go up until a late join lowers a team's mean).
   * Optimistic loop on matches.state, like "Mời ra"; nothing is written when no count went up.
   */
  async function notePeak(m: MatchRow, players: PlayerRow[]): Promise<MatchRow> {
    if (m.game !== GameMode.RIVER_FISHING || m.play?.mode !== 'teams') return m;
    const now = bigFishNow({ roster: players.map((p) => ({ id: p.id, team: p.team })), correct: Object.fromEntries(players.map((p) => [p.id, p.correct])) });
    if (!now) return m;
    let cur = m;
    for (let i = 0; i < STATE_RETRIES; i++) {
      const before = peakOf(cur);
      const next = bigFishPeak(before, now);
      if (before && Object.keys(next).every((t) => next[t] === before[t])) return cur;
      const up = await store.update(cur.id, { state: { ...cur.state, bigFishPeak: next }, stateVersion: cur.stateVersion + 1 }, { stateVersion: cur.stateVersion, status: ['running', 'paused'] });
      if (up) return up;
      const fresh = await store.get(cur.id);
      if (!fresh || fresh.status === 'ended') return fresh ?? cur;
      cur = fresh;
    }
    return cur;
  }

  async function endMatch(m: MatchRow, at: number): Promise<MatchRow> {
    const ctl = applyControl(timeOf(m), 'end', at);
    if (!ctl.ok) return m;
    const players = await store.players(m.id);
    const c = climbStateOf(m);
    const result: MatchResult = classResult(players, m.game, peakOf(m), c ? { height: climbHeightOf(m) ?? 0, summit: c.summit } : null, tugStateOf(m), raidStateOf(m));
    const up = await store.update(m.id, { ...timePatch(ctl.time), result }, { status: ['lobby', 'running', 'paused'] });
    if (!up) return (await store.get(m.id)) ?? m;
    await send(up, 'ended', { result, time: timeOf(up) });
    try {
      deps.onEnded?.({ matchId: up.id, time: timeOf(up), seedKey: up.seedKey, players: players.map((p) => ({ sessionId: p.sessionId, skill: p.skill })) });
    } catch (e) {
      console.error('match onEnded failed:', e instanceof Error ? e.message : String(e));
    }
    return up;
  }

  /** Lazy timers: end when time is up, announce a new stage once. */
  async function advance(m: MatchRow, at: number): Promise<MatchRow> {
    if (m.status === 'ended' || m.status === 'lobby') return m;
    const clock = matchClockAt(timeOf(m), at);
    if (clock.over) return endMatch(m, at);
    let cur = m;
    if (m.status === 'running' && clock.stage > m.announcedStage) {
      const up = await store.update(m.id, { announcedStage: clock.stage }, { announcedBelow: clock.stage, status: ['running'] });
      if (up) {
        cur = up;
        await send(up, 'stage', { stage: clock.stage, eventId: up.runPlan?.stages.find((s) => s.n === clock.stage)?.eventId ?? null });
      }
    }
    return cur;
  }

  // --------------------------------------------------------------------------------- tutor side

  async function owned(tutorId: string, matchId: string): Promise<MatchRow> {
    const m = typeof matchId === 'string' && /^[0-9a-f-]{36}$/i.test(matchId) ? await store.get(matchId) : null;
    if (!m || !m.tutorId || m.tutorId !== tutorId) throw new MatchError(404, 'Không tìm thấy trận của bạn.');
    return m;
  }

  // A room's game never changes: one read per match and server instance.
  const roomGame = new Map<string, string | null>();
  async function gameOfRoom(matchId: string): Promise<string | null> {
    if (!roomGame.has(matchId)) {
      const m = await store.get(matchId);
      if (!m) return null;
      if (roomGame.size > 500) roomGame.delete(roomGame.keys().next().value!);
      roomGame.set(matchId, m.game);
    }
    return roomGame.get(matchId) ?? null;
  }

  // Questions in the battle, per battle (a published battle's questions do not change).
  const battleSize = new Map<string, number>();
  async function questionsIn(battleId: string): Promise<number> {
    const hit = battleSize.get(battleId);
    if (hit !== undefined) return hit;
    const b = await deps.loadBattle(battleId).catch(() => null);
    const n = b?.questions?.length ?? 20;
    if (b) {
      if (battleSize.size > 500) battleSize.delete(battleSize.keys().next().value!);
      battleSize.set(battleId, n);
    }
    return n;
  }

  async function tutorView(m: MatchRow, at: number) {
    const players = await store.players(m.id);
    const kicked = new Set(kickedOf(m).map((k) => k.playerId));
    const list: TutorPlayer[] = players.map((p) => ({ ...rosterEntry(p, at, kicked.has(p.id)), stars: p.stars, correct: p.correct, answered: p.answered, skill: p.skill, lastSeenAt: p.lastSeenAt, account: isAccountKey(p.studentKey) }));
    // Every student of the match has the same schedule, so the same total: the river's finish.
    const time = timeOf(m);
    const questionTotal = classQuestionTotal({ time, plan: schedulePlanFor(time, m.seedKey, await questionsIn(m.battleId)), studentId: '', level: 0 });
    // The projector listens to the class channel for class Boss news (signed like every message).
    return { view: viewOf(m, players, at), players: list, clock: matchClockAt(time, at), questionTotal, channel: channel(m.id) };
  }

  async function openInfo(battleId: unknown): Promise<{ open: boolean; status?: MatchRow['status']; minutes?: number; tutorId: string | null }> {
    if (typeof battleId !== 'string' || !battleId || battleId.length > 64) return { open: false, tutorId: null };
    const m0 = await store.forBattle(battleId);
    if (!m0) return { open: false, tutorId: null };
    const m = await advance(m0, now());
    if (m.status === 'ended') return { open: false, tutorId: null };
    return { open: true, status: m.status, minutes: matchMinutesOf(timeOf(m)), tutorId: m.tutorId };
  }

  /** Leo núi cả lớp: the class mountain, from the core time's questions (classClimb.ts). */
  async function climbHeights(m: MatchRow, time: MatchTime): Promise<ClimbRoomState> {
    const n = await questionsIn(m.battleId);
    return { height: mountainHeight(classQuestionTotal({ time: { ...time, extended: false }, plan: schedulePlanFor(time, m.seedKey, n), studentId: '', level: 0 })), summit: [] };
  }

  /** Kéo co cả lớp: the win line, from the core question total (tug.ts). */
  async function tugStart(m: MatchRow, time: MatchTime): Promise<TugRoomState> {
    const n = await questionsIn(m.battleId);
    return { line: tugLine(classQuestionTotal({ time: { ...time, extended: false }, plan: schedulePlanFor(time, m.seedKey, n), studentId: '', level: 0 })), crossed: null, out: [] };
  }

  /**
   * Kéo co cả lớp: after a right answer, the rope over a win line ends the match at once (owner,
   * 09/12/2026). The team is kept in matches.state.tug.crossed first (once), so the result says it.
   */
  async function checkTugLine(matchId: string, at: number): Promise<void> {
    let cur = await store.get(matchId);
    for (let i = 0; cur && i < STATE_RETRIES; i++) {
      const t = tugStateOf(cur);
      if (!t || cur.status !== 'running') return;
      const board = tugBoard((await store.players(cur.id)).map((p) => ({ id: p.id, team: p.team, correct: p.correct })), t.line, t.out);
      if (!board.winner) return;
      const up = t.crossed ? cur : await store.update(cur.id, { state: { ...cur.state, tug: { ...t, crossed: board.winner } }, stateVersion: cur.stateVersion + 1 }, { stateVersion: cur.stateVersion, status: ['running'] });
      if (up) {
        await endMatch(up, at);
        return;
      }
      cur = await store.get(matchId);
    }
  }

  /** Đại chiến Boss cả lớp: the class Boss's HP from the students playing at the start (raid.ts). */
  async function raidStart(m: MatchRow, time: MatchTime, players: number): Promise<RaidRoomState> {
    const n = await questionsIn(m.battleId);
    const total = classQuestionTotal({ time: { ...time, extended: false }, plan: schedulePlanFor(time, m.seedKey, n), studentId: '', level: 0 });
    return { maxHp: raidClassHp(players, total, m.level), players, out: [], downAt: null };
  }

  /**
   * Kéo co / Đại chiến Boss cả lớp: a session the anti-cheat flagged, kept out of the rope or the
   * class Boss (once; it stays out).
   */
  async function markCheat(matchId: string, playerId: string): Promise<void> {
    let cur = await store.get(matchId);
    for (let i = 0; cur && i < STATE_RETRIES; i++) {
      const t = tugStateOf(cur);
      const r = raidStateOf(cur);
      const room = t ? { key: 'tug', s: t } : r ? { key: 'raid', s: r } : null;
      if (!room || cur.status === 'ended' || room.s.out.includes(playerId)) return;
      const up = await store.update(cur.id, { state: { ...cur.state, [room.key]: { ...room.s, out: [...room.s.out, playerId] } }, stateVersion: cur.stateVersion + 1 }, { stateVersion: cur.stateVersion, status: ['running', 'paused'] });
      if (up) return;
      cur = await store.get(matchId);
    }
  }

  /**
   * Đại chiến Boss cả lớp: after a hit, the class Boss out of HP ends the match at once (owner,
   * 09/12/2026). The time is kept in matches.state.raid.downAt first (once), so the result says it.
   */
  async function checkRaidDown(matchId: string, at: number): Promise<void> {
    let cur = await store.get(matchId);
    for (let i = 0; cur && i < STATE_RETRIES; i++) {
      const r = raidStateOf(cur);
      if (!r || cur.status !== 'running') return;
      const board = raidBoard((await store.players(cur.id)).map((p) => ({ id: p.id, stars: p.stars })), r.maxHp, r.out);
      if (!board.down) return;
      const up = r.downAt !== null ? cur : await store.update(cur.id, { state: { ...cur.state, raid: { ...r, downAt: at } }, stateVersion: cur.stateVersion + 1 }, { stateVersion: cur.stateVersion, status: ['running'] });
      if (up) {
        await endMatch(up, at);
        return;
      }
      cur = await store.get(matchId);
    }
  }

  /** A climber reached the top: kept once, in arrival order, in matches.state.climb.summit. */
  async function noteSummit(m: MatchRow, playerId: string, at: number): Promise<MatchRow> {
    let cur = m;
    for (let i = 0; i < STATE_RETRIES; i++) {
      const c = climbStateOf(cur);
      if (!c || cur.status === 'ended') return cur;
      const summit = addSummit(c.summit, playerId, at);
      if (summit === c.summit) return cur;
      const up = await store.update(cur.id, { state: { ...cur.state, climb: { ...c, summit } }, stateVersion: cur.stateVersion + 1 }, { stateVersion: cur.stateVersion, status: ['running', 'paused'] });
      if (up) return up;
      const fresh = await store.get(cur.id);
      if (!fresh) return cur;
      cur = fresh;
    }
    return cur;
  }

  async function startMatch(m: MatchRow, at: number): Promise<MatchRow> {
    const players = (await store.players(m.id)).filter((p) => p.leftAt == null);
    if (!players.length) throw new MatchError(409, 'Chưa có học sinh nào vào phòng.');
    const ctl = applyControl(timeOf(m), 'start', at);
    if (!ctl.ok) throw new MatchError(ctl.status, ctl.reason);
    const { play, patches } = assignAtStart(m, players);
    const scenario = m.scenarioId && deps.scenario ? await deps.scenario(m.scenarioId).catch(() => null) : null;
    const recent = await store.recentEventIds(m.classCode, m.scenarioId, 3, m.tutorId).catch(() => []);
    const runPlan =
      m.game && isGameMode(m.game) && STORY_GAMES.includes(m.game)
        ? planRun({ game: m.game, scenarioId: m.scenarioId ?? m.game, tags: scenario?.tags ?? [], seedKey: m.seedKey, recent, species: scenario?.species })
        : null;
    const up = await store.update(
      m.id,
      // A new state at the start, but who was asked to leave in the lobby stays out.
      { ...timePatch(ctl.time), play, runPlan, state: { ...(kickedOf(m).length ? { kicked: kickedOf(m) } : {}), ...(m.game === GameMode.MOUNTAIN_CLIMB ? { climb: await climbHeights(m, ctl.time) } : {}), ...(m.game === GameMode.TUG_OF_WAR ? { tug: await tugStart(m, ctl.time) } : {}), ...(m.game === GameMode.BOSS_RAID ? { raid: await raidStart(m, ctl.time, players.length) } : {}) }, stateVersion: m.stateVersion + 1, announcedStage: 1 },
      { status: ['lobby'] },
    );
    if (!up) throw new MatchError(409, 'Trận đã bắt đầu rồi.');
    await store.patchPlayers(patches);
    if (m.game === GameMode.KAYAK_RUSH_3D) {
      // Boat race results group by battle_sessions.team: keep it the same as the match team.
      const byId = new Map(patches.map((p) => [p.id, p.patch.team]));
      await Promise.all(players.filter((p) => p.sessionId).map((p) => store.linkSession(p.sessionId!, m.id, byId.get(p.id) ?? null)));
    }
    await send(up, 'state', { time: timeOf(up), view: viewOf(up, await store.players(m.id), at) });
    return up;
  }

  return {
    /**
     * Tutor opens a live class match for one of their battles (idempotent while one is open).
     * `minutes`: 10, 20 or 30 only (default 10, owner 04/12/2026); anything else is refused.
     */
    async create(tutorId: string, battleId: string, opts: { minutes?: unknown } = {}) {
      const length = matchLength(opts.minutes === undefined ? DEFAULT_MATCH_MINUTES : opts.minutes);
      if (!length) throw new MatchError(400, 'Độ dài trận chỉ được là 10, 20 hoặc 30 phút.');
      const battle = await deps.loadBattle(battleId);
      // Chơi một mình: a hidden battle has no tutor (404 below anyway); refused by name all the same.
      if (battle?.soloLesson) throw new MatchError(409, SOLO_NO_CLASS.message, { code: SOLO_NO_CLASS.code });
      if (!battle || !battle.tutorId || battle.tutorId !== tutorId) throw new MatchError(404, 'Không tìm thấy đấu trường của bạn.');
      const at = now();
      const open = await store.forBattle(battle.id);
      if (open) return tutorView(await advance(open, at), at);
      // Võ Đài Từ Vựng: no class match yet (Q14), even with its flag on.
      if (isArenaGame(resolveGameMode(battle.config))) throw new MatchError(409, ARENA_NO_CLASS.message, { code: ARENA_NO_CLASS.code });
      // Quán Bánh Mì Từ Vựng: no class match (plan), even with its flag on.
      if (isBanhMiGame(resolveGameMode(battle.config))) throw new MatchError(409, BANH_MI_NO_CLASS.message, { code: BANH_MI_NO_CLASS.code });
      // Cắm Cờ Đồng Làng: no class match yet (PR 5), even with its flag on.
      if (isFieldClaimGame(resolveGameMode(battle.config))) throw new MatchError(409, FIELD_CLAIM_NO_CLASS.message, { code: FIELD_CLAIM_NO_CLASS.code });
      // Cờ vua: no class match in its first version (Q15), even with its flag on.
      if (isChessGame(resolveGameMode(battle.config))) throw new MatchError(409, CHESS_NO_CLASS.message, { code: CHESS_NO_CLASS.code });
      // A switched-off game (config/gameFlags) opens a room without a game.
      const game = playableMatchGame(resolveGameMode(battle.config));
      try {
        const m = await store.create({
          battleId: battle.id,
          tutorId,
          // The class as battle_results knows it (skill lookups); the battle code is for joining.
          classCode: battle.config.classCode || battle.code || 'default',
          game: game ?? null,
          scenarioId: battle.config.scenarioKey ?? null,
          level: normalizeLevel(battle.config.level),
          status: 'lobby',
          startedAt: null,
          pausedAt: null,
          pausedMs: 0,
          endedAt: null,
          endsAt: null,
          stageMs: length.stageMs,
          coreStages: length.coreStages,
          extraStages: 2,
          extended: false,
          seedKey: `${battle.id}#${randomUUID().slice(0, 8)}`,
          runPlan: null,
          play: null,
          state: {},
          muted: false,
        });
        return tutorView(m, at);
      } catch (e) {
        if (e instanceof MatchStoreError && e.code === 'open_exists') {
          const again = await store.forBattle(battle.id);
          if (again) return tutorView(again, at);
        }
        throw e;
      }
    },

    async control(tutorId: string, matchId: string, action: unknown) {
      const at = now();
      if (MATCH_AUDIO_CONTROLS.includes(action as 'mute')) {
        // C3.2: one switch for the whole class, any time before the end.
        const m0 = await owned(tutorId, matchId);
        const up = await store.update(m0.id, { muted: action === 'mute' }, { status: ['lobby', 'running', 'paused'] });
        if (!up) throw new MatchError(409, 'Trận đã kết thúc.');
        await send(up, 'state', { time: timeOf(up), muted: up.muted });
        return tutorView(up, at);
      }
      if (!MATCH_CONTROLS.includes(action as MatchControl)) throw new MatchError(400, 'Thao tác không hợp lệ.');
      let m = await advance(await owned(tutorId, matchId), at);
      const a = action as MatchControl;
      if (a === 'start') m = await startMatch(m, at);
      else if (a === 'end') {
        if (m.status === 'ended') throw new MatchError(409, 'Trận đã kết thúc.');
        m = await endMatch(m, at);
      } else {
        const ctl = applyControl(timeOf(m), a, at);
        if (!ctl.ok) throw new MatchError(ctl.status, ctl.reason);
        const up = await store.update(m.id, timePatch(ctl.time), { status: [m.status] });
        if (!up) throw new MatchError(409, 'Trận vừa thay đổi, hãy thử lại.');
        m = up;
        await send(m, 'state', { time: timeOf(m), muted: m.muted });
      }
      return tutorView(m, at);
    },

    /**
     * The tutor asks one student to leave (owner, 06/12/2026). The student is told at once (roster
     * message) and on every later request; neither the session nor the student key can join this
     * match again, and the session's answers are refused. Played answers and the result stay.
     */
    async kick(tutorId: string, matchId: string, playerId: unknown) {
      const at = now();
      let m = await advance(await owned(tutorId, matchId), at);
      if (m.status === 'ended') throw new MatchError(409, 'Trận đã kết thúc.');
      const p = typeof playerId === 'string' && /^[0-9a-f-]{36}$/i.test(playerId) ? await store.player(playerId) : null;
      if (!p || p.matchId !== m.id) throw new MatchError(404, 'Không tìm thấy em này trong trận.');
      let done = kickedOf(m).some((k) => k.playerId === p.id);
      for (let i = 0; i < STATE_RETRIES && !done; i++) {
        const rec: KickRecord = { playerId: p.id, sessionId: p.sessionId, studentKey: p.studentKey, at };
        const up = await store.update(m.id, { state: { ...m.state, kicked: [...kickedOf(m), rec] }, stateVersion: m.stateVersion + 1 }, { stateVersion: m.stateVersion, status: ['lobby', 'running', 'paused'] });
        if (up) {
          m = up;
          done = true;
          break;
        }
        const fresh = await store.get(m.id);
        if (!fresh) throw new MatchError(404, 'Không tìm thấy trận.');
        if (fresh.status === 'ended') throw new MatchError(409, 'Trận đã kết thúc.');
        m = fresh;
        done = kickedOf(m).some((k) => k.playerId === p.id);
      }
      if (!done) throw new MatchError(409, 'Trận đang bận, thử lại.');
      const leftAt = p.leftAt ?? at;
      if (p.leftAt == null) await store.patchPlayers([{ id: p.id, patch: { leftAt } }]);
      await send(m, 'roster', { player: rosterEntry({ ...p, leftAt }, at, true), left: true, kicked: true });
      return tutorView(m, at);
    },

    async tutorMatch(tutorId: string, ref: { matchId?: string; battleId?: string }) {
      const at = now();
      let m: MatchRow | null = null;
      if (ref.matchId) m = await owned(tutorId, ref.matchId);
      else if (ref.battleId) {
        m = await store.forBattle(ref.battleId, true);
        if (m && m.tutorId !== tutorId) m = null;
      }
      if (!m) return null;
      return tutorView(await advance(m, at), at);
    },

    // ------------------------------------------------------------------------------ student side

    /**
     * Before joining (no session yet): is a class match of this battle open? Only that, its status
     * and length — no names, no scores. The student page then says "vào phòng chờ" or "luyện tập".
     */
    async openFor(battleId: unknown): Promise<{ open: boolean; status?: MatchRow['status']; minutes?: number }> {
      const { open, status, minutes } = await openInfo(battleId);
      return open ? { open, status, minutes } : { open };
    },

    /**
     * openFor plus the tutor who runs the open match: the server links a signed-in student of that
     * tutor's class to it (studentLink.ts). The tutor id never goes to a browser.
     */
    openWithTutor: openInfo,

    /**
     * C2.1: a look is a template (journey character) + one of the 12 colours, unique in the match;
     * a taken one is refused with a free suggestion. `name` replaces the display name.
     */
    async join(token: unknown, opts: { species?: unknown; color?: unknown; name?: unknown } = {}): Promise<StudentMatch> {
      const recv = now(); // NTP t1: before any database work
      const sess = await deps.session(token);
      if (sess.arena) throw new MatchError(409, ARENA_NO_CLASS.message, { code: ARENA_NO_CLASS.code });
      if (sess.banhMi) throw new MatchError(409, BANH_MI_NO_CLASS.message, { code: BANH_MI_NO_CLASS.code });
      if (sess.fieldClaim) throw new MatchError(409, FIELD_CLAIM_NO_CLASS.message, { code: FIELD_CLAIM_NO_CLASS.code });
      if (sess.chess) throw new MatchError(409, CHESS_NO_CLASS.message, { code: CHESS_NO_CLASS.code });
      const at = now();
      // The open match, else the latest one (so a latecomer hears "it is over", not "not open").
      const open = await store.forBattle(sess.battleId, true);
      if (!open) throw new MatchError(404, 'Lớp chưa mở trận chung.');
      const m = await advance(open, at);
      if (m.status === 'ended') throw new MatchError(409, 'Trận chung đã kết thúc.');
      // Asked to leave: not with this session, nor with a new session of the same student key.
      if (kickedOf(m).some((k) => k.sessionId === sess.id || k.studentKey === sess.studentKey)) throw new MatchError(403, KICKED_MESSAGE, { kicked: true });
      let species: string | null | undefined;
      let color: string | null | undefined;
      if (opts.species !== undefined || opts.color !== undefined) {
        const t = avatarTemplate(m.game, opts.species);
        const c = avatarColor(opts.color);
        if (!t || !c) throw new MatchError(400, 'Mẫu nhân vật hoặc màu không hợp lệ.');
        species = t.id;
        color = c.hex;
      }
      // A signed-in student plays under the name the tutor gave them: no other name here.
      const account = isAccountKey(sess.studentKey);
      const name = account ? null : cleanName(opts.name) || null;
      // Names show on the tutor's projector: a short list of rude words is refused (owner, 04/12).
      const shown = name ?? sess.nickname;
      if (!account && nameProblem(shown)) throw new MatchError(400, nameProblem(shown)!);
      const players = await store.players(m.id);
      const existing = players.find((p) => p.studentKey === sess.studentKey);
      const active = players.filter((p) => p.leftAt == null && p.studentKey !== sess.studentKey);
      const lookTaken = () => {
        const others = players.filter((p) => p.studentKey !== sess.studentKey && p.species && p.color).map((p) => ({ template: p.species!, color: p.color! }));
        const s2 = suggestLook(m.game, { template: species ?? undefined, color: color ?? undefined }, others);
        const t = avatarTemplate(m.game, s2?.template);
        const c = AVATAR_COLORS.find((x) => x.hex === s2?.color);
        return new MatchError(409, `Đã có bạn chọn kiểu này${t && c ? `. Gợi ý: ${t.nameVi}, màu ${c.nameVi}` : ''}.`, { suggest: s2 });
      };
      if (species && color && players.some((p) => p.studentKey !== sess.studentKey && p.species === species && p.color === color)) throw lookTaken();
      if (!existing && active.length >= MAX_MATCH_PLAYERS) throw new MatchError(409, `Trận đã đủ ${MAX_MATCH_PLAYERS} em.`);
      const skill = existing?.skill ?? (await store.skillOf(m.classCode, sess.studentKey).catch(() => null)) ?? 0.6;
      const late = !existing && m.status !== 'lobby' ? assignLate(m, active) : { team: existing?.team ?? null, grp: existing?.grp ?? null };
      // A late joiner lowers the mean of their team: keep the Cá khủng count it had (round 2b).
      if (!existing && m.status !== 'lobby') await notePeak(m, players);
      let player: PlayerRow;
      try {
        player = await store.join({ matchId: m.id, sessionId: sess.id, studentKey: sess.studentKey, nickname: name ?? (account ? sess.nickname : (existing?.nickname ?? sess.nickname)), avatar: sess.avatar, skill, ...late, species, color }, at);
      } catch (e) {
        if (e instanceof MatchStoreError && e.code === 'look_taken') throw lookTaken(); // lost a race with another student
        throw e;
      }
      await store.linkSession(sess.id, m.id, m.game === GameMode.KAYAK_RUSH_3D ? player.team : null);
      // Re-joining with a new session (out of questions, page reload) changes nothing others see.
      if (!existing || existing.leftAt != null || species !== undefined || name) await send(m, 'roster', { player: rosterEntry(player, at) });
      return { view: viewOf(m, await store.players(m.id), at, recv), me: meOf(player), channel: channel(m.id) };
    },

    /** Reconnect / poll: the authoritative state for this student. */
    async state(token: unknown): Promise<StudentMatch> {
      const recv = now(); // NTP t1: before any database work
      const sess = await deps.session(token);
      const p = await store.playerBySession(sess.id);
      if (!p) throw new MatchError(404, 'Em chưa vào trận chung.');
      const at = now();
      const m0 = await store.get(p.matchId);
      if (!m0) throw new MatchError(404, 'Không tìm thấy trận.');
      const m = await advance(m0, at);
      if (at - p.lastSeenAt > 10_000) await store.patchPlayers([{ id: p.id, patch: { lastSeenAt: at } }]);
      const players = await store.players(m.id);
      return { view: viewOf(m, players, at, recv), me: meOf(players.find((x) => x.id === p.id) ?? p), channel: channel(m.id) };
    },

    async leave(token: unknown) {
      const sess = await deps.session(token);
      const p = await store.playerBySession(sess.id);
      if (!p) return { ok: true };
      const at = now();
      await store.patchPlayers([{ id: p.id, patch: { leftAt: at } }]);
      const m = await store.get(p.matchId);
      const kicked = !!m && kickedOf(m).some((k) => k.playerId === p.id);
      if (m && m.status !== 'ended') await send(m, 'roster', { player: rosterEntry({ ...p, leftAt: at }, at, kicked), left: true });
      return { ok: true };
    },

    /**
     * C4.14 the helper answers the rescue question (graded here against the battle's key). Right and
     * in time: both students get coins. The right option is shown afterwards, like any answer.
     */
    async answerRescue(token: unknown, requestId: unknown, choice: unknown) {
      const at = now();
      const s = await deps.session(token);
      const me = await store.playerBySession(s.id);
      if (!me) throw new MatchError(404, 'Em chưa ở trong trận nào.');
      let m = await store.get(me.matchId);
      if (!m) throw new MatchError(404, 'Không tìm thấy trận.');
      m = await advance(m, at);
      const req = rescueOf(m).open.find((r) => r.id === String(requestId) && r.helper === me.id);
      if (!req) throw new MatchError(404, 'Không có lượt cứu hộ nào cho em.');
      const q = req.qid != null ? (await deps.loadBattle(m.battleId))?.questions.find((x) => x.id === req.qid) : undefined;
      if (!q) throw new MatchError(409, 'Câu cứu hộ không còn.');
      const correct = Number(choice) === q.correct_idx;
      const r = await rescueStep(m, (cur) => rescueAnswer(cur, { helperId: me.id, requestId: req.id, correct, at }));
      const done = r.events.find((e) => e.t === 'rescued');
      let coins = 0;
      if (done && done.t === 'rescued' && deps.rewards) {
        const needy = await store.player(req.needy);
        const pay = [me, needy].filter((p): p is PlayerRow => !!p).map((p) => ({ studentKey: p.studentKey, coins: done.coins[p.id] ?? 0 }));
        await deps.rewards.rescue({ requestId: req.id, matchId: m.id, pay });
        coins = done.coins[me.id] ?? 0;
      }
      return { correct: !!done, coins, rightIdx: q.correct_idx, events: r.events };
    },

    /** C4.18 the gift box after the match: only once it ended, only for a student who answered. */
    async openBox(token: unknown) {
      const s = await deps.session(token);
      const me = await store.playerBySession(s.id);
      if (!me) throw new MatchError(404, 'Em chưa ở trong trận nào.');
      let m = await store.get(me.matchId);
      if (!m) throw new MatchError(404, 'Không tìm thấy trận.');
      m = await advance(m, now());
      if (m.status !== 'ended') throw new MatchError(409, 'Hộp quà mở khi trận kết thúc.');
      if (me.answered < 1) throw new MatchError(409, 'Trả lời ít nhất một câu để nhận hộp quà.');
      if (!deps.rewards) throw new MatchError(503, 'Chưa bật xu.');
      return deps.rewards.openBox({ studentKey: me.studentKey, matchId: m.id });
    },

    /** C4.9 whether the match is at a golden point right now (same schedule on every device). */
    async goldenNow(matchId: string) {
      const at = now();
      const m = await store.get(matchId);
      if (!m || m.status !== 'running') return false;
      const battle = await deps.loadBattle(m.battleId);
      const plan = schedulePlanFor(timeOf(m), m.seedKey, battle?.questions.length ?? 20);
      const s = scheduleAt(timeOf(m), at, plan);
      return s.phase === 'question' && !!s.slot?.golden;
    },

    /**
     * After a graded answer of a session that is in a match: counters, the scoreboard (throttled),
     * the clock (stage / time up), and a class rescue after 3 wrong answers in a row.
     */
    async onAnswer(sessionId: string, ans: { correct: boolean; stars: number; top?: boolean; cheat?: boolean; wrongAt?: number[]; boss?: BossNews['events'] }) {
      const at = now();
      const tick = await store.answer(sessionId, ans.correct, ans.stars, throttleMs, at);
      if (!tick) return null;
      const m0 = ans.top ? await store.get(tick.matchId) : null;
      if (m0 && m0.game === GameMode.MOUNTAIN_CLIMB) await noteSummit(m0, tick.playerId, at);
      const game = await gameOfRoom(tick.matchId);
      // Kéo co: a right answer may take the rope over a win line, which ends the match (every answer
      // is checked, not only the ones that broadcast: the end must not wait for the next scoreboard).
      // A flagged session (Kéo co, Đại chiến Boss) is kept out before anything is counted.
      if ((game === GameMode.TUG_OF_WAR || game === GameMode.BOSS_RAID) && ans.cheat) await markCheat(tick.matchId, tick.playerId);
      if (game === GameMode.TUG_OF_WAR && ans.correct) await checkTugLine(tick.matchId, at);
      // Đại chiến Boss: a hit may take the Boss's last HP, which ends the match (every hit is checked).
      if (game === GameMode.BOSS_RAID && ans.stars > 0) await checkRaidDown(tick.matchId, at);
      if (tick.broadcast && (game === GameMode.MOUNTAIN_CLIMB || game === GameMode.TUG_OF_WAR || game === GameMode.BOSS_RAID)) {
        // Leo núi: the class's mountain (it needs the rope teams, which the answer's rows lack);
        // Kéo co: the rope. Aggregate only.
        const m = await store.get(tick.matchId);
        if (!m) return tick;
        if (m.status !== 'ended') await deps.broadcaster.send({ m: tick.matchId, s: tick.seq, t: 'scores', at: now(), d: scoresOf(await store.players(m.id), at, roomBoardOf(m)) });
        await advance(m, now());
      } else if (tick.broadcast) {
        // Scoreboard first (it came back with the answer), then the slower bookkeeping.
        const rows = tick.players ?? (await store.players(tick.matchId));
        await deps.broadcaster.send({ m: tick.matchId, s: tick.seq, t: 'scores', at: now(), d: scoresOf(rows, at) });
        const m = await store.get(tick.matchId);
        if (!m) return tick;
        await advance(m, now());
      }
      if (ans.boss?.length) {
        // Class Boss news for the projector (after the scoreboard: a newer message number), who
        // brought a boss down; nobody is named for running out of HP.
        const events = [...new Set(ans.boss)].filter((e) => e === 'respawn' || e === 'revive');
        const name = events.includes('respawn') ? (await store.player(tick.playerId))?.nickname : undefined;
        if (events.length) {
          const news: BossNews = { events, ...(name ? { name } : {}) };
          await deps.broadcaster.send({ m: tick.matchId, s: await store.nextSeq(tick.matchId), t: 'boss', at: now(), d: news });
        }
      }
      if (!ans.correct && (ans.wrongAt?.length ?? 0) >= RESCUE.wrongInRow) {
        await maybeRescue(tick.matchId, tick.playerId, ans.wrongAt!, at).catch((e: unknown) => console.warn('rescue not opened:', (e as Error).message));
      }
      return tick;
    },
  };
}

export type MatchService = ReturnType<typeof createMatchService>;
export type { PlayPlan };
