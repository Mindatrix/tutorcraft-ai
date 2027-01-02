// Team vs team (Boat Race, multi-player). Players are split evenly by join order:
// 1st → Đội Xanh, 2nd → Đội Cam, 3rd → Xanh… so the two sides never differ by more than 1.
// Score = mean correct answers per member, so an odd head-count is not an advantage.

export type TeamId = 'A' | 'B';
export const TEAM_NAMES: Record<TeamId, string> = { A: 'Đội Xanh', B: 'Đội Cam' };

export interface TeamRow {
  nickname: string;
  avatar: string;
  correct: number;
  gems: number;
  /** Stored team; falls back to join-order parity for older rows. */
  team?: TeamId | null;
}

export interface TeamStanding {
  team: TeamId;
  name: string;
  members: (TeamRow & { team: TeamId })[];
  totalCorrect: number;
  /** Mean correct per member — the team's race distance. */
  distance: number;
  meanGems: number;
  /** Class match boards only: mean stars per member (the tie-break). */
  meanStars?: number;
}

export interface TeamRace {
  teams: [TeamStanding, TeamStanding];
  winner: TeamId | 'draw';
  /** 'match': the latest class match (match_players, pickTeamWinner); else the saved results. */
  source?: 'match' | 'results';
}

export function teamForIndex(i: number): TeamId {
  return i % 2 === 0 ? 'A' : 'B';
}

/** `rows` must be in join order (oldest first). */
export function teamRace(rows: TeamRow[]): TeamRace {
  const build = (team: TeamId): TeamStanding => {
    const members = rows.map((r, i) => ({ ...r, team: r.team ?? teamForIndex(i) })).filter((m) => m.team === team);
    const n = Math.max(1, members.length);
    const totalCorrect = members.reduce((s, m) => s + m.correct, 0);
    return {
      team,
      name: TEAM_NAMES[team],
      members,
      totalCorrect,
      distance: members.length ? totalCorrect / n : 0,
      meanGems: members.length ? members.reduce((s, m) => s + m.gems, 0) / n : 0,
    };
  };
  const a = build('A');
  const b = build('B');
  let winner: TeamId | 'draw';
  if (Math.abs(a.distance - b.distance) > 1e-9) winner = a.distance > b.distance ? 'A' : 'B';
  else if (Math.abs(a.meanGems - b.meanGems) > 1e-9) winner = a.meanGems > b.meanGems ? 'A' : 'B'; // speed bonus breaks ties
  else winner = 'draw';
  return { teams: [a, b], winner };
}

/**
 * The winner of a class match between two teams (owner, 04/12/2026), the one rule for the server,
 * the tutor's screen and the Chia sẻ board: the higher MEAN right answers per member wins; equal
 * means → the higher mean stars per member; still equal → a draw. A team without members has 0.
 */
export interface TeamTally {
  team: string;
  members: number;
  correct: number;
  stars: number;
}
export function pickTeamWinner(a: TeamTally, b: TeamTally): string | 'draw' {
  const mean = (t: TeamTally, k: 'correct' | 'stars') => (t.members > 0 ? t[k] / t.members : 0);
  for (const k of ['correct', 'stars'] as const) {
    const d = mean(a, k) - mean(b, k);
    if (Math.abs(d) > 1e-9) return d > 0 ? a.team : b.team;
  }
  return 'draw';
}

/** A class match's two teams for the Chia sẻ board, decided like the server's result (pickTeamWinner). */
export function classTeamRace(players: { nickname: string; avatar: string; team: string | null; correct: number; stars: number }[]): TeamRace {
  const build = (team: TeamId): TeamStanding => {
    const members = players.filter((p) => p.team === team).map((p) => ({ nickname: p.nickname, avatar: p.avatar, correct: p.correct, gems: 0, team }));
    const n = members.length;
    const totalCorrect = members.reduce((s, m) => s + m.correct, 0);
    const stars = players.filter((p) => p.team === team).reduce((s, p) => s + p.stars, 0);
    return { team, name: TEAM_NAMES[team], members, totalCorrect, distance: n ? totalCorrect / n : 0, meanGems: 0, meanStars: n ? stars / n : 0 };
  };
  const a = build('A');
  const b = build('B');
  const tally = (t: TeamStanding) => ({ team: t.team, members: t.members.length, correct: t.totalCorrect, stars: (t.meanStars ?? 0) * t.members.length });
  return { teams: [a, b], winner: pickTeamWinner(tally(a), tally(b)) as TeamId | 'draw', source: 'match' };
}

