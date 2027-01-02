import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import * as E from '../src/engine';
import {
  FIELD_DEFAULT_MINUTES,
  FIELD_TRY_MINUTES,
  fieldClaimAutoTarget,
  fieldClaimPlay,
  fieldClaimStart,
  fieldClaimTargets,
  type FieldAnswer,
} from '../src/engine/fieldclaim';
import { FIELD_CLAIM_TRY_PARAM, GAME_FLAGS, fieldClaimTryAsked, gamesOn, isGameOn } from '../src/config/gameFlags';
import { PLAY_CHOICES, choiceOf, playChoicesOn } from '../src/config/playChoices';
import { LESSON_GAME_ALIASES, lessonGames, normalizeLessonGame, validateLessonInput, validateLessonPatch } from '../src/server/lessons';
import { FIELD_MINUTES_KEY, LESSON_GAME_OPTIONS, fieldClaimLessonOption, lessonFieldMinutes, validateLessonDraft } from '../src/components/flashcard/home-practice/lesson-draft';
import { SESSION_TTL_MS, contextFor, createSessionService, type FinalizeResult, type SessionView } from '../src/server/sessionService';
import {
  FIELD_CLAIM_AHEAD,
  FIELD_CLAIM_MAX_LOG,
  fieldClaimCellOf,
  fieldClaimQuestionSet,
  fieldClaimStartAt,
  fieldClaimTried,
  fieldClaimTryBattle,
} from '../src/server/fieldClaimSession';
import { MemorySessionStore } from '../src/server/sessionStore';
import { BANH_MI_NO_CLASS, FIELD_CLAIM_NO_CLASS, MatchError, createMatchService } from '../src/server/matchService';
import { MemoryMatchStore } from '../src/server/matchStore';
import { MemoryBroadcaster } from '../src/server/matchBroadcast';
import type { LoadedBattle } from '../src/server/battles';
import { ambienceFor, musicFor, surfaceFor } from '../src/engine/audioPlan';
import { aimFor, isFieldTray, matchNow, playHud, withCell } from '../src/components/games/chiemo/fieldClaimPlay';

// Cắm Cờ Đồng Làng (Chiếm Ô, field_claim) PR 3, 19/12/2026: the game registered behind its flag
// (off by default) and run by the server: the server keeps the whole field and the match clock; the
// device only sends answers and the cell it aims at.

const nodeCrypto = createRequire(__filename)('node:crypto') as { randomUUID: () => string };

async function withIds<T>(ids: string[], run: () => Promise<T>): Promise<T> {
  const real = nodeCrypto.randomUUID;
  const queue = [...ids];
  nodeCrypto.randomUUID = () => queue.shift() ?? real();
  try {
    return await run();
  } finally {
    nodeCrypto.randomUUID = real;
  }
}

function battle(gameMode: E.GameMode | undefined, opts: { n?: number; id?: string; fieldMinutes?: unknown; scenario?: 'homework' | 'boat_race' } = {}): LoadedBattle {
  const n = opts.n ?? 12;
  const questions = E.fallbackPayload(Math.min(n, E.FALLBACK_BANK_SIZE), 'chiemo').questions;
  const many = Array.from({ length: n }, (_, i) => ({ ...questions[i % questions.length], id: i + 1 }));
  return {
    id: opts.id ?? `fc-${gameMode ?? 'boss'}`,
    code: 'CHIEMO1',
    topic: 'Đồng làng',
    config: { ...E.DEMO_CONFIG, mode: 'gamified', scenario: opts.scenario ?? 'homework', gameMode, level: 1, classCode: 'L5A', ...(opts.fieldMinutes !== undefined ? { fieldMinutes: opts.fieldMinutes as number } : {}) },
    boss: E.DEMO_BOSS,
    questions: many,
    tutorName: 'Cô Mai',
    tutorId: 't-chiemo',
  };
}

const rightOf = (b: LoadedBattle, q: E.PublicQuestion) => {
  const src = b.questions.find((x) => x.id === E.originalQuestionId(q.id))!;
  return q.options!.indexOf(src.options[src.correct_idx]);
};

function service(b: LoadedBattle) {
  const store = new MemorySessionStore();
  const clock = { t: 9_000_000 };
  const saved: { bossDefeated: boolean; questions: number }[] = [];
  const svc = createSessionService({
    loadBattle: async (id) => (id === b.id ? b : null),
    storeFor: () => store,
    persistResult: async ({ score, ctx }) => {
      saved.push({ bossDefeated: score.bossDefeated, questions: ctx.questions.length });
      return true;
    },
    now: () => clock.t,
  });
  return { svc, clock, saved, store };
}
type Svc = ReturnType<typeof service>;

