import { H, WW, R, cl, mix, sm, rgb, noise, fbm, rnd, grad, oval, shape, glow, camera, stage, terrain, quad, line3, hipRoof, block, canopy, person, cloudBank, farRange, puller, sitter, vnFlag } from "./god.js";
import { sky, sun, mist, vignette, birds, wrap, scroll } from "./core.js";

const skies = (d) => d ? [[44, 48, 96], [134, 92, 132], [242, 144, 104], [255, 214, 140]] : [[56, 124, 196], [118, 178, 224], [188, 220, 236], [250, 240, 212]];
const backdrop = (d, hz) => sky(hz + 40, skies(d), d ? [255, 200, 144] : [255, 255, 252], d ? [114, 78, 118] : [170, 194, 216]);
const sunAt = (g, W, d, y) => sun(g, W * 0.76, d ? y + 50 : y, d ? 22 : 17, d ? [255, 224, 160] : [255, 251, 234], d ? [255, 165, 100] : [255, 240, 196]);
/* đặt vật lên địa hình theo thứ tự xa đến gần */
const plant = (list) => list.sort((a, b) => b.z - a.z).forEach((o) => o.draw());

/* ───────── Kéo co: ruộng bậc thang ───────── */
const FZ = 610, FY = 51, K = 1.7;
export const ruongbacthang = {
  name: "Ruộng bậc thang mùa lúa chín", game: "Kéo co", ground: 0.82,
  build(d, pre) {
    const cam = camera(150, 560), STEP = 17;
    const raw = (x, z) => {
      const valley = sm(40, 520, Math.abs(x - Math.sin(z * 0.0042) * 170));
      return 6 + valley * (60 + sm(250, 1500, z) * 120) + sm(500, 2100, z) * 120 + (fbm(x * 0.0042 + 3, z * 0.0042, 3) - 0.5) * 250;
    };
    /* bãi kéo co = một thửa ruộng đã gặt: cùng bờ, cùng tông vàng với ruộng quanh */
    const fieldQ = (x, z) => Math.pow(Math.abs(x) / 192, 4) + Math.pow(Math.abs(z - FZ) / 112, 4) + (fbm(x * 0.02, z * 0.02, 3) - 0.5) * 0.45;
    const flat = (x, z) => fieldQ(x, z) < 1;
    const height = (x, z) => { if (flat(x, z)) return FY; let h = Math.floor(Math.max(0, raw(x, z)) / STEP) * STEP; if (z < FZ && fieldQ(x, z) < 6) h = Math.min(h, FY - STEP); return h; };
    const color = (x, z, h, hh, riser, lip, light) => {
      if (lip) return d ? [255, 206, 140] : [255, 250, 190];
      if (riser && hh < h - 1) { const t = noise(x * 0.3, hh * 0.45); return mix(mix([74, 54, 30], [128, 96, 48], t), [72, 112, 40], sm(0.55, 0.8, fbm(x * 0.05, hh * 0.09, 3))); }
      if (flat(x, z)) { /* gốc rạ thành hàng, mép còn viền lúa chưa gặt */
        const edge = sm(0.55, 0.95, fieldQ(x, z)), rows = Math.sin(z * 0.42 + noise(x * 0.03, z * 0.03) * 3), tuft = noise(x * 0.55, z * 0.4);
        let c = mix([214, 176, 92], [236, 200, 112], noise(x * 0.09, z * 0.09));
        if (rows > 0.25 && tuft > 0.42) c = mix(c, [150, 122, 52], 0.55); else if (tuft > 0.72) c = [250, 224, 140];
        c = mix(c, mix([240, 188, 48], [255, 232, 120], tuft), edge);
        return d ? mix(c, [186, 78, 52], 0.24) : c;
      }
      const level = Math.round(h / STEP), pick = Math.floor(noise(level * 3.7, (x + z * 0.35) * 0.008) * 10) % 5;
      let c = [[246, 190, 44], [228, 162, 36], [252, 210, 70], [176, 176, 46], [240, 184, 52]][pick];
      const rows = Math.sin((raw(x, z) / STEP) * 19 + noise(x * 0.05, z * 0.05) * 3);
      c = mix(c, [255, 244, 150], cl((noise(x * 0.42, z * 0.3) - 0.5) * 1.3 + rows * 0.16));
      const frac = (Math.max(0, raw(x, z)) / STEP) % 1;
      c = mix(c, [96, 70, 20], sm(0.62, 1, frac) * 0.42);
      if (noise(level * 9.3, (x + z * 0.35) * 0.008 + 40) > 0.73) c = mix(d ? [236, 156, 128] : [150, 206, 226], [255, 255, 240], fbm(x * 0.02, z * 0.05, 4) * 0.6);
      return d ? mix(c, [186, 78, 52], 0.24) : c;
    };
    const img = pre?.img || stage((g) => {
      farRange(g, 168, d, 2);
      const see = terrain(g, cam, { height, color, haze: d ? [240, 166, 134] : [204, 224, 226], z0: 240, z1: 2400, fog: 0.72 });
      const r = rnd(41), list = [];
      const put = (x, z, fn) => { const [sx, sy] = cam.p(x, height(x, z), z); if (see(sx, sy - 2, z)) list.push({ z, draw: () => fn(sx, sy, cam.s(z)) }); };
      /* nhà sàn thành bản nhỏ (cùng tỉ lệ với người: k = 1,5) */
      for (const [vx, vz, n] of [[-250, 930, 5], [270, 1180, 6], [60, 1520, 7]]) for (let i = 0; i < n; i++) {
        const x = vx + (r() - 0.5) * 190, z = vz + (r() - 0.5) * 150, y = height(x, z);
        put(x, z, () => { for (const i2 of [-26, -9, 9, 26]) line3(g, cam, [x + i2, y, z - 15], [x + i2, y + 20, z - 15], "#3a2416", 3 * cam.s(z)); block(g, cam, x, z, 31, 17, 40, "#8a5c38", "#5c3a24", y + 18); quad(g, cam, [[x - 14, y + 18, z - 17], [x + 3, y + 18, z - 17], [x + 3, y + 52, z - 17], [x - 14, y + 52, z - 17]], d ? "#ffca70" : "#2e2018"); hipRoof(g, cam, x, y + 58, z, 46, 29, 30, [150, 116, 70]); });
      }
      /* rừng cây và khóm tre */
      for (let i = 0; i < 260; i++) { const z = 300 + r() * r() * 1700, x = (r() - 0.5) * z * 1.9; if (fieldQ(x, z) < 3 || fbm(x * 0.012, z * 0.012, 3) < 0.55) continue; put(x, z, (sx, sy, s) => canopy(g, r, sx, sy - 18 * s, (20 + r() * 20) * s, d ? [34, 40, 30] : [22, 70, 38], d ? [170, 124, 56] : [134, 178, 58])); }
      /* người gặt trên các thửa phía sau, cùng cỡ với đội kéo co */
      for (let i = 0; i < 26; i++) { const z = 790 + r() * 560, x = (r() - 0.5) * z * 0.9; put(x, z, (sx, sy, s) => { person(g, sx, sy, s * K, ["#2c4a7c", "#8c2f3b", "#2e2a4a", "#3c6a50"][i % 4]); oval(g, sx + 9 * s * K, sy - 3 * s * K, 5 * s * K, 3 * s * K, "#e8c454"); }); }
      /* đụn rơm và bó lúa quanh bãi */
      for (const [x, z, h] of [[-168, 690, 74], [170, 700, 66], [-205, 640, 40], [208, 560, 36]]) list.push({ z, draw: () => { const [sx, sy] = cam.p(x, FY, z), s = cam.s(z); oval(g, sx + 8 * s, sy, 38 * s, 10 * s, "rgba(60,30,8,.3)"); shape(g, `M${sx - 32 * s} ${sy} Q${sx - 36 * s} ${sy - h * 0.55 * s} ${sx} ${sy - h * s} Q${sx + 36 * s} ${sy - h * 0.55 * s} ${sx + 32 * s} ${sy} Q${sx} ${sy + 8 * s} ${sx - 32 * s} ${sy} Z`, grad(g, sx - 32 * s, 0, sx + 32 * s, 0, ["#f4d478", "#c99a3c", "#8c6526"]), "#6a4a1a", 1); g.strokeStyle = "rgba(120,80,24,.5)"; g.lineWidth = 1; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(sx, sy - h * s); g.quadraticCurveTo(sx + i * 9 * s, sy - h * 0.55 * s, sx + i * 10 * s, sy + 2 * s); g.stroke(); } } });
      /* vạch vôi giữa sân */
      line3(g, cam, [0, FY + 0.5, FZ - 48], [0, FY + 0.5, FZ + 48], "rgba(255,250,230,.85)", 3);
      for (const [x, z] of [[-250, 760], [262, 820]]) put(x, z, (sx, sy, s) => { const k = s * K; oval(g, sx, sy - 11 * k, 20 * k, 11 * k, "#3c3438"); oval(g, sx + 18 * k, sy - 17 * k, 8 * k, 7 * k, "#3c3438"); g.strokeStyle = "#e8ddc8"; g.lineWidth = 2 * k; g.beginPath(); g.arc(sx + 19 * k, sy - 22 * k, 8 * k, 0.2, 2.9, true); g.stroke(); g.fillStyle = "#2a2428"; for (const q of [-12, -4, 6, 13]) g.fillRect(sx + q * k, sy - 4 * k, 3 * k, 7 * k); });
      plant(list);
    });
    return { sky: backdrop(d, 170), img, cam, cloud: cloudBank(900, 120, 4, d ? [255, 204, 170] : [255, 255, 255], d ? [170, 110, 130] : [196, 214, 230]) };
  },
  anchors(L, W) {
    const out = [], ox = W / 2 - WW / 2, h = 30 * L.cam.s(FZ) * K;
    for (const k of [-1, 1]) for (let i = 0; i < 4; i++) { const [x, y] = L.cam.p(k * (34 + i * 31), FY, FZ); out.push({ role: k < 0 ? "doi-trai" : "doi-phai", x: ox + x, y, h }); }
    return out;
  },
  draw(g, L, { W, t, dusk: d, actors }) {
    g.drawImage(L.sky, 0, 0, W, 210); sunAt(g, W, d, 74);
    g.drawImage(L.img, W / 2 - WW / 2, 0, WW, H);
    g.globalAlpha = 0.6; scroll(g, W, L.cloud, t * 7, 232); g.globalAlpha = 0.3; scroll(g, W, L.cloud, t * 12 + 430, 320); g.globalAlpha = 1;
    if (actors) {
      const cam = L.cam, ox = W / 2 - WW / 2, s = cam.s(FZ) * K, pull = Math.sin(t * 2.2) * 9, strain = Math.abs(Math.cos(t * 2.2));
      const at = (x, z = FZ) => { const [a, b] = cam.p(x, FY, z); return [ox + a, b]; };
      /* người cổ vũ đứng ở bờ sau */
      for (let i = 0; i < 12; i++) { const [x, y] = at(-150 + i * 27 + (i % 3) * 6, FZ + 82 + (i % 2) * 12); person(g, x, y - Math.max(0, Math.sin(t * 4 + i * 1.9)) * 3, cam.s(FZ + 88) * K, ["#c8342c", "#2c5ca8", "#8a4aa8", "#3c6a50", "#d8a23c", "#4a3a5c"][i % 6], i % 3 !== 0); }
      /* dây nằm đúng trong tay, khăn đỏ ở giữa so với vạch */
      const [ax, ay] = at(-146 + pull), [bx] = at(146 + pull), ry = ay - 15 * s;
      g.lineCap = "round"; g.strokeStyle = "#5a3c1c"; g.lineWidth = 3.6; g.beginPath(); g.moveTo(ax, ry); g.lineTo(bx, ry); g.stroke();
      g.strokeStyle = "#c89c5a"; g.lineWidth = 1.6; g.setLineDash([4, 3]); g.stroke(); g.setLineDash([]);
      for (const k of [-1, 1]) for (let i = 3; i >= 0; i--) { const [px, py] = at(k * (34 + i * 31) + pull); puller(g, px, py, s, k < 0 ? "#c8342c" : "#2c5ca8", k, strain, i % 2 === 0); }
      const [mx] = at(pull); g.fillStyle = "#da251d"; g.fillRect(mx - 3, ry - 3, 6, 18);
      const [fx, fy] = at(0, FZ + 46); person(g, fx, fy, cam.s(FZ + 46) * K, "#f4ecd8"); /* trọng tài */
    }
    for (let i = 0; i < 8; i++) { const x = wrap(i * 47 + t * 26, W + 300) - 150, y = 244 + ((i * 29) % 70) + Math.sin(t + i) * 6, f = Math.sin(t * 5 + i) * 5; g.strokeStyle = "#fff"; g.lineWidth = 2.2; g.lineCap = "round"; g.beginPath(); g.moveTo(x - 8, y - f); g.quadraticCurveTo(x - 3, y - 2, x, y + 1); g.quadraticCurveTo(x + 3, y - 2, x + 8, y - f); g.stroke(); }
    vignette(g, W, 0.3);
  },
};

