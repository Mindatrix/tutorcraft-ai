import { climbStations } from './climb';

// Leo núi cả lớp (round 2, 09/12/2026). The whole class climbs ONE mountain, as tall as the class
// schedule's question total (the same for every student), each student their own climber, in rope
// teams of CLIMB_GROUP_SIZE balanced by skill (match.ts playPlanFor, teams.ts splitGroups).
//   - The steps are the climbing rules of climb.ts, worked out on the server from each student's own
//     log; the class room counts them in match_players.stars (every answer adds the steps it climbed).
//   - The first to the top wins; when nobody gets there, the highest when time is up (a tie: who got
//     to that height first). A team scores its mean steps per member.
//   - What the class sees together (scores broadcast, projector) is only the leading teams and the
//     class's progress: never a student's own height, never who is last. Each student sees their
//     own place from their own session.

/** Students per rope team. */
export const CLIMB_GROUP_SIZE = 4;
/** Teams the shared screen names (the leading ones only). */
export const CLIMB_LEADERS_SHOWN = 3;

export const climbTeamName = (grp: number) => `Đội ${grp}`;

/** A student of the class room as the class climb needs them (match_players). */
export interface ClassClimber {
  id: string;
  nickname?: string;
  grp: number | null;
  /** Steps climbed (match_players.stars in a climb room). */
  stars: number;
  /** When the last right answer counted (ms): the moment the climber got to this height. */
  lastCorrectAt?: number | null;
}

/** One rope team as the class sees it: no names, no member heights. */
export interface ClimbTeamView {
  grp: number;
  name: string;
  members: number;
  /** Mean steps per member, one decimal. */
  mean: number;
}

/** The class's mountain, for every screen: aggregate numbers only. */
export interface ClimbBoard {
  height: number;
  stations: number[];
  climbers: number;
  /** Mean steps of the class, one decimal. */
  mean: number;
  /** For each rest station: how many students got there. */
  passed: number[];
  /** How many students are at the top. */
  summit: number;
  /** The leading teams, best first (at most CLIMB_LEADERS_SHOWN; none with one team only). */
  leaders: ClimbTeamView[];
}

/** Who reached the top, in order (matches.state.climbSummit). */
export interface SummitEntry {
  id: string;
  at: number;
}

const round1 = (x: number) => Math.round(x * 10) / 10;
const stepsOf = (c: ClassClimber, height: number) => Math.max(0, Math.min(height, Math.floor(Number(c.stars) || 0)));

/** Every rope team with its mean steps, best first (a tie: the lower team number). */
export function climbTeams(climbers: ClassClimber[], height: number): ClimbTeamView[] {
  const sum = new Map<number, { steps: number; members: number }>();
  for (const c of climbers) {
    if (c.grp == null) continue;
    const t = sum.get(c.grp) ?? { steps: 0, members: 0 };
    t.steps += stepsOf(c, height);
    t.members += 1;
    sum.set(c.grp, t);
  }
  return [...sum.entries()]
    .map(([grp, t]) => ({ grp, name: climbTeamName(grp), members: t.members, mean: round1(t.steps / t.members) }))
    .sort((a, b) => b.mean - a.mean || a.grp - b.grp);
}

export function climbBoard(climbers: ClassClimber[], height: number): ClimbBoard {
  const h = Math.max(0, Math.floor(height));
  const stations = climbStations(h);
  const steps = climbers.map((c) => stepsOf(c, h));
  const teams = climbTeams(climbers, h);
  return {
    height: h,
    stations,
    climbers: climbers.length,
    mean: steps.length ? round1(steps.reduce((a, b) => a + b, 0) / steps.length) : 0,
    passed: stations.map((s) => steps.filter((x) => x >= s).length),
    summit: h > 0 ? steps.filter((x) => x >= h).length : 0,
    leaders: teams.length >= 2 ? teams.slice(0, CLIMB_LEADERS_SHOWN) : [],
  };
}

/** One more climber at the top (the first time only); the list stays in arrival order. */
export function addSummit(list: SummitEntry[], id: string, at: number): SummitEntry[] {
  if (list.some((e) => e.id === id)) return list;
  return [...list, { id, at }].sort((a, b) => a.at - b.at);
}

export interface ClimbClassResult {
  height: number;
  board: ClimbBoard;
  /** The winner: the first at the top, else the highest (null when nobody climbed a step). */
  winner: { id: string; nickname: string; steps: number; summit: boolean } | null;
  /** Who reached the top, in order (names: they are the leaders). */
  summit: { id: string; nickname: string }[];
  /** The rope team with the best mean steps, 'draw' when the best are level, null with no teams. */
  team: { grp: number; name: string; mean: number } | 'draw' | null;
}

export function climbClassResult(climbers: ClassClimber[], height: number, summit: SummitEntry[]): ClimbClassResult {
  const board = climbBoard(climbers, height);
  const byId = new Map(climbers.map((c) => [c.id, c]));
  const name = (c: ClassClimber) => c.nickname ?? '';
  const top = summit.filter((e) => byId.has(e.id)).map((e) => byId.get(e.id)!);
  let winner: ClimbClassResult['winner'] = null;
  if (top.length) {
    winner = { id: top[0].id, nickname: name(top[0]), steps: board.height, summit: true };
  } else {
    const best = [...climbers]
      .filter((c) => stepsOf(c, board.height) > 0)
      .sort((a, b) => stepsOf(b, board.height) - stepsOf(a, board.height) || (a.lastCorrectAt ?? Infinity) - (b.lastCorrectAt ?? Infinity) || a.id.localeCompare(b.id))[0];
    if (best) winner = { id: best.id, nickname: name(best), steps: stepsOf(best, board.height), summit: false };
  }
  const teams = climbTeams(climbers, board.height);
  let team: ClimbClassResult['team'] = null;
  if (teams.length >= 2) team = teams[0].mean === teams[1].mean ? 'draw' : { grp: teams[0].grp, name: teams[0].name, mean: teams[0].mean };
  return { height: board.height, board, winner, summit: top.map((c) => ({ id: c.id, nickname: name(c) })), team };
}
