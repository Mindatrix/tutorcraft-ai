import { H, WW, R, cl, mix, sm, rgb, noise, fbm, rnd, grad, oval, shape, glow, camera, stage, quad, line3, hipRoof, block, canopy, person, cloudBank, farRange, sitter, fighter, vnFlag } from "./god.js";
import { sky, sun, vignette, birds, wrap, scroll } from "./core.js";

const LC = [[232, 62, 48], [250, 170, 40], [240, 96, 60], [226, 76, 128], [70, 170, 150]];
function lantern(g, x, y, s, c, d) {
  if (d) { g.globalCompositeOperation = "lighter"; glow(g, x, y, 24 * s, c, 0.5); g.globalCompositeOperation = "source-over"; }
  oval(g, x, y, 7 * s, 8.5 * s, rgb(mix(c, [0, 0, 0], 0.12))); oval(g, x, y, 4 * s, 8 * s, rgb(c)); oval(g, x + s, y - s, 1.8 * s, 5 * s, rgb(mix(c, [255, 250, 200], 0.6)));
  g.fillStyle = "#5a2e14"; g.fillRect(x - 3 * s, y - 10 * s, 6 * s, 2.4 * s); g.fillRect(x - 3 * s, y + 8 * s, 6 * s, 2.4 * s);
  g.strokeStyle = "#d9a23c"; g.lineWidth = s; g.beginPath(); g.moveTo(x, y + 10 * s); g.lineTo(x, y + 16 * s); g.stroke();
}
function ground(g, cam, z0, z1, x0, x1, fill) { quad(g, cam, [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], fill); }
const window3 = (g, cam, x, y, z, w, h, lit) => { quad(g, cam, [[x - w - 2, y - 2, z], [x + w + 2, y - 2, z], [x + w + 2, y + h + 2, z], [x - w - 2, y + h + 2, z]], "#4a2a1a"); quad(g, cam, [[x - w, y, z], [x + w, y, z], [x + w, y + h, z], [x - w, y + h, z]], lit ? "#ffca68" : "#2e4a44"); for (const k of [-0.5, 0, 0.5]) line3(g, cam, [x + w * k, y, z], [x + w * k, y + h, z], "#4a2a1a", 1); };
function house(g, cam, r, x, z, a, b, h, d) {
  const tone = d ? [138, 100, 54] : [240, 188, 80];
  quad(g, cam, [[x - a, 0.5, z - b - 16], [x + a + 26, 0.5, z - b - 16], [x + a + 26, 0.5, z + b], [x - a, 0.5, z + b]], "rgba(20,10,10,.22)");
  block(g, cam, x, z, a, b, h, rgb(mix(tone, [120, 60, 20], r() * 0.25)), rgb(mix(tone, [30, 14, 8], 0.45)));
  const n = a > 46 ? 3 : 2;
  for (let i = 0; i < n; i++) { const wx = x - a + ((2 * a) / n) * (i + 0.5); window3(g, cam, wx, h * 0.55, z - b - 0.5, (a / n) * 0.5, h * 0.27, d && r() > 0.25); window3(g, cam, wx, 3, z - b - 0.5, (a / n) * 0.55, h * 0.34, d && r() > 0.2); }
  quad(g, cam, [[x - a - 4, h * 0.47, z - b - 16], [x + a + 4, h * 0.47, z - b - 16], [x + a, h * 0.52, z - b], [x - a, h * 0.52, z - b]], d ? "#4a2420" : "#9a4a30", "#3a1810");
  hipRoof(g, cam, x, h, z, a + 12, b + 14, 30 + r() * 14, d ? [112, 56, 52] : [172, 84, 52]);
  if (r() > 0.45) { const [sx, sy] = cam.p(x - a + r() * a * 2, h * 0.62, z - b - 10); canopy(g, r, sx, sy, (14 + r() * 8) * cam.s(z), d ? [66, 20, 52] : [160, 30, 96], d ? [160, 62, 104] : [255, 112, 164], 60); }
}