/* ───────── Leo núi: đường đèo Hà Giang lên cột cờ trên đỉnh ───────── */
const ROAD = [[-30, 440, 0], [210, 520, 22], [-205, 600, 68], [178, 675, 120], [-160, 745, 172], [132, 805, 222], [-98, 862, 268], [66, 905, 306], [-24, 945, 342], [4, 990, 372]];
function roadAt(u) {
  const v = cl(u) * (ROAD.length - 1), i = Math.min(ROAD.length - 2, Math.floor(v)), k = v - i, a = ROAD[i], b = ROAD[i + 1];
  const bend = Math.sin(k * Math.PI) * 14 * (i % 2 ? -1 : 1);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + bend, a[2] + (b[2] - a[2]) * k];
}
const SAMPLES = Array.from({ length: 700 }, (_, i) => roadAt(i / 699));
export const hagiang = {
  name: "Hà Giang · Đường đèo", game: "Leo núi", ground: 0.86,
  build(d, pre) {
    const cam = camera(140, 640);
    const near = (x, z) => { let best = 1e9, y = 0; if (z < 400 || z > 1040 || x < -280 || x > 280) return [1e9, 0]; for (const p of SAMPLES) { const dx = p[0] - x, dz = p[1] - z, q = dx * dx + dz * dz; if (q < best) { best = q; y = p[2]; } } return [Math.sqrt(best), y]; };
    const G = 4, GX = 160, GZ = 180, grid = new Float32Array(GX * GZ * 2);
    for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) { const [q, y] = near(-320 + i * G, 360 + j * G); grid[(j * GX + i) * 2] = q; grid[(j * GX + i) * 2 + 1] = y; }
    const road = (x, z) => { const i = Math.round((x + 320) / G), j = Math.round((z - 360) / G); if (i < 0 || j < 0 || i >= GX || j >= GZ) return [1e9, 0]; return [grid[(j * GX + i) * 2], grid[(j * GX + i) * 2 + 1]]; };
    const riverX = (z) => -470 + Math.sin(z * 0.006) * 110 + z * 0.03;
    const ridged = (x, z) => 1 - Math.abs(fbm(x * 0.012, z * 0.012, 5) - 0.5) * 2.4;
    const raw = (x, z) => {
      const rr = Math.hypot((x - 4) / 1.05, (z - 960) / 1.35);
      const peak = 395 * Math.pow(cl(1 - rr / 450), 1.05);
      const other = (cx, cz, rad, hh) => hh * Math.pow(cl(1 - Math.hypot(x - cx, (z - cz) * 0.8) / rad), 1.15);
      let h = Math.max(peak, other(-1150, 1000, 480, 360), other(1180, 1250, 540, 410), other(-960, 700, 300, 230), other(1000, 690, 320, 250), other(-1750, 1900, 720, 420), other(1800, 2000, 720, 430), other(-640, 1250, 420, 400), other(560, 1100, 400, 340), other(360, 1750, 480, 380), other(-260, 1900, 520, 330), other(470, 640, 270, 190));
      h += (ridged(x, z) - 0.6) * (26 + h * 0.3) + (fbm(x * 0.004, z * 0.004, 3) - 0.5) * 60;
      return Math.max(0, h) * sm(20, 120, Math.abs(x - riverX(z)));
    };
    const height = (x, z) => { const h = raw(x, z), [q, y] = road(x, z); if (Math.hypot(x - 4, z - 996) < 34) return 372; return q < 44 ? h + (y - h) * (1 - sm(22, 44, q)) : h; };
    const color = (x, z, h, hh, riser, lip, light) => {
      const [q] = road(x, z);
      if (q < 20) { let c = q > 17 ? [176, 140, 100] : [112, 106, 108]; return d ? mix(c, [150, 80, 80], 0.2) : c; }
      if (Math.abs(x - riverX(z)) < 34 && h < 8) return mix(d ? [120, 110, 140] : [32, 148, 150], d ? [240, 160, 130] : [156, 220, 206], fbm(x * 0.03, z * 0.09, 4) * 0.8);
      const strata = noise(hh * 0.11 + fbm(x * 0.02, z * 0.02, 3) * 4, 7);
      const rocky = sm(0.5, 0.68, fbm(x * 0.017 + 5, z * 0.017 + hh * 0.01, 4) + sm(150, 390, h) * 0.2 + (q < 34 ? 0.3 : 0));
      const grain = fbm(x * 0.09, hh * 0.035 + z * 0.02, 4);
      const rock = mix(d ? [78, 56, 66] : [84, 90, 92], d ? [232, 156, 112] : [214, 208, 190], cl((grain - 0.5) * 2.6 + (strata - 0.5) * 0.8 + light));
      const green = mix(d ? [30, 34, 30] : [18, 56, 38], d ? [160, 118, 56] : [120, 166, 62], cl((noise(x * 0.2, z * 0.2 + hh * 0.2) - 0.5) * 1.6 + light));
      return mix(green, rock, rocky);
    };
    let see;
    const img = pre?.img || stage((g) => {
      farRange(g, 160, d, 11);
      see = terrain(g, cam, { height, color, haze: d ? [238, 168, 142] : [198, 220, 232], z0: 330, z1: 2500, fog: 0.82 });
      /* mặt đường vẽ đè: nền đất, nhựa, vạch giữa, cọc tiêu */
      const stroke = (w, col, dash) => { g.strokeStyle = col; g.lineCap = dash ? "butt" : "round"; for (let i = 1; i < SAMPLES.length; i++) { if (dash && i % 12 > 5) continue; const a = SAMPLES[i - 1], b = SAMPLES[i], s = cam.s(b[1]); g.lineWidth = Math.max(0.8, w * s); line(a, b); } };
      const line = (a, b) => { g.beginPath(); g.moveTo(...cam.p(a[0], a[2] + 2, a[1])); g.lineTo(...cam.p(b[0], b[2] + 2, b[1])); g.stroke(); };
      stroke(56, d ? "#6a3c30" : "#a8784c"); stroke(46, "#f2ead4"); stroke(41, d ? "#4a3a48" : "#4c4e58"); stroke(2.6, "#ffd85a", true);
      for (let i = 4; i < SAMPLES.length; i += 9) { const a = SAMPLES[i], [x, y] = cam.p(a[0], a[2] + 2, a[1] - 27), s = cam.s(a[1]); g.fillStyle = "#f4f0e4"; g.fillRect(x - 1.6 * s, y - 9 * s, 3.2 * s, 9 * s); g.fillStyle = "#c8342c"; g.fillRect(x - 1.6 * s, y - 9 * s, 3.2 * s, 3 * s); }
      const r = rnd(17), list = [];
      for (let i = 0; i < 420; i++) { const z = 380 + r() * r() * 1100, x = (r() - 0.5) * z * 1.7; if (road(x, z)[0] < 62 || Math.abs(x - riverX(z)) < 60 || fbm(x * 0.014, z * 0.014, 3) < 0.53 || height(x, z) > 250) continue; const [sx, sy] = cam.p(x, height(x, z), z), s = cam.s(z); if (see(sx, sy - 2, z)) list.push({ z, draw: () => canopy(g, r, sx, sy - 8 * s, (10 + r() * 10) * s, d ? [30, 34, 34] : [18, 58, 40], d ? [150, 112, 60] : [112, 160, 66]) }); }
      for (const [x, z] of [[-120, 470], [-150, 505], [190, 640], [-250, 760]]) { const y = height(x, z), [sx, sy] = cam.p(x, y, z); if (see(sx, sy - 2, z)) list.push({ z, draw: () => { block(g, cam, x, z, 18, 12, 20, "#d8a25c", "#8a5c34", y); hipRoof(g, cam, x, y + 20, z, 28, 19, 17, [150, 70, 48]); } }); }
      plant(list);
      /* đỉnh: bãi đá, bệ cờ và cột cờ */
      block(g, cam, 4, 996, 22, 14, 9, "#cfc8b4", "#8e8674", 372); block(g, cam, 4, 996, 12, 8, 7, "#ddd6c2", "#989080", 381);
      line3(g, cam, [4, 388, 996], [4, 388 + POLE, 996], "#e8e4dc", 3);
    });
    return { sky: backdrop(d, 165), img, cam, see, cloud: cloudBank(900, 190, 9, d ? [255, 208, 172] : [255, 255, 255], d ? [156, 106, 138] : [184, 206, 228]) };
  },
  draw(g, L, { W, t, dusk: d, progress: p, actors }) {
    const ox = W / 2 - WW / 2, cam = L.cam;
    g.drawImage(L.sky, 0, 0, W, 205); sunAt(g, W, d, 66);
    g.drawImage(L.img, ox, 0, WW, H);
    { const [x, y] = cam.p(4, 388 + POLE, 996); vnFlag(g, ox + x + 1, y, 92 * cam.s(996), t); }
    /* đoàn xe máy: chạy làn bên phải, nhìn ngang ở đoạn ngang, nhìn sau lưng ở đoạn đi lên */
    for (let i = 12; i >= 0; i--) {
      const u = ((i < 7 ? i * 0.04 : 0.46 + (i - 7) * 0.04) + t * 0.012) % 0.95;
      const a = roadAt(u), b = roadAt(u + 0.008), wx = b[0] - a[0], wz = b[1] - a[1], len = Math.hypot(wx, wz) || 1;
      const off = 9, px = a[0] + (wz / len) * off, pz = a[1] - (wx / len) * off;
      const [x, y] = cam.p(px, a[2] + 3, pz), [x2, y2] = cam.p(px + wx, b[2] + 3, pz + wz), s = cam.s(pz) * 1.35;
      bike(g, ox + x, y, s, x2 - x, y2 - y, ["#d8342c", "#2c5ca8", "#f0b428", "#2c8a52"][i % 4], t + i, d);
    }
    const sea = 0.34 + p * 0.66;
    g.globalAlpha = sea * 0.9; scroll(g, W, L.cloud, t * 8 + 120, 790 - p * 200);
    g.globalAlpha = p; scroll(g, W, L.cloud, t * 14 + 520, 700 - p * 130);
    if (p > 0.02) { /* biển mây dâng theo tiến độ */
      const y = H - p * 250; g.fillStyle = grad(g, 0, y, 0, y + 130, d ? ["rgba(255,196,170,0)", "rgba(238,172,160,.94)"] : ["rgba(244,249,252,0)", "rgba(236,244,250,.95)"]); g.fillRect(0, y, W, H - y);
      g.globalAlpha = p; scroll(g, W, L.cloud, t * 9 + 300, y + 150); scroll(g, W, L.cloud, t * 16, y + 215); }
    g.globalAlpha = 0.45; scroll(g, W, L.cloud, t * 5 + 700, 300); g.globalAlpha = 1;
    if (actors) { const c = climber(cam, p), x = ox + c.x, y = c.y, s = c.s, step = Math.sin(t * 6) * 2;
      oval(g, x, y, 9 * s, 2.8 * s, "rgba(10,10,10,.35)");
      g.strokeStyle = "#2a2430"; g.lineCap = "round"; g.lineWidth = 3 * s; g.beginPath(); g.moveTo(x - s, y - 10 * s); g.lineTo(x - 3 * s - step * s, y); g.moveTo(x + s, y - 10 * s); g.lineTo(x + 3 * s + step * s, y); g.stroke();
      g.strokeStyle = "#c8342c"; g.lineWidth = 8 * s; g.beginPath(); g.moveTo(x, y - 10 * s); g.lineTo(x + 2 * s, y - 19 * s); g.stroke();
      oval(g, x - 4 * s, y - 16 * s, 4 * s, 6 * s, "#2c6a50"); oval(g, x + 3 * s, y - 24 * s, 3.6 * s, 3.8 * s, "#d9a57c"); oval(g, x + 3 * s, y - 26.5 * s, 4.4 * s, 2.6 * s, "#f0b428");
      g.strokeStyle = "#6a4424"; g.lineWidth = 1.4 * s; g.beginPath(); g.moveTo(x + 8 * s, y - 16 * s); g.lineTo(x + 11 * s + step * s, y); g.stroke(); }
    birds(g, W, t, 180, d ? "#241830" : "#f4f8fa", 4); vignette(g, W, 0.28);
  },
  anchors(L, W, { progress = 0 } = {}) { const c = climber(L.cam, progress); return [{ role: "nguoi-leo", x: c.x + W / 2 - WW / 2, y: c.y, h: 30 * c.s }]; },
  /* điểm trên mép đường đèo theo tiến độ 0..1, tỉ lệ so với khung hình */
  pointAt(L, W, p) { const c = climber(L.cam, p); return { x: (c.x + W / 2 - WW / 2) / W, y: c.y / H }; },
};

