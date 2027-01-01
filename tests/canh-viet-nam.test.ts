import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Cảnh Việt Nam, Bước 0 (Đạt, 01/01/2027): the scene code is in the kit and the HD pictures of the five
// scenes in use are in public/; no game uses them yet. Kéo co→ruongbacthang, Đua thuyền→halong,
// Đại chiến Boss→dongvan, Câu cá→trangan, Leo núi→hagiang. Cờ vua, Võ Đài, Bánh Mì, Chiếm Ô: none.

const root = (p: string) => join(__dirname, '..', '..', p);
const DIR = 'src/components/games/kit/vietnam-scenes';
const HD = 'public/vietnam-scenes/hd';
const USED = { halong: ['far', 'mid', 'near'], trangan: ['img'], hagiang: ['img'], ruongbacthang: ['img'], dongvan: ['img'] } as const;
const file = (id: string, dusk: boolean, key: string) => `${id}-${dusk ? 'chieu' : 'ngay'}${key === 'img' ? '' : `-${key}`}.webp`;

describe('Cảnh Việt Nam, Bước 0: the scenes in the kit, their pictures in public', () => {
  it('the code: index, its types, hd, core, god, actors and the four scene files', () => {
    for (const f of ['index.js', 'index.d.ts', 'hd.js', 'core.js', 'god.js', 'actors.js', 'scenes-nature.js', 'scenes-village.js', 'scenes-extra.js', 'scenes-water.js']) {
      assert.ok(existsSync(root(`${DIR}/${f}`)), f);
    }
    const index = readFileSync(root(`${DIR}/index.js`), 'utf8');
    for (const m of index.matchAll(/from "\.\/([\w-]+\.js)"/g)) assert.ok(existsSync(root(`${DIR}/${m[1]}`)), `index.js needs ${m[1]}`);
    const types = readFileSync(root(`${DIR}/index.d.ts`), 'utf8');
    for (const id of Object.keys(USED)) assert.match(types, new RegExp(`"${id}"`), id);
  });

  it('the pictures: day and dusk of the five scenes (Hạ Long in three layers), and nothing else', () => {
    const hd = readFileSync(root(`${DIR}/hd.js`), 'utf8');
    const want: string[] = [];
    for (const [id, keys] of Object.entries(USED)) {
      assert.match(hd, new RegExp(`${id}: \\[${keys.map((k) => `"${k}"`).join(', ')}\\]`), `hd.js reads ${id} as ${keys.join(', ')}`);
      for (const dusk of [false, true]) for (const k of keys) want.push(file(id, dusk, k));
    }
    assert.deepEqual(readdirSync(root(HD)).sort(), want.sort());
    for (const f of want) assert.equal(readFileSync(root(`${HD}/${f}`)).subarray(8, 12).toString('latin1'), 'WEBP', f);
  });

  it('no game uses them yet (Bước 0)', () => {
    const games = root('src/components');
    const uses = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = join(dir, e.name);
        if (e.isDirectory()) return p.endsWith('vietnam-scenes') ? [] : uses(p);
        return /\.tsx?$/.test(e.name) && readFileSync(p, 'utf8').includes('vietnam-scenes') ? [p] : [];
      });
    assert.deepEqual(uses(games).map((f) => f.slice(games.length + 1)).sort(), ['games/climb/haGiangMountain.tsx', 'games/fishing/pondScene.tsx', 'games/kayak/kayakScene.tsx', 'games/raid/stormScene.tsx', 'games/tug/tugScene.tsx'], 'Bước 5 (01/01/2027): chỉ Kéo co, Đua thuyền, Boss, Câu cá và Leo núi dùng cảnh');
  });
});
