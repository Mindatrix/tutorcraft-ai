import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as E from '../src/engine';
import { GAME_FLAGS, banhMiTryAsked, isGameOn } from '../src/config/gameFlags';
import { ARENA_ROOM_FLAGS, arenaRoomOn } from '../src/config/arenaRoom';
import { LESSON_GAME_OPTIONS } from '../src/components/flashcard/home-practice/lesson-draft';
import { SOLO_BACK_HREF, SOLO_LEAVE_LABEL, canPlaySolo } from '../src/components/flashcard/home-practice/solo-types';
import { lessonGames } from '../src/server/lessons';
import { SOLO_GAMES, soloGameOf } from '../src/server/soloLesson';
import { homeGames } from '../src/components/home/homeData';
import { studentGames, studentGamesLine } from '../src/components/student/studentHomeData';
import { BANH_MI_SOLO_AGAIN } from '../src/components/games/banhmi/BanhMiScreens';
import { BANH_MI_PLAY_WORDS, BANH_MI_WORDS } from '../src/components/games/banhmi/banhMiWords';

// Bật cờ Quán Bánh Mì Từ Vựng (Đạt, 01/01/2027), the same way as Võ Đài (PR #208): "Chơi một mình"
// from a lesson and Giao bài. Chiếm Ô, Cờ vua and every 1-1 room stay off; Võ Đài stays on.

const words = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: `word${i}`, vi: `từ ${i}` }));
const src = (f: string) => readFileSync(join(__dirname, '..', '..', f), 'utf8');
const SCREENS = src('src/components/games/banhmi/BanhMiScreens.tsx');
const BATTLE = src('src/components/BattleArena.tsx');
const LOADER = src('src/components/BattleLoader.tsx');
const SOLO = src('src/components/flashcard/home-practice/SoloPlayView.tsx');

describe('Quán Bánh Mì: flag on', () => {
  it('banh_mi_shop is on; Chiếm Ô, Cờ vua and the 1-1 rooms stay off; Võ Đài stays on', () => {
    assert.equal(GAME_FLAGS.banh_mi_shop, true);
    assert.equal(isGameOn(E.GameMode.BANH_MI_SHOP), true);
    assert.equal(GAME_FLAGS.word_arena, true);
    for (const g of ['chess'] as const) assert.equal(GAME_FLAGS[g], true, `${g} on since 01/01/2027`);
    for (const [k, v] of Object.entries(ARENA_ROOM_FLAGS)) assert.equal(v, false, k);
    assert.equal(arenaRoomOn(), false);
  });

  it('the ?thu-banh-mi=1 try switch no longer does anything', () => {
    assert.equal(banhMiTryAsked('1'), false);
    assert.equal(banhMiTryAsked('1', false), true, 'it only worked while the flag was off');
  });

  it('Giao bài lists Quán Bánh Mì ("banhmi"), and the server accepts it', () => {
    assert.ok(LESSON_GAME_OPTIONS.some((g) => g.id === 'banhmi' && g.label === 'Quán Bánh Mì Từ Vựng'));
    assert.ok(lessonGames().includes('banh_mi_shop'));
    assert.ok(LESSON_GAME_OPTIONS.some((g) => (g.id as string) === 'covua'), 'Cờ vua on since 01/01/2027');
  });

  it('"Chơi một mình": a Bánh Mì lesson can be played alone; the server agrees', () => {
    assert.ok(SOLO_GAMES.includes(E.GameMode.BANH_MI_SHOP));
    assert.equal(soloGameOf({ game: 'banh_mi_shop' }), E.GameMode.BANH_MI_SHOP);
    for (const gameId of ['banhmi', 'banh_mi_shop']) assert.equal(canPlaySolo({ gameId, words: words(6) }, 'api'), true, gameId);
    assert.equal(canPlaySolo({ gameId: 'chess', words: words(6) }, 'api'), true, 'Cờ vua on since 01/01/2027');
  });

  it('the cover and Góc học sinh: Bánh Mì playable (no "Sắp có"), 7 playable and 2 coming', () => {
    const home = homeGames();
    assert.equal(home.find((g) => g.game === E.GameMode.BANH_MI_SHOP)?.on, true);
    assert.equal(home.filter((g) => g.on).length, 9, 'Cờ vua on since 01/01/2027');
    assert.equal(home.filter((g) => !g.on).length, 0, 'Cờ vua on since 01/01/2027');
    const student = studentGames();
    assert.equal(student.find((g) => g.game === E.GameMode.BANH_MI_SHOP)?.on, true);
    assert.equal(studentGamesLine(student), '9 trò chơi, 9 chơi thử được ngay');
  });
});

