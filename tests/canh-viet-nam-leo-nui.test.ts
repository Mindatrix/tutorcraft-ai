import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROAD_SAMPLES, cameraShift, roadClimberHeight, roadPoint, roadWalk } from '../src/components/games/climb/climbFlow';

// Cảnh Việt Nam, Bước 5 (Đạt, 01/01/2027): Leo núi. The mountain and the sky of "Núi mây" give way to
// the Hà Giang pass road (hagiang, by day as the old scene was). The road is the scene's own
// (pointAt, read once the picture is in); the climber walks along it; the camera (Đạt's choice A)
// slides the whole picture, with the stations and the flags, so the climber stands just above the
// question card; under the picture a soft fill of its edge's colour. The rules, the steps, the score,
// the questions, the HUD, the bar and the class mode stay. The scene code is plain JS (index.js), so
// these tests read the sources.

const root = join(__dirname, '..', '..');
const src = (f: string) => readFileSync(join(root, f), 'utf8');
const SCENE = src('src/components/games/climb/haGiangMountain.tsx');
const MARKS = src('src/components/games/climb/haGiangMarkers.tsx');
const FIGHT = src('src/components/games/climb/ClimbFight.tsx');
const SCREENS = src('src/components/games/climb/ClimbScreens.tsx');
const TUTOR = src('src/components/tutor/TeamMountain.tsx');
const NATURE = src('src/components/games/kit/vietnam-scenes/scenes-nature.js');

// The road as the scene gives it (pointAt, fractions of the frame), measured in Safari at every size:
// the foot at 84 % of the height, the summit at 40 %.
const ROAD_Y = [0.84, 0.763, 0.729, 0.63, 0.582, 0.56, 0.501, 0.471, 0.459, 0.423, 0.4];
// [width, height, the HUD's bottom, the question card's top] as measured on the fight screen.
const SCREENS_MEASURED: [number, number, number, number][] = [
  [360, 740, 102, 236],
  [375, 812, 102, 302],
  [414, 896, 102, 414],
  [1440, 900, 110, 422],
  [1920, 1080, 110, 602],
];