/* ───────── Quán bánh mì: phố cổ Hội An nhìn từ cao ───────── */
function stall(g, cam, d) {
  const z = 500, s = cam.s(z), P = (x, y, dz = 0) => cam.p(x, y, z + dz);
  if (d) { const [gx, gy] = P(0, 40); g.globalCompositeOperation = "lighter"; glow(g, gx, gy, 190, [255, 176, 80], 0.42); g.globalCompositeOperation = "source-over"; }
  quad(g, cam, [[-92, 0.6, z - 44], [112, 0.6, z - 44], [112, 0.6, z + 30], [-92, 0.6, z + 30]], "rgba(20,8,6,.35)");
  for (const x of [-92, 92]) line3(g, cam, [x, 0, z + 26], [x, 122, z + 26], "#5a3418", 6 * s);
  { const [x, y] = P(44, 26, 30); person(g, x, y, s * BM, "#8c2f3b"); }
  block(g, cam, 0, z, 92, 26, 34, "#1f7a6e", "#10483f");
  quad(g, cam, [[-92, 34, z - 26], [92, 34, z - 26], [92, 34, z + 26], [-92, 34, z + 26]], "#caa06a", "#6a4424", 1.5);
  quad(g, cam, [[-80, 4, z - 27], [80, 4, z - 27], [80, 30, z - 27], [-80, 30, z - 27]], "#ffe9a8", "#8a2a18", 2);
  { const [x, y] = P(0, 17, -27); g.fillStyle = "#b02418"; g.font = `900 ${Math.round(24 * s)}px system-ui,sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("BÁNH MÌ", x, y); }
  /* ổ bánh, nhân, tủ kính */
  const loaf = (x, y, dz) => { const [a, b] = P(x, y, dz); oval(g, a, b, 16 * s, 6.5 * s, "#b4701f", -0.25); oval(g, a - s, b - 2 * s, 13 * s, 4 * s, "#eeb04a", -0.25); g.strokeStyle = "#ffe0a0"; g.lineWidth = 1.2; for (const i of [-6, 0, 6]) { g.beginPath(); g.moveTo(a + (i - 3) * s, b - (4 - i * 0.2) * s); g.lineTo(a + (i + 3) * s, b - (1 - i * 0.2) * s); g.stroke(); } };
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) loaf(-72 + i * 22 + row * 11, 39 + row * 8, -8);
  for (const [x, c, dz] of [[14, "#4c9a38", -14], [38, "#e8742c", -14], [62, "#c8342c", -14], [78, "#f0d060", 4], [20, "#8a4a2a", 2]]) { const [a, b] = P(x, 37, dz); oval(g, a, b, 10 * s, 5.4 * s, "#e8e4d8"); oval(g, a, b - 2 * s, 7 * s, 3.6 * s, c); }
  quad(g, cam, [[-88, 34, z - 24], [0, 34, z - 24], [0, 68, z - 24], [-88, 68, z - 24]], "rgba(190,236,255,.16)", "#d8c090", 2);
  line3(g, cam, [-80, 63, z - 24], [-62, 42, z - 24], "rgba(255,255,255,.5)", 3 * s);
  /* mái dù sọc */
  for (let i = 0; i < 8; i++) { const x0 = -112 + i * 28, x1 = x0 + 28, col = i % 2 ? "#f6ecd2" : "#c8342c"; quad(g, cam, [[x0, 122, z - 26], [x1, 122, z - 26], [x1 * 0.8, 150, z + 26], [x0 * 0.8, 150, z + 26]], col, "rgba(60,20,10,.5)"); quad(g, cam, [[x0, 122, z - 26], [x1, 122, z - 26], [(x0 + x1) / 2, 108, z - 26]], col, "rgba(60,20,10,.5)"); }
  quad(g, cam, [[-66, 152, z + 24], [66, 152, z + 24], [66, 180, z + 24], [-66, 180, z + 24]], "#7a2414", "#e8b84a", 2);
  { const [x, y] = P(0, 166, 24); g.fillStyle = "#ffe7a0"; g.font = `800 ${Math.round(17 * cam.s(z + 24))}px system-ui,sans-serif`; g.fillText("HỘI AN", x, y); }
}
const BANK = 452, BM = 2, QUEUE = [[108, 488], [134, 500], [160, 488], [184, 502]];
export const hoian = {
  name: "Phố cổ Hội An", game: "Quán bánh mì", ground: 0.8,
  build(d, pre) {
    const cam = camera(96, 430);
    const img = pre?.img || stage((g) => {
      const r = rnd(31);
      farRange(g, 124, d, 31); g.fillStyle = d ? "#2a2440" : "#8aa88a"; g.fillRect(0, 118, WW, 40);
      ground(g, cam, 2600, 9000, -3000, 3000, d ? "#2a2440" : "#8aa88a");
      ground(g, cam, 250, 2600, -2600, 2600, d ? "#4a3430" : "#c89a74");
      /* vườn cây và mái xa tới chân trời */
      for (let i = 0; i < 1500; i++) { const z = 7000 - 4750 * Math.sqrt(i / 1500), [sx, sy] = cam.p((r() - 0.5) * z * 2.6, 30, z); if (i % 3) canopy(g, r, sx, sy, (34 + r() * 30) * cam.s(z), d ? [34, 30, 58] : [56, 100, 84], d ? [96, 72, 96] : [150, 182, 124], 14); else { g.fillStyle = d ? "#5a3048" : "#b0705c"; g.fillRect(sx - 26 * cam.s(z), sy, 52 * cam.s(z), 16 * cam.s(z)); if (d && i % 9 === 0) oval(g, sx, sy + 3, 1.6, 1.6, "#ffca68"); } }
      g.fillStyle = grad(g, 0, 50, 0, 186, d ? ["rgba(150,96,140,0)", "rgba(150,100,140,1)", "rgba(150,96,140,0)"] : ["rgba(222,232,226,0)", "rgba(222,232,226,.92)", "rgba(222,232,226,0)"]); g.fillRect(0, 50, WW, 136);
      /* mái phố phía sau, xa dần */
      for (let row = 9; row >= 0; row--) { const z = 930 + row * 150; for (let x = -Math.max(1100, Math.round(z * 1.45 / 118) * 118); x < Math.max(1100, z * 1.45); x += 118) { if (Math.abs(x + 40) < 70) continue; house(g, cam, r, x + (row % 2) * 40 + r() * 14, z + r() * 40, 42 + r() * 12, 34, 46 + r() * 26, d); } for (let i = 0; i < 9; i++) { const [sx, sy] = cam.p((r() - 0.5) * 1900, 40, z - 70); canopy(g, r, sx, sy, (24 + r() * 16) * cam.s(z), d ? [20, 36, 36] : [28, 80, 50], d ? [90, 100, 60] : [130, 176, 70], 90); } }
      /* dãy nhà mặt phố hai bên, ngõ giữa */
      for (const [x, z, a, h] of [[-290, 760, 66, 92], [-150, 780, 58, 74], [160, 776, 62, 96], [300, 756, 62, 78], [-440, 735, 68, 80], [450, 745, 66, 90], [-600, 730, 70, 92], [610, 730, 70, 84], [-900, 790, 66, 80], [920, 800, 70, 88], [-760, 742, 62, 74], [770, 746, 62, 78], [-1060, 735, 70, 86], [1080, 730, 66, 80]]) house(g, cam, r, x, z, a, 44, h, d);
      /* mặt đường lát đá */
      ground(g, cam, BANK, 700, -1400, 1400, d ? "#5c4238" : "#d2a47c");
      for (let z = BANK; z < 700; z += 26) line3(g, cam, [-900, 0.3, z], [900, 0.3, z], "rgba(50,24,14,.3)", 1);
      for (let x = -900; x <= 900; x += 46) line3(g, cam, [x, 0.3, BANK], [x, 0.3, 700], "rgba(50,24,14,.2)", 1);
      /* con kênh chảy ra sông, Chùa Cầu bắc qua */
      for (const k of [-10, 0]) quad(g, cam, [[-262 + k, 0.5, BANK], [-198 - k, 0.5, BANK], [-198 - k, 0.5, 720], [-262 + k, 0.5, 720]], k ? "#8a6a54" : d ? "#232a46" : "#3f847c");
      for (let z = BANK + 20; z < 620; z += 22) line3(g, cam, [-250 + (z % 30), 0.7, z], [-228 + (z % 30), 0.7, z], d ? "rgba(255,190,120,.5)" : "rgba(225,250,245,.5)", 1.2);
      /* Chùa Cầu bên trái */
      { const x = -230, z = 640; block(g, cam, x, z, 66, 30, 34, d ? "#6a3428" : "#a85438", "#4a2018", 14); for (const k of [-40, 0, 40]) { const [sx, sy] = cam.p(x + k, 2, z - 31); oval(g, sx, sy, 15 * cam.s(z), 17 * cam.s(z), "#1c1210"); window3(g, cam, x + k, 22, z - 31, 12, 18, d); } hipRoof(g, cam, x, 50, z, 84, 46, 34, d ? [70, 76, 72] : [106, 120, 106]); }
      for (const [x, z] of [[232, 650], [-372, 560], [380, 560]]) { const [bx, by] = cam.p(x, 0, z), [tx, ty] = cam.p(x, 110, z), s = cam.s(z); g.strokeStyle = "#4a2e18"; g.lineWidth = 11 * s; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + 14 * s, (by + ty) / 2, tx, ty); g.stroke(); canopy(g, r, tx, ty, 56 * s, d ? [22, 40, 36] : [28, 84, 46], d ? [96, 108, 60] : [146, 186, 62], 260); }
      /* bàn ghế thấp và khách ngồi ăn */
      for (const [x, z] of [[-148, 566], [-150, 486], [222, 590]]) {
        const [sx, sy] = cam.p(x, 0, z), k = cam.s(z) * BM;
        const stool = (dx) => { g.fillStyle = "#3a5c8c"; g.fillRect(sx + dx * k - 4 * k, sy - 8 * k, 8 * k, 2.6 * k); g.fillRect(sx + dx * k - 3 * k, sy - 6 * k, 1.6 * k, 6 * k); g.fillRect(sx + dx * k + 1.4 * k, sy - 6 * k, 1.6 * k, 6 * k); };
        oval(g, sx, sy, 24 * k, 4 * k, "rgba(20,8,4,.3)"); stool(-15); stool(15);
        sitter(g, sx - 15 * k, sy - 8 * k, k, "#2c5ca8", 1, false, 8); sitter(g, sx + 15 * k, sy - 8 * k, k, "#3c6a50", -1, true, 8);
        g.fillStyle = "#5a3a1c"; g.fillRect(sx - 1.2 * k, sy - 11 * k, 2.4 * k, 11 * k); oval(g, sx, sy - 12 * k, 9 * k, 3.6 * k, "#c8342c"); for (const q of [-4, 4]) oval(g, sx + q * k, sy - 13 * k, 2.4 * k, 1.4 * k, "#f4f0e0");
      }
      stall(g, cam, d);
      /* bờ kè và sông Hoài */
      ground(g, cam, BANK, BANK + 14, -1400, 1400, d ? "#2c2024" : "#8a6a54"); quad(g, cam, [[-1400, 0, BANK], [1400, 0, BANK], [1400, -26, BANK], [-1400, -26, BANK]], d ? "#1c141c" : "#5c463c");
      const [, wy] = cam.p(0, -26, BANK); g.fillStyle = grad(g, 0, wy, 0, H, d ? ["#3a2a4c", "#0c1026"] : ["#4a9488", "#0f4650"]); g.fillRect(0, wy, WW, H - wy);
      { const a = cam.p(-262, -26, BANK), b = cam.p(-198, -26, BANK), c = cam.p(-198, 0, BANK), e = cam.p(-262, 0, BANK); g.fillStyle = d ? "#232a46" : "#3f847c"; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.lineTo(...e); g.fill(); }
      if (d) for (let i = 0; i < 60; i++) { const x = WW / 2 + (r() - 0.5) * 700; glow(g, x, wy + 6 + r() * 30, 14 + r() * 20, [255, 170, 80], 0.25); }
    });
    return { sky: sky(150, d ? [[10, 16, 46], [28, 34, 78], [86, 62, 108], [180, 104, 104]] : [[70, 140, 206], [128, 188, 228], [196, 222, 232], [250, 232, 200]], d ? [110, 100, 150] : [255, 254, 248], d ? [30, 30, 68] : [180, 196, 216]), img, cam };
  },
  anchors(L, W) { const ox = W / 2 - WW / 2; return QUEUE.map(([x, z], i) => { const [sx, sy] = L.cam.p(x, 0, z); return { role: i ? "xep-hang" : "dang-mua", x: ox + sx, y: sy, h: 30 * L.cam.s(z) * BM }; }); },
  draw(g, L, { W, t, dusk: d, actors }) {
    const ox = W / 2 - WW / 2, cam = L.cam;
    g.drawImage(L.sky, 0, 0, W, 150);
    if (d) { const r = rnd(4); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,250,230,${0.3 + 0.4 * Math.abs(Math.sin(t + i))})`; g.fillRect(r() * W, r() * 70, 1.5, 1.5); } sun(g, W * 0.84, 34, 11, [244, 240, 220], [170, 180, 230], 70); }
    else sun(g, W * 0.82, 38, 14, [255, 250, 230], [255, 236, 180], 120);
    g.drawImage(L.img, ox, 0, WW, H);
    /* khách xếp hàng bên phải xe, người đầu nhận bánh; không che biển hiệu */
    if (actors) QUEUE.forEach(([x, z], i) => { const [sx, sy] = cam.p(x, 0, z), k = cam.s(z) * BM, y = sy + (i ? Math.sin(t * 2 + i) * 0.6 : 0); person(g, ox + sx, y, k, ["#3c6c9c", "#d8a23c", "#4a8a5a", "#8a4aa8"][i], i % 2 === 0); if (!i) { g.strokeStyle = "#d9a57c"; g.lineWidth = 2.6 * k; g.lineCap = "round"; g.beginPath(); g.moveTo(ox + sx - 3 * k, y - 15 * k); g.lineTo(ox + sx - 11 * k, y - 16 * k); g.stroke(); oval(g, ox + sx - 13 * k, y - 17 * k, 6 * k, 2.6 * k, "#d8922c", -0.3); } });
    /* dây đèn lồng giăng qua phố */
    for (const [z, y0, off] of [[700, 156, 0], [610, 176, 45], [530, 214, 20]]) {
      const s = cam.s(z);
      for (let x0 = -560 + off; x0 < 560; x0 += 190) {
        const [ax, ay] = cam.p(x0, y0, z), [bx, by] = cam.p(x0 + 190, y0, z); g.strokeStyle = "rgba(40,20,14,.7)"; g.lineWidth = 1; g.beginPath(); g.moveTo(ox + ax, ay); g.quadraticCurveTo(ox + (ax + bx) / 2, ay + 34 * s, ox + bx, by); g.stroke();
        for (let i = 1; i < 5; i++) { const u = i / 5; if (z < 560 && Math.abs(x0 + 190 * u) < 110) continue; lantern(g, ox + ax + (bx - ax) * u + Math.sin(t * 1.4 + i + x0) * 1.5, ay + 68 * s * u * (1 - u) + 10, s * 0.95, LC[(i + Math.round((x0 + 600) / 190)) % 5], d); }
      }
    }
    /* thuyền và hoa đăng trên sông */
    const [, wy] = cam.p(0, -26, BANK);
    for (let i = 0; i < 50; i++) { const y = wy + 6 + ((i * 41) % 97) / 97 * (H - wy - 10), x = wrap(i * 137 + t * 4, W); oval(g, x, y, 4 + (y - wy) / 10, 0.9, `rgba(${d ? "255,200,130" : "235,252,250"},${0.1 + 0.2 * Math.max(0, Math.sin(t * 2 + i))})`); }
    for (let i = 0; i < 9; i++) {
      const y = wy + 12 + ((i * 29) % (H - wy - 20)), s = 0.5 + (y - wy) / 150, x = wrap(i * 191 + t * (4 + (i % 3) * 3), W + 80) - 40, q = y + Math.sin(t * 1.6 + i) * 1.5, c = LC[i % 4];
      if (d) { g.globalCompositeOperation = "lighter"; glow(g, x, q - 4, 30 * s, c, 0.55); g.globalCompositeOperation = "source-over"; }
      shape(g, `M${x - 11 * s} ${q - 7 * s} L${x - 5 * s} ${q - 3 * s} L${x} ${q - 11 * s} L${x + 5 * s} ${q - 3 * s} L${x + 11 * s} ${q - 7 * s} L${x + 8 * s} ${q + 2 * s} L${x - 8 * s} ${q + 2 * s} Z`, rgb(c), "#5a1c10", 0.8); oval(g, x, q - 5 * s, 2 * s, 3.6 * s, "#fff2b0");
    }
    { const x = wrap(W * 0.66 + t * 6, W + 300) - 150, y = 668, k = 1.55; oval(g, x, y + 12, 86, 9, "rgba(5,10,20,.4)");
      sitter(g, x + 34, y - 4, k, "#6d4a8c", -1, true, 2);
      shape(g, `M${x - 88} ${y - 12} Q${x} ${y + 24} ${x + 88} ${y - 14} Q${x + 46} ${y + 4} ${x} ${y + 3} Q${x - 46} ${y + 4} ${x - 88} ${y - 12} Z`, "#8a5630", "#2a170c");
      shape(g, `M${x - 74} ${y - 3} Q${x} ${y + 22} ${x + 74} ${y - 5} Q${x + 40} ${y + 26} ${x} ${y + 26} Q${x - 40} ${y + 26} ${x - 74} ${y - 3} Z`, "#6a3e20", "#2a170c");
      g.strokeStyle = "#5c3a20"; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 22, y - 18); g.lineTo(x - 18 + Math.sin(t * 2) * 8, y + 28); g.stroke();
      lantern(g, x - 66, y - 26, 1.1, LC[1], d); }
    vignette(g, W, d ? 0.34 : 0.26);
  },
};