const POLE = 84;
/* người leo đi bộ trên lề trái của đường, dừng ngay dưới cột cờ */
function climber(cam, p) {
  const u = 0.25 + cl(p) * 0.73, a = roadAt(u), b = roadAt(Math.min(1, u + 0.008)), wx = b[0] - a[0], wz = b[1] - a[1], len = Math.hypot(wx, wz) || 1;
  const [x, y] = cam.p(a[0] - (wz / len) * 17, a[2] + 3, a[1] + (wx / len) * 17);
  return { x, y, s: cam.s(a[1]) * 1.5 };
}
/* xe máy và người lái, cắm quốc kỳ sau xe. (x, y) là chỗ bánh chạm đường */
function bike(g, x, y, s, dx, dy, col, t, d) {
  const side = Math.abs(dx) > Math.abs(dy) * 0.9, dir = dx >= 0 ? 1 : -1;
  g.save(); g.translate(x, y); g.scale(s, s);
  oval(g, 0, 0, side ? 15 : 7, 3, "rgba(8,8,12,.42)");
  if (side) {
    g.rotate(Math.max(-0.42, Math.min(0.42, Math.atan(dy / (Math.abs(dx) || 1)))) * dir); g.scale(dir, 1);
    if (d) glow(g, 16, -9, 18, [255, 230, 160], 0.8);
    for (const w of [-9, 9]) { oval(g, w, -4, 4.6, 4.6, "#141418"); oval(g, w, -4, 1.8, 1.8, "#a8a8b0"); }
    shape(g, "M-12 -9 L-3 -12 L4 -8 L9 -13 L12 -7 L6 -5 L-10 -5 Z", col, "#1c1418", 0.7);
    g.strokeStyle = "#2a2a32"; g.lineWidth = 3.2; g.lineCap = "round"; g.beginPath(); g.moveTo(-3, -12); g.lineTo(3, -11); g.lineTo(5, -6); g.stroke();
    g.strokeStyle = "#3a4458"; g.lineWidth = 6; g.beginPath(); g.moveTo(-3, -13); g.lineTo(1, -21); g.stroke();
    g.strokeStyle = "#3a4458"; g.lineWidth = 2.4; g.beginPath(); g.moveTo(1, -19); g.lineTo(9, -14); g.stroke();
    oval(g, 2, -25, 4.4, 4.2, "#f2f0e8"); g.fillStyle = "#2a2430"; g.fillRect(3, -26, 3.4, 2.4);
    g.strokeStyle = "#d8d4cc"; g.lineWidth = 1; g.beginPath(); g.moveTo(-10, -9); g.lineTo(-10, -34); g.stroke(); vnFlag(g, -10, -34, 18, t, -1);
  } else {
    oval(g, 0, -4, 2.6, 5, "#141418");
    shape(g, "M-5 -13 L5 -13 L4 -5 L-4 -5 Z", col, "#1c1418", 0.7); g.fillStyle = "#ff5040"; g.fillRect(-2, -10, 4, 2);
    shape(g, "M-6 -12 Q-6 -23 0 -23 Q6 -23 6 -12 Z", "#3a4458"); oval(g, 0, -26, 4.6, 4.4, "#f2f0e8");
    g.strokeStyle = "#d8d4cc"; g.lineWidth = 1; g.beginPath(); g.moveTo(6, -9); g.lineTo(6, -36); g.stroke(); vnFlag(g, 6, -36, 18, t, 1);
  }
  g.restore();
}

