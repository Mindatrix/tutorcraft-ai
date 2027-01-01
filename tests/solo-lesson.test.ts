import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../src/engine';
import { GAME_FLAGS } from '../src/config/gameFlags';
import { battleFromRow, type LoadedBattle } from '../src/server/battles';
import {
  SOLO_ATTEMPT_MAX,
  SOLO_CLASS_CODE,
  SOLO_GAMES,
  SOLO_MIN_WORDS,
  openSoloBattle,
  persistSoloAttempt,
  soloAccountFor,
  soloAttemptOf,
  soloBattleFromLesson,
  soloGameOf,
  soloWordOf,
  type SoloBattleDraft,
  type SoloBattleStore,
} from '../src/server/soloLesson';
import { COOKIE_NAME, createStudentAccounts, MemoryStudentAccountStore } from '../src/server/studentAccounts';
import { studentLessonRoutes, type LessonRouteDeps, type LessonStores } from '../src/server/lessonRoutes';
import { MemoryHomePracticeSwitch, MemoryLessonStore, MemoryTopicStore } from '../src/server/lessonStoreMemory';
import type { LessonRow } from '../src/server/lessonStore';
import { createSessionService } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import { MatchError, SOLO_NO_CLASS, createMatchService } from '../src/server/matchService';
import { MemoryMatchStore } from '../src/server/matchStore';
import { MemoryBroadcaster } from '../src/server/matchBroadcast';
import { accountKey } from '../src/server/studentLink';
import { fieldClaimBattleMinutes } from '../src/server/fieldClaimSession';

// Chơi một mình từ Bài, PR S1 (docs/choi-mot-minh-ke-hoach.md): a lesson's hidden battle, the
// student route that opens it, the session route's account check, the lesson attempt it saves,
// and what must NOT change (class match refused, no tutor list, no class leaderboard, old games).

const START = Date.parse('2026-12-19T08:00:00.000Z');
const TUTOR = '00000000-0000-4000-8000-00000000000a';
const BASE = 'https://tutorcraft.test';
const words = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: `word ${i}`, vi: `từ ${i}` }));
const send = (path: string, headers: Record<string, string> = {}) => new Request(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: '{}' });
const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) });

const FLAGS = ['word_arena', 'banh_mi_shop', 'field_claim'] as const;
function flagsOn() {
  before(() => FLAGS.forEach((g) => (GAME_FLAGS[g] = true)));
  after(() => FLAGS.forEach((g) => (GAME_FLAGS[g] = false)));
}

const lessonOf = (game: string, n = 6, over: Partial<LessonRow> = {}): LessonRow => ({
  id: 'lesson-1',
  classId: 'class-1',
  tutorId: TUTOR,
  title: 'Bài 1',
  topicId: 'gia-dinh',
  topicName: 'Gia đình',
  game,
  words: words(n),
  settings: { direction: 'en-vi' },
  battleId: null,
  taughtAt: '2026-12-19T08:00:00.000Z',
  archivedAt: null,
  createdAt: '2026-12-19T08:00:00.000Z',
  updatedAt: '2026-12-19T08:00:00.000Z',
  ...over,
});

/** The hidden battle as the database would give it back (battleFromRow, like loadBattle). */
const loaded = (draft: SoloBattleDraft, id = 'solo-battle-1'): LoadedBattle =>
  battleFromRow({ id, raw_input: draft.topic, questions: draft.questions, config: draft.config as unknown as Record<string, unknown>, tutor_id: null, code: null });

function memorySoloBattles() {
  const rows = new Map<string, string>();
  const drafts = new Map<string, SoloBattleDraft>();
  let n = 0;
  const store: SoloBattleStore = {
    async find(lessonId, version) {
      const id = rows.get(`${lessonId}:${version}`);
      return id ? { id } : null;
    },
    async insert(draft) {
      const id = `solo-${++n}`;
      rows.set(`${draft.config.soloLesson.lessonId}:${draft.config.soloLesson.version}`, id);
      drafts.set(id, draft);
      return id;
    },
  };
  return { store, drafts, count: () => n };
}