// ?thu-chiem-o=1 only works while the flag is off; the flag is on since 01/01/2027, so a try turns it
// off just for its start.
const startField = async (s: Svc, b: LoadedBattle, opts: { id?: string; tryField?: boolean } = {}) => {
  if (opts.tryField) GAME_FLAGS.field_claim = false;
  try {
    return await withIds([opts.id ?? 'sess-fc'], () => s.svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: true, ...{ tryFieldClaim: opts.tryField } }));
  } finally {
    GAME_FLAGS.field_claim = true;
  }
};

/** One question: cast, wait, answer (right or not, with an aimed cell). false = the match is over. */
async function step(s: Svc, b: LoadedBattle, token: string, right: boolean, opts: { wait?: number; cell?: unknown } = {}): Promise<{ view: SessionView; after: E.BattleState | null } | false> {
  const v0 = await s.svc.current(token);
  if (v0.state.phase === 'result') return false;
  if (v0.cast?.awaitingCast) await s.svc.ready(token, v0.state.idx);
  const v = await s.svc.current(token);
  if (!v.question) return false;
  s.clock.t += opts.wait ?? 4000;
  const r = rightOf(b, v.question);
  const n = v.question.options?.length ?? 1;
  const res = (await s.svc.act(token, { kind: 'answer', questionId: v.question.id, chosenIdx: right ? r : (r + 1) % n, ...(opts.cell !== undefined ? { cell: opts.cell } : {}) })) as { view: SessionView; afterAnswer: E.BattleState | null };
  s.clock.t += 1000;
  return { view: res.view, after: res.afterAnswer };
}

describe('Chiếm Ô PR 3 (1): registered, flag off', () => {
  it('field_claim is the last game, after banh_mi_shop, shown as Cắm Cờ Đồng Làng (Chiếm ô từ vựng)', () => {
    assert.equal(E.GameMode.FIELD_CLAIM, 'field_claim');
    assert.deepEqual(E.GAME_MODE_IDS.slice(-3, -1), ['banh_mi_shop', 'field_claim']);
    const m = E.GAME_MODES.field_claim;
    assert.equal(m.nameVi, 'Cắm Cờ Đồng Làng');
    assert.equal(m.genre, 'Chiếm ô từ vựng');
    assert.equal(E.isFieldClaimGame('field_claim'), true);
    assert.equal(E.isFieldClaimGame('banh_mi_shop'), false);
  });

  it('the flag is on (01/01/2027): in gamesOn, the Studio, Giao bài and the lesson games', () => {
    assert.equal(GAME_FLAGS.field_claim, true);
    assert.equal(isGameOn(E.GameMode.FIELD_CLAIM), true);
    assert.ok(gamesOn().includes(E.GameMode.FIELD_CLAIM));
    assert.ok(PLAY_CHOICES.some((c) => c.id === 'chiemo' && c.game === E.GameMode.FIELD_CLAIM && !c.asksPlace));
    assert.ok(playChoicesOn().some((c) => c.id === 'chiemo'));
    assert.equal(choiceOf({ scenario: 'homework', mode: 'gamified', gameMode: E.GameMode.FIELD_CLAIM }).choice, 'chiemo', 'on: shown as Chiếm Ô');
    assert.equal(LESSON_GAME_ALIASES.chiemo, 'field_claim');
    assert.ok(lessonGames().includes('field_claim'));
    assert.equal(normalizeLessonGame('chiemo'), 'field_claim');
    assert.equal(normalizeLessonGame('chiemo', [...lessonGames(), 'field_claim']), 'field_claim');
    assert.ok(LESSON_GAME_OPTIONS.some((g) => (g.id as string) === 'chiemo'));
    assert.deepEqual(fieldClaimLessonOption(false), []);
    assert.deepEqual(fieldClaimLessonOption(true), [{ id: 'chiemo', label: 'Cắm Cờ Đồng Làng' }]);
  });

  it('?thu-chiem-o=1 asks to try it only while the flag is off', () => {
    assert.equal(FIELD_CLAIM_TRY_PARAM, 'thu-chiem-o');
    assert.equal(fieldClaimTryAsked('1'), false, 'the flag is on (01/01/2027): nothing to try');
    assert.equal(fieldClaimTryAsked('1', false), true, 'it only worked while the flag was off');
    assert.equal(fieldClaimTryAsked('0'), false);
    assert.equal(fieldClaimTryAsked(null), false);
    assert.equal(fieldClaimTryAsked('1', true), false);
  });

  it('its guide, its sounds and the home card (only with the switch)', () => {
    const guides = JSON.parse(readFileSync('content/game_guides.json', 'utf8')) as { games?: Record<string, unknown> } & Record<string, unknown>;
    const all = (guides.games ?? guides) as Record<string, { goal?: string }>;
    assert.match(all.field_claim?.goal ?? '', /Cắm Cờ Đồng Làng/);
    assert.equal(musicFor('field_claim'), null, 'its own tune in code (fieldClaimMusic.ts), no file');
    assert.equal(ambienceFor('field_claim').synth, 'wind');
    assert.equal(surfaceFor('field_claim'), 'grass');
    const landing = readFileSync('src/components/home/HomePage.tsx', 'utf8');
    assert.match(landing, /!isGameOn\('field_claim'\) && <FieldClaimTryCard/);
    assert.match(landing, /field_claim: \(\) => <FieldClaimCardArt \/>/);
  });
});