/* ───────── Câu cá: Tràng An nhìn từ cao (sông uốn, núi tháp, đồng lúa, đền, đò) ───────── */
const river = (z) => Math.sin(z * 0.0062 + 0.55) * (150 + z * 0.05);
const half = (z) => 62 + Math.sin(z * 0.011) * 16;
/* núi hai bên chỉ lộ ra ở màn hình ngang (máy tính); điện thoại không thấy */
const SIDE = (() => { const r = rnd(91), out = []; for (let z = 560; z < 2300; z *= 1.2) for (const s of [-1, 1]) for (const k of [0.88, 1.3, 1.75]) out.push([s * z * (k + r() * 0.2), z * (0.93 + r() * 0.14), 120 + r() * 90 + z * 0.03, 200 + r() * 180]); return out; })();
const TOWERS = [[-290, 620, 150, 280], [300, 700, 170, 320], [-360, 980, 200, 300], [190, 1090, 130, 250], [430, 1010, 180, 340], [-150, 1310, 150, 300], [330, 1470, 210, 330], [-470, 1500, 240, 380], [60, 1750, 200, 300], [-330, 1950, 260, 340], [520, 1900, 300, 380], [-290, 360, 120, 170], [330, 390, 110, 150], [-700, 1200, 260, 360], [720, 1350, 280, 400], ...SIDE];
export const trangan = {
  name: "Tràng An", game: "Câu cá", ground: 0.82,
  build(d, pre) {
    const cam = camera(140, 600);
    const wet = (x, z) => Math.abs(x - river(z)) < half(z);
    const height = (x, z) => {
      if (wet(x, z)) return -4;
      let h = 0; const wx = x + (fbm(x * 0.012, z * 0.012, 4) - 0.5) * 90, wz = z + (fbm(x * 0.012 + 8, z * 0.012, 4) - 0.5) * 90;
      for (const [cx, cz, rad, hh] of TOWERS) { const q = Math.hypot(wx - cx, wz - cz) / rad; if (q < 1) { const v = hh * Math.pow(1 - Math.pow(q, 2.6), 0.62); if (v > h) h = v; } }
      if (h > 0) h += (noise(x * 0.055, z * 0.055) - 0.5) * 34 + (noise(x * 0.16, z * 0.16) - 0.5) * 12;
      return Math.max(0, h) * sm(0, 45, Math.abs(x - river(z)) - half(z));
    };
    const color = (x, z, h, hh, riser, lip, light) => {
      if (h < -1) { const edge = sm(half(z) * 0.35, half(z), Math.abs(x - river(z))); let c = mix(d ? [150, 108, 132] : [72, 166, 156], d ? [252, 184, 134] : [176, 224, 214], fbm(x * 0.008, z * 0.02, 4)); c = mix(c, d ? [40, 40, 48] : [18, 80, 62], edge * 0.8); return mix(c, [255, 255, 245], sm(0.66, 0.82, noise(x * 0.09, z * 0.5)) * 0.35); }
      if (h < 7) { const bank = Math.abs(x - river(z)) - half(z); if (bank < 11) return [96, 122, 62]; const cell = noise(Math.floor((x + z * 0.3) / 62) * 3.1, Math.floor(z / 74) * 5.3); if (bank < 190 && cell > 0.3) { const bx = ((x + z * 0.3) % 62 + 62) % 62; if (bx < 4 || z % 74 < 5) return [118, 138, 70]; let c = mix([236, 190, 52], [150, 182, 62], sm(0.5, 0.66, cell)); c = mix(c, [255, 240, 140], (noise(x * 0.4, z * 0.2) - 0.5) * 0.9); return d ? mix(c, [180, 80, 60], 0.25) : c; } return mix(d ? [50, 56, 40] : [56, 104, 50], d ? [140, 112, 60] : [124, 168, 70], fbm(x * 0.05, z * 0.05, 4)); }
      const cliff = sm(0.56, 0.68, fbm(x * 0.022, hh * 0.008 + z * 0.006, 4) + (riser ? 0.05 : -0.03) - sm(120, 330, hh) * 0.08);
      const rock = mix(d ? [86, 62, 72] : [92, 100, 96], d ? [236, 166, 122] : [224, 218, 196], cl(fbm(x * 0.1, hh * 0.02, 4) * 1.9 - 0.95 + light));
      const leaf = mix(d ? [24, 34, 32] : [14, 54, 38], d ? [146, 116, 54] : [132, 178, 62], cl((noise(x * 0.13, hh * 0.14 + z * 0.1) - 0.5) * 1.9 + (noise(x * 0.42, hh * 0.45) - 0.5) * 0.8 + light));
      return mix(leaf, rock, cliff);
    };
    let see;
    const img = pre?.img || stage((g) => {
      farRange(g, 160, d, 23);
      see = terrain(g, cam, { height, color, haze: d ? [240, 170, 144] : [190, 218, 216], z0: 270, z1: 2500, fog: 0.62 });
      const r = rnd(5), list = [];
      const put = (x, z, fn) => { const [sx, sy] = cam.p(x, Math.max(0, height(x, z)), z); if (see(sx, sy - 2, z)) list.push({ z, draw: () => fn(sx, sy, cam.s(z)) }); };
      for (const [cx, cz, rad] of TOWERS) for (let i = 0; i < 70; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * rad * 0.92, x = cx + Math.cos(a) * q, z = cz + Math.sin(a) * q; if (z > 270 && !wet(x, z)) put(x, z, (sx, sy, s) => canopy(g, r, sx, sy - 5 * s, (9 + r() * 11) * s, d ? [22, 32, 30] : [12, 50, 36], d ? [140, 112, 54] : [120, 166, 56])); }
      /* quần thể đền phủ bên bờ */
      const bx = (z, k) => river(z) + k * (half(z) + 62);
      for (const [z, k, big] of [[720, 1.5, 0.95], [810, 2.1, 0.62], [640, 2.2, 0.55], [1230, -1, 0.8]]) { const x = bx(z, k); put(x, z, () => { block(g, cam, x, z, 58 * big, 34 * big, 8, "#b4ac96", "#7c7564", 0); block(g, cam, x, z, 40 * big, 22 * big, 30 * big, "#8a2e1e", "#56190f", 8); for (const i of [-30, -10, 10, 30]) line3(g, cam, [x + i * big, 8, z - 23 * big], [x + i * big, 38 * big + 8, z - 23 * big], "#d4643a", 4 * cam.s(z) * big); hipRoof(g, cam, x, 8 + 30 * big, z, 62 * big, 40 * big, 26 * big); block(g, cam, x, z, 24 * big, 15 * big, 16 * big, "#7a2a1c", "#4a1810", 8 + 48 * big); hipRoof(g, cam, x, 8 + 62 * big, z, 40 * big, 26 * big, 24 * big); }); }
      deck(g, cam);
      plant(list);
    });
    return { sky: backdrop(d, 165), img, cam, see: see || pre?.see || (() => true), cloud: cloudBank(900, 120, 13, d ? [255, 206, 172] : [255, 255, 255], d ? [160, 108, 134] : [190, 212, 226]) };
  },
  anchors(L, W) {
    const ox = W / 2 - WW / 2, cam = L.cam;
    return SEATS.flatMap((z) => { const [x, y] = cam.p(seatX(z), DECK, z), [fx, fy] = cam.p(floatX(z), 0, z); return [{ role: "cho-ngoi", x: ox + x, y, h: 30 * cam.s(z) * ANGLER }, { role: "phao", x: ox + fx, y: fy, h: 0 }]; });
  },
  draw(g, L, { W, t, dusk: d, actors }) {
    const ox = W / 2 - WW / 2, cam = L.cam;
    g.drawImage(L.sky, 0, 0, W, 205); sunAt(g, W, d, 70);
    g.drawImage(L.img, ox, 0, WW, H);
    /* đoàn đò đi nửa sông bên trái, không vướng dây câu; đò ở xa đi dưới cầu */
    const boats = Array.from({ length: 8 }, (_, i) => ({ z: 330 + wrap(i * 205 + (i % 3) * 37 + t * 16, 1500), i })).sort((a, b) => b.z - a.z);
    let bridged = false;
    const lane = (z, i) => river(z) - half(z) * (0.52 - (i % 2) * 0.1);
    for (const { z, i } of boats) {
      if (!bridged && z < 940) { bridge(g, cam, ox); bridged = true; }
      const [sx, sy] = cam.p(lane(z, i), 0, z), [ax, ay] = cam.p(lane(z + 30, i), 0, z + 30), s = cam.s(z) * 1.2;
      if (!L.see(sx, sy - 3, z)) continue;
      const ang = Math.atan2(ay - sy, ax - sx) + Math.PI / 2;
      g.save(); g.translate(ox + sx, sy); g.rotate(ang * 0.8); g.scale(s, s);
      g.strokeStyle = "rgba(240,255,250,.55)"; g.lineWidth = 2; g.beginPath(); for (const k of [-1, 1]) { g.moveTo(k * 8, 26); g.lineTo(k * (20 + Math.sin(t * 3 + i) * 3), 66); } g.stroke();
      oval(g, 6, 5, 15, 34, "rgba(5,30,30,.35)"); shape(g, "M0 -36 C14 -18 15 18 0 34 C-15 18 -14 -18 0 -36 Z", "#8a5a32", "#3a2010", 1.6); shape(g, "M0 -28 C9 -14 9 14 0 27 C-9 14 -9 -14 0 -28 Z", "#c89458");
      oval(g, 0, 14, 7, 7, "#3c6c9c"); oval(g, 0, 12, 9, 9, "#ecd493");
      oval(g, 0, -8, 12, 12, ["#d8342c", "#f0b428", "#2c8a52", "#8a4aa8", "#e8789c"][i % 5]); oval(g, -3, -11, 5, 5, "rgba(255,255,255,.35)");
      g.strokeStyle = "#5c3a20"; g.lineWidth = 2.4; const o = Math.sin(t * 3 + i) * 8; g.beginPath(); g.moveTo(-22, 14 + o); g.lineTo(22, 14 - o); g.stroke();
      g.restore();
    }
    if (!bridged) bridge(g, cam, ox);
    if (actors) SEATS.forEach((z, i) => angler(g, cam, ox, t, z, i, d));
    g.globalAlpha = 0.6; scroll(g, W, L.cloud, t * 6 + 90, 250); g.globalAlpha = 0.28; scroll(g, W, L.cloud, t * 10 + 500, 420); g.globalAlpha = 1;
    birds(g, W, t * 0.7, 190, d ? "#241830" : "#fff", 5); vignette(g, W, 0.32);
  },
};