describe('Chơi một mình S1 (1): the hidden battle of a lesson', () => {
  it('only the three new games (Q1), at least 4 usable words (Q4)', () => {
    for (const g of SOLO_GAMES) assert.ok(soloBattleFromLesson(lessonOf(g)), g);
    for (const g of ['practice', 'boss_raid', 'tug_of_war', 'kayak_rush', 'river_fishing', 'mountain_climb']) assert.equal(soloBattleFromLesson(lessonOf(g)), null, g);
    assert.equal(SOLO_MIN_WORDS, 4);
    assert.equal(soloBattleFromLesson(lessonOf('word_arena', 3)), null);
    assert.ok(soloBattleFromLesson(lessonOf('word_arena', 4)));
    const blanks = lessonOf('word_arena', 3, { words: [...words(3), { id: 'x', en: ' ', vi: 'trống' }] });
    assert.equal(soloBattleFromLesson(blanks), null, 'a word without English is not usable');
  });

  it('one question per word, ids 1..n, the word behind each kept; no 10-question cap (up to 200)', () => {
    const d = soloBattleFromLesson(lessonOf('banh_mi_shop', 200))!;
    assert.equal(d.questions.length, 200);
    assert.deepEqual(d.questions.map((q) => q.id), Array.from({ length: 200 }, (_, i) => i + 1));
    assert.equal(new Set(d.config.soloLesson.wordIds).size, 200);
    for (const q of d.questions) {
      const w = soloWordOf(d.config.soloLesson, q.id)!;
      assert.equal(q.options[q.correct_idx], `từ ${w.slice(1)}`, 'the right option is that word\'s meaning');
    }
  });

  it('same lesson version → the same battle (pure); config: game, gamified, no class, no tutor name', () => {
    const a = soloBattleFromLesson(lessonOf('word_arena'))!;
    assert.deepEqual(soloBattleFromLesson(lessonOf('word_arena')), a);
    assert.equal(a.config.gameMode, E.GameMode.WORD_ARENA);
    assert.equal(a.config.mode, 'gamified');
    assert.equal(a.config.scenario, 'homework');
    assert.equal(a.config.classCode, SOLO_CLASS_CODE);
    assert.equal(a.config.tutorName, '');
    assert.deepEqual({ ...a.config.soloLesson, wordIds: [] }, { lessonId: 'lesson-1', version: '2026-12-19T08:00:00.000Z', wordIds: [] });
    assert.equal('fieldMinutes' in a.config, false);
  });

  it('Chiếm Ô takes the lesson\'s minutes; read back from the row, missing or odd → 10', () => {
    const d = soloBattleFromLesson(lessonOf('field_claim', 6, { settings: { extra: { fieldMinutes: 30 } } }))!;
    assert.equal(d.config.fieldMinutes, 30);
    assert.equal(loaded(d).config.fieldMinutes, 30);
    const none = soloBattleFromLesson(lessonOf('field_claim'))!;
    assert.equal(loaded(none).config.fieldMinutes, undefined);
    assert.equal(fieldClaimBattleMinutes(loaded(none).config), 10);
  });

  it('read back from the database row: soloLesson kept, no tutor, no code', () => {
    const b = loaded(soloBattleFromLesson(lessonOf('word_arena'))!);
    assert.equal(b.tutorId, null);
    assert.equal(b.code, null);
    assert.equal(b.soloLesson?.lessonId, 'lesson-1');
    assert.equal(b.questions.length, 6);
  });

  it('an ordinary battle row reads exactly as before (no soloLesson, its fieldMinutes still dropped)', () => {
    const row = { id: 'b-1', raw_input: 'T', questions: E.fallbackPayload(4, 't').questions, config: { gameMode: 'field_claim', fieldMinutes: 30, classCode: 'L5A' }, tutor_id: TUTOR };
    const b = battleFromRow(row);
    assert.equal('soloLesson' in b, false);
    assert.equal(b.config.fieldMinutes, undefined);
    assert.equal(b.tutorId, TUTOR);
  });

  it('openSoloBattle: found → that id; none → one insert; a second call finds it', async () => {
    const m = memorySoloBattles();
    const d = soloBattleFromLesson(lessonOf('word_arena'))!;
    const id = await openSoloBattle(m.store, d);
    assert.equal(await openSoloBattle(m.store, d), id);
    assert.equal(m.count(), 1);
    const failing: SoloBattleStore = { find: async () => null, insert: async () => null };
    assert.equal(await openSoloBattle(failing, d), null);
  });
});