describe('Chiếm Ô PR 3 (2): the server keeps the field and the clock', () => {
  it('a match through the session service equals fieldClaimPlay on the same answers (the server replays it)', async () => {
    const b = battle(E.GameMode.FIELD_CLAIM);
    const s = service(b);
    const { token, view } = await startField(s, b, { id: 'sess-replay' });
    assert.ok(view.state.fieldClaim, 'the empty field from the first screen');
    assert.equal(view.state.fieldClaim!.endsAt, FIELD_DEFAULT_MINUTES * 60_000);
    assert.deepEqual(view.fieldClock, { elapsedMs: 0, running: false }, 'the clock waits for the first question');
    const pattern = [true, true, false, true, true, true, false, true, true, false, true, true];
    const answers: FieldAnswer[] = [];
    let startAt: number | null = null;
    for (const right of pattern) {
      const v0 = await s.svc.current(token);
      if (v0.cast?.awaitingCast) await s.svc.ready(token, v0.state.idx);
      startAt ??= s.clock.t;
      const out = await step(s, b, token, right);
      assert.ok(out);
      answers.push({ right, at: s.clock.t - 1000 - startAt });
    }
    const v = await s.svc.current(token);
    const want = fieldClaimPlay(answers, { seed: `${b.id}:0:sess-replay`, level: 1, minutes: FIELD_DEFAULT_MINUTES });
    assert.deepEqual(v.state.fieldClaim!.cells, want.cells);
    assert.deepEqual(v.state.fieldClaim!.answered, want.answered);
    assert.equal(v.state.fieldClaim!.turn, want.turn);
    assert.ok(v.fieldClock!.running);
    assert.equal(v.state.hp, view.state.hp, 'no classic HP lost on a wrong answer');
  });

  it('the device never sends the field: only its answer and the aimed cell; a cell against the rules is replaced by the server', async () => {
    const b = battle(E.GameMode.FIELD_CLAIM);
    const s = service(b);
    const { token } = await startField(s, b, { id: 'sess-cell' });
    const start = fieldClaimStart({ teams: 2 });
    // Bạn Máy's home (35) is never allowed: the server picks its own cell.
    const a = await step(s, b, token, true, { cell: 35 });
    assert.ok(a && a.after);
    const mine = a.after.fieldClaim!.last.find((m) => m.team === 0)!;
    assert.equal(mine.cell, fieldClaimAutoTarget(start, 0));
    const rec = await s.store.get('sess-cell');
    const entry = rec!.log.filter((e) => e.t === 'answer').at(-1)!;
    assert.equal('cell' in entry ? entry.cell : undefined, 35, 'the log keeps what was sent; every replay checks it again');
    // An allowed cell that is not the game's own pick is honoured.
    const now = a.after.fieldClaim!;
    const allowed = fieldClaimTargets(now, 0);
    const other = allowed.find((c) => c !== fieldClaimAutoTarget(now, 0))!;
    const b2 = await step(s, b, token, true, { cell: other });
    assert.ok(b2 && b2.after);
    assert.equal(b2.after.fieldClaim!.last.find((m) => m.team === 0)!.cell, other);
    // Junk is dropped before the log.
    await step(s, b, token, true, { cell: 'abc' });
    const rec2 = await s.store.get('sess-cell');
    const last = rec2!.log.filter((e) => e.t === 'answer').at(-1)!;
    assert.equal('cell' in last, false);
    assert.equal(fieldClaimCellOf(7), 7);
    assert.equal(fieldClaimCellOf('12'), 12);
    for (const bad of [-1, 36, 2.5, 'x', null, undefined]) assert.equal(fieldClaimCellOf(bad), undefined);
  });

  it('no question count ahead: question i comes from the seed when needed; the list never runs out before the time', async () => {
    const b = battle(E.GameMode.FIELD_CLAIM, { n: 3 });
    const s = service(b);
    const { token } = await startField(s, b, { id: 'sess-many' });
    const ids: number[] = [];
    for (let i = 0; i < 20; i++) {
      const v0 = await s.svc.current(token);
      if (v0.cast?.awaitingCast) await s.svc.ready(token, v0.state.idx);
      const v = await s.svc.current(token);
      ids.push(v.question!.id);
      assert.equal(v.totalQuestions, i + FIELD_CLAIM_AHEAD, 'a few questions past the answers, never the whole match');
      assert.ok(await step(s, b, token, i % 3 !== 2));
    }
    assert.equal(new Set(ids.map(E.originalQuestionId)).size, 3, 'the 3 questions again and again');
    assert.ok(ids.some((id) => id > E.REVIEW_ID_STEP), 'repeats are copies with ids of their own');
    assert.equal((await s.svc.current(token)).state.phase, 'playing', '20 answers in, the match goes on');
    // Prefix-stable: a longer list only adds questions at its end.
    const short = fieldClaimQuestionSet(b.questions, 'seed-x', 7).map((q) => q.id);
    const long = fieldClaimQuestionSet(b.questions, 'seed-x', 30).map((q) => q.id);
    assert.deepEqual(long.slice(0, 7), short);
  });

  it('time up on the server clock: the match ends with the field as it is, an answer after it is refused', async () => {
    const b = battle(E.GameMode.FIELD_CLAIM, { fieldMinutes: 5 });
    const s = service(b);
    const { token } = await startField(s, b, { id: 'sess-time' });
    for (let i = 0; i < 6; i++) assert.ok(await step(s, b, token, true));
    const v0 = await s.svc.current(token);
    if (v0.cast?.awaitingCast) await s.svc.ready(token, v0.state.idx);
    const open = await s.svc.current(token);
    s.clock.t += 5 * 60_000;
    const over = await s.svc.current(token);
    assert.equal(over.state.phase, 'result');
    assert.equal(over.state.fieldClaim!.ending!.reason, 'time');
    await assert.rejects(s.svc.act(token, { kind: 'answer', questionId: open.question!.id, chosenIdx: 0 }), (e: unknown) => (e as { status?: number }).status === 409);
    const fin = await s.svc.finalize(token);
    assert.equal(fin.flagged, false);
    assert.equal(fin.fieldClaim?.reason, 'time');
    assert.equal(fin.fieldClaim?.answered, 6);
    assert.equal(fin.fieldClaim?.minutes, 5);
    assert.equal(s.saved.length, 1);
    assert.equal(s.saved[0].questions, 6, 'scored on the questions actually answered');
  });
});

