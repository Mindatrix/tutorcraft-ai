import * as k from "./core.js";
import { person } from "./god.js";
const { H, TILE, wrap, mix, fbm, noise, sm, cl, per } = k;
function hut(g, r, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = "#3a2c30"; g.fillRect(-34, -30, 68, 30);
  g.fillStyle = "#ffc468"; for (const i of [-22, 8]) g.fillRect(i, -22, 14, 13); g.restore();
  g.globalCompositeOperation = "lighter"; k.glow(g, x, y - 15 * s, 40 * s, [255, 170, 70], 0.3); g.globalCompositeOperation = "source-over"; k.roof(g, x, y - 58 * s, 40 * s, 32 * s, true);
}
function bamboo(g, t, x, base, n, seed) {
  const r = k.rnd(seed);
  for (let i = 0; i < n; i++) {
    const bx = x + (r() - 0.5) * 70, h = 170 + r() * 150, sway = 18 + Math.sin(t * 1.7 + i) * 14 + r() * 30, tx = bx + sway, ty = base - h;
    g.strokeStyle = i % 2 ? "#1c3428" : "#2c4a32"; g.lineWidth = 4; g.beginPath(); g.moveTo(bx, base); g.quadraticCurveTo(bx, base - h * 0.7, tx, ty); g.stroke();
    for (let j = 0; j < 30; j++) { const u = 0.55 + r() * 0.45, px = bx + sway * u * u + (r() - 0.3) * 40, py = base - h * u + (r() - 0.5) * 30; k.oval(g, px, py, 13, 2.2, r() > 0.6 ? "#3e6440" : "#1e3a2c", 0.3 + r() * 0.8); }
  }
}
/* Đại chiến Boss. still = true (hoặc giảm chuyển động) thì không chớp */
export const doigiong = {
  name: "Đồi giông ven làng", game: "Đại chiến Boss", ground: 0.82,
  build(d, pre) {
    const hz = d ? [96, 74, 108] : [104, 120, 148];
    return {
      sky: k.sky(470, d ? [[14, 10, 34], [44, 28, 66], [96, 56, 92], [196, 100, 90]] : [[22, 30, 52], [52, 66, 94], [96, 112, 142], [176, 180, 180]], d ? [150, 104, 140] : [160, 170, 190], d ? [18, 12, 36] : [26, 32, 52], 1.25),
      far: pre?.far || k.ridge(420, 51, 340, 140, 0.009, mix([26, 34, 52], hz, 0.3), mix([70, 90, 100], hz, 0.3), hz, 0.25),
      mid: pre?.mid || k.ridge(420, 67, 390, 110, 0.008, [18, 34, 36], [70, 98, 70], hz, 0.08),
      village: pre?.village || k.layer(TILE, 130, (g) => { const r = k.rnd(8); for (let i = 0; i < 7; i++) hut(g, r, 60 + i * 140 + r() * 40, 100 + r() * 24, 0.55 + r() * 0.3); for (let i = 0; i < 24; i++) k.crown(g, r, r() * TILE, 118, 24, 20, [10, 24, 24], [44, 70, 54], 60); }),
      ground: pre?.ground || k.raster(TILE, 210, (X, y) => {
        const top = 40 - per((a) => fbm(a * 0.006, 4, 4), X) * 50 + 14;
        if (y < top - noise(X * 0.6, 3) * 9) return null;
        const grain = noise(X * 0.55, y * 0.14) * 0.5 + fbm(X * 0.04, y * 0.06, 4) * 0.5;
        const road = Math.abs(y - 96 - (per((a) => fbm(a * 0.01, 9, 3), X) - 0.5) * 16) - 17 - noise(X * 0.35, 2) * 6;
        const grass = mix([14, 30, 26], [96, 124, 72], cl((grain - 0.5) * 2.2 + 0.5 - (y / 210) * 0.45));
        return road > 6 ? grass : mix(mix([66, 54, 46], [140, 116, 92], cl(noise(X * 0.4, y * 0.6) * 0.7 + fbm(X * 0.05, y * 0.12, 3) - 0.35)), grass, sm(-3, 6, road));
      }),
    };
  },
  anchors(L, W) { return [0.14, 0.26, 0.38, 0.5].map((u) => ({ role: "anh-hung", x: W * u, y: 588, h: 52 })).concat({ role: "boss", x: W * 0.8, y: 588, h: 130 }); },
  draw(g, L, { W, t, dist, still, actors }) {
    g.drawImage(L.sky, 0, 0, W, 470);
    const c = t % 7.3, flash = !still && c < 0.22 ? 1 - c / 0.22 : 0;
    if (flash) {
      const r = k.rnd(2 + Math.floor(t / 7.3)); let x = W * (0.2 + r() * 0.6), y = 0; g.strokeStyle = `rgba(232,236,255,${flash})`; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, y);
      while (y < 290) { x += (r() - 0.5) * 46; y += 18 + r() * 22; g.lineTo(x, y); } g.stroke(); g.fillStyle = `rgba(200,210,255,${flash * 0.2})`; g.fillRect(0, 0, W, 470);
    }
    k.scroll(g, W, L.far, dist * 0.06, 500); k.mist(g, W, 440, 56, [150, 160, 190], 0.4);
    k.scroll(g, W, L.mid, dist * 0.14, 560);
    k.scroll(g, W, L.village, dist * 0.22, 522); k.mist(g, W, 506, 26, [130, 140, 170], 0.3);
    g.fillStyle = "#0e1e1a"; g.fillRect(0, 640, W, 60);
    k.scroll(g, W, L.ground, dist * 0.45, H);
    bamboo(g, t, 6, H - 90, 7, 3); bamboo(g, t, W - 24, H - 110, 6, 9);
    if (actors) doigiong.anchors(L, W).slice(0, 4).forEach((a, i) => { const q = a.h / 30; k.glow(g, a.x + 9 * q, a.y - 14 * q, 46, [255, 190, 90], 0.4); person(g, a.x, a.y + (i % 2) * 6, q, ["#c8342c", "#2c5ca8", "#2c8a52", "#8a4aa8"][i], i % 2 === 0); k.oval(g, a.x + 9 * q, a.y - 14 * q + (i % 2) * 6, 3 * q, 4 * q, "#ffd070"); });
    g.strokeStyle = "rgba(196,210,240,.28)"; g.lineWidth = 1; g.beginPath();
    for (let i = 0; i < 190; i++) { const s = 420 + (i % 5) * 70, y = wrap(i * 83 + t * s, H + 40) - 20, x = wrap(i * 149 + y * 0.22 + t * 30, W + 40) - 20; g.moveTo(x, y); g.lineTo(x + 4, y + 16); } g.stroke();
    k.vignette(g, W, 0.5);
  },
};