describe('Leo núi: the Hà Giang road', () => {
  it('the scene: hagiang by day, loaded in the browser only, still in the light mode and the lobby', () => {
    assert.match(SCENE, /export const CLIMB_VN_SCENE = 'hagiang' as const;/);
    assert.match(SCENE, /const VietnamScene = dynamic\(\(\) => import\('\.\.\/kit\/vietnam-scenes\/VietnamScene'\)\.then\(\(m\) => m\.VietnamScene\), \{ ssr: false \}\);/);
    assert.match(SCENE, /<VietnamScene id=\{CLIMB_VN_SCENE\} progress=\{p\} paused=\{still\} onReady=/);
    assert.doesNotMatch(SCENE, /\bdusk\b|actors/, 'by day, and not the scene\'s own climber');
    assert.match(FIGHT, /still=\{fx\.level !== 'full'\}/);
    assert.match(SCREENS, /<HaGiangMountain [^>]*\bstill \/>/);
    assert.match(TUTOR, /<HaGiangMountain hero=\{null\}/, 'the projector\'s class mountain too');
  });

  it('the old mountain and sky are gone from the game, the card art and the lobby\'s words too', () => {
    for (const [name, f] of [['ClimbFight', FIGHT], ['ClimbScreens', SCREENS]] as const) {
      assert.doesNotMatch(f, /climbLayers\(\)|<ClimbSun|<MountainScene/, name);
      assert.match(f, /layers=\{NO_LAYERS\}/, name);
    }
    // The card art (Game Studio, the waiting screen) is the Hà Giang road too (01/01/2027), still.
    const card = src('src/components/games/GameScenePreview.tsx');
    assert.match(card, /<HaGiangMountain hero=\{DEFAULT_CLIMBER\} steps=\{0\} [^>]*\bstill \/>/);
    assert.doesNotMatch(card, /MountainScene/);
    assert.match(SCREENS, /'Đường đèo Hà Giang: trả lời đúng để leo từng khúc đèo lên cột cờ trên đỉnh\. Chọn nhân vật rồi bắt đầu leo\.'/);
    assert.doesNotMatch(SCREENS, /Núi mây buổi sớm/);
    // Tà Xùa is not in Hà Giang (Đạt, 01/01/2027): the name is gone from everything players see, the scene's name too.
    assert.match(NATURE, /name: "Hà Giang · Đường đèo", game: "Leo núi"/);
    for (const f of ['src/components/games/climb/ClimbScreens.tsx', 'src/components/games/climb/climbWords.ts', 'src/components/games/climb/ClimbFight.tsx', 'src/components/games/climb/haGiangMountain.tsx', 'src/components/games/kit/vietnam-scenes/scenes-nature.js', 'src/engine/gameModes.ts', 'src/config/playChoices.ts']) assert.doesNotMatch(src(f), /Tà Xùa/, f);
  });

  it('the road is the scene\'s: read with pointAt after the picture is in, and again on a resize', () => {
    assert.match(SCENE, /const q = a\.pointAt\(i \/ ROAD_SAMPLES\);/);
    assert.match(SCENE, /onReady=\{\(a\) => \{ api\.current = a; read\(\); \}\}/);
    assert.match(SCENE, /\}, \[w, h, read\]\);/);
    assert.match(NATURE, /pointAt\(L, W, p\) \{ const c = climber\(L\.cam, p\);/);
    assert.ok(ROAD_SAMPLES >= 60);
  });

  it('roadPoint and roadWalk follow the sampled road', () => {
    const road = [{ x: 0, y: 100 }, { x: 100, y: 80 }, { x: 40, y: 20 }];
    assert.deepEqual(roadPoint(road, 0), { x: 0, y: 100, facing: 1 });
    assert.deepEqual(roadPoint(road, 0.25), { x: 50, y: 90, facing: 1 });
    assert.deepEqual(roadPoint(road, 0.75), { x: 70, y: 50, facing: -1 });
    assert.deepEqual(roadPoint(road, 2), { x: 40, y: 20, facing: -1 });
    const walk = roadWalk(road, 0, 1, 4);
    assert.equal(walk.length, 5);
    assert.deepEqual(walk[0], { x: 0, y: 100 });
    assert.deepEqual(walk[2], { x: 100, y: 80 }, 'through the bend, not straight across');
    assert.deepEqual(walk[4], { x: 40, y: 20 });
  });

  it('the climber is as tall as the set asks: max(46, min(58, height × 0.075))', () => {
    assert.equal(roadClimberHeight(500), 46);
    assert.equal(roadClimberHeight(700), 52.5);
    assert.equal(roadClimberHeight(1080), 58);
    assert.match(SCENE, /const FH = Math\.round\(roadClimberHeight\(h\)\);/);
  });

  it('the camera: at the first, the middle and the last step the climber stands above the card, its head under the HUD', () => {
    for (const [w, h, hud, card] of SCREENS_MEASURED) {
      const road = ROAD_Y.map((y, i) => ({ x: (i % 2) * w * 0.5, y: y * h }));
      const FH = Math.round(roadClimberHeight(h));
      for (const p of [0, 0.5, 1]) {
        const at = roadPoint(road, p);
        const cam = Math.round(cameraShift(at.y, card));
        const feet = at.y - cam;
        assert.ok(feet <= card - 9, `${w}: p ${p} feet ${feet} over the card ${card}`);
        assert.ok(feet - FH * 1.05 >= hud, `${w}: p ${p} head under the HUD`);
        assert.ok(cam >= 0, 'the picture only goes up: its top never shows a gap');
      }
      // At the summit, the summit itself is seen.
      const top = roadPoint(road, 1);
      assert.ok(top.y - Math.round(cameraShift(top.y, card)) > hud, `${w}: the summit shows`);
    }
    assert.match(SCENE, /Math\.round\(cameraShift\(now\.y, viewBottom \?\? h\)\)/, 'no card: the climber\'s feet stay in the frame');
  });

  it('the camera slides the picture with the stations and the flags; with "reduce motion" it moves at once', () => {
    const box = SCENE.match(/<div\s+ref=\{boxRef\}[\s\S]*?\n {6}<\/div>\n {4}<\/div>/)?.[0] ?? '';
    assert.ok(box, 'the camera box');
    for (const part of ['<VietnamScene', '<HaGiangMarkers', '<ClimbHero']) assert.ok(box.includes(part), `${part} slides with the camera`);
    assert.match(SCENE, /\.hg-cam\{transition:transform \.7s/);
    assert.match(SCENE, /@media \(prefers-reduced-motion:reduce\)\{\.hg-cam\{transition:none\}/);
    assert.match(SCENE, /reduced\(\)/, 'no walk with "reduce motion" on');
    assert.match(SCENE, /left: -PAD, width: BW/, 'wider than the screen: the stage\'s sway shows no edge');
  });

  it('under the picture: a soft blend of its own edge\'s colour, no cut', () => {
    assert.match(SCENE, /edgeColour\(box\.querySelector\('canvas'\)\)/);
    assert.match(SCENE, /background: `linear-gradient\(180deg, transparent, \$\{fill\}\)`/);
    assert.match(SCENE, /top: h - 2, height: h \+ 2/, 'overlaps the picture: no hairline');
  });

  it('the markers: the three stations and the flags with the words of climbWords', () => {
    assert.match(SCENE, /stationNames=\{W\.stations\}/);
    assert.match(SCENE, /bestShort=\{W\.bestShort\}/);
    assert.match(src('src/components/games/climb/climbWords.ts'), /stations: \['Lán gỗ', 'Suối mát', 'Đồi mây'\]/);
    assert.match(MARKS, /const side = i % 2 === 0 \? 1 : -1;/, 'on alternate sides of the road');
    assert.match(MARKS, /data-station=\{reached \? 'reached' : 'ahead'\}/);
    assert.match(MARKS, /fill="#8b5cf6"/, 'the best climb: purple');
    assert.match(MARKS, /class: \{ pole: '#0c4a6e', flag: '#0ea5e9' \}/);
    assert.match(MARKS, /team: \{ pole: '#14532d', flag: '#22c55e' \}/);
    assert.match(FIGHT, /clearTop=\{safeTop\}/, 'no marker under the HUD');
  });

  it('the rules, the HUD and the card are the same', () => {
    assert.match(FIGHT, /const STAGE_MIN = 130;/);
    assert.match(FIGHT, /const viewBottom = size\.h - Math\.min\(Math\.max\(0, size\.h - safeTop - STAGE_MIN\), card\);/);
    assert.match(FIGHT, /marks=\{board \? climbMarks\(board, myGroup\) : undefined\}/);
    assert.match(FIGHT, /data-fight-hud/);
  });
});