describe('Chiếm Ô PR 3 (3): the length from Giao bài (5/10/15/30, default 10), the try always 5', () => {
  it('the battle length: 5/10/15/30 kept, anything else and missing = 10, a try = 5', async () => {
    for (const [given, want] of [[5, 5], [15, 15], [30, 30], [7, 10], ['30', 10], [undefined, 10]] as const) {
      const b = battle(E.GameMode.FIELD_CLAIM, { fieldMinutes: given, id: `fc-len-${String(given)}` });
      const s = service(b);
      const { view } = await startField(s, b, { id: `sess-len-${String(given)}` });
      assert.equal(view.state.fieldClaim!.endsAt, want * 60_000, String(given));
    }
    const b = battle(E.GameMode.BOSS_RAID, { fieldMinutes: 30 });
    const s = service(b);
    const { view } = await startField(s, b, { tryField: true, id: 'sess-len-try' });
    assert.equal(view.state.fieldClaim!.endsAt, FIELD_TRY_MINUTES * 60_000);
    assert.equal(fieldClaimTryBattle(b).config.fieldMinutes, 5);
  });

  it('Giao bài keeps the choice in settings.extra (no new column); the server checks it', () => {
    assert.equal(FIELD_MINUTES_KEY, 'fieldMinutes');
    assert.equal(lessonFieldMinutes(undefined), 10, 'lessons given before: 10 minutes');
    assert.equal(lessonFieldMinutes({ extra: { fieldMinutes: 15 } }), 15);
    assert.equal(lessonFieldMinutes({ extra: { fieldMinutes: 45 } }), 10);
    const body = { title: 'Bài 1', topicId: 'gia-dinh', topicName: 'Gia đình', game: 'practice', words: [{ id: 'a', en: 'cat', vi: 'mèo' }], settings: { roundSize: 10, direction: 'en-vi', extra: { fieldMinutes: 30 } } };
    assert.equal(validateLessonInput(body).ok, true);
    const bad = validateLessonInput({ ...body, settings: { ...body.settings, extra: { fieldMinutes: 31 } } });
    assert.equal(bad.ok, false);
    assert.deepEqual(bad.ok ? [] : bad.issues.map((i) => i.field), ['settings.extra.fieldMinutes']);
    assert.equal(validateLessonPatch({ settings: { extra: { fieldMinutes: 'mười' } } }).ok, false);
    assert.equal(validateLessonPatch({ settings: { extra: { fieldMinutes: 5 } } }).ok, true);
    const draft = { classId: 'c1', title: 'Bài', topicId: 'gia-dinh', words: [{ id: 'a', en: 'cat', vi: 'mèo' }], gameId: 'practice' };
    assert.equal(validateLessonDraft(draft).ok, true, 'other games: unchanged');
  });
});

