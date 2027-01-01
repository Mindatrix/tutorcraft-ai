import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Cảnh Việt Nam, Bước 3 (Đạt, 01/01/2027): Đại chiến Boss. The storm sky, the far mountains and the
// village hill give way to the Đồng Văn stone plateau (dongvan, by day: no dark mode) in ParallaxScene's
// skyArt slot; the paddies and the hilltop stay in front. The Boss is Hổ Ba Mươi (the set's game-patch
// bossFigure), also on the class board; players never see or hear "Bông Sấm" any more, while file
// names, variables, storage keys and the API keep their names. On phones the student stands further
// from the middle (FightStage heroSpread, 1.7 for the Boss only), so the tiger never touches them.
// The scene code is plain JS (index.js), so these tests read the sources.

const root = join(__dirname, '..', '..');
const src = (f: string) => readFileSync(join(root, f), 'utf8');
const SCENE = src('src/components/games/raid/stormScene.tsx');
const FIGHT = src('src/components/games/raid/BossFight.tsx');
const SCREENS = src('src/components/games/raid/BossScreens.tsx');
const FIGURE = src('src/components/games/raid/bossFigure.tsx');
const BOARD = src('src/components/games/raid/BongSam.tsx');
const STAGE = src('src/components/games/kit/fight/FightStage.tsx');

type Spots = { me: { x: number; y: number }; foe: { x: number; y: number }; height: number };
/** FightStage's fighterSpots, run from its source (the kit's React files do not load under node). */
const fighterSpots = (() => {
  const body = STAGE.match(/export function fighterSpots\(([^)]*)\) \{([\s\S]*?)\n\}/);
  assert.ok(body, 'fighterSpots');
  const args = body[1].replace(/: number/g, '');
  return new Function(`return function (${args}) {${body[2]}\n}`)() as (w: number, floorY: number, topY: number, heroSpread?: number) => Spots;
})();

describe('Đại chiến Boss: Đồng Văn behind the fight', () => {
  it('the scene: dongvan by day, still in the light mode, loaded in the browser only', () => {
    assert.match(SCENE, /export const BOSS_VN_SCENE = 'dongvan' as const;/);
    assert.match(SCENE, /<VietnamScene id=\{BOSS_VN_SCENE\} paused=\{still\} \/>/);
    assert.doesNotMatch(SCENE, /dusk[=:]/, 'no dark mode: the day picture');
    assert.match(SCENE, /const VietnamScene = dynamic\(\(\) => import\('\.\.\/kit\/vietnam-scenes\/VietnamScene'\)\.then\(\(m\) => m\.VietnamScene\), \{ ssr: false \}\);/);
    assert.match(FIGHT, /skyArt=\{<BossVietnamSky still=\{fx\.level !== 'full'\} \/>\}/, 'the fight: still in the light mode');
    assert.match(SCREENS, /skyArt=\{<BossVietnamSky still \/>\}/, 'the lobby is never in full motion: a still picture');
  });

  it('only the near layers stay in front; the storm sky and its glow are gone from the screens', () => {
    assert.match(SCENE, /export const BOSS_NEAR_LAYERS = \['paddy', 'hilltop'\] as const;/);
    for (const id of ['storm', 'far', 'village', 'paddy', 'hilltop']) assert.match(SCENE, new RegExp(`id: '${id}'`), `stormLayers() keeps ${id}`);
    for (const [name, f] of [['BossFight', FIGHT], ['BossScreens', SCREENS]] as const) {
      assert.match(f, /useMemo\(\(\) => bossNearLayers\(\), \[\]\)/, name);
      assert.match(f, /sky=\{BOSS_VN_SKY\}/, name);
      assert.match(f, /ground=\{\{ px: floorY - 6, share: STORM_GROUND, floor: STORM_FLOOR \}\}/, `${name}: the ground line is unchanged`);
      assert.doesNotMatch(f, /StormGlow|STORM_SKY|stormLayers\(\)/, name);
    }
  });

  it('a picture that fails is drawn in code; reduced motion stands the scene still', () => {
    const hd = src('src/components/games/kit/vietnam-scenes/hd.js');
    assert.match(hd, /dongvan/);
    const idx = src('src/components/games/kit/vietnam-scenes/index.js');
    assert.match(idx, /prefers-reduced-motion/);
    assert.ok(readdirSync(join(root, 'public/vietnam-scenes/hd')).includes('dongvan-ngay.webp'));
  });
});