/* ───────── Võ Đài: sân đình làng nhìn từ cao ───────── */
function banyan(g, cam, r, x, z, rad, tall, d, roots = true) {
  const s = cam.s(z), [bx, by] = cam.p(x, 0, z), [tx, ty] = cam.p(x, tall, z);
  oval(g, bx + 30 * s, by + 4 * s, rad * 1.15 * s, rad * 0.3 * s, "rgba(20,10,8,.3)");
  oval(g, bx, by, 46 * s, 14 * s, "#8a8272"); oval(g, bx, by - 4 * s, 40 * s, 11 * s, "#6a6254");
  const bark = grad(g, bx - 34 * s, 0, bx + 34 * s, 0, d ? ["#24160f", "#6a4430"] : ["#4a3422", "#b08c68"]);
  shape(g, `M${bx - 34 * s} ${by} C${bx - 12 * s} ${by - 24 * s} ${bx - 20 * s} ${(by + ty) / 2} ${tx - 26 * s} ${ty} L${tx + 24 * s} ${ty} C${bx + 16 * s} ${(by + ty) / 2} ${bx + 12 * s} ${by - 24 * s} ${bx + 36 * s} ${by} Z`, bark, "#2a180e", 1);
  for (let i = 0; i < 18; i++) { const k = (r() - 0.5) * 34 * s; g.strokeStyle = r() > 0.5 ? "rgba(30,16,8,.5)" : "rgba(255,225,180,.22)"; g.lineWidth = 1 + r() * 1.4; g.beginPath(); g.moveTo(bx + k * 1.5, by - r() * 8 * s); g.quadraticCurveTo(bx + k * 0.5, (by + ty) / 2, tx + k, ty); g.stroke(); }
  for (const [dx, dy, k] of [[-0.62, 0.1, 0.62], [0.64, 0.06, 0.6], [-0.3, -0.36, 0.66], [0.32, -0.38, 0.64], [0, 0.05, 0.74], [0.02, -0.66, 0.5]]) canopy(g, r, tx + dx * rad * s, ty + dy * rad * s, rad * k * s, d ? [20, 30, 28] : [14, 54, 32], d ? [150, 118, 54] : [138, 184, 60]);
  if (roots) for (let i = 0; i < 26; i++) { const k = (r() - 0.5) * rad * 1.6 * s; if (Math.abs(k) < 30 * s) continue; const y0 = ty + (20 + r() * 34) * s; g.strokeStyle = d ? "#2c1c14" : "#6e5238"; g.lineWidth = 0.6 + r(); g.beginPath(); g.moveTo(tx + k, y0); g.quadraticCurveTo(tx + k + 6 * s, y0 + 30 * s, tx + k - 2 * s, y0 + (36 + r() * 60) * s); g.stroke(); }
}
function dinhHouse(g, cam, x, z, a, d, main) {
  block(g, cam, x, z, a + 20, 56, 14, "#aaa592", "#76715f"); block(g, cam, x, z, a, 40, 62, d ? "#4a2016" : "#7a3420", "#46190f", 14);
  const n = Math.round(a / 22);
  for (let i = -n; i <= n; i++) { const cx = x + (i * (a - 8)) / n; line3(g, cam, [cx, 14, z - 42], [cx, 76, z - 42], "#b8462a", 7 * cam.s(z)); }
  for (let i = -n; i < n; i++) { const cx = x + ((i + 0.5) * (a - 8)) / n; quad(g, cam, [[cx - 13, 14, z - 41], [cx + 13, 14, z - 41], [cx + 13, 60, z - 41], [cx - 13, 60, z - 41]], d ? "#ffbd62" : "#2a130c"); line3(g, cam, [cx, 14, z - 41], [cx, 60, z - 41], "#a85c30", 1); }
  if (main) { quad(g, cam, [[x - 34, 64, z - 43], [x + 34, 64, z - 43], [x + 34, 78, z - 43], [x - 34, 78, z - 43]], "#e8b84a", "#7a2414", 2); }
  hipRoof(g, cam, x, 74, z, a + 46, 76, main ? 92 : 64, d ? [116, 58, 54] : [170, 80, 50]);
  if (main) for (const k of [-1, 1]) { const [sx, sy] = cam.p(x + k * (a + 46) * 0.6, 170, z); oval(g, sx + k * 3, sy - 6, 7, 5, "#e8b84a", -k * 0.6); }
}
const SD = 1.8;
export const sandinh = {
  name: "Sân đình làng", game: "Võ Đài Từ Vựng", ground: 0.73,
  build(d, pre) {
    const cam = camera(84, 520);
    const img = pre?.img || stage((g) => {
      const r = rnd(12);
      /* đồng và lũy tre quanh làng */
      farRange(g, 104, d, 47);
      ground(g, cam, 1500, 9000, -6000, 6000, d ? "#4a4636" : "#9ab45c");
      for (let z = 4200; z > 1600; z *= 0.86) for (let x = -z * 1.4; x < z * 1.4; x += z * 0.16) ground(g, cam, z * 0.88, z, x, x + z * 0.145, rgb(mix(d ? [120, 96, 56] : [222, 190, 76], d ? [52, 70, 46] : [112, 160, 62], r())));
      ground(g, cam, 270, 1560, -1800, 1800, d ? "#3c3a2c" : "#7c9a4c");
      g.fillStyle = grad(g, 0, 52, 0, 184, d ? ["rgba(186,116,134,0)", "rgba(186,116,134,1)", "rgba(186,116,134,0)"] : ["rgba(214,232,226,0)", "rgba(214,232,226,.92)", "rgba(214,232,226,0)"]); g.fillRect(0, 52, WW, 132);
      for (let i = 0; i < 420; i++) { const z = 1150 + r() * 620, x = (r() - 0.5) * 2600, [sx, sy] = cam.p(x, 14 + r() * 30, z); canopy(g, r, sx, sy, (30 + r() * 30) * cam.s(z), d ? [24, 36, 36] : [30, 82, 46], d ? [112, 104, 60] : [146, 184, 72], 45); }
      for (let i = 0; i < 46; i++) { const x = (i % 2 ? 1 : -1) * (400 + r() * 520), z = 640 + r() * 520; house(g, cam, r, x, z, 36, 28, 36, d); }
      /* xóm làng và ruộng hai bên, lộ ra ở màn hình ngang */
      {
        const q = rnd(73), side = [];
        for (let z = 1500; z > 300; z -= 62) for (const s of [-1, 1]) for (let x = Math.max(640, z * 0.82); x < z * 1.55 + 260; x += 132) side.push([s * (x + q() * 60), z + q() * 40, q()]);
        for (const [x, z, k] of side) {
          if (k < 0.3) ground(g, cam, z - 52, z + 8, x - 60, x + 60, rgb(mix(d ? [120, 96, 56] : [222, 190, 76], d ? [52, 70, 46] : [112, 160, 62], q())));
          else if (k < 0.66) house(g, cam, q, x, z, 34 + q() * 10, 28, 34 + q() * 14, d);
          else for (let n = 0; n < 3; n++) { const [sx, sy] = cam.p(x + (q() - 0.5) * 110, 18 + q() * 26, z + (q() - 0.5) * 40); canopy(g, q, sx, sy, (26 + q() * 26) * cam.s(z), d ? [24, 36, 36] : [30, 82, 46], d ? [112, 104, 60] : [146, 184, 72], 70); }
        }
      }
      /* sân gạch Bát Tràng */
      for (let z = 330, i = 0; z < 1000; z += 30, i++) for (let x = -380, j = 0; x < 380; x += 38, j++) ground(g, cam, z, Math.min(1000, z + 30), x, x + 38, rgb(mix(d ? [116, 62, 52] : [196, 112, 76], d ? [146, 80, 62] : [224, 148, 100], noise(i * 1.7, j * 1.3) + (r() - 0.5) * 0.3)));
      for (let z = 330; z <= 1000; z += 30) line3(g, cam, [-380, 0.3, z], [380, 0.3, z], "rgba(70,28,16,.35)", 1);
      for (let x = -380; x <= 380; x += 38) line3(g, cam, [x, 0.3, 330], [x, 0.3, 1000], "rgba(70,28,16,.35)", 1);
      /* đình: tiền đường và hai nhà tả vu, hữu vu */
      dinhHouse(g, cam, 0, 1060, 150, d, true);
      dinhHouse(g, cam, -330, 900, 66, d, false); dinhHouse(g, cam, 330, 900, 66, d, false);
      banyan(g, cam, r, -262, 1010, 112, 176, d, false); banyan(g, cam, r, 270, 1020, 100, 160, d, false);
      line3(g, cam, [0, 0, 952], [0, 250, 952], "#e8e4dc", 3); block(g, cam, 0.01, 952, 14, 10, 14, "#cfc8b4", "#8e8674");
      /* giếng làng và ao sen */
      { const [x, y] = cam.p(214, 0, 640), s = cam.s(640); oval(g, x, y, 62 * s, 34 * s, "#8a8272"); oval(g, x, y - 5 * s, 56 * s, 29 * s, "#b4ac98"); oval(g, x, y - 3 * s, 44 * s, 21 * s, d ? "#26304c" : "#2c7480"); oval(g, x - 12 * s, y - 8 * s, 18 * s, 6 * s, "rgba(255,255,255,.3)"); for (let i = 0; i < 9; i++) { const lx = x + (r() - 0.5) * 66 * s, ly = y - 3 * s + (r() - 0.5) * 26 * s; oval(g, lx, ly, 7 * s, 3.6 * s, "#4c8a4a"); if (i % 3 === 0) oval(g, lx, ly - 4 * s, 3 * s, 5 * s, "#f08cb0"); } }
      /* sàn đấu */
      const z = 610;
      quad(g, cam, [[-150, 0.6, z - 150], [172, 0.6, z - 150], [172, 0.6, z + 120], [-150, 0.6, z + 120]], "rgba(30,10,6,.3)");
      block(g, cam, 0.01, z, 142, 128, 30, d ? "#5a2a20" : "#8a3c26", "#46190f");
      quad(g, cam, [[-142, 30, z - 128], [142, 30, z - 128], [142, 30, z + 128], [-142, 30, z + 128]], d ? "#9a6a48" : "#d8a468", "#5a3418", 2);
      for (let x = -124; x < 142; x += 18) line3(g, cam, [x, 30.4, z - 128], [x, 30.4, z + 128], "rgba(90,50,20,.3)", 1);
      const [cx, cy] = cam.p(0, 30, z), s = cam.s(z), tilt = (cam.height - 30) / z;
      for (const [rad, col] of [[104, "#8a2018"], [96, "#c8342c"], [70, "#e8b84a"], [62, "#b02a22"], [30, "#e8b84a"], [24, "#c8342c"]]) oval(g, cx, cy, rad * s, rad * s * tilt * 0.92, col);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; oval(g, cx + Math.cos(a) * 47 * s, cy + Math.sin(a) * 47 * s * tilt * 0.92, 5 * s, 3 * s, "#ffe7a0"); }
      for (const [dx, dz] of [[-136, 122], [136, 122], [-136, -122], [136, -122]]) { line3(g, cam, [dx, 30, z + dz], [dx, 66, z + dz], "#6a2014", 8 * cam.s(z + dz)); const [a, b] = cam.p(dx, 70, z + dz); oval(g, a, b, 6, 6, "#e8b84a"); }
      for (const [a, b] of [[[-136, 122], [136, 122]], [[-136, -122], [-136, 122]], [[136, -122], [136, 122]]]) for (const y of [46, 62]) line3(g, cam, [a[0], y, z + a[1]], [b[0], y, z + b[1]], "#e8b84a", 2);
      /* bậc lên đài, trống hội, chiêng */
      for (let i = 0; i < 3; i++) block(g, cam, 0.01, z - 140 - i * 13, 46, 7, 24 - i * 8, "#b4ac98", "#7c7564");
      for (const k of [-1, 1]) { const [x, y] = cam.p(k * 186, 28, 500), s2 = cam.s(500); line3(g, cam, [k * 170, 0, 500], [k * 202, 30, 500], "#4a2414", 5 * s2); line3(g, cam, [k * 202, 0, 500], [k * 170, 30, 500], "#4a2414", 5 * s2); if (k < 0) { oval(g, x, y - 16 * s2, 28 * s2, 30 * s2, "#a8281c"); oval(g, x, y - 16 * s2, 20 * s2, 23 * s2, "#e8c890"); oval(g, x, y - 16 * s2, 7 * s2, 8 * s2, "#a8281c"); } else { oval(g, x, y - 16 * s2, 26 * s2, 27 * s2, "#b8862c"); oval(g, x, y - 16 * s2, 17 * s2, 18 * s2, "#e0b450"); oval(g, x, y - 16 * s2, 6 * s2, 6 * s2, "#8a6420"); } }
      banyan(g, cam, r, -258, 690, 98, 168, d);
      /* cổng tam quan phía trước hai bên */
      for (const k of [-1, 1]) { const x = k * 236, z2 = 436; block(g, cam, x, z2, 17, 17, 96, d ? "#8a7458" : "#ecd8a8", "#8a7450"); block(g, cam, x, z2, 23, 23, 10, "#a84a30", "#6a2a18", 96); hipRoof(g, cam, x, 106, z2, 32, 30, 26); }
    });
    return { sky: sky(120, d ? [[34, 42, 90], [112, 78, 124], [230, 126, 100], [255, 204, 130]] : [[80, 148, 206], [140, 192, 228], [200, 224, 232], [248, 238, 210]], d ? [255, 192, 142] : [255, 255, 250], d ? [100, 68, 110] : [176, 196, 214]), img, cam, hills: cloudBank(900, 90, 21, d ? [255, 200, 168] : [255, 255, 255], d ? [160, 108, 134] : [190, 212, 226]) };
  },
  anchors(L, W) { const ox = W / 2 - WW / 2; return [[-40, "dau-si-trai"], [40, "dau-si-phai"]].map(([x, role]) => { const [sx, sy] = L.cam.p(x, 30, 592); return { role, x: ox + sx, y: sy, h: 30 * L.cam.s(592) * SD }; }); },
  draw(g, L, { W, t, dusk: d, actors }) {
    const ox = W / 2 - WW / 2, cam = L.cam;
    g.drawImage(L.sky, 0, 0, W, 190); sun(g, W * 0.82, d ? 80 : 40, d ? 18 : 14, d ? [255, 224, 160] : [255, 251, 234], d ? [255, 165, 100] : [255, 240, 196], 140);
    g.drawImage(L.img, ox, 0, WW, H);
    g.globalAlpha = 0.6; scroll(g, W, L.hills, t * 6, 190); g.globalAlpha = 1;
    /* cờ ngũ sắc quanh sân */
    const cols = ["#d8342c", "#f0b428", "#2c8a52", "#2c5ca8", "#f4ecd8"];
    for (const k of [-1, 1]) [900, 760, 640, 540].forEach((z, i) => { const s = cam.s(z), [x, y] = cam.p(k * 184, 0, z), [, top] = cam.p(k * 184, 118, z), X = ox + x, w = Math.sin(t * 3 + i + k) * 6 * s; g.strokeStyle = "#5a3a22"; g.lineWidth = 3 * s; g.beginPath(); g.moveTo(X, y); g.lineTo(X, top); g.stroke(); [[42, 0], [31, 3], [20, 1]].forEach(([sz, c]) => { const q = (sz * s) / 2, cy = top + 21 * s; shape(g, `M${X - q} ${cy - q} Q${X} ${cy - q + w} ${X + q} ${cy - q} L${X + q + w} ${cy + q} L${X - q + w} ${cy + q} Z`, cols[(c + i + (k > 0 ? 2 : 0)) % 5], "rgba(40,20,10,.5)", 0.8); }); });
    { const [x, y] = cam.p(0, 250, 952); vnFlag(g, ox + x + 1, y, 46, t); }
    /* dân làng đứng xem quanh đài: cùng một cỡ người với đấu sĩ */
    const crowd = [], at = (x, z, yy = 0) => { const [a, q] = cam.p(x, yy, z); return [ox + a, q, cam.s(z) * SD]; };
    for (let i = 0; i < 40; i++) { const side = i < 28 ? (i % 2 ? 1 : -1) : 0, z = side ? 500 + ((i * 37) % 290) : 800 + ((i * 17) % 90), x = side ? side * (178 + ((i * 53) % 90)) : -150 + ((i * 71) % 330); if (Math.hypot(x - 214, (z - 640) * 1.6) < 92 || (x < -160 && z > 630) || (Math.abs(Math.abs(x) - 186) < 46 && Math.abs(z - 500) < 50)) continue; crowd.push([x, z, i]); }
    crowd.sort((a, b) => b[1] - a[1]).forEach(([x, z, i]) => { const [sx, sy, k] = at(x, z); person(g, sx, sy - Math.max(0, Math.sin(t * 4 + i * 1.7)) * 2.4, k, ["#c8342c", "#2c5ca8", "#8a4aa8", "#3c6a50", "#d8a23c", "#4a3a5c"][i % 6], i % 3 !== 0); });
    /* người đánh trống, đánh chiêng đứng ngay cạnh, dùi chạm mặt trống */
    for (const k of [-1, 1]) { const [sx, sy, q] = at(k * 150, 496), beat = Math.max(0, Math.sin(t * 6 + (k > 0 ? 1.6 : 0))), [dx, dy] = at(k * 180, 500, 46); person(g, sx, sy, q, k < 0 ? "#c8342c" : "#8a5a20", false); const hx = sx + k * 8 * q, hy = sy - 15 * q, ex = hx + (dx - hx) * (0.55 + beat * 0.45), ey = hy - 10 * q + (dy - hy + 10 * q) * beat; g.strokeStyle = "#5c3a20"; g.lineWidth = 2.4 * q; g.lineCap = "round"; g.beginPath(); g.moveTo(hx, hy); g.lineTo(ex, ey); g.stroke(); oval(g, ex, ey, 2.6 * q, 2.6 * q, "#f4ecd8"); }
    /* múa lân: hai người đội lân, chân chạm sân */
    { const [X, y, q] = at(-118 + Math.sin(t * 1.3) * 18, 446), s = q * 0.62, hop = Math.abs(Math.sin(t * 4)) * 6; oval(g, X, y, 40 * s, 8 * s, "rgba(20,8,4,.35)"); for (const k of [-24, -12, 10, 22]) { g.fillStyle = "#b02418"; g.fillRect(X + k * s, y - 20 * s, 6 * s, 17 * s); g.fillStyle = "#221a1c"; g.fillRect(X + k * s - s, y - 4 * s, 8 * s, 4 * s); } shape(g, `M${X - 36 * s} ${y - 18 * s - hop * 0.4} Q${X - 10 * s} ${y - 50 * s - hop} ${X + 16 * s} ${y - 30 * s - hop} Q${X + 30 * s} ${y - 36 * s - hop} ${X + 30 * s} ${y - 28 * s - hop} L${X + 16 * s} ${y - 15 * s - hop * 0.4} L${X - 30 * s} ${y - 13 * s} Z`, "#f0b428", "#8a2a10"); const hy = y - 36 * s - hop; oval(g, X + 24 * s, hy, 19 * s, 17 * s, "#d8342c"); oval(g, X + 24 * s, hy - 12 * s, 13 * s, 6 * s, "#f4ecd8"); for (const k of [-7, 8]) { oval(g, X + (24 + k) * s, hy - 4 * s, 5.4 * s, 5.4 * s, "#fff"); oval(g, X + (25 + k) * s, hy - 4 * s, 2.4 * s, 2.4 * s, "#111"); } oval(g, X + 25 * s, hy + 8 * s, 12 * s, 4.4 * s, "#f0b428"); }
    /* hai đô vật trên đài, mặt đối mặt, có trọng tài */
    if (actors) { const beat = Math.sin(t * 3); const [rx, ry, rq] = at(0, 672, 30); person(g, rx, ry, rq, "#f4ecd8", false); for (const [x, c, dir] of [[-40, "#2c5ca8", 1], [40, "#c8342c", -1]]) { const [sx, sy, q] = at(x + beat * 5, 592, 30); fighter(g, sx, sy, q, c, dir, Math.max(0, beat * dir)); } }
    for (let i = 0; i < 18; i++) { const y = wrap(i * 97 + t * (22 + (i % 4) * 7), H + 40) - 20, x = wrap(i * 131 + Math.sin(t + i) * 30, W); oval(g, x, y, 5, 2.6, i % 3 ? "#c8a838" : "#7c9a3c", t * 2 + i); }
    birds(g, W, t * 0.8, 110, d ? "#241830" : "#fff", 3); vignette(g, W, 0.3);
  },
};