describe('Chiếm Ô PR 3 (4): a session of at least 35 minutes, every limit on the way', () => {
  it('the token lives 24 h; a 30-minute match writes more than the 200 entries of other games', async () => {
    assert.ok(SESSION_TTL_MS >= 35 * 60_000);
    assert.ok(FIELD_CLAIM_MAX_LOG >= 2 * Math.ceil((30 * 60) / 1.5));
    const b = battle(E.GameMode.FIELD_CLAIM, { fieldMinutes: 30 });
    const s = service(b);
    const { token } = await startField(s, b, { id: 'sess-long' });
    // All wrong: the student never grows, so the match can only end by its time (no early end).
    for (let i = 0; i < 110; i++) assert.ok(await step(s, b, token, false, { wait: 3000 }), `answer ${i + 1}`);
    const rec = await s.store.get('sess-long');
    assert.ok(rec!.log.length > 200, `${rec!.log.length} entries`);
    s.clock.t = rec!.startedAt + 34 * 60_000;
    const late = await s.svc.current(token);
    assert.equal(late.state.phase, 'result', 'the 30 minutes are over: the server ended it');
    const fin = await s.svc.finalize(token);
    assert.equal(fin.flagged, false);
    assert.equal(fin.fieldClaim?.answered, 110);
    assert.equal(fin.fieldClaim?.minutes, 30);
  });
});

describe('Chiếm Ô PR 3 (5): the connection drops, the server clock runs on', () => {
  it('back with the same token: the same field, the time gone is not given back, play goes on', async () => {
    const b = battle(E.GameMode.FIELD_CLAIM);
    const s = service(b);
    const { token } = await startField(s, b, { id: 'sess-drop' });
    for (let i = 0; i < 5; i++) assert.ok(await step(s, b, token, true));
    const before = await s.svc.current(token);
    s.clock.t += 90_000;
    const back = await s.svc.current(token);
    assert.deepEqual(back.state.fieldClaim!.cells, before.state.fieldClaim!.cells, 'the field as the server kept it');
    assert.equal(back.fieldClock!.elapsedMs - before.fieldClock!.elapsedMs, 90_000, 'the 90 s away count');
    assert.equal(back.state.fieldClaim!.endsAt, before.state.fieldClaim!.endsAt);
    assert.equal(back.state.phase, 'playing');
    const more = await step(s, b, token, true);
    assert.ok(more && more.after);
    assert.equal(more.after.fieldClaim!.answered[0], 6);
    assert.equal(fieldClaimStartAt({ log: [{ t: 'flow', flow: 'cast', at: 1 }], startedAt: 1 }), null);
    assert.equal(fieldClaimStartAt({ log: [{ t: 'flow', flow: 'cast', at: 1 }, { t: 'ready', qid: 3, at: 50 }], startedAt: 1 }), 50);
    assert.equal(fieldClaimStartAt({ log: [], startedAt: 7 }), 7);
  });
});

describe('Chiếm Ô PR 3 (6): no class match', () => {
  function classSetup(b: LoadedBattle) {
    const sess = service(b);
    const match = createMatchService({
      store: new MemoryMatchStore(),
      broadcaster: new MemoryBroadcaster(),
      now: () => sess.clock.t,
      throttleMs: 0,
      loadBattle: async (id) => (id === b.id ? b : null),
      session: (token) => sess.svc.student(token),
    });
    return { sess, match };
  }
  const refused = (e: unknown) => e instanceof MatchError && e.status === 409 && e.extra?.code === 'chiem-o-no-class' && e.message === FIELD_CLAIM_NO_CLASS.message;

  it('the tutor cannot open a class match for it (409 chiem-o-no-class)', async () => {
    assert.equal(FIELD_CLAIM_NO_CLASS.code, 'chiem-o-no-class');
    assert.notEqual(FIELD_CLAIM_NO_CLASS.code, BANH_MI_NO_CLASS.code);
    const b = battle(E.GameMode.FIELD_CLAIM);
    await assert.rejects(classSetup(b).match.create(b.tutorId!, b.id), refused);
  });

  it('a session tried as Chiếm Ô cannot join a class match; a plain one still can', async () => {
    const b = battle(E.GameMode.TUG_OF_WAR);
    const { sess, match } = classSetup(b);
    await match.create(b.tutorId!, b.id);
    const tried = await startField(sess, b, { tryField: true, id: 'sess-class-try' });
    await assert.rejects(match.join(tried.token), refused);
    const plain = await withIds(['sess-class-plain'], () => sess.svc.start({ battleId: b.id, variant: null, nickname: 'Bống', avatar: '🐰', studentKey: 'k-bong', castFlow: true }));
    assert.ok(await match.join(plain.token));
  });
});

