import * as k from "./core.js";
import { boat, junk } from "./actors.js";
const { wrap } = k;

/* Đua thuyền */
export const halong = {
  name: "Vịnh Hạ Long", game: "Đua thuyền", ground: 0.82,
  build(d, pre) {
    const hz = d ? [232, 146, 122] : [188, 214, 222];
    return {
      sky: k.sky(380, d ? [[34, 42, 86], [126, 82, 128], [236, 126, 104], [255, 204, 128]] : [[52, 118, 190], [112, 176, 220], [184, 218, 232], [244, 236, 214]], d ? [255, 190, 140] : [255, 255, 252], d ? [112, 70, 112] : [168, 192, 214]),
      far: pre?.far || k.karst(5, [[90, 190, 120], [230, 120, 85], [330, 230, 100], [520, 110, 150], [640, 200, 90], [800, 150, 130], [920, 120, 75]], hz, 0.62, d),
      mid: pre?.mid || k.karst(23, [[110, 150, 200], [215, 90, 110], [470, 190, 170], [740, 110, 230], [835, 130, 130]], hz, 0.3, d),
      near: pre?.near || k.karst(61, [[140, 165, 285], [600, 120, 200], [680, 80, 110]], hz, 0.04, d),
    };
  },
  anchors(L, W) { return [{ role: "thuyen-xa", x: W * 0.4, y: 548, h: 40 }, { role: "thuyen-gan", x: W * 0.52, y: 636, h: 54 }]; },
  draw(g, L, { W, t, dist, dusk: d, actors, boost, junkNear }) {
    const hz = 380, sx = W * 0.72;
    g.drawImage(L.sky, 0, 0, W, hz + 1);
    k.sun(g, sx, d ? 262 : 96, d ? 25 : 20, d ? [255, 224, 160] : [255, 251, 234], d ? [255, 165, 100] : [255, 240, 196]);
    k.water(g, W, hz, d ? ["#f0a583", "#9a6486", "#3f426c", "#141f3a"] : ["#cfe6e2", "#6fbcb6", "#1f8288", "#0a4652"]);
    const lay = (img, sp, base) => { k.reflect(g, W, t, img, dist * sp, base); k.scroll(g, W, img, dist * sp, base); };
    lay(L.far, 0.1, hz + 2); k.mist(g, W, hz, 34, d ? [255, 176, 150] : [225, 240, 240], d ? 0.45 : 0.6);
    lay(L.mid, 0.28, hz + 22);
    junk(g, t, wrap(W * 0.34 - dist * 0.2, W + 400) - 100, hz + 44, 0.6, d);
    lay(L.near, 0.55, hz + 66);
    k.ripples(g, W, t, dist, hz); k.glitter(g, t, sx, hz, d ? [255, 184, 96] : [255, 238, 186], d ? 0.75 : 0.5);
    if (junkNear) junk(g, t, wrap(W * 0.92 - dist * 0.42, W + 600) - 140, hz + 108, 1.4, d);
    if (actors) { boat(g, t, W * 0.4 + Math.sin(t * 0.5) * 14, 548, 0.82, "#d94b3c", "#701f26", 1.15); boat(g, t, W * 0.52 + boost * 46, 636, 1.08, "#3c6c9c", "#152f4c", 1 + boost * 1.4); }
    k.birds(g, W, t, 160, d ? "#241830" : "#f8fbfc"); k.vignette(g, W);
  },
};