/* sàn tre câu cá dọc bờ phải */
const DECK = 10, SEATS = [738, 686, 638, 594], ANGLER = 1.35;
const seatX = (z) => river(z) + half(z) - 20, floatX = (z) => river(z) - 2;
function deck(g, cam) {
  const edge = (z) => [river(z) + half(z) - 24, DECK, z], back = (z) => [river(z) + half(z) + 16, DECK, z];
  for (let z = 560; z < 766; z += 26) line3(g, cam, [edge(z)[0], -6, z], edge(z), "#3a2412", 4 * cam.s(z));
  for (let z = 756; z >= 560; z -= 8) {
    quad(g, cam, [edge(z), back(z), back(z + 8), edge(z + 8)], (z / 8) % 2 ? "#c89a58" : "#b4854a", "rgba(70,40,14,.6)", 0.8);
    quad(g, cam, [edge(z), edge(z + 8), [edge(z + 8)[0], DECK - 6, z + 8], [edge(z)[0], DECK - 6, z]], "#6a4424");
  }
  { const z = 712, [x, y] = cam.p(river(z) + half(z) + 6, DECK, z), s = cam.s(z); oval(g, x, y - 7 * s, 11 * s, 9 * s, "#a87c3c"); oval(g, x, y - 14 * s, 9 * s, 3.4 * s, "#5c3e1a"); oval(g, x - 2 * s, y - 15 * s, 6 * s, 2.2 * s, "#cfd8dc", -0.4); }
}
/* người câu ngồi mép sàn: cần chìa ra sông, dây thả xuống phao, thỉnh thoảng giật được cá */
function angler(g, cam, ox, t, z, i, d) {
  const s = cam.s(z) * ANGLER, [x0, y] = cam.p(seatX(z), DECK, z), x = ox + x0, [fx0, fy0] = cam.p(floatX(z), 0, z), fx = ox + fx0;
  const c = (t + i * 2.3) % 9, strike = c > 7.6 ? Math.sin(((c - 7.6) / 1.4) * Math.PI) : 0;
  const tx = x - 36 * s + strike * 8 * s, ty = y - 26 * s - strike * 10 * s, fy = fy0 + Math.sin(t * 2.4 + i * 2) * 1.2;
  sitter(g, x, y, s, ["#c8342c", "#2c5ca8", "#2c8a52", "#8a4aa8"][i], -1, true, 8);
  g.strokeStyle = d ? "#e8c890" : "#5a3a1c"; g.lineWidth = 1.6 * s; g.lineCap = "round"; g.beginPath(); g.moveTo(x - 7 * s, y - 9 * s); g.quadraticCurveTo(x - 24 * s, y - 24 * s - strike * 4 * s, tx, ty); g.stroke();
  for (let k = 0; k < 3; k++) { const q = (t * 0.7 + k / 3 + i * 0.4) % 1; g.strokeStyle = `rgba(240,255,250,${0.75 * (1 - q)})`; g.lineWidth = 1; g.beginPath(); g.ellipse(fx, fy, 3 + q * 13 * s, 1.4 + q * 5 * s, 0, 0, 7); g.stroke(); }
  const lx = strike ? fx + (tx - fx) * strike * 0.45 : fx, ly = strike ? fy + (ty - fy) * strike * 0.45 : fy;
  g.strokeStyle = "rgba(255,255,255,.95)"; g.lineWidth = 1; g.beginPath(); g.moveTo(tx, ty); g.lineTo(lx, ly); g.stroke();
  if (strike > 0.15) { oval(g, lx, ly + 3 * s, 3 * s, 7 * s, "#dce6ea", 0.3); shape(g, `M${lx - 3 * s} ${ly + 12 * s} L${lx - s} ${ly + 8 * s} L${lx + 2 * s} ${ly + 12 * s} Z`, "#dce6ea"); }
  else { oval(g, fx, fy - 2.4 * s, 2.4 * s, 3.4 * s, "#f4f0e4"); oval(g, fx, fy - 4.4 * s, 2.4 * s, 2 * s, "#e8342c"); }
}
function bridge(g, cam, ox) {
  const z = 940, a = river(z) - half(z) - 14, b = river(z) + half(z) + 14, pt = (u) => [a + (b - a) * u, 10 + Math.sin(u * Math.PI) * 44, z];
  g.save(); g.translate(ox, 0); g.lineCap = "butt";
  for (let i = 0; i < 20; i++) { const p0 = pt(i / 20), p1 = pt((i + 1) / 20); quad(g, cam, [p0, p1, [p1[0], p1[1] - 11, z], [p0[0], p0[1] - 11, z]], "#c8c0a8"); quad(g, cam, [p0, p1, [p1[0], p1[1], z + 22], [p0[0], p0[1], z + 22]], "#e4ddc4"); line3(g, cam, p0, [p0[0], p0[1] + 13, z], "#8a3a26", 2.4 * cam.s(z)); line3(g, cam, [p0[0], p0[1] + 13, z], [p1[0], p1[1] + 13, z], "#a8442c", 2.4 * cam.s(z)); }
  g.restore();
}