describe('Chiếm Ô PR 3 (7): the mark in the log, never paid twice', () => {
  it('a tried session carries the mark; a second finalize answers the stored result', async () => {
    const b = battle(E.GameMode.BOSS_RAID);
    const s = service(b);
    const { token } = await startField(s, b, { tryField: true, id: 'sess-twice' });
    const rec = await s.store.get('sess-twice');
    assert.equal(fieldClaimTried(rec!), true);
    assert.equal(fieldClaimTried({ log: [{ t: 'flow', flow: 'cast', at: 1, banhMi: 1 }] }), false);
    for (let i = 0; i < 4; i++) assert.ok(await step(s, b, token, true));
    s.clock.t += FIELD_TRY_MINUTES * 60_000;
    const first: FinalizeResult = await s.svc.finalize(token);
    const second: FinalizeResult = await s.svc.finalize(token);
    assert.equal(first.fieldClaim?.answered, 4);
    assert.deepEqual(second.fieldClaim, first.fieldClaim);
    assert.equal(s.saved.length, 1, 'stored once');
    const plain = await withIds(['sess-plain-boss'], () => s.svc.start({ battleId: b.id, variant: null, nickname: 'Bống', avatar: '🐰', studentKey: 'k-bong', castFlow: true }));
    assert.equal(plain.view.state.fieldClaim, undefined, 'without the switch: the battle as it is');
    assert.equal(plain.view.fieldClock, undefined);
  });
});

describe('Chiếm Ô PR 3 (8): the other games are not touched', () => {
  it('no field, no clock, no cell for the 7 other games; their context as before', async () => {
    const others = E.GAME_MODE_IDS.filter((g) => g !== E.GameMode.FIELD_CLAIM);
    assert.equal(others.length, 8);
    for (const g of [...others, undefined]) {
      const b = battle(g, { n: 15 });
      const ctx = contextFor(b, null, 'sess-other');
      assert.equal(ctx.fieldClaim, undefined, String(g));
      const s = service(b);
      const { view } = await withIds([`sess-o-${String(g)}`], () => s.svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: true }));
      assert.equal(view.state.fieldClaim, undefined, String(g));
      assert.equal(view.fieldClock, undefined, String(g));
    }
  });

  it('a cell sent to another game is ignored: the same state as without it', () => {
    const b = battle(E.GameMode.TUG_OF_WAR, { n: 6 });
    const ctx = contextFor(b, null, 'sess-tug');
    const q = ctx.questions[0];
    const plain = E.rebuildSession(ctx, 1000, [{ t: 'answer', qid: q.id, chosen: q.correct_idx, at: 5000 }]);
    const withCellLog = E.rebuildSession(ctx, 1000, [{ t: 'answer', qid: q.id, chosen: q.correct_idx, at: 5000, cell: 7 }]);
    assert.deepEqual(withCellLog.state, plain.state);
  });
});

