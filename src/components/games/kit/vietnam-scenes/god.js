/* Góc nhìn từ trên cao: máy ảnh phối cảnh chung, địa hình dựng theo cột, vật thể 3D đơn giản. */
import { H, cl, mix, sm, rgb, noise, fbm, rnd, canvas, grad, oval, shape, glow, vnFlag } from "./core.js";
export const WW = 1400; /* bề rộng khung dựng, giữa khung là WW/2 */
export const R = 1.5;  /* độ nét của lớp tĩnh */
/* dãy núi xa phía chân trời */
export function farRange(g, hz, d, seed) {
  for (let k = 0; k < 3; k++) {
    const col = mix(d ? [236, 150, 130] : [190, 214, 230], d ? [84, 64, 100] : [82, 128, 138], k * 0.36);
    g.beginPath(); g.moveTo(0, hz + 220);
    for (let x = 0; x <= WW; x += 4) g.lineTo(x, hz - 52 + k * 22 + 74 * (0.5 - fbm(x * 0.008 + seed + k * 9, k * 3, 5)) * 1.7);
    g.lineTo(WW, hz + 220); g.fillStyle = grad(g, 0, hz - 80, 0, hz + 60, [rgb(col), rgb(mix(col, d ? [250, 170, 140] : [226, 238, 236], 0.55))]); g.fill();
  }
}
export function camera(horizon, height, f = 520) {
  const p = (x, y, z) => [WW / 2 + (f * x) / z, horizon + (f * (height - y)) / z];
  return { horizon, height, f, p, s: (z) => f / z };
}
/* lớp tĩnh rộng WW; paint(ctx, depth) — depth là bộ đệm độ sâu để che khuất */
export function stage(paint) {
  const c = canvas(WW * R, H * R), g = c.getContext("2d"); g.scale(R, R); paint(g); return c;
}
/* địa hình: height(x,z), color(x,z,h,hh,riser,lip,light) -> [r,g,b]. hh = cao độ tại điểm ảnh */
export function terrain(g, cam, { height, color, haze, z0 = 180, z1 = 2600, fog = 0.75 }) {
  const w = Math.round(WW * R), hpx = Math.round(H * R), c = canvas(w, hpx), x2 = c.getContext("2d"), im = x2.createImageData(w, hpx), d = im.data, depth = new Float32Array(w * hpx).fill(1e9);
  for (let px = 0; px < w; px++) {
    const sx = px / R; let top = hpx, z = z0, prev = null;
    while (z < z1 && top > 0) {
      const x = ((sx - WW / 2) * z) / cam.f, h = height(x, z), sy = Math.floor((cam.horizon + (cam.f * (cam.height - h)) / z) * R);
      if (sy < top) {
        const hx = height(x + 6, z), hz = height(x, z + 6);
        const light = cl(0.55 + (h - hx) * 0.045 + (hz - h) * 0.012), riser = prev !== null && h - prev > 3;
        const k = sm(z1 * 0.18, z1, z) * fog;
        const from = Math.max(0, sy), to = Math.min(top, hpx);
        for (let py = from; py < to; py++) {
          const hh = cam.height - ((py / R - cam.horizon) * z) / cam.f;
          const col = mix(color(x, z, h, hh, riser, riser && py - from < 2 + 140 / z, light), haze, k);
          const i = (py * w + px) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255; depth[py * w + px] = z;
        }
        top = from;
      }
      prev = h; z += Math.max(1, z * 0.0045);
    }
  }
  x2.putImageData(im, 0, 0); g.drawImage(c, 0, 0, WW, H);
  return (sx, sy, z) => { const px = Math.round(sx * R), py = Math.round(sy * R); if (px < 0 || py < 0 || px >= w || py >= hpx) return true; return z <= depth[py * w + px] + 14 + z * 0.012; };
}
export function quad(g, cam, pts, fill, line, lw = 1) {
  g.beginPath(); pts.forEach((q, i) => { const [x, y] = cam.p(q[0], q[1], q[2]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(); }
}
export function line3(g, cam, a, b, col, w) { const p = cam.p(...a), q = cam.p(...b); g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); }
/* mái ngói 4 mái có đầu đao cong: tâm (x,z), chân mái y, nửa rộng a, nửa sâu b, cao rise */
export function hipRoof(g, cam, x, y, z, a, b, rise, tone = [168, 82, 52]) {
  const lift = rise * 0.28, rl = a * 0.6, c = (k) => rgb(mix(tone, k > 0 ? [255, 214, 170] : [24, 8, 8], Math.abs(k)));
  const FL = [x - a, y + lift, z - b], FR = [x + a, y + lift, z - b], BL = [x - a, y + lift, z + b], BR = [x + a, y + lift, z + b], RL = [x - rl, y + rise, z], RR = [x + rl, y + rise, z];
  quad(g, cam, [BL, BR, RR, RL], c(-0.3));
  quad(g, cam, [FL, BL, RL], c(0.08), c(-0.5)); quad(g, cam, [FR, BR, RR], c(-0.22), c(-0.5));
  const front = [FL, [x - a * 0.5, y, z - b], [x + a * 0.5, y, z - b], FR, RR, RL];
  quad(g, cam, front, c(0), c(-0.55));
  const n = Math.max(8, Math.round((a * cam.s(z)) / 3));
  for (let i = 1; i < n; i++) { const u = i / n, ex = x - a + 2 * a * u, ey = y + lift * sm(0.5, 1, Math.abs(u * 2 - 1)); line3(g, cam, [x - rl + 2 * rl * u, y + rise, z], [ex, ey, z - b], c(i % 2 ? -0.28 : 0.14), 0.8); }
  line3(g, cam, RL, RR, c(-0.6), Math.max(1.5, 5 * cam.s(z))); line3(g, cam, FL, [x - a * 1.07, y + lift * 1.9, z - b], c(-0.55), Math.max(1, 3 * cam.s(z))); line3(g, cam, FR, [x + a * 1.07, y + lift * 1.9, z - b], c(-0.55), Math.max(1, 3 * cam.s(z)));
}
export function block(g, cam, x, z, a, b, h, front, side, y = 0) {
  if (x > 0) quad(g, cam, [[x - a, y, z - b], [x - a, y, z + b], [x - a, y + h, z + b], [x - a, y + h, z - b]], side);
  else quad(g, cam, [[x + a, y, z - b], [x + a, y, z + b], [x + a, y + h, z + b], [x + a, y + h, z - b]], side);
  quad(g, cam, [[x - a, y, z - b], [x + a, y, z - b], [x + a, y + h, z - b], [x - a, y + h, z - b]], front);
}
/* tán cây: r = bán kính theo đơn vị thế giới */
export function canopy(g, rand, sx, sy, rr, dark, light, n) {
  const m = n || Math.min(520, Math.round(rr * rr * 0.16) + 30), leaf = Math.max(1.1, Math.min(4.6, rr * 0.075));
  oval(g, sx, sy + rr * 0.08, rr * 0.86, rr * 0.66, rgb(dark));
  for (let i = 0; i < m; i++) { const a = rand() * 6.283, q = Math.sqrt(rand()), px = sx + Math.cos(a) * q * rr * 1.05, py = sy + Math.sin(a) * q * rr * 0.82, l = cl(0.45 + Math.cos(a) * q * 0.3 - Math.sin(a) * q * 0.6 + (rand() - 0.5) * 0.5); oval(g, px, py, leaf * (0.8 + rand()), leaf * (0.55 + rand() * 0.6), rgb(mix(dark, light, l)), rand() * 3); }
}
export function person(g, sx, sy, s, shirt, hat = true) {
  oval(g, sx + 3 * s, sy, 7 * s, 2.6 * s, "rgba(10,10,10,.3)");
  g.fillStyle = "#2a2430"; g.fillRect(sx - 3.5 * s, sy - 8 * s, 2.8 * s, 8 * s); g.fillRect(sx + 0.8 * s, sy - 8 * s, 2.8 * s, 8 * s);
  const body = `M${sx - 5 * s} ${sy - 7 * s} Q${sx - 5 * s} ${sy - 19 * s} ${sx} ${sy - 19 * s} Q${sx + 5 * s} ${sy - 19 * s} ${sx + 5 * s} ${sy - 7 * s} Z`;
  shape(g, body, shirt, "rgba(26,14,12,.6)", 0.9); shape(g, body, grad(g, sx - 5 * s, 0, sx + 5 * s, 0, ["rgba(0,0,0,.3)", "rgba(0,0,0,0)", "rgba(255,232,190,.34)"]));
  oval(g, sx, sy - 22 * s, 3.6 * s, 3.8 * s, "#d9a57c");
  if (hat) shape(g, `M${sx - 8 * s} ${sy - 23 * s} L${sx} ${sy - 30 * s} L${sx + 8 * s} ${sy - 23 * s} Q${sx} ${sy - 20 * s} ${sx - 8 * s} ${sy - 23 * s} Z`, "#ecd493", "#8a6c38", 0.6);
  else oval(g, sx, sy - 24 * s, 3.8 * s, 2.6 * s, "#1c1412");
}
/* mây trôi nhìn từ trên: lớp mềm lặp ngang */
export function cloudBank(w, h, seed, tint, shade) {
  const c = canvas(w, h), x = c.getContext("2d"), im = x.createImageData(w, h), d = im.data;
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const k = px / w, f = (X) => fbm(X * 0.011 + seed, py * 0.028, 6), n = f(px) * (1 - k) + f(px - w) * k, u = fbm(px * 0.011 + seed, (py - 8) * 0.028, 6);
    const al = sm(0.42, 0.72, n) * sm(0, h * 0.3, py) * (1 - sm(h * 0.65, h, py)), col = mix(shade, tint, cl(0.55 + (n - u) * 6)), i = (py * w + px) * 4;
    d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = al * 255;
  }
  x.putImageData(im, 0, 0); return c;
}
/* Người theo tư thế. Cùng đơn vị với person(): cao khoảng 30·s. (x, y) là chỗ chân chạm đất */
function head(g, x, y, s, hat) {
  oval(g, x, y, 3.6 * s, 3.8 * s, "#d9a57c");
  if (hat) shape(g, `M${x - 8 * s} ${y - s} L${x} ${y - 8 * s} L${x + 8 * s} ${y - s} Q${x} ${y + 2 * s} ${x - 8 * s} ${y - s} Z`, "#ecd493", "#8a6c38", 0.6);
  else oval(g, x, y - 2 * s, 3.8 * s, 2.6 * s, "#1c1412");
}
function limb(g, pts, col, w) { g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.strokeStyle = "rgba(26,14,12,.55)"; g.lineWidth = w + 1.3; g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke(); g.strokeStyle = "rgba(255,236,200,.22)"; g.lineWidth = w * 0.32; g.stroke(); }
/* kéo co: side = -1 đội trái, 1 đội phải; hai tay nắm dây ở độ cao 15·s */
export function puller(g, x, y, s, shirt, side, strain, hat) {
  const P = (dx, dy) => [x + side * dx * s, y - dy * s], l = strain * 2;
  oval(g, x + side * 3 * s, y, 11 * s, 2.8 * s, "rgba(10,10,10,.3)");
  limb(g, [P(-8, 0), P(-3, 6), P(3, 10)], "#2a2430", 3 * s); limb(g, [P(2, 0), P(6, 5), P(4, 10)], "#3a3242", 3 * s);
  limb(g, [P(3, 10), P(8 + l, 19)], shirt, 7.5 * s);
  head(g, ...P(10 + l, 25), s, hat);
  limb(g, [P(7 + l, 18), P(1, 13), P(-4, 15)], shirt, 2.8 * s); limb(g, [P(8 + l, 17), P(5, 12), P(2, 15)], shirt, 2.8 * s);
  oval(g, ...P(-4, 15), 1.8 * s, 1.8 * s, "#d9a57c"); oval(g, ...P(2, 15), 1.8 * s, 1.8 * s, "#d9a57c");
}
/* ngồi: dir = hướng mặt (-1 trái, 1 phải); (x, y) là mặt ghế hoặc mép sàn */
export function sitter(g, x, y, s, shirt, dir, hat, drop = 9) {
  const P = (dx, dy) => [x + dir * dx * s, y - dy * s];
  limb(g, [P(0, 1), P(8, 2), P(9, -drop)], "#2a2430", 3.2 * s);
  limb(g, [P(0, 2), P(1, 13)], shirt, 8 * s);
  head(g, ...P(1.5, 20), s, hat);
  limb(g, [P(1, 11), P(5, 7), P(9, 9)], shirt, 2.8 * s); oval(g, ...P(9, 9), 1.8 * s, 1.8 * s, "#d9a57c");
}
/* thế võ: dir = hướng về đối thủ */
export function fighter(g, x, y, s, shirt, dir, beat) {
  const P = (dx, dy) => [x + dir * dx * s, y - dy * s], b = beat * 2;
  oval(g, x, y, 10 * s, 3 * s, "rgba(10,10,10,.32)");
  limb(g, [P(-9, 0), P(-6, 6), P(-1, 10)], "#2a2430", 3.2 * s); limb(g, [P(8, 0), P(6, 7), P(1, 10)], "#3a3242", 3.2 * s);
  limb(g, [P(0, 10), P(1.5 + b * 0.4, 19)], shirt, 8 * s); limb(g, [P(-3, 11), P(4, 11)], "#f0c23c", 2.4 * s);
  head(g, ...P(2 + b * 0.5, 25), s, false);
  limb(g, [P(2, 18), P(7 + b, 15), P(10 + b, 21)], shirt, 3 * s); limb(g, [P(0, 18), P(-4, 14), P(3, 15)], shirt, 3 * s);
  oval(g, ...P(10 + b, 21), 2.2 * s, 2.2 * s, "#d9a57c");
}
export { H, cl, mix, sm, rgb, noise, fbm, rnd, grad, oval, shape, glow, vnFlag };