// ---------------------------------------------------------------------------------------------
// Class matches (B2.6): two teams of a given ratio with the same average skill, then squads.

export interface SkilledPlayer {
  id: string;
  /** 0..1, e.g. the student's recent accuracy (0.6 when unknown). */
  skill: number;
}

const meanOf = (xs: SkilledPlayer[]) => (xs.length ? xs.reduce((s, p) => s + p.skill, 0) / xs.length : 0);

/**
 * Split players into two teams: `firstShare` of them in the first team (0.5 = equal, 49 → 25/24;
 * River Survival 0.6 = escapers, 49 → 29/20), at least one per team, with the closest possible
 * mean skill. Greedy by skill, then the best pairwise swaps. Deterministic for the same players.
 */
export function balanceTeams<T extends SkilledPlayer>(players: T[], firstShare = 0.5): [T[], T[]] {
  const list = [...players].sort((a, b) => b.skill - a.skill || a.id.localeCompare(b.id));
  const n = list.length;
  if (n <= 1) return [list, []];
  const sizeA = Math.min(n - 1, Math.max(1, Math.round(n * firstShare)));
  const sizeB = n - sizeA;
  const a: T[] = [];
  const b: T[] = [];
  let sumA = 0;
  let sumB = 0;
  for (const p of list) {
    // Fill both teams in proportion to their size: the one that is "less full" in skill gets the next.
    const fillA = sumA / sizeA;
    const fillB = sumB / sizeB;
    if (a.length < sizeA && (b.length >= sizeB || fillA <= fillB)) {
      a.push(p);
      sumA += p.skill;
    } else {
      b.push(p);
      sumB += p.skill;
    }
  }
  // Swap pairs while it brings the two means closer.
  for (let pass = 0; pass < n; pass++) {
    const gap = Math.abs(sumA / a.length - sumB / b.length);
    let best: [number, number, number] | null = null;
    for (let i = 0; i < a.length; i++) {
      for (let j = 0; j < b.length; j++) {
        const d = b[j].skill - a[i].skill;
        const g = Math.abs((sumA + d) / a.length - (sumB - d) / b.length);
        if (g < gap - 1e-9 && (!best || g < best[2])) best = [i, j, g];
      }
    }
    if (!best) break;
    const [i, j] = best;
    const d = b[j].skill - a[i].skill;
    [a[i], b[j]] = [b[j], a[i]];
    sumA += d;
    sumB -= d;
  }
  return [a, b];
}

/** Relative gap between the two teams' mean skill (0.05 = 5%). */
export function teamSkillGap(a: SkilledPlayer[], b: SkilledPlayer[]): number {
  const all = meanOf([...a, ...b]);
  return all > 0 ? Math.abs(meanOf(a) - meanOf(b)) / all : 0;
}

/**
 * Squads of about `size` players (sizes differ by at most 1), dealt in snake order by skill so
 * every squad gets strong and weak players. size ≤ 0 = one group.
 */
export function splitGroups<T extends SkilledPlayer>(players: T[], size: number): T[][] {
  if (!players.length) return [];
  const count = size > 0 ? Math.max(1, Math.ceil(players.length / size)) : 1;
  const groups: T[][] = Array.from({ length: count }, () => []);
  const list = [...players].sort((a, b) => b.skill - a.skill || a.id.localeCompare(b.id));
  list.forEach((p, i) => {
    const round = Math.floor(i / count);
    const k = i % count;
    groups[round % 2 === 0 ? k : count - 1 - k].push(p);
  });
  return groups;
}

// ---------------------------------------------------------------------------------------------
// Class match results for students and the projector (owner, 06/12/2026): each team's mean right
// answers per member, its total right answers and mean stars; the leading team (pickTeamWinner);
// the class's progress. Never a list of who is last: each student only sees their own place.

export interface ClassTeamStat {
  team: TeamId;
  name: string;
  members: number;
  totalCorrect: number;
  meanCorrect: number;
  meanStars: number;
}

export interface ClassStandings {
  /** Both teams, or null when the match is not played in two teams. */
  teams: [ClassTeamStat, ClassTeamStat] | null;
  /** The team ahead (mean right answers, then mean stars), 'draw', or null without teams. */
  leader: TeamId | 'draw' | null;
  /** The whole class: students and right answers. */
  players: number;
  totalCorrect: number;
}

export interface StandingRow {
  id: string;
  team: string | null;
  correct: number;
  stars: number;
}