describe('Chiếm Ô PR 3 (9): the device side (pure)', () => {
  it('the clock is the server\'s, carried on by the device; the HUD and the aim', () => {
    assert.equal(matchNow(null, 5000), 0);
    assert.equal(matchNow({ elapsedMs: 1000, running: false, heardAt: 10 }, 9999), 1000);
    assert.equal(matchNow({ elapsedMs: 1000, running: true, heardAt: 10 }, 510), 1500);
    const f = fieldClaimStart({ teams: 2, minutes: 5 });
    const hud = playHud(f, 4 * 60_000 + 30_000);
    assert.equal(hud.decider, true);
    assert.equal(hud.over, false);
    assert.equal(playHud(f, 5 * 60_000).over, true);
    assert.equal(aimFor(f, 35), fieldClaimAutoTarget(f, 0), 'a cell not allowed: the game\'s own pick');
    const ok = fieldClaimTargets(f, 0)[0];
    assert.equal(aimFor(f, ok), ok);
    assert.deepEqual(withCell({ chosenIdx: 1 }, 6), { chosenIdx: 1, cell: 6 });
    assert.deepEqual(withCell({ chosenIdx: 1 }, null), { chosenIdx: 1 });
    assert.equal(isFieldTray({ type: 'mcq', options: ['a', 'b', 'c', 'd'] }), true);
    assert.equal(isFieldTray({ type: 'cloze', options: [] }), false);
  });

  it('nothing imports from _canh-viet-nam', () => {
    for (const f of ['FieldClaimBattle.tsx', 'FieldClaimScreens.tsx', 'FieldClaimTryCard.tsx', 'FieldClaimCardArt.tsx', 'fieldClaimPlay.ts']) {
      const src = readFileSync(`src/components/games/chiemo/${f}`, 'utf8');
      assert.ok(!/from ['"][^'"]*_canh-viet-nam/.test(src), f);
    }
  });
});

// ------------------------------------------------------------------------------------------ PR 3b

import { assessTimings, type AnswerTiming } from '../src/engine/anticheat';
import { FIELD_BURST_FAST, FIELD_BURST_WINDOW, FIELD_FAST_MIN, FIELD_FAST_SHARE, fieldClaimVerdict } from '../src/server/fieldClaimSession';
import { playableMatchGame, withPlayableGame } from '../src/config/gameFlags';

const t = (ms: number, timedOut = false): AnswerTiming => ({ questionId: 1, elapsedMs: ms, minPlausibleMs: 1500, timedOut });
const slow = (n: number) => Array.from({ length: n }, () => t(4000));
const quick = (n: number) => Array.from({ length: n }, () => t(600));

describe('Chiếm Ô PR 3b (1): too fast by share or burst, not by 3 in a whole match', () => {
  it('the rule\'s numbers', () => {
    assert.deepEqual([FIELD_FAST_MIN, FIELD_FAST_SHARE, FIELD_BURST_WINDOW, FIELD_BURST_FAST], [3, 0.3, 10, 6]);
  });

  it('a long honest match with a few quick taps spread out: not flagged here (the short games\' rule would flag it)', () => {
    const match: AnswerTiming[] = [];
    for (let i = 0; i < 200; i++) match.push(i % 20 === 7 ? t(600) : t(4000));
    assert.equal(fieldClaimVerdict(match).flagged, false, '10 quick of 200, never more than 1 in 10 in a row');
    assert.equal(assessTimings(match).flagged, true, 'the shared rule is unchanged for every other game');
  });

  it('flagged at 3 or more AND 30 % or more of the real answers', () => {
    assert.equal(fieldClaimVerdict([...quick(3), ...slow(7)]).flagged, true, '3 of 10 = 30 %');
    assert.equal(fieldClaimVerdict([...quick(3), ...slow(8)]).flagged, false, '3 of 11 < 30 %, no burst');
    assert.equal(fieldClaimVerdict([...quick(2), ...slow(2)]).flagged, false, '50 % but only 2');
    assert.equal(fieldClaimVerdict([...quick(3), ...Array.from({ length: 20 }, () => t(0, true))]).flagged, true, 'time-outs do not water it down');
  });

  it('a burst: 6 in any 10 in a row, even inside a long honest match', () => {
    const burst = [...slow(100), ...quick(3), t(4000), ...quick(3), ...slow(100)];
    assert.equal(fieldClaimVerdict(burst).flagged, true);
    assert.match(fieldClaimVerdict(burst).reasons.join(' '), /6 trong 10/);
    const spread = [...slow(100), ...quick(3), ...slow(10), ...quick(2), ...slow(100)];
    assert.equal(fieldClaimVerdict(spread).flagged, false, '5 quick, never 6 in 10 in a row');
  });

  it('answered before shown, or 5+ answers under 1 s on average: flagged as everywhere', () => {
    assert.equal(fieldClaimVerdict([t(-5), ...slow(50)]).flagged, true);
    assert.equal(fieldClaimVerdict(Array.from({ length: 5 }, () => ({ ...t(900), minPlausibleMs: 500 }))).flagged, true);
  });

  it('through the service: a 30-minute-long kind of match with a few honest quick taps is saved, not flagged', async () => {
    const b = battle(E.GameMode.FIELD_CLAIM, { fieldMinutes: 30 });
    const s = service(b);
    const { token } = await startField(s, b, { id: 'sess-quick-taps' });
    for (let i = 0; i < 60; i++) assert.ok(await step(s, b, token, false, { wait: i % 15 === 4 ? 1000 : 3500 }));
    s.clock.t += 31 * 60_000;
    const fin = await s.svc.finalize(token);
    assert.equal(fin.flagged, false, JSON.stringify(fin));
    assert.equal(fin.fieldClaim?.answered, 60);
  });
});

/** One service and one store for several battles at once. */
function sharedService(bs: LoadedBattle[]) {
  const store = new MemorySessionStore();
  const clock = { t: 9_000_000 };
  const svc = createSessionService({
    loadBattle: async (id) => bs.find((b) => b.id === id) ?? null,
    storeFor: () => store,
    persistResult: async () => true,
    now: () => clock.t,
  });
  return { svc, clock, saved: [] as { bossDefeated: boolean; questions: number }[], store };
}

describe('Chiếm Ô PR 3b (2): a field_claim session side by side with every other game', () => {
  const others: (E.GameMode | undefined)[] = [...E.GAME_MODE_IDS.filter((g) => g !== E.GameMode.FIELD_CLAIM), undefined];

  for (const g of others) {
    it(`${g ?? 'Đấu Boss (no game)'}: the same result alone and next to a Chiếm Ô match`, async () => {
      const other = battle(g, { n: 15, id: `iso-${g ?? 'boss'}`, scenario: g === E.GameMode.KAYAK_RUSH_3D ? 'boat_race' : 'homework' });
      const field = battle(E.GameMode.FIELD_CLAIM, { id: 'iso-field' });
      const pattern = (i: number) => i % 3 !== 1;
      // Cờ vua on since 01/01/2027: its battle would need a move after each answer, so it keeps the
      // classic battle it played here before (the flag off for its start).
      const startOther = async (s: Svc) => {
        if (g === E.GameMode.CHESS) GAME_FLAGS.chess = false;
        try {
          return await withIds([`iso-o-${g ?? 'boss'}`], () => s.svc.start({ battleId: other.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: true }));
        } finally {
          GAME_FLAGS.chess = true;
        }
      };

      // Side by side: one answer of the other game, then one of Chiếm Ô; the clock moves the field's steps.
      const both = sharedService([other, field]);
      const o1 = await startOther(both);
      const f1 = await startField(both, field, { id: 'iso-f' });
      const fieldDeltas: number[] = [];
      for (let i = 0; i < 40; i++) {
        const done = !(await step(both, other, o1.token, pattern(i)));
        const before = both.clock.t;
        await step(both, field, f1.token, pattern(i + 1));
        fieldDeltas.push(both.clock.t - before);
        if (done) break;
      }
      const sideBySide = { view: (await both.svc.current(o1.token)).state, fin: await both.svc.finalize(o1.token).catch((e: Error) => e.message) };

      // Alone: the same answers at the same times, nothing else on the server.
      const alone = sharedService([other]);
      const o2 = await startOther(alone);
      for (let i = 0; i < fieldDeltas.length; i++) {
        await step(alone, other, o2.token, pattern(i));
        alone.clock.t += fieldDeltas[i];
      }
      const lone = { view: (await alone.svc.current(o2.token)).state, fin: await alone.svc.finalize(o2.token).catch((e: Error) => e.message) };

      assert.deepEqual(sideBySide, lone);
      assert.equal(sideBySide.view.fieldClaim, undefined);
      const fieldView = await both.svc.current(f1.token);
      assert.ok(fieldView.state.fieldClaim, 'and the Chiếm Ô match kept its own field');
    });
  }
});

describe('Chiếm Ô PR 3b (3): flag off, the game shows nowhere', () => {
  it('home (trang bìa): a "Sắp có" card while off (never a link); its try card only with ?thu-chiem-o=1', () => {
    const landing = readFileSync('src/components/home/HomePage.tsx', 'utf8');
    assert.match(readFileSync('src/components/home/homeData.ts', 'utf8'), /PLAY_CHOICES\.filter\(\(c\) => c\.game\)\.map[\s\S]*on: open\.has\(c\.id\)/);
    assert.match(landing, /\{!isGameOn\('field_claim'\) && <FieldClaimTryCard /);
    const card = readFileSync('src/components/games/chiemo/FieldClaimTryCard.tsx', 'utf8');
    assert.match(card, /if \(!asked\) return null;/);
    assert.equal(fieldClaimTryAsked(null), false);
  });

  it('Giao bài: not offered, and the server refuses a lesson that names it (on since 01/01/2027: offered)', () => {
    assert.ok(LESSON_GAME_OPTIONS.some((g) => (g.id as string) === 'chiemo'));
    const off = lessonGames().filter((g) => g !== 'field_claim');
    const body = { title: 'Bài 1', topicId: 'gia-dinh', topicName: 'Gia đình', words: [{ id: 'a', en: 'cat', vi: 'mèo' }], settings: { roundSize: 10, direction: 'en-vi' } };
    for (const game of ['chiemo', 'field_claim']) {
      const made = validateLessonInput({ ...body, game }, off);
      assert.equal(made.ok, false, game);
      assert.deepEqual(made.ok ? [] : made.issues.map((i) => i.field), ['game']);
      assert.equal(validateLessonPatch({ game }, off).ok, false, game);
    }
  });

  it('class match: a room never plays it, a saved battle with it plays the classic battle', () => {
    assert.equal(playableMatchGame('field_claim'), 'field_claim', 'on since 01/01/2027; the class match is still refused (409, PR 3 (6))');
    assert.equal(withPlayableGame({ gameMode: E.GameMode.FIELD_CLAIM, scenarioKey: 'x' }).gameMode, E.GameMode.FIELD_CLAIM, 'on since 01/01/2027');
    assert.ok(playChoicesOn().some((c) => c.game === E.GameMode.FIELD_CLAIM));
  });
});
