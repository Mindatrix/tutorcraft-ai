import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Cảnh Việt Nam, Bước 2 (Đạt, 01/01/2027): Đua thuyền's sky, far ridges, hills and bank give way to Hạ
// Long bay (halong, by day: no dark mode) in ParallaxScene's skyArt slot, without the big junk close by.
// The course is the bay's water running on (kayakLayers('bay'), the set's game-patch): no edge line,
// no fill at the top. The boats, the rowers, the HUD, the question card, the rules and the score stay.
// The scene code is plain JS (index.js), so these tests read the sources.

const src = (f: string) => readFileSync(join(__dirname, '..', '..', f), 'utf8');
const SCENE = src('src/components/games/kayak/kayakScene.tsx');
const RACE = src('src/components/games/kayak/KayakRace.tsx');
const SCREENS = src('src/components/games/kayak/KayakScreens.tsx');
const WRAP = src('src/components/games/kit/vietnam-scenes/VietnamScene.tsx');
const WATER = src('src/components/games/kit/vietnam-scenes/scenes-water.js');
const PATCH_BAY = /\/\*\* The river on the Hạ Long backdrop[\s\S]*?\n}\n/;

describe('Đua thuyền: Hạ Long bay behind the race', () => {
  it('the scene: halong by day, no big junk close by, still in the light mode, loaded in the browser only', () => {
    assert.match(SCENE, /export const KAYAK_VN_SCENE = 'halong' as const;/);
    assert.match(SCENE, /<VietnamScene id=\{KAYAK_VN_SCENE\} junkNear=\{false\} paused=\{still\} \/>/);
    assert.doesNotMatch(SCENE, /dusk[=:]/, 'no dark mode: the day pictures');
    assert.match(SCENE, /const VietnamScene = dynamic\(\(\) => import\('\.\.\/kit\/vietnam-scenes\/VietnamScene'\)\.then\(\(m\) => m\.VietnamScene\), \{ ssr: false \}\);/);
    assert.match(RACE, /skyArt=\{<KayakVietnamSky still=\{fx\.level !== 'full'\} \/>\}/, 'the race: still in the light mode');
    assert.match(SCREENS, /skyArt=\{<KayakVietnamSky still \/>\}/, 'the lobby is never in full motion: a still picture');
    for (const [name, f] of [['KayakRace', RACE], ['KayakScreens', SCREENS]] as const) {
      assert.match(f, /useMemo\(\(\) => kayakLayers\('bay'\), \[\]\)/, name);
      assert.match(f, /floor: KAYAK_BAY_FLOOR \}\}/, name);
      assert.doesNotMatch(f, /KayakSun|KAYAK_FLOOR\b|kayakLayers\(\)/, name);
    }
  });

  it('junkNear reaches the set; Kéo co keeps the default', () => {
    assert.match(WRAP, /junkNear = true/);
    assert.match(WRAP, /createVietnamScene\(ref\.current!, \{ id, dusk, progress, assets, junkNear \}\)/);
    assert.match(WATER, /if \(junkNear\) junk\(/, 'false: the big junk close by is not drawn');
    assert.doesNotMatch(src('src/components/games/tug/tugScene.tsx'), /junkNear/);
  });

  it('the course runs on from the bay: one river layer, clear at the top, no edge line, no bank', () => {
    const bay = SCENE.match(PATCH_BAY)?.[0] ?? '';
    assert.ok(bay, 'bayRiver (from the game-patch)');
    assert.match(bay, /<stop offset="0" stopColor="#1b6a72" stopOpacity="0" \/>/, 'no fill at the top');
    assert.doesNotMatch(bay, /#bde8f5|strokeWidth="5"/, 'no edge line');
    assert.match(SCENE, /if \(surface === 'bay'\) return \[bayRiver\(\)\];/);
    assert.match(SCENE, /export const KAYAK_BAY_FLOOR = 'linear-gradient\(180deg,#165a63 0%,#0f4650 45%,#0a343d 100%\)';/);
    // The old river (the card art and anything else) is unchanged.
    for (const id of ['sky', 'far', 'hills', 'bank', 'river']) assert.match(SCENE, new RegExp(`id: '${id}'`), `kayakLayers() keeps ${id}`);
    assert.match(SCENE, /export function kayakLayers\(surface: 'river' \| 'bay' = 'river'\): ParallaxLayer\[\]/);
  });

  it('the boats, the rowers, the HUD and the rules are not touched', () => {
    for (const f of ['KayakRace.tsx', 'KayakScreens.tsx']) {
      const now = src(`src/components/games/kayak/${f}`);
      assert.match(now, /KayakVietnamSky/, f);
    }
    assert.doesNotMatch(SCENE, /RaceField|Rower|KayakHud/);
  });
});
