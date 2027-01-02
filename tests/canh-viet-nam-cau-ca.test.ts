import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Cảnh Việt Nam, Bước 4 (Đạt, 01/01/2027): Câu cá. The lotus pond of the summer camp (its sky, hills,
// far shore and near bank) gives way to Tràng An seen from above (trangan), at dusk as the pond was at
// sunset, in ParallaxScene's skyArt slot. The water in front is the river running on: no edge line,
// no fill at the top, in Tràng An's dusk colours; the angler stands on a bamboo deck whose posts stand
// in the river, and the line ends at Cá khủng (or the float) on the water. The scene's own anglers and
// their flags are not drawn. The rules, the score, the fish, the HUD and the question card stay.
// The scene code is plain JS (index.js), so these tests read the sources.

const root = join(__dirname, '..', '..');
const src = (f: string) => readFileSync(join(root, f), 'utf8');
const SCENE = src('src/components/games/fishing/pondScene.tsx');
const FIGHT = src('src/components/games/fishing/FishingFight.tsx');
const SCREENS = src('src/components/games/fishing/FishingScreens.tsx');
const FIELD = src('src/components/games/fishing/anglerFigures.tsx');
const SET = src('src/components/games/kit/vietnam-scenes/index.js');
const NATURE = src('src/components/games/kit/vietnam-scenes/scenes-nature.js');
const RIVER = /\/\*\* The river in front of Tràng An at dusk[\s\S]*?\n}\n/;

describe('Câu cá: Tràng An behind the river', () => {
  it('the scene: trangan at dusk, still in the light mode, loaded in the browser only', () => {
    assert.match(SCENE, /export const FISH_VN_SCENE = 'trangan' as const;/);
    assert.match(SCENE, /<VietnamScene id=\{FISH_VN_SCENE\} dusk paused=\{still\} \/>/, 'dusk: the pond was at sunset');
    assert.match(SCENE, /const VietnamScene = dynamic\(\(\) => import\('\.\.\/kit\/vietnam-scenes\/VietnamScene'\)\.then\(\(m\) => m\.VietnamScene\), \{ ssr: false \}\);/);
    assert.match(FIGHT, /skyArt=\{<FishingVietnamSky still=\{fx\.level !== 'full'\} \/>\}/, 'the fight: still in the light mode');
    assert.match(SCREENS, /skyArt=\{<FishingVietnamSky still \/>\}/, 'the lobby is never in full motion: a still picture');
    assert.ok(readdirSync(join(root, 'public/vietnam-scenes/hd')).includes('trangan-chieu.webp'));
  });

  it('the pond\'s layers are gone from the game: one river layer, clear at the top, no edge line', () => {
    for (const [name, f] of [['FishingFight', FIGHT], ['FishingScreens', SCREENS]] as const) {
      assert.match(f, /useMemo\(\(\) => fishingLayers\('trangan'\), \[\]\)/, name);
      assert.match(f, /ground=\{\{ px: waterY, share: POND_GROUND, floor: TRANGAN_FLOOR \}\}/, `${name}: the water line is unchanged`);
      assert.doesNotMatch(f, /PondSun|POND_FLOOR|POND_LEAVES|pondLayers\(\)/, name);
    }
    const river = SCENE.match(RIVER)?.[0] ?? '';
    assert.ok(river, 'tranganRiver');
    assert.match(river, /<stop offset="0" stopColor="#a87c92" stopOpacity="0" \/>/, 'no fill at the top');
    assert.doesNotMatch(river, /#c9e9ef|strokeWidth="4" fill="none"/, 'no edge line');
    assert.doesNotMatch(river, /Lotus|Pad|Ao sen/, 'no lotus pond');
    assert.match(SCENE, /return place === 'trangan' \? \[tranganRiver\(\)\] : pondLayers\(\);/);
    // The pond itself (the card art) is unchanged.
    for (const id of ['sky', 'far', 'shore', 'bank', 'pond']) assert.match(SCENE, new RegExp(`id: '${id}'`), `pondLayers() keeps ${id}`);
  });

  it('the angler\'s place fits: a bamboo deck standing in the river, water and ripples in Tràng An\'s colours', () => {
    assert.match(FIELD, /<g data-dock="tre">/);
    assert.match(FIELD, /height=\{len\}/, 'the posts go down into the water');
    assert.doesNotMatch(FIELD, /#b07a45|#6b4423/, 'no camp planks of another tone');
    assert.match(FIELD, /const WATER = '#86627a';/);
    assert.doesNotMatch(FIELD, /#c9e9ef|#3f8696/, 'no pond teal left on the river');
    // The line ends on the water: at Cá khủng's mouth, or at the float on the water line.
    assert.match(FIELD, /const float = \{ x: [^}]+, y: p\.waterY \+ 2 \};/);
  });

  it('no wrong flag: the scene\'s own anglers (with their flags) are off; a flag in the set is the Vietnamese one', () => {
    assert.doesNotMatch(SCENE.match(/export function FishingVietnamSky[\s\S]*?\n}\n/)?.[0] ?? '', /actors/);
    assert.match(SET, /actors: !!opts\.actors/, 'off unless asked for');
    assert.match(NATURE, /if \(actors\) SEATS\.forEach/);
    assert.match(src('src/components/games/kit/vietnam-scenes/core.js'), /export function vnFlag/);
  });

  it('players read Tràng An, not "ao sen"', () => {
    for (const f of ['src/components/games/fishing/FishingScreens.tsx', 'src/engine/gameModes.ts', 'src/config/playChoices.ts', 'src/components/games/fishing/fishWords.ts', 'src/components/BattleArena.tsx']) {
      const lines = src(f)
        .split('\n')
        .filter((l) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l));
      assert.ok(!lines.some((l) => /ao sen/i.test(l)), f);
    }
    assert.match(SCREENS, /Sông Tràng An lúc hoàng hôn/);
    assert.match(src('src/config/playChoices.ts'), /Đấu Cá khủng trên sông Tràng An/);
    // The game's name (Đạt, 01/01/2027): Câu Cá Tràng An; its id (river_fishing) is unchanged.
    assert.match(src('src/components/games/fishing/fishWords.ts'), /title: 'Câu Cá Tràng An',/);
    assert.match(src('src/engine/gameModes.ts'), /nameVi: 'Câu Cá Tràng An',/);
    for (const f of ['src/components/games/fishing/fishWords.ts', 'src/engine/gameModes.ts']) assert.doesNotMatch(src(f), /'Câu Cá Trại Hè'/, f);
  });
});
