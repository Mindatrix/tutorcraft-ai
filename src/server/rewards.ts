import { isDemoBattleId } from '../engine';
import { answerCoins as coinRule } from '../engine/coins';
import { MemoryCoinStore, SupabaseCoinStore } from './coinStore';
import { RewardError, createRewardService, type AnswerReward, type RewardService } from './rewardService';
import { SessionError, type AnswerPrefetch } from './sessionService';
import { serverSupabase } from './supabase-server';

// Wiring for C4 coins: the Supabase ledger (coin_apply) and the student's session.

let service: RewardService | null | undefined;

/** null when Supabase is not configured (demo / local without a database): coins are off. */
export function rewards(): RewardService | null {
  if (service !== undefined) return service;
  const db = serverSupabase();
  service = db ? createRewardService({ coins: new SupabaseCoinStore(db) }) : null;
  return service;
}

// Demo sessions (`demo-*`) live in memory, so their coins do too: the demo still shows coins and can
// buy hints, but nothing reaches coin_wallets / coin_ledger in the real database.
const DEMO_MAX_ROWS = 20_000;
let demoStore: MemoryCoinStore | null = null;
let demoService: RewardService | null = null;

export function demoRewards(): RewardService {
  if (!demoService || !demoStore || demoStore.rows.length > DEMO_MAX_ROWS) {
    demoStore = new MemoryCoinStore();
    demoService = createRewardService({ coins: demoStore });
  }
  return demoService;
}

/** The coin service for a session's battle: in memory for the demo, the Supabase ledger otherwise. */
export function rewardsFor(battleId: string): RewardService | null {
  return isDemoBattleId(battleId) ? demoRewards() : rewards();
}

/**
 * The coin step's one read for a right answer (the golden ×2 marker), started by sessions.act in
 * parallel with the answer's write (06/12/2026). undefined on any failure: answerCoins reads again.
 */
export const answerGolden: AnswerPrefetch = async (a) => {
  const svc = rewardsFor(a.battleId);
  if (!svc) return undefined;
  try {
    return await svc.isGolden(a.studentKey, a.sessionId, a.qid);
  } catch {
    return undefined;
  }
};

/** Coins for a graded answer; a coin failure never fails the answer (it is logged and skipped). */
export async function answerCoins(res: {
  battleId: string;
  sessionId: string;
  studentKey: string;
  matchId: string | null;
  scored: { correct: boolean } | null;
  streak: { qid: number; timeMs: number; rightInRow: number } | null;
  /** Read already by answerGolden (in parallel with the write); undefined = read it here. */
  golden?: boolean;
}): Promise<Pick<AnswerReward, 'total' | 'fast' | 'multiplier' | 'golden' | 'awarded' | 'balance'> | null> {
  const svc = rewardsFor(res.battleId);
  if (!svc || !res.scored || !res.streak) return null;
  try {
    const r = await svc.answer({ studentKey: res.studentKey, sessionId: res.sessionId, matchId: res.matchId, qid: res.streak.qid, correct: res.scored.correct, timeMs: res.streak.timeMs, rightInRow: res.streak.rightInRow, golden: res.golden });
    return { total: r.total, fast: r.fast, multiplier: r.multiplier, golden: r.golden, awarded: r.awarded, balance: r.balance };
  } catch (e) {
    console.warn('coins skipped:', (e as Error).message);
    return null;
  }
}

type GradedAnswer = Parameters<typeof answerCoins>[0];

/**
 * Tốc độ trả lời (01/01/2027): the coins a graded answer is worth, worked out here with no database
 * call (the same pure rule), so the reply goes out at once; the coins themselves are added after it
 * (answerCoinsLater, in the route's after()). `awarded` and `balance` are not known yet: the coin
 * store may still cut the amount (per-minute and per-match limits) or refuse a repeat, so this is
 * what the answer earns by the rule, never the balance. The game screens do not show it; the wallet
 * reads the balance from /api/session/coins.
 */
export function answerCoinsQuote(res: GradedAnswer): { total: number; fast: number; multiplier: number; golden: boolean; later: true } | null {
  if (!rewardsFor(res.battleId) || !res.scored || !res.streak) return null;
  const c = coinRule({ correct: res.scored.correct, timeMs: res.streak.timeMs, rightInRow: res.streak.rightInRow, golden: res.scored.correct && res.golden === true });
  return { total: c.total, fast: c.fast, multiplier: c.multiplier, golden: c.golden, later: true };
}

/**
 * The coins of a graded answer, added after the reply (the route's after()). Never throws: a failure
 * is logged with the session and the question. A repeat never adds twice: the coin store keys each
 * answer by session + question (answerRef), and a re-sent answer is refused by the session (409).
 */
export async function answerCoinsLater(res: GradedAnswer): Promise<void> {
  const svc = rewardsFor(res.battleId);
  if (!svc || !res.scored || !res.streak) return;
  try {
    await svc.answer({ studentKey: res.studentKey, sessionId: res.sessionId, matchId: res.matchId, qid: res.streak.qid, correct: res.scored.correct, timeMs: res.streak.timeMs, rightInRow: res.streak.rightInRow, golden: res.golden });
  } catch (e) {
    console.error(`coins not added (session ${res.sessionId}, question ${res.streak.qid}):`, (e as Error).message);
  }
}

export function rewardErrorResponse(e: unknown): Response | null {
  if (e instanceof RewardError) return Response.json({ error: e.message, ...(e.extra ?? {}) }, { status: e.status });
  if (e instanceof SessionError) return Response.json({ error: e.message }, { status: e.status });
  return null;
}
