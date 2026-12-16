// In-memory RoomStore for tests (and local runs without Supabase). Rows are copied in and out.

import { isOpen, type Room, type RoomPlayer } from './rooms';
import { isStale, type QueueEntry, type RoomStore, type RoomWithPlayers } from './roomStore';

const copyRoom = (r: RoomWithPlayers): RoomWithPlayers => structuredClone(r);

export class MemoryRoomStore implements RoomStore {
  private readonly queue = new Map<string, QueueEntry>();
  private readonly rooms = new Map<string, Room>();
  private readonly players = new Map<string, RoomPlayer[]>();

  private withPlayers(room: Room): RoomWithPlayers {
    return copyRoom({ room, players: [...(this.players.get(room.id) ?? [])].sort((a, b) => a.seat - b.seat) });
  }

  private insert(r: RoomWithPlayers): void {
    this.rooms.set(r.room.id, structuredClone(r.room));
    this.players.set(r.room.id, structuredClone(r.players));
  }

  async getQueue(studentId: string): Promise<QueueEntry | null> {
    const e = this.queue.get(studentId);
    return e ? { ...e } : null;
  }

  async pairOrEnqueue(entry: QueueEntry, build: (other: QueueEntry) => RoomWithPlayers) {
    const other = [...this.queue.values()]
      .filter(
        (q) =>
          q.studentId !== entry.studentId &&
          q.roomId === null &&
          q.classId === entry.classId &&
          q.lessonId === entry.lessonId &&
          q.game === entry.game,
      )
      .sort((a, b) => a.enqueuedAt - b.enqueuedAt)[0];
    if (!other) {
      this.queue.set(entry.studentId, { ...entry, roomId: null });
      return { waiting: { ...entry, roomId: null } };
    }
    const made = build({ ...other });
    this.insert(made);
    this.queue.set(other.studentId, { ...other, roomId: made.room.id });
    this.queue.set(entry.studentId, { ...entry, roomId: made.room.id });
    return { matched: copyRoom(made) };
  }

  async matchAlone(studentId: string, build: (entry: QueueEntry) => RoomWithPlayers): Promise<RoomWithPlayers | null> {
    const e = this.queue.get(studentId);
    if (!e || e.roomId !== null) return null;
    const made = build({ ...e });
    this.insert(made);
    this.queue.set(studentId, { ...e, roomId: made.room.id });
    return copyRoom(made);
  }

  async removeQueue(studentId: string): Promise<QueueEntry | null> {
    const e = this.queue.get(studentId) ?? null;
    this.queue.delete(studentId);
    return e ? { ...e } : null;
  }

  async getRoom(roomId: string): Promise<RoomWithPlayers | null> {
    const r = this.rooms.get(roomId);
    return r ? this.withPlayers(r) : null;
  }

  async openRoomOf(studentId: string): Promise<RoomWithPlayers | null> {
    for (const r of this.rooms.values()) {
      if (isOpen(r.status) && (this.players.get(r.id) ?? []).some((p) => p.studentId === studentId)) return this.withPlayers(r);
    }
    return null;
  }

  async saveRoom(room: Room): Promise<void> {
    if (!this.rooms.has(room.id)) throw new Error('room not found');
    this.rooms.set(room.id, structuredClone(room));
  }

  async savePlayer(player: RoomPlayer): Promise<void> {
    const list = this.players.get(player.roomId);
    const i = list?.findIndex((p) => p.seat === player.seat) ?? -1;
    if (!list || i < 0) throw new Error('player not found');
    list[i] = structuredClone(player);
  }

  async staleRooms(classId: string, now: number, limit: number): Promise<RoomWithPlayers[]> {
    return [...this.rooms.values()]
      .filter((r) => r.classId === classId && isStale(r, this.players.get(r.id) ?? [], now))
      .sort((a, b) => a.createdAt - b.createdAt)
      .slice(0, limit)
      .map((r) => this.withPlayers(r));
  }
}
