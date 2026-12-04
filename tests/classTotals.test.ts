import { describe, it } from 'node:test';
import * as assert from 'node:assert';
import * as E from '../src/engine';
import { createSessionService } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import type { LoadedBattle } from '../src/server/battles';

// Owner, 04/12/2026: every student of one class match has the same total of questions (the river's
// finish), whatever their level, accuracy or join time — 10 / 20 / 30 minutes, small and large
// battles (30 minutes with 60+ questions keeps its 8–9 per stage: 48–54, the same for everyone).

const T0 = 50_000_000;

function battle(n: number): LoadedBattle {
  const questions = E.fallbackPayload(n, 'totals').questions.map((q, i) => ({ ...q, id: i + 1, difficulty: (['easy', 'medium', 'hard'] as const)[i % 3] }));
  return { id: `b-${n}`, code: 'TOTALS', topic: 'Totals', config: { ...E.DEMO_CONFIG, mode: 'standard', classCode: 'L5A' }, boss: E.DEMO_BOSS, questions, tutorName: 'Cô Lan' };
}

async function totalsFor(minutes: E.MatchMinutes, n: number, seedKey: string, extended = false) {
  const len = E.matchLength(minutes)!;
  const time: E.MatchTime = { status: 'running', startedAt: T0, pausedAt: null, pausedMs: 0, endedAt: null, stageMs: len.stageMs, coreStages: len.coreStages, extraStages: 2, extended };
  let clock = T0 - 1000;
  const b = battle(n);
  const store = new MemorySessionStore();
  // Different skills → different personal levels (different questions), same schedule.
  const skills: Record<string, number> = {};
  const svc = createSessionService({
    loadBattle: async (id) => (id === b.id ? b : null),
    storeFor: () => store,
    persistResult: async () => 'skipped',
    classSchedule: async (_id, sessionId) => ({ time, seedKey, skill: skills[sessionId] ?? 0.6 }),
    now: () => clock,
  });
  const join = async (name: string, skill: number) => {
    const { token } = await svc.start({ battleId: b.id, variant: null, nickname: name, avatar: '🦊', studentKey: `k-${name}` });
    const sid = (await svc.student(token)).id;
    skills[sid] = skill;
    const rec = (await store.get(sid))!;
    await store.update({ ...rec, matchId: 'm1' }, rec.version);
    return token;
  };
  const early = [await join('An', 0.95), await join('Bình', 0.2), await join('Chi', 0.6)];
  // A latecomer, well into stage 2.
  clock = T0 + len.stageMs + 30_000;
  const late = await join('Dũng', 0.5);
  const totals = [];
  for (const t of [...early, late]) totals.push((await svc.current(t)).totalQuestions);
  const expected = E.classQuestionTotal({ time, plan: E.schedulePlanFor(time, seedKey, n), studentId: 'any', level: 3 });
  return { totals, expected };
}

describe('class match: one total of questions for the whole class', () => {
  for (const minutes of E.MATCH_MINUTES) {
    for (const n of [8, 20, 45, 80]) {
      it(`${minutes} min, battle of ${n} questions`, async () => {
        for (const seedKey of ['s-1', 's-2', 's-3']) {
          const { totals, expected } = await totalsFor(minutes, n, seedKey);
          assert.ok(totals.every((x) => x === expected), `${seedKey}: ${totals.join(',')} vs ${expected}`);
          if (!(minutes === 30 && n >= 60)) assert.strictEqual(expected, { 10: 15, 20: 30, 30: 42 }[minutes]);
          else assert.ok(expected >= 48 && expected <= 54, `${expected}`);
          const ext = await totalsFor(minutes, n, seedKey, true);
          assert.ok(ext.totals.every((x) => x === ext.expected) && ext.expected > expected, 'after "Thêm giờ" everyone gets the same, larger total');
        }
      });
    }
  }
});
