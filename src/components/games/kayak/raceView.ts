// Đua thuyền, full screen (owner, 04/12/2026): what the race shows, no React. Display only: the server
// decides the result (race.ts raceOutcome; a class match: teams.ts teamRace).
//  - Solo: the student's boat is at the number of right answers (legs); the bot's comes from its plan
//    on the race clock (BattleArena), so it only moves while a question is open.
//  - Class match: one boat per team at the team's mean number of right answers per member, the same
//    measure as the final team result (teamRace: totalCorrect / members). Its scores come from the
//    class room's channel (at most every ~2 s); a boat never moves back (a late joiner with no right
//    answer yet would lower the mean for a moment: the boat waits until the mean passes it again).

export type TeamId = 'A' | 'B';
export const TEAM_IDS: readonly TeamId[] = ['A', 'B'];

/** A team boat: mean right answers per member, and how many members count. */
export interface TeamLeg {
  legs: number;
  members: number;
}
export type TeamLegs = Record<TeamId, TeamLeg>;

/** The class room's roster and scores, as its channel sends them (engine MatchView, only what is read). */
export interface RoomScores {
  roster: readonly { id: string; team: string | null }[];
  correct: Readonly<Record<string, number>>;
}

/** Mean right answers per member of each team, like the final result (members who left still count). */
export function teamLegs(room: RoomScores): TeamLegs {
  const out: TeamLegs = { A: { legs: 0, members: 0 }, B: { legs: 0, members: 0 } };
  const sum: Record<TeamId, number> = { A: 0, B: 0 };
  for (const p of room.roster) {
    if (p.team !== 'A' && p.team !== 'B') continue;
    out[p.team].members += 1;
    sum[p.team] += Math.max(0, room.correct[p.id] ?? 0);
  }
  for (const t of TEAM_IDS) out[t].legs = out[t].members ? sum[t] / out[t].members : 0;
  return out;
}

/** The boats only go forward: each team keeps the furthest mean it has shown. */
export function forwardOnly(prev: TeamLegs | null, next: TeamLegs): TeamLegs {
  if (!prev) return next;
  const keep = (t: TeamId): TeamLeg => (next[t].legs >= prev[t].legs ? next[t] : { legs: prev[t].legs, members: next[t].members });
  return { A: keep('A'), B: keep('B') };
}

export function sameLegs(a: TeamLegs | null, b: TeamLegs | null): boolean {
  if (!a || !b) return a === b;
  return TEAM_IDS.every((t) => a[t].legs === b[t].legs && a[t].members === b[t].members);
}

/** A leg count as read: whole numbers as they are, a mean with one decimal and a comma ("5,3"). */
export function legText(n: number): string {
  const v = Math.max(0, n);
  if (Math.abs(v - Math.round(v)) < 1e-9) return String(Math.round(v));
  return (Math.round(v * 10) / 10).toFixed(1).replace('.', ',');
}

/** 0..1 along the river. */
export function riverShare(legs: number, total: number): number {
  return Math.max(0, Math.min(1, legs / Math.max(1, total)));
}

export type RaceKind = 'hit' | 'miss' | 'timeout';

/**
 * The line under the reveal: what the answer did to the boat, and where the rival is.
 * `rival`: the bot (solo) or the student's team (class match), with its legs.
 */
export function raceLine(kind: RaceKind, legs: number, rival: { name: string; legs: number; perMember?: boolean } | null): string {
  const me = kind === 'hit' ? `Lên chặng ${legs}` : `Vẫn ở chặng ${legs}, không bị lùi`;
  if (!rival) return me;
  const where = rival.perMember ? `${rival.name}: ${legText(rival.legs)} chặng mỗi người` : `${rival.name} ở chặng ${legText(Math.floor(rival.legs + 1e-9))}`;
  return `${me} · ${where}`;
}
