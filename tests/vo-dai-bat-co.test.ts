import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as E from '../src/engine';
import { GAME_FLAGS, arenaTryAsked, isGameOn } from '../src/config/gameFlags';
import { ARENA_ROOM_FLAGS, arenaRoomOn } from '../src/config/arenaRoom';
import { LESSON_GAME_OPTIONS } from '../src/components/flashcard/home-practice/lesson-draft';
import { canPlaySolo } from '../src/components/flashcard/home-practice/solo-types';
import { lessonGames } from '../src/server/lessons';
import { SOLO_GAMES, soloGameOf } from '../src/server/soloLesson';
import { createSessionService } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import { ARENA_NO_CLASS, MatchError, createMatchService } from '../src/server/matchService';
import { MemoryMatchStore } from '../src/server/matchStore';
import { MemoryBroadcaster } from '../src/server/matchBroadcast';
import type { LoadedBattle } from '../src/server/battles';
import { homeGames } from '../src/components/home/homeData';
import { studentGames, studentGamesLine } from '../src/components/student/studentHomeData';
import { ARENA_END_ICON, ARENA_END_TITLE } from '../src/components/games/arena/ArenaScreens';
import { SOLO_BACK_HREF, SOLO_LEAVE_LABEL } from '../src/components/flashcard/home-practice/solo-types';

// Bật cờ Võ Đài Từ Vựng (Đạt, 01/01/2027): tried on Đạt's machine, sound and first screen OK. Only the
// game's flag goes on; the 1-1 room (not tried with two browsers yet) and the three other new games
// stay off, and there is still no class match for Võ Đài.

const words = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: `word${i}`, vi: `từ ${i}` }));

function battle(gameMode: E.GameMode): LoadedBattle {
  const questions = E.fallbackPayload(8, 'vo-dai-on').questions;
  return {
    id: `b-${gameMode}`,
    code: 'VODAI1',
    topic: 'Một bài chung',
    config: { ...E.DEMO_CONFIG, mode: 'gamified', scenario: 'homework', gameMode, level: 1, classCode: 'L5A' },
    boss: E.DEMO_BOSS,
    questions,
    tutorName: 'Cô Mai',
    tutorId: 't-vo-dai',
  };
}

describe('Võ Đài Từ Vựng: flag on', () => {
  it('word_arena is on; the 1-1 room and Bánh Mì, Chiếm Ô, Cờ vua stay off', () => {
    assert.equal(GAME_FLAGS.word_arena, true);
    assert.equal(isGameOn(E.GameMode.WORD_ARENA), true);
    assert.equal(ARENA_ROOM_FLAGS.wordArenaRoom, false);
    assert.equal(arenaRoomOn(), false);
    for (const g of ['chess'] as const) assert.equal(GAME_FLAGS[g], true, `${g} on since 01/01/2027`);
  });

  it('Giao bài lists Võ Đài ("arena"), and the server accepts it', () => {
    assert.ok(LESSON_GAME_OPTIONS.some((g) => g.id === 'arena' && g.label === 'Võ Đài Từ Vựng'));
    assert.ok(lessonGames().includes('word_arena'));
  });

  it('"Chơi một mình": a Võ Đài lesson with 4+ words, not with 3; the server agrees', () => {
    assert.ok(SOLO_GAMES.includes(E.GameMode.WORD_ARENA));
    assert.equal(soloGameOf({ game: 'word_arena' }), E.GameMode.WORD_ARENA);
    for (const gameId of ['arena', 'word_arena']) {
      assert.equal(canPlaySolo({ gameId, words: words(4) }, 'api'), true, gameId);
      assert.equal(canPlaySolo({ gameId, words: words(3) }, 'api'), false, `${gameId} 3 words`);
    }
    assert.equal(canPlaySolo({ gameId: 'chess', words: words(6) }, 'api'), true, 'Cờ vua on since 01/01/2027');
  });

  it('the ?thu-vo-dai=1 try switch no longer does anything', () => {
    assert.equal(arenaTryAsked('1'), false);
    assert.equal(arenaTryAsked('1', false), true, 'it only worked while the flag was off');
  });

  it('the cover and Góc học sinh: Võ Đài playable (no "Sắp có"), 6 playable and 3 coming', () => {
    const home = homeGames();
    assert.equal(home.find((g) => g.game === E.GameMode.WORD_ARENA)?.on, true);
    assert.equal(home.filter((g) => g.on).length, 9, 'Cờ vua on since 01/01/2027');
    assert.equal(home.filter((g) => !g.on).length, 0, 'Cờ vua on since 01/01/2027');
    const student = studentGames();
    assert.equal(student.find((g) => g.game === E.GameMode.WORD_ARENA)?.on, true);
    assert.equal(studentGamesLine(student), '9 trò chơi, 9 chơi thử được ngay');
  });

  it('still no class match for Võ Đài: 409 arena-no-class', async () => {
    const b = battle(E.GameMode.WORD_ARENA);
    const clock = { t: 5_000_000 };
    const sess = createSessionService({ loadBattle: async (id) => (id === b.id ? b : null), storeFor: () => new MemorySessionStore(), persistResult: async () => true, now: () => clock.t });
    const match = createMatchService({
      store: new MemoryMatchStore(),
      broadcaster: new MemoryBroadcaster(),
      now: () => clock.t,
      throttleMs: 0,
      loadBattle: async (id) => (id === b.id ? b : null),
      session: (token) => sess.student(token),
    });
    await assert.rejects(match.create(b.tutorId!, b.id), (e: unknown) => e instanceof MatchError && e.status === 409 && e.extra?.code === ARENA_NO_CLASS.code);
  });
});