/** Everyone who played counts, including who left: a team's mean does not change by leaving. */
export function classStandings(rows: StandingRow[]): ClassStandings {
  const totalCorrect = rows.reduce((s, r) => s + r.correct, 0);
  const has = (t: TeamId) => rows.some((r) => r.team === t);
  if (!has('A') || !has('B')) return { teams: null, leader: null, players: rows.length, totalCorrect };
  const stat = (team: TeamId): ClassTeamStat => {
    const list = rows.filter((r) => r.team === team);
    const correct = list.reduce((s, r) => s + r.correct, 0);
    const stars = list.reduce((s, r) => s + r.stars, 0);
    return { team, name: TEAM_NAMES[team], members: list.length, totalCorrect: correct, meanCorrect: correct / list.length, meanStars: stars / list.length };
  };
  const a = stat('A');
  const b = stat('B');
  const tally = (t: ClassTeamStat) => ({ team: t.team, members: t.members, correct: t.totalCorrect, stars: t.meanStars * t.members });
  return { teams: [a, b], leader: pickTeamWinner(tally(a), tally(b)) as TeamId | 'draw', players: rows.length, totalCorrect };
}

/**
 * One student's place in the class (more right answers first, then more stars; equal = same
 * place), out of how many. null when the student is not in the list.
 */
export function classPlace(rows: StandingRow[], id: string): { place: number; of: number } | null {
  const me = rows.find((r) => r.id === id);
  if (!me) return null;
  const ahead = rows.filter((r) => r.correct > me.correct || (r.correct === me.correct && r.stars > me.stars)).length;
  return { place: ahead + 1, of: rows.length };
}

/** "2,5" — a mean for Vietnamese readers (one decimal, a comma). */
export function meanText(n: number): string {
  return (Math.round(n * 10) / 10).toFixed(1).replace('.', ',').replace(/,0$/, '');
}

/**
 * Đua thuyền (owner, 06/12/2026, round 1b) and Câu cá (07/12/2026, round 2) in a class match: the
 * student's result screen says how their team did, never "Bạn – Bot" (there is no bot in a class
 * match). `winner` is the server's verdict once the match is over (else the team ahead now); no team
 * (a class of one): just done, with the game's icon.
 */
export function classTeamOutcome(myTeam: TeamId | null, winner: TeamId | 'draw' | null, ended = true, doneIcon = '🛶'): { icon: string; title: string; mine: string | null } {
  const mine = myTeam ? `Đội của em: ${TEAM_NAMES[myTeam]}` : null;
  if (!myTeam || !winner) return { icon: doneIcon, title: 'Hoàn thành trận lớp!', mine };
  if (winner === 'draw') return { icon: '🤝', title: ended ? 'Hai đội hoà nhau!' : 'Hai đội đang ngang nhau', mine };
  const name = TEAM_NAMES[winner];
  if (winner === myTeam) return { icon: '🏆', title: ended ? `${name} thắng!` : `${name} đang dẫn đầu!`, mine: `${mine} · cả đội giỏi lắm!` };
  return { icon: '🌊', title: ended ? `${name} thắng` : `${name} đang dẫn đầu`, mine: `${mine} · lần sau cố lên nhé!` };
}

/**
 * The tutor's "Trận vừa xong" list (10/12/2026): the students at the top of the class, never who is
 * last. It used to list the first five, which in a class of five or fewer named the last student
 * with their count. Now: at most `max`, and only from the better half (fewer than half the class,
 * so the bottom is never shown, nor guessed in a class of two); nobody with no right answer (or no
 * step, `byStars`); ties at the cut are all left out rather than split. Order: more stars first
 * when `byStars` (Leo núi: steps), then more right answers, then more answered.
 */
export function endedTop<T extends { correct: number; answered: number; stars: number }>(players: T[], { byStars = false, max = 5 } = {}): T[] {
  const key = (p: T) => [byStars ? p.stars : 0, p.correct, p.answered] as const;
  const cmp = (a: T, b: T) => {
    const [x, y] = [key(a), key(b)];
    return y[0] - x[0] || y[1] - x[1] || y[2] - x[2];
  };
  const sorted = [...players].filter((p) => (byStars ? p.stars : p.correct) > 0).sort(cmp);
  const room = Math.min(max, Math.floor((players.length - 1) / 2), sorted.length);
  let n = room;
  // A tie across the cut: leave the whole tie out.
  while (n > 0 && n < sorted.length && cmp(sorted[n - 1], sorted[n]) === 0) n -= 1;
  return sorted.slice(0, n);
}