/* ───────── Đại chiến Boss: thác Bản Giốc, núi đá vôi và rừng, trời giông lúc chiều ───────── */
const BG_TOWERS = [[-700, 780, 260, 340], [720, 820, 270, 360], [-1100, 1100, 320, 420], [1100, 1150, 330, 430], [-520, 1500, 260, 400], [540, 1560, 280, 420], [-1000, 1750, 330, 440], [1000, 1800, 340, 450], [-250, 1900, 260, 380], [300, 2000, 280, 400], [-1400, 700, 300, 330], [1400, 760, 300, 340]];
const bgRiver = (z) => Math.sin(z * 0.005 + 0.3) * 40;
const bgHalf = (z) => 150 + Math.sin(z * 0.01) * 20;
const FALL = { x0: -190, x1: 210, z: 1080, top: 250 };
export const bangioc = {
  name: "Thác Bản Giốc", game: "Đại chiến Boss", ground: 0.82,
  build(d, pre) {
    const cam = camera(140, 600);
    const wet = (x, z) => Math.abs(x - bgRiver(z)) < bgHalf(z) && z < FALL.z - 10;
    const height = (x, z) => {
      if (wet(x, z)) return -4;
      let h = 0; const wx = x + (fbm(x * 0.012, z * 0.012, 4) - 0.5) * 90, wz = z + (fbm(x * 0.012 + 8, z * 0.012, 4) - 0.5) * 90;
      for (const [cx, cz, rad, hh] of BG_TOWERS) { const q = Math.hypot(wx - cx, wz - cz) / rad; if (q < 1) { const v = hh * Math.pow(1 - Math.pow(q, 2.6), 0.62); if (v > h) h = v; } }
      if (h > 0) h += (noise(x * 0.055, z * 0.055) - 0.5) * 34 + (noise(x * 0.16, z * 0.16) - 0.5) * 12;
      /* bậc đá dưới thác: vách cao FALL.top chắn ngang sông, nước đổ qua */
      { const wall = FALL.top * (0.92 + noise(x * 0.02, z * 0.02) * 0.12) * sm(FALL.z - 6, FALL.z + 30, z) * (1 - sm(FALL.z + 260, FALL.z + 420, z)) * (1 - sm(520, 880, Math.abs(x - 10))); if (wall > h) h = wall; }
      if (z >= FALL.z - 10 && z < FALL.z + 330 && x > FALL.x0 - 70 && x < FALL.x1 + 70) { const e = sm(0, 60, Math.min(x - FALL.x0 + 70, FALL.x1 + 70 - x)); const lip = FALL.top * e * (0.92 + noise(x * 0.05, 3) * 0.1); h = Math.max(h, lip); }
      return Math.max(0, h) * sm(0, 45, Math.abs(x - bgRiver(z)) - bgHalf(z) * (z < FALL.z ? 1 : 0.2));
    };
    const rivCol = (x, z) => { const edge = sm(bgHalf(z) * 0.35, bgHalf(z), Math.abs(x - bgRiver(z))); let c = mix(d ? [110, 100, 140] : [58, 150, 150], d ? [246, 170, 130] : [156, 214, 206], fbm(x * 0.008, z * 0.02, 4)); c = mix(c, d ? [34, 36, 50] : [14, 70, 60], edge * 0.8); return mix(c, [255, 255, 245], sm(0.66, 0.82, noise(x * 0.09, z * 0.5)) * 0.3); };
    const color = (x, z, h, hh, riser, lip, light) => {
      if (h < -1) return rivCol(x, z);
      if (h < 7) return mix([70, 104, 56], [120, 150, 70], noise(x * 0.1, z * 0.1));
      const cliff = sm(0.5, 0.64, fbm(x * 0.022, hh * 0.008 + z * 0.006, 4) + (riser ? 0.05 : -0.03) - sm(120, 330, hh) * 0.08);
      const rock = mix(d ? [86, 62, 72] : [92, 100, 96], d ? [236, 166, 122] : [224, 218, 196], cl(fbm(x * 0.1, hh * 0.02, 4) * 1.9 - 0.95 + light));
      const leaf = mix(d ? [24, 34, 32] : [14, 54, 38], d ? [146, 116, 54] : [132, 178, 62], cl((noise(x * 0.13, hh * 0.14 + z * 0.1) - 0.5) * 1.9 + (noise(x * 0.42, hh * 0.45) - 0.5) * 0.8 + light));
      return mix(leaf, rock, cliff);
    };
    let see;
    const img = pre?.img || stage((g) => {
      farRange(g, 160, d, 31);
      see = terrain(g, cam, { height, color, haze: d ? [226, 160, 150] : [176, 200, 206], z0: 270, z1: 2500, fog: 0.6 });
      const r = rnd(7), list = [];
      const put = (x, z, fn) => { const [sx, sy] = cam.p(x, Math.max(0, height(x, z)), z); if (see(sx, sy - 2, z)) list.push({ z, draw: () => fn(sx, sy, cam.s(z)) }); };
      for (const [cx, cz, rad] of BG_TOWERS) for (let i = 0; i < 70; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * rad * 0.92, x = cx + Math.cos(a) * q, z = cz + Math.sin(a) * q; if (z > 270 && !wet(x, z) && height(x, z) < 330) put(x, z, (sx, sy, s) => canopy(g, r, sx, sy - 5 * s, (9 + r() * 11) * s, d ? [22, 32, 30] : [12, 50, 36], d ? [140, 112, 54] : [120, 166, 56])); }
      for (let i = 0; i < 900; i++) { const z = 300 + r() * r() * 1700, x = (r() - 0.5) * z * 1.9; if (wet(x, z) || height(x, z) > 20) continue; if (z > FALL.z - 40 && Math.abs(x - 10) < 260) continue; put(x, z, (sx, sy, s) => canopy(g, r, sx, sy - 5 * s, (10 + r() * 12) * s, d ? [22, 32, 30] : [12, 50, 36], d ? [140, 112, 54] : [120, 166, 56])); }
      plant(list);
      /* thác: ba tầng nước trắng đổ qua vách, bụi nước ở chân */
      const wz = FALL.z - 8, T = FALL.top, N = 70;
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1), x0 = FALL.x0 + 30 + (FALL.x1 - FALL.x0 - 60) * u, spread = 1 + (u - 0.5) * 0.0, w = Math.max(1.6, ((FALL.x1 - FALL.x0) / N) * cam.s(wz) * 1.5);
        const lx = [0, 0.36, 0.68, 1].map((k, j) => x0 + (noise(i * 0.9, j * 4.1) - 0.5) * 16 + (u - 0.5) * 70 * k);
        const ys = [T, T * 0.66, T * 0.32, 0];
        const grd = g.createLinearGradient(0, cam.p(0, T, wz)[1], 0, cam.p(0, 0, wz)[1]);
        const al = 0.55 + noise(i, 2) * 0.35; grd.addColorStop(0, `rgba(${d ? "255,236,226" : "252,255,255"},${al * 0.8})`); grd.addColorStop(1, `rgba(${d ? "255,226,214" : "240,250,252"},${al})`);
        g.strokeStyle = grd; g.lineWidth = w; g.lineCap = "round"; g.beginPath();
        ys.forEach((y, j) => { const [sx, sy] = cam.p(lx[j], y, wz); j ? g.lineTo(sx, sy) : g.moveTo(sx, sy); }); g.stroke();
      }
      for (const yy of [T * 0.66, T * 0.32]) { const [ax, ay] = cam.p(FALL.x0 - 10, yy, wz), [bx] = cam.p(FALL.x1 + 10, yy, wz); g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(ax, ay - 2, bx - ax, 4); }
      const [mx, my] = cam.p((FALL.x0 + FALL.x1) / 2, 6, wz - 30); glow(g, mx, my, 120, d ? [255, 226, 210] : [255, 255, 255], 0.5); glow(g, mx, my + 6, 70, [255, 255, 255], 0.5);
    });
    return { sky: backdrop(d, 165), img, cam, see: see || pre?.see || (() => true), cloud: cloudBank(900, 120, 17, d ? [210, 180, 190] : [226, 230, 238], d ? [110, 86, 118] : [120, 136, 160]) };
  },
  anchors(L, W) { return [0.14, 0.26, 0.38, 0.5].map((u) => ({ role: "anh-hung", x: W * u, y: 588, h: 52 })).concat({ role: "boss", x: W * 0.8, y: 588, h: 130 }); },
  draw(g, L, { W, t, dusk: d }) {
    const ox = W / 2 - WW / 2;
    g.drawImage(L.sky, 0, 0, W, 205); sunAt(g, W, d, 70);
    g.drawImage(L.img, ox, 0, WW, H);
    g.globalAlpha = 0.7; scroll(g, W, L.cloud, t * 8 + 90, 250); g.globalAlpha = 0.4; scroll(g, W, L.cloud, t * 13 + 500, 420); g.globalAlpha = 1;
    birds(g, W, t * 0.7, 190, d ? "#241830" : "#2a3040", 4); vignette(g, W, 0.42);
  },
};