const DINH = [300, 470], BRIDGE = 205;
const riverAt = (X) => 250 + Math.sin(X * 0.012) * 90 + Math.sin(X * 0.031) * 24;
/* Chiếm ô: nền đồng quê nhìn từ trên cao (không phải bản đồ quốc gia) */
export const dongque = {
  name: "Đồng quê nhìn từ cao", game: "Chiếm ô", ground: 0.5,
  build(d, pre) {
    return {
      map: pre?.map || k.layer(TILE, H, (g) => {
        g.drawImage(k.raster(TILE, H, (X, y) => {
          const wx = X + (fbm(X * 0.02, y * 0.02, 3) - 0.5) * 34, wy = y + (fbm(X * 0.02 + 9, y * 0.02, 3) - 0.5) * 34;
          const row = Math.floor(wy / 62), ux = wx + noise(row, 1) * 90, col = Math.floor(ux / 84), pick = (noise(col * 7.3, row * 5.1) * 9) | 0;
          let c = [[104, 156, 62], [150, 178, 66], [214, 182, 70], [86, 138, 66], [184, 192, 92], [120, 166, 74]][pick % 6];
          c = mix(c, [255, 244, 170], (noise(X * 0.5, y * 0.5) - 0.5) * 0.5 + (Math.sin((pick % 2 ? X : y) * 1.3) > 0.4 ? 0.1 : 0));
          const bx = wrap(ux, 84), by = wrap(wy, 62);
          if (bx < 3.5 || by < 3.5) c = [196, 168, 112];
          const dr = Math.abs(y - riverAt(X));
          if (dr < 40) c = dr < 31 ? mix([34, 118, 134], [132, 196, 190], fbm(X * 0.03, y * 0.14, 4) * (dr / 31)) : [208, 188, 132];
          return d ? mix(c, [120, 58, 80], 0.34) : c;
        }), 0, 0, TILE, H);
        const r = k.rnd(21), groups = [];
        for (let n = 0; n < 14; n++) { const cx = r() * TILE, cy = 40 + r() * (H - 80); if (Math.abs(cy - riverAt(cx)) < 82 || Math.hypot(cx - DINH[0], cy - DINH[1]) < 90 || groups.some((q) => Math.hypot(q[0] - cx, q[1] - cy) < 110)) continue; groups.push([cx, cy]); }
        /* đường làng nối các xóm và đình qua cây cầu */
        const path = (pts) => { for (const [w, c] of [[9, "#8a7044"], [5.5, d ? "#b8906c" : "#e0c898"]]) { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = g.lineCap = "round"; g.beginPath(); g.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], bend = (i % 2 ? 1 : -1) * Math.min(26, Math.hypot(x1 - x0, y1 - y0) * 0.14), nx = -(y1 - y0), ny = x1 - x0, L = Math.hypot(nx, ny) || 1; g.bezierCurveTo(x0 + (x1 - x0) * 0.33 + (nx / L) * bend, y0 + (y1 - y0) * 0.33 + (ny / L) * bend, x0 + (x1 - x0) * 0.66 - (nx / L) * bend, y0 + (y1 - y0) * 0.66 - (ny / L) * bend, x1, y1); } g.stroke(); } };
        const north = [BRIDGE, riverAt(BRIDGE) - 52], south = [BRIDGE, riverAt(BRIDGE) + 52];
        path([south, [DINH[0], DINH[1] - 36]]);
        for (const [cx, cy] of groups) { const hub = cy > riverAt(cx) ? (Math.hypot(cx - DINH[0], cy - DINH[1]) < Math.hypot(cx - south[0], cy - south[1]) ? DINH : south) : north; path([[cx, cy], hub]); }
        path([north, [BRIDGE, 0]]);
        /* cầu gạch bắc ngang sông */
        g.fillStyle = "rgba(8,30,30,.35)"; g.fillRect(BRIDGE - 6, riverAt(BRIDGE) - 44, 26, 92);
        g.fillStyle = "#c8a878"; g.fillRect(BRIDGE - 11, riverAt(BRIDGE) - 52, 22, 104); g.fillStyle = "#8a4a30"; for (const k2 of [-12, 9]) g.fillRect(BRIDGE + k2, riverAt(BRIDGE) - 52, 3, 104);
        const roof = (x, y, w, h) => {
          g.fillStyle = "rgba(16,30,10,.38)"; g.beginPath(); g.moveTo(x - w / 2, y + h / 2); g.lineTo(x + w / 2, y - h / 2 + 2); g.lineTo(x + w / 2 + 9, y - h / 2 + 10); g.lineTo(x + w / 2 + 9, y + h / 2 + 9); g.lineTo(x - w / 2 + 9, y + h / 2 + 9); g.closePath(); g.fill();
          g.fillStyle = d ? "#b08858" : "#e6c488"; g.fillRect(x - w / 2 + 1.5, y + h / 2 - 1, w - 3, 5); g.fillStyle = "#4a2a18"; for (let u = x - w / 2 + 4; u < x + w / 2 - 4; u += 5) g.fillRect(u, y + h / 2, 2, 4);
          const hi = r() > 0.5 ? "#d06c42" : "#b8502f"; g.fillStyle = hi; g.fillRect(x - w / 2, y - h / 2, w, h / 2); g.fillStyle = "#86341f"; g.fillRect(x - w / 2, y, w, h / 2);
          g.lineWidth = 0.55; for (let u = x - w / 2 + 1.6; u < x + w / 2; u += 2.3) { g.strokeStyle = "rgba(60,16,8,.5)"; g.beginPath(); g.moveTo(u, y - h / 2); g.lineTo(u, y + h / 2); g.stroke(); g.strokeStyle = "rgba(255,206,160,.3)"; g.beginPath(); g.moveTo(u + 0.8, y - h / 2); g.lineTo(u + 0.8, y); g.stroke(); }
          g.strokeStyle = "#f0c8a0"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x - w / 2 - 1.5, y - 1); g.lineTo(x - w / 2 + 2, y); g.lineTo(x + w / 2 - 2, y); g.lineTo(x + w / 2 + 1.5, y - 1); g.stroke(); g.strokeStyle = "rgba(50,20,10,.7)"; g.lineWidth = 0.7; g.strokeRect(x - w / 2, y - h / 2, w, h);
        };
        const free = (x, y, m) => Math.abs(y - riverAt(x)) > 46 + m && Math.hypot(x - DINH[0], y - DINH[1]) > 70 + m && !groups.some((q) => Math.hypot(q[0] - x, q[1] - y) < 62 + m) && x > 14 && x < TILE - 14;
        const spot = (m) => { for (let i = 0; i < 40; i++) { const x = r() * TILE, y = 20 + r() * (H - 40); if (free(x, y, m)) return [x, y]; } return null; };
        /* ao sen, đống rơm, trâu, người đội nón ngoài đồng */
        for (let n = 0; n < 6; n++) { const p = spot(14); if (!p) continue; const [x, y] = p; k.oval(g, x, y, 21, 13, "#7c6a42"); k.oval(g, x, y + 1, 18, 10.5, d ? "#3c3458" : "#2f7f86"); k.oval(g, x - 5, y - 3, 8, 2.4, "rgba(220,248,240,.45)"); for (let i = 0; i < 9; i++) { const u = x + (r() - 0.5) * 28, v = y + (r() - 0.5) * 14; k.oval(g, u, v, 2.6, 1.7, "#5c9a48"); if (i % 3 === 0) k.oval(g, u, v - 1.4, 1.3, 1.6, "#f49cc0"); } }
        for (let n = 0; n < 16; n++) { const p = spot(2); if (!p) continue; const [x, y] = p; k.oval(g, x + 4, y + 4, 8, 4.5, "rgba(16,30,10,.35)"); k.shape(g, `M${x - 7} ${y + 3} Q${x - 5} ${y - 10} ${x} ${y - 12} Q${x + 5} ${y - 10} ${x + 7} ${y + 3} Q${x} ${y + 7} ${x - 7} ${y + 3} Z`, "#d8ac48", "#7a5a20", 0.8); g.strokeStyle = "rgba(255,240,180,.7)"; g.lineWidth = 0.6; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(x, y - 11); g.lineTo(x + i * 2.6, y + 3); g.stroke(); } }
        for (let n = 0; n < 9; n++) { const p = spot(4); if (!p) continue; const [x, y] = p, f = r() > 0.5 ? 1 : -1; k.oval(g, x + 3, y + 4, 9, 3.6, "rgba(16,30,10,.35)"); k.oval(g, x, y, 8, 5, "#4a4a54"); k.oval(g, x + 9 * f, y - 2, 3.6, 3, "#3c3c46"); g.strokeStyle = "#d8ccb0"; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 7 * f, y - 4); g.quadraticCurveTo(x + 10 * f, y - 9, x + 13 * f, y - 4); g.stroke(); }
        for (let n = 0; n < 46; n++) { const p = spot(0); if (!p) continue; const [x, y] = p; k.oval(g, x + 3, y + 3, 4, 2.2, "rgba(16,30,10,.35)"); k.oval(g, x, y, 2.6, 3.6, ["#8a3a30", "#3a5a8a", "#6a4a7a", "#4a3a2a"][n % 4]); k.oval(g, x, y - 3.4, 4.2, 3, "#f0dc9c"); k.oval(g, x - 1, y - 4.2, 1.6, 1.1, "#fff4cc"); }
        for (let n = 0; n < 26; n++) { const p = spot(6); if (!p) continue; const [x, y] = p; k.oval(g, x + 6, y + 6, 9, 6, "rgba(10,30,10,.32)"); k.crown(g, r, x, y, 9 + r() * 5, 9 + r() * 4, [18, 60, 36], [124, 172, 62], 46); }
        for (const [cx, cy] of groups) {
          k.oval(g, cx, cy, 44, 34, "rgba(206,170,116,.85)");
          for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283; if (i % 7 === 0) continue; k.crown(g, r, cx + Math.cos(a) * 46, cy + Math.sin(a) * 36, 6, 7, [30, 74, 30], [160, 190, 70], 16); }
          for (const [dx, dy] of [[-24, -16], [6, -20], [-20, 12], [14, 8], [28, -6]]) roof(cx + dx + (r() - 0.5) * 6, cy + dy + (r() - 0.5) * 6, 20, 15);
          k.crown(g, r, cx + 46, cy + 16, 22, 19, [20, 62, 34], [120, 170, 66], 80);
        }
        /* đình làng giữa sân gạch */
        g.fillStyle = "#d8946c"; g.fillRect(DINH[0] - 46, DINH[1] - 34, 92, 72); roof(DINH[0], DINH[1] - 10, 62, 34); roof(DINH[0] - 34, DINH[1] + 16, 18, 28); roof(DINH[0] + 34, DINH[1] + 16, 18, 28);
        k.crown(g, r, DINH[0] - 62, DINH[1] - 16, 24, 21, [14, 54, 32], [138, 184, 60], 100);
        for (let i = 0; i < 90; i++) { const x = r() * TILE, y = riverAt(x) + (r() > 0.5 ? 46 : -46) + (r() - 0.5) * 14; k.oval(g, x + 5, y + 6, 8, 6, "rgba(10,30,10,.3)"); k.crown(g, r, x, y, 9, 9, [18, 60, 36], [110, 160, 60], 26); }
      }),
      shade: k.raster(TILE, H, (X, y) => { const n = per((a) => fbm(a * 0.006, y * 0.009, 5), X); return [8, 24, 40, sm(0.56, 0.78, n) * 90]; }),
    };
  },
  draw(g, L, { W, t, dusk: d }) {
    k.scroll(g, W, L.map, 0, H);
    /* đò xuôi theo dòng, chui dưới cầu */
    for (let i = 0; i < 3; i++) { const x = wrap(i * 190 + t * (9 + i * 2), W + 80) - 40, y = riverAt(x), ang = Math.atan2(riverAt(x + 4) - y, 4); if (Math.abs(x - BRIDGE) < 24) continue; g.save(); g.translate(x, y + (i - 1) * 9); g.rotate(ang); k.oval(g, -16, 0, 14, 3, "rgba(255,255,255,.3)"); k.oval(g, 0, 3, 13, 5, "rgba(5,30,30,.35)"); k.shape(g, "M-13 0 Q0 -8 13 0 Q0 8 -13 0 Z", "#8a5a32", "#3a2010", 1); k.oval(g, -3, 0, 4.4, 4.4, "#ecd493"); g.restore(); }
    k.vnFlag(g, DINH[0] + 2, DINH[1] - 70, 30, t); g.fillStyle = "#e8e4dc"; g.fillRect(DINH[0], DINH[1] - 70, 2, 74);
    for (let i = 0; i < 40; i++) { const x = wrap(i * 61 + t * 14, W + 40) - 20, y = 250 + Math.sin(x * 0.012) * 90 + Math.sin(x * 0.031) * 24 + Math.sin(i * 7) * 22; k.oval(g, x, y, 8, 1.2, `rgba(255,255,255,${0.2 + 0.3 * Math.max(0, Math.sin(t * 3 + i))})`); }
    k.scroll(g, W, L.shade, t * 9, H);
    k.birds(g, W, t, 140, d ? "#2a1a30" : "#fff", 4); k.vignette(g, W, 0.45);
  },
};
