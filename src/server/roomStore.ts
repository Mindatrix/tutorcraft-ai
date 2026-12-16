// Storage for 1-1 rooms (S2-A, owner 16/12/2026). Like lessonStore.ts: a store keeps rows and does
// the two steps that must be atomic (pairing two queue entries, matching one with the bot); the
// rules live in rooms.ts and roomService.ts. The Supabase version (S2-B) does the atomic steps in a
// security-definer function with `for update skip locked` (design, section 2).

import { isAway, isOpen, END_GRACE_MS, READY_WAIT_MS, type Room, type RoomGame, type RoomPlayer, type RoomStatus } from './rooms';

/** Seat columns a request may write on its own (roomId and seat are the key). */
export type PlayerField = Exclude<keyof RoomPlayer, 'roomId' | 'seat'>;

export interface QueueEntry {
  studentId: string;
  nickname: string;
  classId: string;
  lessonId: string;
  game: RoomGame;
  enqueuedAt: number;
  /** Set once matched (with a classmate or the bot). */
  roomId: string | null;
}

export interface RoomWithPlayers {
  room: Room;
  players: RoomPlayer[];
}

export interface RoomStore {
  getQueue(studentId: string): Promise<QueueEntry | null>;
  /**
   * Atomic. Pairs `entry` with the longest-waiting unmatched entry of another student in the same
   * class, lesson and game: `build` makes the room, both entries then point to it. Without one,
   * `entry` waits (replacing this student's own unmatched entry).
   */
  pairOrEnqueue(entry: QueueEntry, build: (other: QueueEntry) => RoomWithPlayers): Promise<{ matched: RoomWithPlayers } | { waiting: QueueEntry }>;
  /** Atomic. If the student's entry still waits, `build` makes a room (with the bot) and the entry points to it. */
  matchAlone(studentId: string, build: (entry: QueueEntry) => RoomWithPlayers): Promise<RoomWithPlayers | null>;
  /** Removes the student's entry (matched or not); the removed entry, or null. */
  removeQueue(studentId: string): Promise<QueueEntry | null>;
  getRoom(roomId: string): Promise<RoomWithPlayers | null>;
  /** The open room (waiting, ready, playing) the student sits in, if any. */
  openRoomOf(studentId: string): Promise<RoomWithPlayers | null>;
  /**
   * Writes the room. With `from`, only while its status is still `from` (two requests cannot both
   * move it): false when it had moved on, nothing written. Throws for a room that does not exist.
   */
  saveRoom(room: Room, opts?: { from?: RoomStatus }): Promise<boolean>;
  /**
   * Writes one seat. With `fields`, only those columns (a progress write never undoes another
   * request's "ready" or "left"); with `unfinished`, only while the seat has no result yet: false
   * when it had one, nothing written. Throws for a seat that does not exist.
   */
  savePlayer(player: RoomPlayer, opts?: { fields?: readonly PlayerField[]; unfinished?: boolean }): Promise<boolean>;
  /** The class's rooms for the tutor: open ones and those created since `since`, newest first. */
  listRooms(classId: string, since: number, limit: number): Promise<RoomWithPlayers[]>;
  /** Open rooms of the class that need tidying at `now` (isStale), oldest first, at most `limit`. */
  staleRooms(classId: string, now: number, limit: number): Promise<RoomWithPlayers[]>;
}

/**
 * An open room that time has caught up with: past its expiry, waiting too long for "ready", a
 * countdown that is over, playing past the end (+ grace), or a player away while playing.
 */
export function isStale(room: Room, players: readonly RoomPlayer[], now: number): boolean {
  if (!isOpen(room.status)) return false;
  if (now > room.expiresAt) return true;
  if (room.status === 'waiting') return now > room.createdAt + READY_WAIT_MS;
  if (room.status === 'ready') return room.startedAt !== null && now >= room.startedAt;
  if (room.endsAt !== null && now > room.endsAt + END_GRACE_MS) return true;
  return players.some((p) => isAway(p, now));
}