/* ───────── Cờ vua: sân Văn Miếu nhìn từ cao ───────── */
function stele(g, cam, x, z, d, r) {
  const s = cam.s(z), [bx, by] = cam.p(x, 0, z);
  oval(g, bx + 5 * s, by + 1 * s, 22 * s, 6 * s, "rgba(20,14,8,.34)");
  block(g, cam, x, z, 15, 9, 9, d ? "#6a665c" : "#9a968a", d ? "#4a463e" : "#74706a");           /* rùa đá */
  oval(g, bx, by - 8 * s, 16 * s, 5.5 * s, d ? "#5c584e" : "#8a8678");
  block(g, cam, x, z, 10, 3.5, 40, d ? "#807a6c" : "#c2bdae", d ? "#4e4a40" : "#8c8778", 9);    /* bia */
  const [tx, ty] = cam.p(x, 49, z); oval(g, tx, ty, 10 * s, 2.4 * s, d ? "#8a8474" : "#cfc9b8");
  for (let i = 0; i < 5; i++) { const [a, b] = cam.p(x - 6 + (i % 2) * 6, 38 - i * 6, z - 3.7); g.fillStyle = "rgba(40,30,18,.45)"; g.fillRect(a - 3 * s, b, (5 + r() * 4) * s, 1.1 * s); }
}
function khueVanCac(g, cam, x, z, d) {
  const s = cam.s(z);
  oval(g, cam.p(x, 0, z)[0] + 20 * s, cam.p(x, 0, z)[1], 120 * s, 20 * s, "rgba(20,12,8,.3)");
  block(g, cam, x, z, 92, 70, 8, d ? "#7a766a" : "#b4b0a2", d ? "#55514a" : "#8a867a");           /* bệ đá */
  for (const k of [-60, -22, 22, 60]) block(g, cam, x + k, z - 52, 5, 5, 52, d ? "#8a5a3c" : "#b27a52", "#6a3c24", 8); /* bốn cột */
  block(g, cam, x, z, 68, 56, 30, d ? "#d6cdb8" : "#f6efd8", d ? "#8a8068" : "#c4b99c", 60);       /* gác tường trắng */
  for (const k of [-44, -15, 15, 44]) { quad(g, cam, [[x + k - 7, 72, z - 56.5], [x + k + 7, 72, z - 56.5], [x + k + 7, 84, z - 56.5], [x + k - 7, 84, z - 56.5]], d ? "#ffb85a" : "#3a2412"); }
  for (const k of [-60, 60]) line3(g, cam, [x + k, 60, z - 56.5], [x + k, 90, z - 56.5], "#9a3a22", 5 * s);
  { const [a, b] = cam.p(x, 76, z - 57); oval(g, a, b, 11 * s, 11 * s, "#c8342c"); oval(g, a, b, 8 * s, 8 * s, "#f4d070"); for (let i = 0; i < 8; i++) { const t = i * 0.785; g.strokeStyle = "#c8342c"; g.lineWidth = 1; g.beginPath(); g.moveTo(a, b); g.lineTo(a + Math.cos(t) * 8 * s, b + Math.sin(t) * 8 * s); g.stroke(); } } /* ô cửa sao Khuê */
  hipRoof(g, cam, x, 90, z, 86, 70, 34, d ? [108, 66, 58] : [158, 84, 56]);
  block(g, cam, x, z, 40, 34, 20, d ? "#d6cdb8" : "#f6efd8", d ? "#8a8068" : "#c4b99c", 118);
  hipRoof(g, cam, x, 136, z, 58, 48, 44, d ? [112, 60, 54] : [170, 80, 50]);
  line3(g, cam, [x, 180, z], [x, 206, z], "#d9a23c", 3 * s);
}
function gate(g, cam, x, z, d) {
  const s = cam.s(z);
  block(g, cam, x, z, 70, 22, 70, d ? "#8a5a3c" : "#b8764c", d ? "#4a2a18" : "#8a4a2c");
  quad(g, cam, [[x - 22, 0, z - 22.5], [x + 22, 0, z - 22.5], [x + 22, 44, z - 22.5], [x - 22, 44, z - 22.5]], "#1c0e08");
  quad(g, cam, [[x - 34, 52, z - 22.8], [x + 34, 52, z - 22.8], [x + 34, 64, z - 22.8], [x - 34, 64, z - 22.8]], "#e8b84a", "#7a2414", 1.5);
  hipRoof(g, cam, x, 70, z, 94, 34, 40, d ? [112, 56, 52] : [166, 78, 50]);
}
function wall(g, cam, z, d, x0, x1) {
  block(g, cam, (x0 + x1) / 2, z, (x1 - x0) / 2, 8, 34, d ? "#8a6a4a" : "#d9b680", d ? "#5a4028" : "#9a7a4a");
  quad(g, cam, [[x0, 34, z - 9], [x1, 34, z - 9], [x1, 40, z - 9], [x0, 40, z - 9]], d ? "#6a3a30" : "#a85a3a", "#4a2418", 1);
}
export const vanmieu = {
  name: "Sân Văn Miếu", game: "Cờ vua", ground: 0.62,
  build(d, pre) {
    const cam = camera(84, 520);
    const img = pre?.img || stage((g) => {
      const r = rnd(31);
      farRange(g, 104, d, 61);
      ground(g, cam, 1500, 9000, -6000, 6000, d ? "#44402c" : "#8fae54");
      ground(g, cam, 250, 1560, -1800, 1800, d ? "#34402a" : "#5f8a3c");
      g.fillStyle = grad(g, 0, 52, 0, 184, d ? ["rgba(186,116,134,0)", "rgba(186,116,134,1)", "rgba(186,116,134,0)"] : ["rgba(214,232,226,0)", "rgba(214,232,226,.9)", "rgba(214,232,226,0)"]); g.fillRect(0, 52, WW, 132);
      /* rừng cây và phố mái ngói sau tường */
      for (let i = 0; i < 900; i++) { const z = 1060 + r() * 1300, x = (r() - 0.5) * 3600, [sx, sy] = cam.p(x, 16 + r() * 34, z); canopy(g, r, sx, sy, (30 + r() * 30) * cam.s(z), d ? [24, 36, 36] : [30, 82, 46], d ? [112, 104 , 60] : [146, 184, 72], 45); }
      for (let i = 0; i < 40; i++) { const x = (i % 2 ? 1 : -1) * (520 + r() * 700), z = 1120 + r() * 380; house(g, cam, r, x, z, 36, 28, 34, d); }
      /* sân lát đá: ô vuông xen kẽ, rộng ra đến mép khung */
      for (let z = 300, i = 0; z < 1060; z += 36, i++) for (let x = -1500, j = 0; x < 1500; x += 44, j++) ground(g, cam, z, Math.min(1060, z + 36), x, x + 44, rgb(mix(d ? [104, 96, 82] : [186, 176, 154], d ? [132, 120, 100] : [222, 212, 188], noise(i * 1.9 + 3, j * 1.3) * 0.7 + ((i + j) % 2) * 0.22)));
      for (let z = 300; z <= 1420; z += 36) line3(g, cam, [-1500, 0.3, z], [1500, 0.3, z], "rgba(50,40,28,.3)", 1);
      for (let x = -1500; x <= 1500; x += 44) line3(g, cam, [x, 0.3, 300], [x, 0.3, 1060], "rgba(50,40,28,.3)", 1);
      /* thảm cỏ và hàng cây hai bên đường trục */
      for (const k of [-1, 1]) {
        ground(g, cam, 420, 1010, k * 320, k * 760, d ? "#3c4a2c" : "#6f9a42"); ground(g, cam, 420, 1010, k * 330, k * 392, d ? "#5c6a34" : "#9cc05a");
        for (let z = 450; z < 1000; z += 62) stele(g, cam, k * 262, z, d, r);
        for (let z = 470; z < 1000; z += 44) { const [sx, sy] = cam.p(k * 400, 6, z); canopy(g, r, sx, sy, 17 * cam.s(z) * 2.4, d ? [22, 52, 30] : [30, 90, 46], d ? [110, 130, 60] : [120, 176, 66], 40); }
        dinhHouse(g, cam, k * 600, 760, 96, d, false);
      }
      /* giếng Thiên Quang: hồ vuông ở trục giữa, viền đá, lá sen */
      const pz0 = 770, pz1 = 970, pw = 176;
      ground(g, cam, pz0 - 14, pz1 + 14, -pw - 14, pw + 14, d ? "#6a665a" : "#aaa698");
      quad(g, cam, [[-pw, 0.4, pz0], [pw, 0.4, pz0], [pw, 0.4, pz1], [-pw, 0.4, pz1]], d ? "#26304c" : "#3a8a94");
      for (let i = 0; i < 16; i++) { const [sx, sy] = cam.p((r() - 0.5) * pw * 1.8, 0.4, pz0 + 10 + r() * (pz1 - pz0 - 20)), s = cam.s(pz0 + 100); oval(g, sx, sy, (12 + r() * 10) * s, (4 + r() * 3) * s, d ? "#4a6a46" : "#4c9a4a"); if (r() > 0.6) oval(g, sx + 3 * s, sy - 2 * s, 3.5 * s, 2.4 * s, "#f0a0c0"); }
      g.fillStyle = grad(g, 0, cam.p(0, 0, pz1)[1], 0, cam.p(0, 0, pz0)[1], ["rgba(255,255,255,.28)", "rgba(255,255,255,0)"]); { const [a, b] = cam.p(-pw, 0.4, pz1), [c, e] = cam.p(pw, 0.4, pz0); g.fillRect(a, b, c - a, e - b); }
      /* đường trục lát đá hẹp qua hai bên hồ */
      for (const k of [-1, 1]) ground(g, cam, 760, 1010, k * 186, k * 226, d ? "#8a7c64" : "#d2c4a0");
      /* tường, cổng Đại Thành, Khuê Văn Các */
      wall(g, cam, 1040, d, -1900, -140); wall(g, cam, 1040, d, 140, 1900);
      for (const k of [-1, 1]) { block(g, cam, k * 260, 1250, 130, 70, 60, d ? "#7a4a34" : "#c8905a", "#6a3a24"); hipRoof(g, cam, k * 260, 60, 1250, 150, 84, 50, d ? [108, 56, 52] : [160, 78, 50]); }
      gate(g, cam, 0, 1070, d);
      khueVanCac(g, cam, 0, 1250, d);
      /* cổ thụ hai bên sân */
      banyan(g, cam, r, -330, 640, 118, 188, d, false); banyan(g, cam, r, 345, 690, 124, 196, d, false);
      banyan(g, cam, r, -700, 560, 124, 200, d, false); banyan(g, cam, r, 720, 600, 120, 190, d, false);
      /* hai đỉnh hương và đèn đá hai bên trục gần */
      for (const k of [-1, 1]) { block(g, cam, k * 120, 520, 14, 14, 26, d ? "#6a665a" : "#aaa698", "#6a665a"); block(g, cam, k * 120, 520, 9, 9, 24, d ? "#2a2018" : "#4a3a28", "#2a2018", 26); }
    });
    return { sky: sky(120, d ? [[34, 42, 90], [112, 78, 124], [230, 126, 100], [255, 204, 130]] : [[96, 156, 208], [150, 196, 228], [206, 228, 232], [248, 240, 214]], d ? [255, 192, 142] : [255, 255, 250], d ? [100, 68, 110] : [176, 196, 214]), img, cam, hills: cloudBank(900, 90, 44, d ? [255, 200, 168] : [255, 255, 255], d ? [160, 108, 134] : [190, 212, 226]) };
  },
  /* chỗ đặt bàn cờ: giữa sân, trước hồ */
  anchors(L, W) { const ox = W / 2 - WW / 2; return [[0, "ban-co"]].map(([x, role]) => { const [sx, sy] = L.cam.p(x, 0, 640); return { role, x: ox + sx, y: sy, h: 40 * L.cam.s(640) }; }); },
  draw(g, L, { W, t, dusk: d }) {
    const ox = W / 2 - WW / 2, cam = L.cam;
    g.drawImage(L.sky, 0, 0, W, 190); sun(g, W * 0.2, d ? 80 : 40, d ? 18 : 14, d ? [255, 224, 160] : [255, 251, 234], d ? [255, 165, 100] : [255, 240, 196], 140);
    g.drawImage(L.img, ox, 0, WW, H);
    g.globalAlpha = 0.55; scroll(g, W, L.hills, t * 5, 190); g.globalAlpha = 1;
    /* cờ đỏ sao vàng trên mái Khuê Văn Các */
    { const [x, y] = cam.p(0, 206, 1250); vnFlag(g, ox + x + 1, y, 30, t); }
    /* khách tham quan, sĩ tử áo dài khăn đóng đi dọc hai hàng bia */
    const at = (x, z, yy = 0) => { const [a, q] = cam.p(x, yy, z); return [ox + a, q, cam.s(z) * 1.8]; };
    for (let i = 0; i < 14; i++) { const z = 620 + wrap(i * 83 + t * (5 + (i % 3)), 640), x = (i % 2 ? 1 : -1) * (250 + ((i * 29) % 30)); const [sx, sy, k] = at(x, z); person(g, sx, sy - Math.max(0, Math.sin(t * 4 + i * 1.7)) * 1.6, k, ["#2c5ca8", "#c8342c", "#f4ecd8", "#3c6a50", "#8a4aa8"][i % 5], i % 2 === 0); }
    for (let i = 0; i < 16; i++) { const y = wrap(i * 97 + t * (20 + (i % 4) * 6), H + 40) - 20, x = wrap(i * 131 + Math.sin(t + i) * 30, W); oval(g, x, y, 5, 2.6, i % 3 ? "#e8b0a0" : "#8aa84c", t * 2 + i); }
    birds(g, W, t * 0.8, 110, d ? "#241830" : "#fff", 3); vignette(g, W, 0.3);
  },
};