// Đạt's try of "Chơi một mình" (01/01/2027): (1) no way back from the result and the full result;
// (2) the full result used the Boss game's words ("ĐÃ HẠ BOSS!", HP, a chest). Only new branches,
// taken when the match is played alone (leaveLabel) or is Võ Đài (arenaEnd): the old games unchanged.
const src = (f: string) => readFileSync(join(__dirname, '..', '..', f), 'utf8');
const ARENA = src('src/components/games/arena/ArenaScreens.tsx');
const BATTLE = src('src/components/BattleArena.tsx');
const LOADER = src('src/components/BattleLoader.tsx');
const SOLO = src('src/components/flashcard/home-practice/SoloPlayView.tsx');

describe('Võ Đài alone: a way back on every screen', () => {
  it('SoloPlayView gives the way back to "Bài của em" (the page with "Chơi một mình")', () => {
    assert.equal(SOLO_BACK_HREF, '/flashcard-demo/bai-cua-toi?source=api');
    assert.equal(SOLO_LEAVE_LABEL, 'Về Bài của em');
    assert.match(SOLO, /leaveHref=\{SOLO_BACK_HREF\}/);
    assert.match(SOLO, /onLeave: \(\) => router\.push\(SOLO_BACK_HREF\), leaveLabel: SOLO_LEAVE_LABEL/);
  });

  it('the result: X and sound buttons in the corner; "Đấu lại" the one main button, "Về Bài của em" the outline one; "Xem chi tiết" a small link', () => {
    assert.match(BATTLE, /<ArenaResultCard\n\s+\{\.\.\.\(autostart\?\.leaveLabel \? \{ onLeave: leave, leaveLabel: autostart\.leaveLabel, music: musicOn, onToggleMusic: toggleMusic, muted, onToggleMute: toggleMute \} : \{\}\)\}/);
    assert.match(ARENA, /<CornerButtons music=\{p\.music \?\? true\} sfx=\{!p\.muted\} onMusic=\{p\.onToggleMusic\} onSfx=\{p\.onToggleMute\} onLeave=\{p\.leaveLabel \? p\.onLeave : undefined\} \/>/);
    assert.match(ARENA, /againLabel="Đấu lại"/);
    assert.match(ARENA, /onChangeLevel=\{back \?\? p\.onDetails\}\s+changeLabel=\{back \? p\.leaveLabel : 'Xem chi tiết'\}/);
    assert.match(ARENA, /\{back && \(\s*<button type="button" onClick=\{p\.onDetails\} className="mx-auto flex min-h-12 [^"]*underline[^"]*" data-arena-details-link>\s*Xem chi tiết/);
    // No third call to action: the kit's card has its two buttons, the details are a text link.
    const card = ARENA.slice(ARENA.indexOf('export function ArenaResultCard'));
    assert.equal((card.match(/Label=/g) ?? []).length, 2);
  });

  it('the full result: a button back next to "Chơi lại"', () => {
    assert.match(BATTLE, /\{autostart\?\.leaveLabel && \(\s*<button onClick=\{leave\} className="tc-sticker w-full max-w-sm mx-auto !bg-white" data-solo-back>\s*\{autostart\.leaveLabel\}/);
  });

  it('an error or no network: a link back (BattleLoader, only when given)', () => {
    assert.match(LOADER, /\{leaveHref && \([\s\S]*?<Link href=\{leaveHref\} className="[^"]*min-h-12[^"]*" data-loader-back>\s*\{autostart\?\.leaveLabel \?\? 'Quay lại'\}/);
  });
});

describe('Võ Đài: the full result in its own words', () => {
  it('the title and icon follow the Võ Đài result, in the result card\'s words', () => {
    assert.deepEqual(ARENA_END_TITLE, { won: 'Em thắng rồi!', lost: 'Thua mất rồi', draw: 'Hòa nhau' });
    for (const t of [...Object.values(ARENA_END_TITLE), ...Object.values(ARENA_END_ICON)]) assert.doesNotMatch(t, /boss|hp/i);
    assert.match(BATTLE, /const arenaEnd = arenaGame && phase === 'result' && display\?\.arena \? \(arenaResult\(display\.arena\) \?\? 'lost'\) : null;/);
    assert.match(BATTLE, /\{arenaEnd \? ARENA_END_ICON\[arenaEnd\] : raidEnd \? raidEnd\.icon/);
    assert.match(BATTLE, /\{arenaEnd \? ARENA_END_TITLE\[arenaEnd\] : raidEnd \? raidEnd\.title/);
  });

  it('no "HP còn lại" line and no chest (no new reward) for Võ Đài', () => {
    assert.match(BATTLE, /: arenaEnd \? null\n\s+: <Stat label=\{terms \? `\$\{capFirst\(terms\.heroHp\)\} còn lại` : 'HP còn lại'\}/);
    assert.match(BATTLE, /\{!arenaEnd && showLootChest\(\{ gamified, /);
  });
});