describe('Đại chiến Boss: Hổ Ba Mươi', () => {
  it('the tiger from the game-patch: three forms, five poses, a taller figure', () => {
    assert.match(FIGURE, /Hổ Ba Mươi/);
    for (const f of [1, 2, 3]) assert.match(FIGURE, new RegExp(`${f}: \\{ kind: 'custom', id: 'ho-ba-muoi', tall: 1\\.55, lunge: 16, Figure: FIGURES\\[${f}\\] \\}`));
    for (const pose of ['idle', 'attack', 'hit', 'win', 'fall']) assert.match(FIGURE, new RegExp(`\\n  ${pose}: \\{ hindNear:`), pose);
    assert.match(FIGURE, /aria-label="Chân dung Hổ Ba Mươi" data-portrait="ho-ba-muoi"/);
    assert.doesNotMatch(FIGURE, /bong-sam|Bông Sấm/);
  });

  it('the class board draws the same tiger; its name, poses and data attribute stay', () => {
    assert.match(BOARD, /export type BongSamPose = 1 \| 2 \| 3 \| 'down' \| 'away';/);
    assert.match(BOARD, /export default function BongSam\(\{ pose, x, y, size, hitKey = 0, data \}/);
    assert.match(BOARD, /data-bong-sam=\{String\(pose\)\}/);
    assert.match(BOARD, /<BossFigure form=\{show\.form\} pose=\{show\.pose\} \/>/);
    assert.match(BOARD, /down: \{ form: 3, pose: 'fall' \}/);
    assert.match(BOARD, /\[data-bong-sam\] \.vc-big\{transform:none\}/, 'the fight\'s phone scale is not applied on the board');
  });

  it('no player sees or hears "Bông Sấm": every line outside a comment says Hổ Ba Mươi', () => {
    const left: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
        const p = `${dir}/${e.name}`;
        if (e.isDirectory()) walk(p);
        else if (/\.tsx?$/.test(e.name))
          src(p).split('\n').forEach((line, i) => {
            const t = line.trim();
            if (line.includes('Bông Sấm') && !/^(\/\/|\*|\/\*|\{\/\*)/.test(t)) left.push(`${p}:${i + 1}`);
          });
      }
    };
    walk('src');
    walk('app');
    assert.deepEqual(left, []);
    const modes = src('src/engine/gameModes.ts');
    assert.match(modes, /hud: \{ boss: 'Hổ Ba Mươi', hero: 'Sát thương' \}/);
    assert.match(src('src/config/playChoices.ts'), /id: 'raid', name: 'Đại chiến Boss', icon: '🐯'/);
    assert.doesNotMatch(src('src/components/games/raid/raidWords.ts'), /🌈|☁️/);
  });
});

describe('Đại chiến Boss: the student stands further away on phones (heroSpread)', () => {
  it('default 1: the same spots as before, on every width', () => {
    for (const w of [360, 375, 414, 1440]) {
      const gap = Math.min(w * 0.2, 230);
      const s = fighterSpots(w, 500, 80);
      assert.equal(s.me.x, w / 2 - gap, `${w}`);
      assert.equal(s.foe.x, w / 2 + gap, `${w}`);
    }
  });

  it('1.7 on phones: the student further left, the tiger a little right, both on screen; wide screens unchanged', () => {
    for (const w of [360, 375, 414]) {
      const a = fighterSpots(w, 500, 80);
      const b = fighterSpots(w, 500, 80, 1.7);
      assert.ok(b.me.x < a.me.x, `${w}: further away`);
      assert.ok(b.me.x >= 52, `${w}: not cut at the left edge`);
      assert.ok(b.foe.x > a.foe.x && b.foe.x - a.foe.x <= 20, `${w}: the tiger a little right`);
      assert.equal(b.height, a.height);
    }
    assert.deepEqual(fighterSpots(1440, 700, 80, 1.7), fighterSpots(1440, 700, 80));
  });

  it('only the Boss passes it; Võ Đài and the other games keep the default', () => {
    assert.match(STAGE, /const spots = fighterSpots\(p\.width, p\.floorY, p\.topY, p\.heroSpread\);/);
    assert.match(SCENE, /export const BOSS_HERO_SPREAD = 1\.7;/);
    assert.match(FIGHT, /heroSpread=\{BOSS_HERO_SPREAD\}/);
    assert.match(FIGHT, /fighterSpots\(size\.w, floorY, HUD_ROOM, BOSS_HERO_SPREAD\)/, 'the K.O. zoom follows the tiger');
    assert.match(SCREENS, /heroSpread=\{BOSS_HERO_SPREAD\}/);
    const users: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
        const p = `${dir}/${e.name}`;
        if (e.isDirectory()) walk(p);
        else if (/\.tsx?$/.test(e.name) && /heroSpread=|BOSS_HERO_SPREAD\)/.test(src(p))) users.push(p);
      }
    };
    walk('src');
    assert.deepEqual(users.sort(), ['src/components/games/raid/BossFight.tsx', 'src/components/games/raid/BossScreens.tsx']);
  });
});
