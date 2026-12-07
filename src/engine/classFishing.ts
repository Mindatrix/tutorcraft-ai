import { TEAM_NAMES, type TeamId } from './teams';

// Câu cá cả lớp (owner, 07/12/2026, class round 2). The whole class at one lake, in the two teams of
// Đua thuyền in a class match (match.ts playPlanFor; the winner: teams.ts pickTeamWinner, mean right
// answers per member, then mean stars, else a draw). Everything here is derived from what the server
// already counts per student (match_players.correct): nothing new is stored, nothing is graded here.
//
//  - Each team has one basket: every right answer of a member lands one fish in it (fish cards and
//    weights stay on the student's own screen, just for fun, never counted).
//  - Cá khủng is the TEAM's goal: it is on the hook from the first question; the team lands it when
//    its mean right answers per member go up by BIG_FISH_EVERY (5 = one stage of a 10 / 20-minute
//    match), then the next Cá khủng bites at once. A mean, like the result, so team size is no edge.
//  - The line's strength stays each student's own (classSession `retie`): out of strength, a new line
//    (full, combo back to 0), never out of the match, nothing shown to the class.
//  - On screen a team never goes back (a late joiner with no right answer yet lowers the mean for a
//    moment): `lakeForward`, like the team boats of Đua thuyền.

/** Right answers per member, on average, a team needs to land one Cá khủng. */
export const BIG_FISH_EVERY = 5;

export interface BigFish {
  /** Cá khủng landed. */
  caught: number;
  /** 0..1 of the way to the next one. */
  progress: number;
  /** Mean right answers per member still needed for the next one. */
  left: number;
}

export function bigFishOf(mean: number): BigFish {
  const m = Number.isFinite(mean) ? Math.max(0, mean) : 0;
  const caught = Math.floor(m / BIG_FISH_EVERY + 1e-9);
  const into = Math.max(0, m - caught * BIG_FISH_EVERY);
  return { caught, progress: Math.min(1, into / BIG_FISH_EVERY), left: Math.max(0, BIG_FISH_EVERY - into) };
}

export interface LakeTeam {
  team: TeamId;
  name: string;
  members: number;
  /** Fish in the team's basket: its members' right answers (who left still count). */
  fish: number;
  /** Mean right answers per member: the result's measure. */
  mean: number;
  bigFish: BigFish;
}

export type LakeTeams = Record<TeamId, LakeTeam>;

/** The class room's roster and right answers (engine MatchView, only what is read). */
export interface LakeRoom {
  roster: readonly { id: string; team: string | null }[];
  correct: Readonly<Record<string, number>>;
}

/** Both teams' baskets and Cá khủng, or null when the match is not played in two teams. */
export function lakeTeams(room: LakeRoom): LakeTeams | null {
  const sum: Record<TeamId, number> = { A: 0, B: 0 };
  const members: Record<TeamId, number> = { A: 0, B: 0 };
  for (const p of room.roster) {
    if (p.team !== 'A' && p.team !== 'B') continue;
    members[p.team] += 1;
    sum[p.team] += Math.max(0, room.correct[p.id] ?? 0);
  }
  if (!members.A || !members.B) return null;
  const build = (team: TeamId): LakeTeam => {
    const mean = sum[team] / members[team];
    return { team, name: TEAM_NAMES[team], members: members[team], fish: sum[team], mean, bigFish: bigFishOf(mean) };
  };
  return { A: build('A'), B: build('B') };
}

/** On screen a team only goes forward: the furthest mean and the most fish it has shown. */
export function lakeForward(prev: LakeTeams | null, next: LakeTeams | null): LakeTeams | null {
  if (!prev || !next) return next ?? prev;
  const keep = (t: TeamId): LakeTeam => {
    const mean = Math.max(prev[t].mean, next[t].mean);
    return { ...next[t], fish: Math.max(prev[t].fish, next[t].fish), mean, bigFish: bigFishOf(mean) };
  };
  return { A: keep('A'), B: keep('B') };
}

export function sameLake(a: LakeTeams | null, b: LakeTeams | null): boolean {
  if (!a || !b) return a === b;
  return (['A', 'B'] as const).every((t) => a[t].fish === b[t].fish && a[t].mean === b[t].mean && a[t].members === b[t].members);
}

/** The server's final count (ClassResult.bigFish): Cá khủng landed per team from its totals. */
export function bigFishByTeam(correct: Record<string, number>, members: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of Object.keys(members)) out[t] = members[t] > 0 ? bigFishOf((correct[t] ?? 0) / members[t]).caught : 0;
  return out;
}

/** "Cá khủng 2 con" for the screens; none yet: "chưa có". */
export function bigFishText(n: number): string {
  return n > 0 ? `${n} con` : 'chưa có';
}

// ---------------------------------------------------------------------------------------------
// Round 2b (owner, 07/12/2026): the Cá khủng a team ends with is never fewer than the most it showed
// during the match. A team's mean only goes down when a student joins late into it (right answers
// only go up; who left still counts), so the server keeps, in matches.state, each team's count just
// before every late join (`bigFishPeak`) and the final result takes the higher of that and the end
// count. The winner is still decided on the real means (pickTeamWinner), untouched.

/** Each team's highest count so far: the higher of the two per team. */
export function bigFishPeak(prev: Readonly<Record<string, number>> | null | undefined, now: Readonly<Record<string, number>>): Record<string, number> {
  const out: Record<string, number> = { ...(prev ?? {}) };
  for (const [t, n] of Object.entries(now)) out[t] = Math.max(out[t] ?? 0, Number.isFinite(n) ? n : 0);
  return out;
}

/** Cá khủng per team right now, from the class room's roster (null without two teams). */
export function bigFishNow(room: LakeRoom): Record<string, number> | null {
  const lake = lakeTeams(room);
  return lake ? { A: lake.A.bigFish.caught, B: lake.B.bigFish.caught } : null;
}

/**
 * The lake as the final result tells it: each team's Cá khủng from the server's count (never fewer
 * than what the lake shows now); the way to the next one counts from there.
 */
export function lakeWithCount(lake: LakeTeams, counts: Readonly<Record<string, number>> | null | undefined): LakeTeams {
  if (!counts) return lake;
  const fix = (t: LakeTeam): LakeTeam => {
    const caught = Math.max(t.bigFish.caught, counts[t.team] ?? 0);
    if (caught === t.bigFish.caught) return t;
    const into = Math.min(BIG_FISH_EVERY, Math.max(0, t.mean - caught * BIG_FISH_EVERY));
    return { ...t, bigFish: { caught, progress: into / BIG_FISH_EVERY, left: BIG_FISH_EVERY - into } };
  };
  return { A: fix(lake.A), B: fix(lake.B) };
}

/**
 * "Mở rương quà" on the result screen (owner, 07/12/2026, round 2b): for a downed Cá khủng / Boss of
 * the student's own; not in Câu cá cả lớp played in two teams (there Cá khủng is the team's).
 */
export function showLootChest(o: { gamified: boolean; bossDefeated: boolean; fishingTeams: boolean }): boolean {
  return o.gamified && o.bossDefeated && !o.fishingTeams;
}
