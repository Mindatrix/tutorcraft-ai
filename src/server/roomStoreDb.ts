import type { SupabaseClient } from '@supabase/supabase-js';
import { serverSupabase } from './supabase-server';
import type { BotDifficulty, Room, RoomEndReason, RoomGame, RoomPlayer, RoomStatus, RoomWord, Seat } from './rooms';
import { isStale, type PlayerField, type QueueEntry, type RoomStore, type RoomWithPlayers } from './roomStore';
import { MemoryRoomStore } from './roomStoreMemory';

// 1-1 rooms and the match queue in Supabase (migration 20261218_rooms.sql, NOT applied yet). Service
// role only: roomService.ts checks who may do what before any call here. The client comes in as a
// parameter so the tests use a fake. Rows are snake_case with timestamptz; the store types
// (rooms.ts, roomStore.ts) are camelCase with times in ms.
//
// The two atomic steps run in security-definer functions: room_pair (pair with the longest waiting
// classmate, or wait) and room_match_bot (alone after 20 s: a room with the bot). The room is built
// here (roomService's `build`), the function checks it still fits and writes it in one transaction.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPEN: RoomStatus[] = ['waiting', 'ready', 'playing'];
/** room_pair answers 'retry' when another student took the classmate first: read and build again. */
const PAIR_TRIES = 4;
/** Open rooms of a class read per sweep; isStale then picks (a class has at most a few dozen). */
const STALE_SCAN = 200;
const WITH_PLAYERS = '*, room_players(*)';

type Row = Record<string, unknown>;
type DbError = { message: string; code?: string } | null;

function fail(what: string, error: NonNullable<DbError>): never {
  throw new Error(`${what}: ${error.message}`);
}

/** A Postgres time in ms; 0 when missing or unreadable (never a valid row). */
export function msOf(v: unknown): number {
  if (typeof v !== 'string' || !v) return 0;
  const t = Date.parse(v);
  return Number.isNaN(t) ? 0 : t;
}
const msOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : msOf(v) || null);
const isoOf = (ms: number): string => new Date(ms).toISOString();
const isoOrNull = (ms: number | null): string | null => (ms === null ? null : isoOf(ms));
const seatOf = (v: unknown): Seat => (Number(v) === 2 ? 2 : 1);
const nOf = (v: unknown): number => Number(v) || 0;

const STATUSES: readonly RoomStatus[] = ['waiting', 'ready', 'playing', 'finished', 'cancelled', 'expired'];
const DIFFICULTIES: readonly BotDifficulty[] = ['easy', 'medium', 'hard'];
const CANCEL_REASONS: readonly NonNullable<Room['cancelReason']>[] = ['not-ready', 'left', 'class-match-open'];
const END_REASONS: readonly RoomEndReason[] = ['score', 'disconnect', 'left', 'time'];
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null => (list.includes(v as T) ? (v as T) : null);

function wordsOf(v: unknown): RoomWord[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((w): w is Row => !!w && typeof w === 'object')
    .map((w) => ({ id: String(w.id ?? ''), en: String(w.en ?? ''), vi: String(w.vi ?? '') }));
}

export function roomOf(r: Row): Room {
  return {
    id: String(r.id),
    classId: String(r.class_id),
    lessonId: String(r.lesson_id),
    game: String(r.game) as RoomGame,
    words: wordsOf(r.words),
    seed: String(r.seed),
    // An unknown status reads as expired: closed, never played on.
    status: oneOf(STATUSES, r.status) ?? 'expired',
    hasBot: r.has_bot === true,
    botDifficulty: oneOf(DIFFICULTIES, r.bot_difficulty),
    questionCount: nOf(r.question_count),
    createdAt: msOf(r.created_at),
    readyAt: msOrNull(r.ready_at),
    startedAt: msOrNull(r.started_at),
    endsAt: msOrNull(r.ends_at),
    finishedAt: msOrNull(r.finished_at),
    expiresAt: msOf(r.expires_at),
    cancelReason: oneOf(CANCEL_REASONS, r.cancel_reason),
    winnerSeat: r.winner_seat === null || r.winner_seat === undefined ? null : seatOf(r.winner_seat),
    endReason: oneOf(END_REASONS, r.end_reason),
  };
}

/** Every column (room_pair and room_match_bot fill the row from this with jsonb_populate_record). */
export function roomRowOf(room: Room): Row {
  return {
    id: room.id,
    class_id: room.classId,
    lesson_id: room.lessonId,
    game: room.game,
    words: room.words,
    seed: room.seed,
    status: room.status,
    has_bot: room.hasBot,
    bot_difficulty: room.botDifficulty,
    question_count: room.questionCount,
    created_at: isoOf(room.createdAt),
    ready_at: isoOrNull(room.readyAt),
    started_at: isoOrNull(room.startedAt),
    ends_at: isoOrNull(room.endsAt),
    finished_at: isoOrNull(room.finishedAt),
    expires_at: isoOf(room.expiresAt),
    cancel_reason: room.cancelReason,
    winner_seat: room.winnerSeat,
    end_reason: room.endReason,
  };
}