/* ───────── Đại chiến Boss: cao nguyên đá Đồng Văn, đỉnh đá tai mèo, trời giông lúc chiều ───────── */
const DV_TOWERS = [[-650, 700, 230, 420], [680, 740, 240, 440], [-1050, 950, 300, 520], [1050, 980, 310, 540], [-380, 1050, 240, 460], [420, 1100, 250, 480], [0, 1350, 300, 520], [-760, 1400, 280, 500], [780, 1450, 290, 520], [-240, 1800, 300, 500], [300, 1850, 320, 520], [-1300, 800, 280, 430], [1300, 850, 280, 440], [-120, 560, 120, 200], [220, 540, 110, 190]];
const dvRiver = (z) => Math.sin(z * 0.005 + 0.3) * 40;
const dvHalf = (z) => 150 + Math.sin(z * 0.01) * 20;
const DVF = { x0: -190, x1: 210, z: 1080, top: 250 };
export const dongvan = {
  name: "Cao nguyên đá Đồng Văn", game: "Đại chiến Boss", ground: 0.82,
  build(d, pre) {
    const cam = camera(140, 600);
    const wet = () => false;
    const height = (x, z) => {
      if (wet(x, z)) return -4;
      let h = 0; const wx = x + (fbm(x * 0.012, z * 0.012, 4) - 0.5) * 90, wz = z + (fbm(x * 0.012 + 8, z * 0.012, 4) - 0.5) * 90;
      for (const [cx, cz, rad, hh] of DV_TOWERS) { const q = Math.hypot(wx - cx, wz - cz) / rad; if (q < 1) { const v = hh * Math.pow(1 - Math.pow(q, 1.8), 1.05); if (v > h) h = v; } }
      if (h > 0) h += (noise(x * 0.055, z * 0.055) - 0.5) * 34 + (noise(x * 0.16, z * 0.16) - 0.5) * 12;
      /* bậc đá dưới thác: vách cao DVF.top chắn ngang sông, nước đổ qua */
      return Math.max(0, h) + (h > 0 ? 0 : (noise(x * 0.02, z * 0.02) * 10 + noise(x * 0.08, z * 0.08) * 4));
    };
    const rivCol = (x, z) => { const edge = sm(dvHalf(z) * 0.35, dvHalf(z), Math.abs(x - dvRiver(z))); let c = mix(d ? [110, 100, 140] : [58, 150, 150], d ? [246, 170, 130] : [156, 214, 206], fbm(x * 0.008, z * 0.02, 4)); c = mix(c, d ? [34, 36, 50] : [14, 70, 60], edge * 0.8); return mix(c, [255, 255, 245], sm(0.66, 0.82, noise(x * 0.09, z * 0.5)) * 0.3); };
    const color = (x, z, h, hh, riser, lip, light) => {
      if (h < 22) return mix(d ? [96, 84, 88] : [140, 134, 116], d ? [170, 126, 104] : [178, 170, 140], noise(x * 0.07, z * 0.07)) ;
      const cliff = sm(0.3, 0.42, fbm(x * 0.03, hh * 0.008 + z * 0.006, 4) + (riser ? 0.05 : -0.03) - sm(120, 330, hh) * 0.08);
      const rock0 = mix(d ? [70, 54, 70] : [96, 100, 100], d ? [226, 150, 116] : [214, 210, 194], cl(fbm(x * 0.1, hh * 0.02, 4) * 1.9 - 0.95 + light));
      const leaf = mix(d ? [24, 34, 32] : [14, 54, 38], d ? [146, 116, 54] : [132, 178, 62], cl((noise(x * 0.13, hh * 0.14 + z * 0.1) - 0.5) * 1.9 + (noise(x * 0.42, hh * 0.45) - 0.5) * 0.8 + light));
      return mix(leaf, rock0, Math.max(cliff, 0.55));
    };
    let see;
    const img = pre?.img || stage((g) => {
      farRange(g, 160, d, 31);
      see = terrain(g, cam, { height, color, haze: d ? [226, 160, 150] : [176, 200, 206], z0: 270, z1: 2500, fog: 0.6 });
      const r = rnd(7), list = [];
      const put = (x, z, fn) => { const [sx, sy] = cam.p(x, Math.max(0, height(x, z)), z); if (see(sx, sy - 2, z)) list.push({ z, draw: () => fn(sx, sy, cam.s(z)) }); };
      for (const [cx, cz, rad] of DV_TOWERS) for (let i = 0; i < 10; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * rad * 0.92, x = cx + Math.cos(a) * q, z = cz + Math.sin(a) * q; if (z > 270 && !wet(x, z) && height(x, z) < 200) put(x, z, (sx, sy, s) => canopy(g, r, sx, sy - 5 * s, (9 + r() * 11) * s, d ? [22, 32, 30] : [12, 50, 36], d ? [140, 112, 54] : [120, 166, 56])); }
      for (let i = 0; i < 160; i++) { const z = 300 + r() * r() * 1700, x = (r() - 0.5) * z * 1.9; if (wet(x, z) || height(x, z) > 20) continue; put(x, z, (sx, sy, s) => canopy(g, r, sx, sy - 5 * s, (10 + r() * 12) * s, d ? [22, 32, 30] : [12, 50, 36], d ? [140, 112, 54] : [120, 166, 56])); }
      plant(list);
      /* thác: ba tầng nước trắng đổ qua vách, bụi nước ở chân */
    });
    return { sky: backdrop(d, 165), img, cam, see: see || pre?.see || (() => true), cloud: cloudBank(900, 150, 21, d ? [190, 150, 170] : [176, 184, 198], d ? [70, 52, 84] : [84, 96, 120]) };
  },
  anchors(L, W) { return [0.14, 0.26, 0.38, 0.5].map((u) => ({ role: "anh-hung", x: W * u, y: 588, h: 52 })).concat({ role: "boss", x: W * 0.8, y: 588, h: 130 }); },
  draw(g, L, { W, t, dusk: d }) {
    const ox = W / 2 - WW / 2;
    g.drawImage(L.sky, 0, 0, W, 205); sunAt(g, W, d, 70);
    g.drawImage(L.img, ox, 0, WW, H);
    g.globalAlpha = 0.85; scroll(g, W, L.cloud, t * 8 + 90, 250); g.globalAlpha = 0.4; scroll(g, W, L.cloud, t * 13 + 500, 420); g.globalAlpha = 1;
    birds(g, W, t * 0.7, 190, d ? "#241830" : "#2a3040", 4); vignette(g, W, 0.42);
  },
};
