import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TUG_WIDE_FLAG, TUG_WIDE_PX, backRoom, ribbonAt, tugSpots } from '../src/components/games/tug/tugPullers';

// Cảnh Việt Nam, Bước 1 (Đạt, 01/01/2027): Kéo co's sky, far peaks and river give way to the terraced
// rice fields (ruongbacthang) in ParallaxScene's skyArt slot; the festival row, the grass flat, the
// pullers, the HUD and the question card stay. Wider than 700 px the field spreads out; a phone keeps
// the old field exactly. The scene code is plain JS (index.js), so these tests read the sources.

const src = (f: string) => readFileSync(join(__dirname, '..', '..', f), 'utf8');
const SCENE = src('src/components/games/tug/tugScene.tsx');
const FIGHT = src('src/components/games/tug/TugFight.tsx');
const SCREENS = src('src/components/games/tug/TugScreens.tsx');
const PULLERS = src('src/components/games/tug/tugPullers.tsx');
const WRAP = src('src/components/games/kit/vietnam-scenes/VietnamScene.tsx');
const INDEX = src('src/components/games/kit/vietnam-scenes/index.js');
const HD = src('src/components/games/kit/vietnam-scenes/hd.js');

/** The field as it was before (phones must keep it). */
const before = (width: number, floorY: number, topY: number) => {
  const size = Math.max(80, Math.min(190, (floorY - topY) * 0.8, width * 0.3));
  return { size, span: Math.min(width * 0.27, size * 2.2, 300) };
};

describe('Kéo co: the terraced rice fields behind the pullers', () => {
  it('the scene: ruongbacthang by day (no dark mode) in skyArt, on the match and behind the lobby', () => {
    assert.match(SCENE, /export const TUG_VN_SCENE = 'ruongbacthang' as const;/);
    assert.match(SCENE, /<VietnamScene id=\{TUG_VN_SCENE\} paused=\{still\} \/>/);
    assert.doesNotMatch(SCENE, /dusk[=:]/, 'Kéo co has no dark mode: the day picture');
    assert.match(SCENE, /filter: 'saturate\(\.88\)'/);
    assert.match(FIGHT, /skyArt=\{<TugVietnamSky still=\{fx\.level !== 'full'\} \/>\}/, 'the match: still in the light mode');
    assert.match(SCREENS, /skyArt=\{<TugVietnamSky still \/>\}/, 'the lobby is never in full motion: a still picture');
    assert.match(SCENE, /const VietnamScene = dynamic\(\(\) => import\('\.\.\/kit\/vietnam-scenes\/VietnamScene'\)\.then\(\(m\) => m\.VietnamScene\), \{ ssr: false \}\);/, 'loaded with Kéo co only, in the browser');
    for (const [name, f] of [['TugFight', FIGHT], ['TugScreens', SCREENS]] as const) {
      assert.match(f, /useMemo\(\(\) => tugNearLayers\(\), \[\]\)/, name);
      assert.doesNotMatch(f, /TugSun|tugLayers\(\)/, name);
      assert.match(f, /sky=\{TUG_SKY\}/, `${name}: the old sky colour under the canvas while the picture loads`);
    }
  });

  it('only the sky, the far peaks and the river go; the festival row and the flat stay (without the river\'s sails)', () => {
    assert.match(SCENE, /export const TUG_NEAR_LAYERS = \['festival', 'flat'\] as const;/);
    assert.match(SCENE, /\.filter\(\(b\) => b\.className !== 'tg-bob'\)/);
    assert.match(SCENE, /className: 'tg-bob'[^\n]*<Sail /, 'tg-bob is the sails only');
    assert.equal((SCENE.match(/className: 'tg-bob'/g) ?? []).length, 1);
    for (const id of ['sky', 'far', 'river', 'festival', 'flat']) assert.match(SCENE, new RegExp(`id: '${id}'`), `tugLayers keeps ${id} (the card art)`);
  });

  it('the picture fails: the set draws the scene in code; reduced motion: it stands still', () => {
    assert.match(WRAP, /export const VN_SCENE_ASSETS = "\/vietnam-scenes\/hd\/";/);
    assert.match(WRAP, /assets = VN_SCENE_ASSETS/);
    assert.match(WRAP, /if \(paused\) api\.current\?\.pause\(\); else api\.current\?\.resume\(\);/);
    assert.match(HD, /im\.onerror = fail;/);
    assert.match(HD, /, \(\) => null\);/, 'a failed picture resolves to null');
    assert.match(INDEX, /def\.build\(st\.dusk, pre\[st\.dusk\]\)/, 'null pictures: build() draws in code');
    assert.match(INDEX, /matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches/);
    assert.match(INDEX, /paused = !!opts\.still \|\| reduced/);
    assert.match(INDEX, /resume\(\) \{ if \(!reduced\) paused = false; \}/);
  });

  it('a phone (≤ 700 px) keeps the old field exactly', () => {
    for (const w of [320, 360, 375, 390, 414, 600, 700]) {
      for (const [floorY, topY] of [[520, 150], [420, 190], [700, 200]]) {
        const s = tugSpots(w, floorY, topY);
        assert.deepEqual({ size: s.size, span: s.span }, before(w, floorY, topY), `${w}`);
        assert.equal(s.wide, false);
      }
    }
    assert.equal(TUG_WIDE_PX, 700);
    assert.match(PULLERS, /const far = wide \? span \* 0\.7 : 0;/, 'far = 0 on a phone: the old places');
    assert.match(PULLERS, /size=\{wide \? size \* TUG_WIDE_FLAG : size\}/);
  });

  it('wider than 700 px: smaller figures, far apart, the win lines near the sides, their flags at 70%', () => {
    const phone = tugSpots(700, 700, 200);
    const desk = tugSpots(1440, 700, 200);
    assert.equal(desk.wide, true);
    assert.ok(desk.size < phone.size, 'smaller figures');
    assert.equal(desk.size, 190 - (1440 - 700) * 0.1);
    assert.equal(desk.span, Math.min(1440 * 0.33, 520));
    assert.ok(desk.span > before(1440, 700, 200).span, 'win lines further apart');
    assert.equal(TUG_WIDE_FLAG, 0.7);
    // They stand about 70% of the way to each line, never off the edge.
    const meX = Math.max(1440 / 2 - desk.span * 0.7, backRoom(desk.size));
    assert.ok(meX > backRoom(desk.size) && meX < 1440 / 2 - desk.span * 0.6);
    assert.equal(ribbonAt(1440, desk.span, 0), 720);
    assert.ok(tugSpots(701, 700, 200).size >= 110 && tugSpots(3000, 700, 200).size === 110, 'never smaller than 110 px');
  });
});