describe('Quán Bánh Mì alone: a way back on every screen', () => {
  it('BattleArena gives the result card the way back only when played alone (leaveLabel)', () => {
    assert.match(BATTLE, /<BanhMiResultCard\n(?:.*\n){4}\s+\{\.\.\.\(autostart\?\.leaveLabel \? \{ onLeave: leave, leaveLabel: autostart\.leaveLabel, music: musicOn, onToggleMusic: toggleMusic, muted, onToggleMute: toggleMute \} : \{\}\)\}/);
  });

  it('the result: an X "Đóng" in the corner, "Chơi lại" the main button, "Về Bài của em" the outline one', () => {
    assert.equal(BANH_MI_SOLO_AGAIN, 'Chơi lại');
    assert.equal(SOLO_LEAVE_LABEL, 'Về Bài của em');
    assert.equal(SOLO_BACK_HREF, '/flashcard-demo/bai-cua-toi?source=api');
    assert.match(SOLO, /leaveHref=\{SOLO_BACK_HREF\}/);
    assert.match(SCREENS, /aria-label="Đóng"\s+className="flex h-11 w-11 [^"]*"\s+data-banh-mi-close/);
    assert.match(SCREENS, /againLabel=\{back \? BANH_MI_SOLO_AGAIN : W\.again\}/);
    assert.match(SCREENS, /onChangeLevel=\{back \?\? p\.onDetails\}\s+changeLabel=\{back \? p\.leaveLabel : P\.details\}/);
    assert.match(SCREENS, /\{back && \(\s*<button type="button" onClick=\{p\.onDetails\} className="mx-auto flex min-h-12 [^"]*" data-banh-mi-details-link>/);
    // Played from a lesson by a tutor's student or in class: unchanged ("Bán ca nữa", "Xem chi tiết").
    assert.equal(BANH_MI_WORDS.again, 'Bán ca nữa');
  });

  it('the full result and an error screen: a way back (shared with Võ Đài, only when given)', () => {
    assert.match(BATTLE, /\{autostart\?\.leaveLabel && \(\s*<button onClick=\{leave\} className="tc-sticker w-full max-w-sm mx-auto !bg-white" data-solo-back>/);
    assert.match(LOADER, /<Link href=\{leaveHref\} className="[^"]*min-h-12[^"]*" data-loader-back>\s*\{autostart\?\.leaveLabel \?\? 'Quay lại'\}/);
  });
});

describe('Quán Bánh Mì: no Boss words', () => {
  it('the full result: title and icon follow the shift; no "HP còn lại", no chest', () => {
    assert.match(BATTLE, /const banhMiEnd = banhMiGame && phase === 'result' && display\?\.banhMi \? \(display\.banhMi\.ending === 'won' \? 'won' : 'over'\) : null;/);
    assert.match(BATTLE, /banhMiEnd \? \(banhMiEnd === 'won' \? BANH_MI_WORDS\.won : BANH_MI_WORDS\.shiftOver\)/);
    assert.match(BATTLE, /: banhMiEnd \? null\n/);
    assert.match(BATTLE, /showLootChest\(\{[^}]*\}\) && !banhMiEnd && \(/);
  });

  it('the Bánh Mì screens and words never say Boss, HP or "hạ Boss"', () => {
    assert.doesNotMatch(SCREENS, /boss|\bHP\b/i);
    const all = JSON.stringify([BANH_MI_WORDS, BANH_MI_PLAY_WORDS]);
    assert.doesNotMatch(all, /boss|\bHP\b/i);
  });
});
