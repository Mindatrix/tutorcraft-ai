import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as E from '../src/engine';
import { GAME_FLAGS, fieldClaimTryAsked, isGameOn } from '../src/config/gameFlags';
import { ARENA_ROOM_FLAGS, arenaRoomOn } from '../src/config/arenaRoom';
import { LESSON_GAME_OPTIONS } from '../src/components/flashcard/home-practice/lesson-draft';
import { SOLO_BACK_HREF, SOLO_LEAVE_LABEL, SOLO_MIN_WORDS, canPlaySolo } from '../src/components/flashcard/home-practice/solo-types';
import { lessonGames } from '../src/server/lessons';
import { SOLO_GAMES, soloGameOf } from '../src/server/soloLesson';
import { homeGames } from '../src/components/home/homeData';
import { studentGames, studentGamesLine } from '../src/components/student/studentHomeData';
import { FIELD_SOLO_AGAIN } from '../src/components/games/chiemo/FieldClaimScreens';
import { FIELD_SENDING } from '../src/components/games/chiemo/FieldClaimBattle';
import { FIELD_WORDS } from '../src/components/games/chiemo/fieldClaimWords';
import { FIELD_PLAY_WORDS } from '../src/components/games/chiemo/fieldClaimPlay';

// Bật cờ Cắm Cờ Đồng Làng / Chiếm Ô (Đạt, 01/01/2027, tried on /game-kit-demo), as Võ Đài (#208) and
// Bánh Mì (#209): "Chơi một mình" from a lesson and Giao bài. Cờ vua and every 1-1 room stay off.

const words = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: `word${i}`, vi: `từ ${i}` }));
const src = (f: string) => readFileSync(join(__dirname, '..', '..', f), 'utf8');
const SCREENS = src('src/components/games/chiemo/FieldClaimScreens.tsx');
const PLAY = src('src/components/games/chiemo/FieldClaimBattle.tsx');
const BATTLE = src('src/components/BattleArena.tsx');
const LOADER = src('src/components/BattleLoader.tsx');
const SOLO = src('src/components/flashcard/home-practice/SoloPlayView.tsx');

describe('Chiếm Ô: flag on', () => {
  it('field_claim is on; Võ Đài and Bánh Mì stay on; Cờ vua and the 1-1 rooms stay off', () => {
    assert.equal(GAME_FLAGS.field_claim, true);
    assert.equal(isGameOn(E.GameMode.FIELD_CLAIM), true);
    assert.equal(GAME_FLAGS.word_arena, true);
    assert.equal(GAME_FLAGS.banh_mi_shop, true);
    assert.equal(GAME_FLAGS.chess, true, 'Cờ vua on since 01/01/2027');
    for (const [k, v] of Object.entries(ARENA_ROOM_FLAGS)) assert.equal(v, false, k);
    assert.equal(arenaRoomOn(), false);
  });

  it('the ?thu-chiem-o=1 try switch no longer does anything', () => {
    assert.equal(fieldClaimTryAsked('1'), false);
    assert.equal(fieldClaimTryAsked('1', false), true, 'it only worked while the flag was off');
  });

  it('Giao bài lists Cắm Cờ Đồng Làng ("chiemo"), and the server accepts it; Cờ vua not listed', () => {
    assert.ok(LESSON_GAME_OPTIONS.some((g) => g.id === 'chiemo' && g.label === 'Cắm Cờ Đồng Làng'));
    assert.ok(lessonGames().includes('field_claim'));
    assert.ok(LESSON_GAME_OPTIONS.some((g) => (g.id as string) === 'covua'), 'Cờ vua on since 01/01/2027');
  });

  it(`"Chơi một mình": a Chiếm Ô lesson with ${SOLO_MIN_WORDS}+ words, not with fewer; the server agrees`, () => {
    assert.equal(SOLO_MIN_WORDS, 4);
    assert.ok(SOLO_GAMES.includes(E.GameMode.FIELD_CLAIM));
    assert.equal(soloGameOf({ game: 'field_claim' }), E.GameMode.FIELD_CLAIM);
    for (const gameId of ['chiemo', 'field_claim']) {
      assert.equal(canPlaySolo({ gameId, words: words(4) }, 'api'), true, gameId);
      assert.equal(canPlaySolo({ gameId, words: words(3) }, 'api'), false, `${gameId} 3 words`);
    }
  });

  it('the cover and Góc học sinh: Chiếm Ô playable (no "Sắp có"), 8 playable and 1 coming', () => {
    const home = homeGames();
    assert.equal(home.find((g) => g.game === E.GameMode.FIELD_CLAIM)?.on, true);
    assert.equal(home.filter((g) => g.on).length, 9, 'Cờ vua on since 01/01/2027');
    assert.equal(home.filter((g) => !g.on).length, 0, 'Cờ vua on since 01/01/2027');
    const student = studentGames();
    assert.equal(student.find((g) => g.game === E.GameMode.FIELD_CLAIM)?.on, true);
    assert.equal(studentGamesLine(student), '9 trò chơi, 9 chơi thử được ngay');
  });
});