describe('Chơi một mình S1 (2): flags', () => {
  it('flags off (default): no game may be played alone, but Võ Đài and Bánh Mì (on since 01/01/2027)', () => {
    for (const g of FLAGS) assert.equal(GAME_FLAGS[g], g !== 'field_claim', g);
    for (const g of SOLO_GAMES) assert.equal(soloGameOf({ game: g }), g !== 'field_claim' ? g : null, g);
  });
  describe('flags on (in this test only)', () => {
    flagsOn();
    it('the three games, never the 5 older ones or practice', () => {
      for (const g of SOLO_GAMES) assert.equal(soloGameOf({ game: g }), g);
      for (const g of ['boss_raid', 'tug_of_war', 'kayak_rush', 'river_fishing', 'mountain_climb', 'practice']) assert.equal(soloGameOf({ game: g }), null, g);
    });
  });
});

async function setup() {
  let t = START;
  const now = () => t;
  const accounts = createStudentAccounts({ store: new MemoryStudentAccountStore(), now });
  const homePractice = new MemoryHomePracticeSwitch();
  const stores: LessonStores = { lessons: new MemoryLessonStore({ now }), topics: new MemoryTopicStore(), homePractice };
  const solo = memorySoloBattles();
  const deps: LessonRouteDeps = { tutor: async () => null, limit: async () => true, accounts: () => accounts, stores: () => stores, now, soloBattles: solo.store };
  const cls = await accounts.createClass(TUTOR, 'Lớp 3A');
  const other = await accounts.createClass(TUTOR, 'Lớp 4A');
  for (const c of [cls, other]) homePractice.addClass(c.id);
  const pins = await accounts.addStudents(TUTOR, cls.id, 'Minh Anh');
  const pinsOther = await accounts.addStudents(TUTOR, other.id, 'Tí');
  const signIn = async (code: string, name: string, pin: string) => {
    const r = await accounts.login(code, name, pin);
    assert.ok(r.ok);
    return { cookie: `${COOKIE_NAME}=${r.cookie}`, value: r.cookie };
  };
  const lesson = (game: string, n = 6, classId = cls.id) =>
    stores.lessons.create({ classId, tutorId: TUTOR, title: 'Bài', topicId: 'gia-dinh', topicName: 'Gia đình', game, words: words(n), settings: { direction: 'en-vi', extra: { fieldMinutes: 15 } } });
  const routes = studentLessonRoutes(deps);
  const open = (lid: string, headers: Record<string, string> = {}) => routes.solo(send(`/api/student/lessons/${lid}/solo`, headers), ctx({ lid }));
  return { accounts, stores, homePractice, solo, cls, other, pins, pinsOther, signIn, lesson, open, tick: (ms: number) => (t += ms) };
}

describe('Chơi một mình S1 (3): POST /api/student/lessons/[lid]/solo', () => {
  flagsOn();

  it('signed in, own class, a solo game: { battleId }; the same battle again; a new one after an edit', async () => {
    const s = await setup();
    const me = await s.signIn(s.cls.code, 'Minh Anh', s.pins[0].pin);
    const l = await s.lesson('field_claim');
    const r1 = await s.open(l.id, { cookie: me.cookie });
    assert.equal(r1.status, 200);
    const b1 = (await r1.json()) as { battleId: string; game: string };
    assert.equal(b1.game, 'field_claim');
    const r2 = await s.open(l.id, { cookie: me.cookie });
    assert.equal(((await r2.json()) as { battleId: string }).battleId, b1.battleId);
    assert.equal(s.solo.count(), 1);
    assert.equal(s.solo.drafts.get(b1.battleId)!.config.fieldMinutes, 15);
    s.tick(1000);
    await s.stores.lessons.update(l.id, { title: 'Bài (sửa)' });
    const r3 = (await (await s.open(l.id, { cookie: me.cookie })).json()) as { battleId: string };
    assert.notEqual(r3.battleId, b1.battleId, 'a new lesson version gets its own hidden battle');
  });

  it('refusals: 401 signed out, 404 another class, 409 archived, 403 home off, 409 game off / few words', async () => {
    const s = await setup();
    const me = await s.signIn(s.cls.code, 'Minh Anh', s.pins[0].pin);
    const l = await s.lesson('word_arena');
    assert.equal((await s.open(l.id)).status, 401);
    const theirs = await s.lesson('word_arena', 6, s.other.id);
    assert.equal((await s.open(theirs.id, { cookie: me.cookie })).status, 404);
    const practice = await s.lesson('practice');
    const off = await s.open(practice.id, { cookie: me.cookie });
    assert.equal(off.status, 409);
    assert.equal(((await off.json()) as { code: string }).code, 'solo-game-off');
    const few = await s.open((await s.lesson('banh_mi_shop', 3)).id, { cookie: me.cookie });
    assert.equal(few.status, 409);
    assert.equal(((await few.json()) as { code: string }).code, 'solo-few-words');
    GAME_FLAGS.word_arena = false;
    try {
      assert.equal((await s.open(l.id, { cookie: me.cookie })).status, 409, 'flag off: no solo play');
    } finally {
      GAME_FLAGS.word_arena = true;
    }
    await s.homePractice.set(s.cls.id, false);
    assert.equal((await s.open(l.id, { cookie: me.cookie })).status, 403);
    await s.homePractice.set(s.cls.id, true);
    await s.stores.lessons.archive(l.id);
    assert.equal((await s.open(l.id, { cookie: me.cookie })).status, 409);
    assert.equal(s.solo.count(), 0, 'nothing refused ever made a battle');
  });

  it('Q8: 30 attempts an hour on the lesson (Luyện nhanh and solo together) → 429', async () => {
    const s = await setup();
    const me = await s.signIn(s.cls.code, 'Minh Anh', s.pins[0].pin);
    const l = await s.lesson('word_arena');
    const studentId = (await s.accounts.me(me.value) as { ok: true; me: { studentId: string } }).me.studentId;
    for (let i = 0; i < 30; i++) await s.stores.lessons.recordAttempt({ lessonId: l.id, studentId, source: i % 2 ? 'solo' : 'home', correct: 1, total: 1, wrongWordIds: [], completed: true });
    assert.equal((await s.open(l.id, { cookie: me.cookie })).status, 429);
  });
});