export function playerOf(r: Row): RoomPlayer {
  return {
    roomId: String(r.room_id),
    seat: seatOf(r.seat),
    studentId: typeof r.student_id === 'string' ? r.student_id : null,
    nickname: String(r.nickname ?? ''),
    isBot: r.is_bot === true,
    readyAt: msOrNull(r.ready_at),
    lastSeenAt: msOf(r.last_seen_at),
    leftAt: msOrNull(r.left_at),
    answered: nOf(r.answered),
    correct: nOf(r.correct),
    wrongWordIds: Array.isArray(r.wrong_word_ids) ? r.wrong_word_ids.map(String) : [],
    finishedAt: msOrNull(r.finished_at),
  };
}

export function playerRowOf(p: RoomPlayer): Row {
  return {
    room_id: p.roomId,
    seat: p.seat,
    student_id: p.studentId,
    nickname: p.nickname,
    is_bot: p.isBot,
    ready_at: isoOrNull(p.readyAt),
    last_seen_at: isoOf(p.lastSeenAt),
    left_at: isoOrNull(p.leftAt),
    answered: p.answered,
    correct: p.correct,
    wrong_word_ids: p.wrongWordIds,
    finished_at: isoOrNull(p.finishedAt),
  };
}

/** The room_players column of each field a request may write on its own. */
export const PLAYER_COLUMN: Record<PlayerField, string> = {
  studentId: 'student_id',
  nickname: 'nickname',
  isBot: 'is_bot',
  readyAt: 'ready_at',
  lastSeenAt: 'last_seen_at',
  leftAt: 'left_at',
  answered: 'answered',
  correct: 'correct',
  wrongWordIds: 'wrong_word_ids',
  finishedAt: 'finished_at',
};

export function queueOf(r: Row): QueueEntry {
  return {
    studentId: String(r.student_id),
    nickname: String(r.nickname ?? ''),
    classId: String(r.class_id),
    lessonId: String(r.lesson_id),
    game: String(r.game) as RoomGame,
    enqueuedAt: msOf(r.enqueued_at),
    roomId: typeof r.room_id === 'string' ? r.room_id : null,
  };
}

export function queueRowOf(e: QueueEntry): Row {
  return {
    student_id: e.studentId,
    class_id: e.classId,
    lesson_id: e.lessonId,
    game: e.game,
    nickname: e.nickname,
    enqueued_at: isoOf(e.enqueuedAt),
    room_id: e.roomId,
  };
}

/** A room row with its embedded room_players, players by seat. */
export function roomWithPlayersOf(r: Row): RoomWithPlayers {
  const players = Array.isArray(r.room_players) ? (r.room_players as Row[]).map(playerOf) : [];
  return { room: roomOf(r), players: players.sort((a, b) => a.seat - b.seat) };
}

export class SupabaseRoomStore implements RoomStore {
  constructor(private readonly db: SupabaseClient) {}

  async getQueue(studentId: string): Promise<QueueEntry | null> {
    if (!UUID.test(studentId)) return null;
    const { data, error } = await this.db.from('match_queue').select('*').eq('student_id', studentId).maybeSingle();
    if (error) fail('match queue get', error);
    return data ? queueOf(data as Row) : null;
  }

  /** The longest-waiting unmatched classmate for the same lesson and game (read only; room_pair locks). */
  private async oldestWaiting(entry: QueueEntry): Promise<QueueEntry | null> {
    const { data, error } = await this.db
      .from('match_queue')
      .select('*')
      .eq('class_id', entry.classId)
      .eq('lesson_id', entry.lessonId)
      .eq('game', entry.game)
      .is('room_id', null)
      .neq('student_id', entry.studentId)
      .order('enqueued_at', { ascending: true })
      .order('student_id', { ascending: true })
      .limit(1);
    if (error) fail('match queue pair', error);
    const row = ((data ?? []) as Row[])[0];
    return row ? queueOf(row) : null;
  }

  async pairOrEnqueue(entry: QueueEntry, build: (other: QueueEntry) => RoomWithPlayers) {
    const mine: QueueEntry = { ...entry, roomId: null };
    for (let i = 0; i < PAIR_TRIES; i++) {
      const other = await this.oldestWaiting(mine);
      const made = other ? build(other) : null;
      const { data, error } = await this.db.rpc('room_pair', {
        p_entry: queueRowOf(mine),
        p_other: other?.studentId ?? null,
        p_room: made ? roomRowOf(made.room) : null,
        p_players: made ? made.players.map(playerRowOf) : null,
      });
      if (error) fail('room_pair', error);
      if (data === 'waiting') return { waiting: mine };
      if (data === 'matched' && made) return { matched: made };
      // 'retry': the classmate was taken, or one arrived just now. Read again.
    }
    throw new Error('room_pair: busy, try again');
  }