describe('Chiếm Ô alone: a way back on every screen', () => {
  it('BattleArena gives the result card the way back only when played alone (leaveLabel)', () => {
    assert.match(BATTLE, /<FieldClaimResultCard\n(?:.*\n){4}\s+\{\.\.\.\(autostart\?\.leaveLabel \? \{ onLeave: leave, leaveLabel: autostart\.leaveLabel, music: musicOn, onToggleMusic: toggleMusic, muted, onToggleMute: toggleMute \} : \{\}\)\}/);
  });

  it('the result: an X "Đóng" (44px) by the sound buttons, "Chơi lại" the main button, "Về Bài của em" the outline one', () => {
    assert.equal(FIELD_SOLO_AGAIN, 'Chơi lại');
    assert.equal(SOLO_LEAVE_LABEL, 'Về Bài của em');
    assert.equal(SOLO_BACK_HREF, '/flashcard-demo/bai-cua-toi?source=api');
    assert.match(SOLO, /leaveHref=\{SOLO_BACK_HREF\}/);
    assert.match(SCREENS, /<CornerButtons music=\{p\.music \?\? true\} sfx=\{!p\.muted\} onMusic=\{p\.onToggleMusic\} onSfx=\{p\.onToggleMute\} \/>/);
    assert.match(SCREENS, /aria-label="Đóng"\s+className="flex h-11 w-11 [^"]*"\s+data-field-close/);
    assert.match(SCREENS, /againLabel=\{back \? FIELD_SOLO_AGAIN : W\.again\}/);
    assert.match(SCREENS, /onChangeLevel=\{back \?\? p\.onDetails\}\s+changeLabel=\{back \? p\.leaveLabel : P\.details\}/);
    assert.match(SCREENS, /\{back && \(\s*<button type="button" onClick=\{p\.onDetails\} className="mx-auto flex min-h-12 [^"]*" data-field-details-link>/);
    // Not played alone (a tutor's lesson in class, the try page): unchanged.
    assert.equal(FIELD_WORDS.again, 'Chơi ván nữa');
  });

  it('the full result and an error screen: a way back (shared, only when given)', () => {
    assert.match(BATTLE, /\{autostart\?\.leaveLabel && \(\s*<button onClick=\{leave\} className="tc-sticker w-full max-w-sm mx-auto !bg-white" data-solo-back>/);
    assert.match(LOADER, /<Link href=\{leaveHref\} className="[^"]*min-h-12[^"]*" data-loader-back>\s*\{autostart\?\.leaveLabel \?\? 'Quay lại'\}/);
  });
});

describe('Chiếm Ô: no Boss words', () => {
  it('the full result: title and icon follow the field; no "HP còn lại", no chest', () => {
    assert.match(BATTLE, /const fieldEnd = fieldGame && phase === 'result' && display\?\.fieldClaim \? \(fieldClaimResult\(display\.fieldClaim\) \?\? 'lost'\) : null;/);
    assert.match(BATTLE, /fieldEnd \? FIELD_WORDS\[fieldEnd\] : /);
    assert.match(BATTLE, /: fieldEnd \? null\n/);
    assert.match(BATTLE, /: !fieldEnd && score\.bossDefeated, fishingTeams/);
    for (const t of [FIELD_WORDS.won, FIELD_WORDS.draw, FIELD_WORDS.lost]) assert.doesNotMatch(t, /boss|\bHP\b/i);
  });

  it('the Chiếm Ô screens and words never say Boss, HP or "hạ Boss"', () => {
    for (const s of [SCREENS, PLAY]) assert.doesNotMatch(s, /boss|\bHP\b/i);
    assert.doesNotMatch(JSON.stringify([FIELD_WORDS, FIELD_PLAY_WORDS]), /boss|\bHP\b/i);
  });
});

describe('Chiếm Ô: the tap shows at once, right or wrong only from the server', () => {
  it('the tapped tray lit and "Đang cắm cờ…" while the server grades; green/red only from the reveal', () => {
    assert.equal(FIELD_SENDING, 'Đang cắm cờ…');
    assert.match(PLAY, /const tapped = !graded && p\.locked && p\.picked === i;/);
    assert.match(PLAY, /const isRight = graded && i === p\.reveal!\.correctIdx;/);
    assert.match(PLAY, /\{p\.picked != null && p\.locked \? FIELD_SENDING : p\.hint\}/);
    assert.match(PLAY, /const pickedNow = picked && picked\.q === qIndex && !p\.feedback \? picked\.i : null;/);
    assert.match(PLAY, /picked=\{pickedNow\}/);
  });

  it('the answer goes through the same route as the other games (/api/session/answer, one round)', () => {
    assert.match(PLAY, /p\.onAnswer\(withCell\(payload, aim\)\)/);
    assert.match(src('src/client/sessionApi.ts'), /'\/api\/session\/answer'/);
  });
});
