// Chơi một mình từ Bài, PR S3 (docs/choi-mot-minh-ke-hoach.md, Q9 đã duyệt 19/12/2026): where a
// lesson attempt came from, counted apart for the tutor's home-practice report. Pure and
// client-safe (the server's results route uses it too, src/server/lessonSources.ts).
//   - home: Luyện nhanh (flash cards on the student's device);
//   - class: a class match tied to the lesson;
//   - room: Đấu với bạn (1-1 room);
//   - solo: Chơi một mình (the lesson's hidden battle, PR S1/S2). Shown as
//     "Chơi một mình · <game>" in the report (Q9).
// Counting apart changes no existing number: totals still count every attempt, as before, and the
// class leaderboard (battle_results) never sees a lesson attempt.

export const ATTEMPT_SOURCES = ['home', 'class', 'room', 'solo'] as const;
export type AttemptSource = (typeof ATTEMPT_SOURCES)[number];
export type AttemptSourceCounts = Record<AttemptSource, number>;

/** One game played alone by a student, with how many attempts. */
export interface SoloGameCount {
  game: string;
  attempts: number;
}

export const SOLO_SOURCE_LABEL = 'Chơi một mình';

const SOLO_GAME_NAMES: Readonly<Record<string, string>> = {
  word_arena: 'Võ Đài Từ Vựng',
  banh_mi_shop: 'Quán Bánh Mì Từ Vựng',
  field_claim: 'Cắm Cờ Đồng Làng',
  // Cờ vua (PR 5a).
  chess: 'Cờ vua',
};

export function emptySourceCounts(): AttemptSourceCounts {
  return { home: 0, class: 0, room: 0, solo: 0 };
}

/** A stored source, read the way the database store reads it: anything unknown is 'home'. */
export function attemptSourceOf(raw: unknown): AttemptSource {
  return (ATTEMPT_SOURCES as readonly unknown[]).includes(raw) ? (raw as AttemptSource) : 'home';
}

/** Attempts per source; every attempt lands in exactly one source. */
export function countAttemptSources(attempts: readonly { source?: unknown }[]): AttemptSourceCounts {
  const counts = emptySourceCounts();
  for (const a of attempts) counts[attemptSourceOf(a.source)]++;
  return counts;
}

/** The game's name for the report ("Võ Đài Từ Vựng"…); an unknown id is shown as it is. */
export function soloGameName(game: string): string {
  return SOLO_GAME_NAMES[game] ?? game;
}

/** Q9: "Chơi một mình · Võ Đài Từ Vựng (2 lượt) · Cắm Cờ Đồng Làng (1 lượt)"; '' with none. */
export function soloReportLabel(games: readonly SoloGameCount[]): string {
  const shown = games.filter((g) => g.attempts > 0);
  if (!shown.length) return '';
  return [SOLO_SOURCE_LABEL, ...shown.map((g) => `${soloGameName(g.game)} (${g.attempts} lượt)`)].join(' · ');
}

/** `sources` from the results API, or undefined when absent or malformed (an older server). */
export function mapApiSourceCounts(raw: unknown): AttemptSourceCounts | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const o = raw as Record<string, unknown>;
  const counts = emptySourceCounts();
  for (const s of ATTEMPT_SOURCES) {
    const n = o[s];
    if (n === undefined) continue;
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return undefined;
    counts[s] = Math.floor(n);
  }
  return counts;
}

/** `soloGames` from the results API: well-formed entries only, most attempts first. */
export function mapApiSoloGames(raw: unknown): SoloGameCount[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: SoloGameCount[] = [];
  for (const g of raw) {
    if (!g || typeof g !== 'object') continue;
    const o = g as Record<string, unknown>;
    if (typeof o.game !== 'string' || !o.game.trim()) continue;
    if (typeof o.attempts !== 'number' || !Number.isFinite(o.attempts) || o.attempts < 1) continue;
    out.push({ game: o.game.trim(), attempts: Math.floor(o.attempts) });
  }
  return out.sort((a, b) => b.attempts - a.attempts || a.game.localeCompare(b.game));
}