  async matchAlone(studentId: string, build: (entry: QueueEntry) => RoomWithPlayers): Promise<RoomWithPlayers | null> {
    const e = await this.getQueue(studentId);
    if (!e || e.roomId !== null) return null;
    const made = build(e);
    const { data, error } = await this.db.rpc('room_match_bot', {
      p_student: studentId,
      p_room: roomRowOf(made.room),
      p_players: made.players.map(playerRowOf),
    });
    if (error) fail('room_match_bot', error);
    return data === true ? made : null;
  }

  async removeQueue(studentId: string): Promise<QueueEntry | null> {
    if (!UUID.test(studentId)) return null;
    const { data, error } = await this.db.from('match_queue').delete().eq('student_id', studentId).select('*');
    if (error) fail('match queue remove', error);
    const row = ((data ?? []) as Row[])[0];
    return row ? queueOf(row) : null;
  }

  async getRoom(roomId: string): Promise<RoomWithPlayers | null> {
    if (!UUID.test(roomId)) return null;
    const { data, error } = await this.db.from('rooms').select(WITH_PLAYERS).eq('id', roomId).maybeSingle();
    if (error) fail('rooms get', error);
    return data ? roomWithPlayersOf(data as Row) : null;
  }

  async openRoomOf(studentId: string): Promise<RoomWithPlayers | null> {
    if (!UUID.test(studentId)) return null;
    const { data, error } = await this.db
      .from('rooms')
      .select('id, room_players!inner(student_id)')
      .eq('room_players.student_id', studentId)
      .in('status', OPEN)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error) fail('rooms open of', error);
    const row = ((data ?? []) as Row[])[0];
    return row ? this.getRoom(String(row.id)) : null;
  }

  async saveRoom(room: Room, opts: { from?: RoomStatus } = {}): Promise<boolean> {
    const row = roomRowOf(room);
    delete row.id;
    let q = this.db.from('rooms').update(row).eq('id', room.id);
    if (opts.from !== undefined) q = q.eq('status', opts.from);
    const { data, error } = await q.select('id');
    if (error) fail('rooms save', error);
    if (((data ?? []) as Row[]).length) return true;
    if (opts.from === undefined || !(await this.getRoom(room.id))) throw new Error('room not found');
    return false;
  }

  async savePlayer(player: RoomPlayer, opts: { fields?: readonly PlayerField[]; unfinished?: boolean } = {}): Promise<boolean> {
    const full = playerRowOf(player);
    const row: Row = {};
    for (const f of opts.fields ?? (Object.keys(PLAYER_COLUMN) as PlayerField[])) row[PLAYER_COLUMN[f]] = full[PLAYER_COLUMN[f]];
    let q = this.db.from('room_players').update(row).eq('room_id', player.roomId).eq('seat', player.seat);
    if (opts.unfinished) q = q.is('finished_at', null);
    const { data, error } = await q.select('room_id');
    if (error) fail('room players save', error);
    if (((data ?? []) as Row[]).length) return true;
    if (opts.unfinished) {
      const rw = await this.getRoom(player.roomId);
      if (rw?.players.some((p) => p.seat === player.seat)) return false;
    }
    throw new Error('player not found');
  }

  async listRooms(classId: string, since: number, limit: number): Promise<RoomWithPlayers[]> {
    if (!UUID.test(classId) || limit <= 0) return [];
    const open = await this.db
      .from('rooms')
      .select(WITH_PLAYERS)
      .eq('class_id', classId)
      .in('status', OPEN)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (open.error) fail('rooms list open', open.error);
    const recent = await this.db
      .from('rooms')
      .select(WITH_PLAYERS)
      .eq('class_id', classId)
      .gte('created_at', isoOf(since))
      .order('created_at', { ascending: false })
      .limit(limit);
    if (recent.error) fail('rooms list recent', recent.error);
    const byId = new Map<string, RoomWithPlayers>();
    for (const r of [...((open.data ?? []) as Row[]), ...((recent.data ?? []) as Row[])]) byId.set(String(r.id), roomWithPlayersOf(r));
    return [...byId.values()].sort((x, y) => y.room.createdAt - x.room.createdAt).slice(0, limit);
  }

  async staleRooms(classId: string, now: number, limit: number): Promise<RoomWithPlayers[]> {
    if (!UUID.test(classId) || limit <= 0) return [];
    const { data, error } = await this.db
      .from('rooms')
      .select(WITH_PLAYERS)
      .eq('class_id', classId)
      .in('status', OPEN)
      .order('created_at', { ascending: true })
      .limit(STALE_SCAN);
    if (error) fail('rooms stale', error);
    return ((data ?? []) as Row[])
      .map(roomWithPlayersOf)
      .filter((rw) => isStale(rw.room, rw.players, now))
      .slice(0, limit);
  }
}

let shared: RoomStore | null = null;
/**
 * The room store: Supabase when a database is configured, else one in-memory store for the process
 * (local runs without keys), like studentRoutes does for student accounts.
 */
export function roomStore(): RoomStore {
  if (shared) return shared;
  const db = serverSupabase();
  shared = db ? new SupabaseRoomStore(db) : new MemoryRoomStore();
  return shared;
}