describe('Chơi một mình S1 (4): who plays a hidden battle (session route branch)', () => {
  it('only the signed-in student of the lesson\'s class; never anonymous', async () => {
    const s = await setup();
    const l = await s.lesson('word_arena');
    const ref = soloBattleFromLesson(l)!.config.soloLesson;
    const deps = { accounts: s.accounts, lessons: s.stores.lessons };
    assert.deepEqual(await soloAccountFor(null, ref, deps), { ok: false, status: 401, error: 'Em đăng nhập bằng mã lớp và PIN để chơi một mình nhé.' });
    assert.equal((await soloAccountFor('bad-cookie', ref, deps)).ok, false);
    const tí = await s.signIn(s.other.code, 'Tí', s.pinsOther[0].pin);
    assert.equal(((await soloAccountFor(tí.value, ref, deps)) as { status: number }).status, 404);
    const me = await s.signIn(s.cls.code, 'Minh Anh', s.pins[0].pin);
    const ok = await soloAccountFor(me.value, ref, deps);
    assert.ok(ok.ok);
    assert.equal(ok.account.nickname, 'Minh Anh');
    assert.equal((await soloAccountFor(me.value, ref, { accounts: null, lessons: null })).ok, false);
  });

  it('the route reads the cookie and returns early only for a hidden battle (source)', () => {
    const src = readFileSync('app/api/session/route.ts', 'utf8');
    assert.match(src, /const solo = isDemoBattleId\(battleId\) \? null : \(\(await loadBattleCached\(battleId\)/);
    assert.match(src, /if \(solo\) \{[\s\S]*account: who\.account \}\);[\s\S]*return Response\.json\(res/);
    assert.match(src, /const account = isDemoBattleId\(battleId\) \? null : await linkedAccount\(/, 'the class-match path is unchanged');
  });
});

/** Plays a session to its end: every question answered (right unless `wrong(i)`), then finalize. */
async function playToEnd(b: LoadedBattle, wrong: (i: number) => boolean, lessons: MemoryLessonStore, studentId: string) {
  const store = new MemorySessionStore();
  const clock = { t: 9_000_000 };
  const saved: string[] = [];
  const svc = createSessionService({
    loadBattle: async (id) => (id === b.id ? b : null),
    storeFor: () => store,
    persistResult: async ({ battle, rec, ctx: c, state }) => {
      saved.push(rec.id);
      return persistSoloAttempt(lessons, battle, rec, c, state);
    },
    now: () => clock.t,
  });
  const { token } = await svc.start({ battleId: b.id, variant: null, nickname: 'Minh Anh', avatar: '🦊', studentKey: 'k', castFlow: true, account: { studentId, nickname: 'Minh Anh' } });
  for (let i = 0; i < 400; i++) {
    let v = await svc.current(token);
    if (v.status !== 'active' || v.state.phase !== 'playing') break;
    if (v.cast?.awaitingCast) v = await svc.ready(token, v.state.idx);
    if (!v.question) break;
    clock.t += 3000;
    const q = b.questions.find((x) => x.id === E.originalQuestionId(v.question!.id))!;
    const right = v.question.options!.indexOf(q.options[q.correct_idx]);
    const n = v.question.options!.length;
    const res = await svc.act(token, { kind: 'answer', questionId: v.question.id, chosenIdx: wrong(i) ? (right + 1) % n : right }).catch(() => null);
    if (!res) break;
  }
  clock.t += 31 * 60_000;
  const fin = await svc.finalize(token);
  const again = await svc.finalize(token).catch(() => null);
  return { fin, again, saved };
}

describe('Chơi một mình S1 (5): the result is one lesson attempt (source solo), never battle_results', () => {
  flagsOn();

  for (const game of SOLO_GAMES) {
    it(`${game}: played to the end → one attempt with the wrong words; a second finalize adds nothing`, async () => {
      const lessons = new MemoryLessonStore({ now: () => START });
      const l = await lessons.create({ classId: 'class-1', tutorId: TUTOR, title: 'Bài', topicId: 'gia-dinh', topicName: 'Gia đình', game, words: words(6), settings: { direction: 'en-vi', extra: { fieldMinutes: 5 } } });
      const b = loaded(soloBattleFromLesson(l)!);
      const { fin } = await playToEnd(b, (i) => i % 3 === 1, lessons, 'student-1');
      assert.equal(fin.flagged, false);
      const rows = await lessons.listAttempts({ lessonId: l.id });
      assert.equal(rows.length, 1, 'one attempt, even after two finalize calls');
      const a = rows[0];
      assert.equal(a.source, 'solo');
      assert.equal(a.studentId, 'student-1');
      assert.ok(a.sessionId);
      assert.ok(a.total >= 1);
      assert.ok(a.correct < a.total, 'some wrong');
      assert.ok(a.wrongWordIds.length >= 1);
      for (const w of a.wrongWordIds) assert.ok(l.words.some((x) => x.id === w), w);
    });
  }

  it('soloAttemptOf: Chiếm Ô repeats map to their word; total capped at 500; no account → nothing', () => {
    const d = soloBattleFromLesson(lessonOf('field_claim'))!;
    const ref = d.config.soloLesson;
    const q1 = d.questions[0];
    const repeat = { ...q1, id: q1.id + E.REVIEW_ID_STEP * 2 };
    const wrongIdx = (q1.correct_idx + 1) % q1.options.length;
    const answers = Array.from({ length: 600 }, () => ({ questionId: repeat.id, chosenIdx: wrongIdx, timeMs: 3000 }));
    const a = soloAttemptOf(ref, { id: 's1', studentKey: accountKey('st-1') }, { questions: [repeat] }, { answers })!;
    assert.deepEqual(a.wrongWordIds, [ref.wordIds[0]]);
    assert.equal(a.total, SOLO_ATTEMPT_MAX);
    assert.equal(a.correct, 0);
    assert.equal(soloAttemptOf(ref, { id: 's1', studentKey: 'k-anon' }, { questions: [repeat] }, { answers }), null);
    assert.equal(soloAttemptOf(ref, { id: 's1', studentKey: accountKey('st-1') }, { questions: [repeat] }, { answers: [] }), null);
  });

  it('persistSoloAttempt: an ordinary battle or a lesson gone → skipped, nothing written', async () => {
    const lessons = new MemoryLessonStore({ now: () => START });
    const ordinary = { soloLesson: undefined };
    assert.equal(await persistSoloAttempt(lessons, ordinary, { id: 's', studentKey: accountKey('x') }, { questions: [] }, { answers: [] }), 'skipped');
    const d = soloBattleFromLesson(lessonOf('word_arena'))!;
    const q = d.questions[0];
    const gone = await persistSoloAttempt(lessons, { soloLesson: d.config.soloLesson }, { id: 's', studentKey: accountKey('x') }, { questions: [q] }, { answers: [{ questionId: q.id, chosenIdx: q.correct_idx, timeMs: 3000 }] });
    assert.equal(gone, 'skipped');
  });

  it('sessions.ts: the solo branch returns before battle_results and the weak matrix (source)', () => {
    const src = readFileSync('src/server/sessions.ts', 'utf8');
    const branch = src.indexOf('if (battle.soloLesson) return persistSoloAttempt(');
    assert.ok(branch > 0);
    assert.ok(branch < src.indexOf("from('battle_results')"));
    assert.ok(branch < src.indexOf("from('weak_knowledge_matrix')"));
    assert.ok(src.indexOf("if (isDemoBattleId(battle.id)) return 'skipped';") < branch, 'the demo rule is unchanged and first');
  });
});

describe('Chơi một mình S1 (6): isolation: no class match, no tutor list, no class leaderboard, old games unchanged', () => {
  it('the tutor cannot open a class match on a hidden battle (409 solo-no-class)', async () => {
    const b = loaded(soloBattleFromLesson(lessonOf('word_arena'))!);
    const match = createMatchService({
      store: new MemoryMatchStore(),
      broadcaster: new MemoryBroadcaster(),
      now: () => START,
      throttleMs: 0,
      loadBattle: async (id) => (id === b.id ? b : null),
      session: async () => {
        throw new Error('no session');
      },
    });
    await assert.rejects(match.create(TUTOR, b.id), (e: unknown) => e instanceof MatchError && e.status === 409 && e.extra?.code === SOLO_NO_CLASS.code);
  });

  it('a hidden battle is saved without tutor_id or code, and found only among tutor-less rows (source)', () => {
    const src = readFileSync('src/server/battles.ts', 'utf8');
    const insert = src.slice(src.indexOf('export async function insertSoloBattle'));
    assert.match(insert, /\.insert\(\[\{ raw_input: input\.topic, teaching_notes: '', questions: input\.questions, config: input\.config \}\]\)/);
    assert.doesNotMatch(insert.slice(0, insert.indexOf('\n}\n')), /tutor_id|code:/);
    assert.match(src, /\.is\('tutor_id', null\)/);
    const list = readFileSync('src/server/tutorBattles.ts', 'utf8');
    assert.match(list, /\.eq\('tutor_id', tutorId\)/, 'the tutor list only shows the tutor\'s own rows: a hidden battle has none');
  });

  it('the class leaderboard reads battle_results only, which a hidden battle never writes (source)', () => {
    const board = readFileSync('app/api/battle-result/route.ts', 'utf8');
    assert.match(board, /battle_results/);
    assert.doesNotMatch(board, /lesson_attempts/);
  });

  it('an old game\'s session plays and saves exactly as before (no soloLesson → the normal result)', async () => {
    const questions = E.fallbackPayload(6, 'cu').questions;
    const b: LoadedBattle = { id: 'old-1', code: 'OLD001', topic: 'Cũ', config: { ...E.DEMO_CONFIG, mode: 'gamified', gameMode: E.GameMode.TUG_OF_WAR, classCode: 'L5A' }, boss: E.DEMO_BOSS, questions, tutorName: 'Cô Mai', tutorId: TUTOR };
    const lessons = new MemoryLessonStore({ now: () => START });
    let seen: unknown = 'none';
    const store = new MemorySessionStore();
    const svc = createSessionService({
      loadBattle: async () => b,
      storeFor: () => store,
      persistResult: async ({ battle }) => {
        seen = battle.soloLesson;
        assert.equal(await persistSoloAttempt(lessons, battle, { id: 'x', studentKey: 'k' }, { questions: [] }, { answers: [] }), 'skipped');
        return true;
      },
      now: () => 9_000_000,
    });
    const { token, view } = await svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an' });
    assert.equal(view.state.phase, 'playing');
    assert.equal(seen, 'none');
    assert.ok(token);
    assert.equal((await lessons.listAttempts({ studentId: 'k-an' })).length, 0);
  });
});

describe('Chơi một mình S1 (7): the one migration file adds only', () => {
  const sql = readFileSync('supabase/migrations/20261219_lesson_attempts_solo.sql', 'utf8');
  const live = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');

  it('only lesson_attempts: source gains solo (old values kept), session_id nullable + unique when set', () => {
    assert.match(live, /check \(source in \('home', 'class', 'room', 'solo'\)\)/);
    assert.match(live, /add column if not exists session_id text;/);
    assert.match(live, /create unique index if not exists lesson_attempts_session_key\s+on public\.lesson_attempts \(session_id\) where session_id is not null;/);
    assert.doesNotMatch(live, /text not null|set not null|add column[^;]*not null/i, 'nothing new is required of old rows or old code');
  });

  it('touches no other table and drops nothing but the one check it widens', () => {
    const tables = [...live.matchAll(/public\.(\w+)/g)].map((m) => m[1]);
    assert.deepEqual([...new Set(tables)], ['lesson_attempts']);
    assert.doesNotMatch(live, /drop (table|column|index)/i);
    const drops = [...live.matchAll(/drop constraint if exists (\w+)/g)].map((m) => m[1]);
    assert.deepEqual(drops, ['lesson_attempts_source_check', 'lesson_attempts_session_id_len']);
  });
});
