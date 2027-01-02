/* Công cụ dùng chung cho mọi cảnh. Không thư viện, không ảnh ngoài. */
export const H = 700, TILE = 1000, S = 1.5;
export const cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const sm = (a, b, v) => { v = cl((v - a) / (b - a)); return v * v * (3 - 2 * v); };
export const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
export const wrap = (v, m) => ((v % m) + m) % m;
const P = new Uint8Array(512);
{ let s = 7; for (let i = 0; i < 256; i++) P[i] = i; for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1), q = P[i]; P[i] = P[j]; P[j] = q; } for (let i = 0; i < 256; i++) P[256 + i] = P[i]; }
export function noise(x, y) { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = X & 255, b = Y & 255, f = u * u * (3 - 2 * u), h = v * v * (3 - 2 * v), p = P[P[a] + b], q = P[P[a + 1] + b], r = P[P[a] + b + 1], s = P[P[a + 1] + b + 1]; return (p + (q - p) * f + (r + (s - r) * f - p - (q - p) * f) * h) / 255; }
export function fbm(x, y, n) { let v = 0, a = 0.5, k = 0; for (let i = 0; i < n; i++) { v += a * noise(x, y); k += a; x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; a *= 0.5; } return v / k; }
/* nhiễu lặp đúng chu kỳ TILE để lớp cuộn không lộ đường nối */
export const per = (f, X) => { const k = wrap(X, TILE) / TILE; return f(wrap(X, TILE)) * (1 - k) + f(wrap(X, TILE) - TILE) * k; };
export const rnd = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
export const canvas = (w, h) => { const v = document.createElement("canvas"); v.width = w; v.height = h; return v; };
/* lớp logic w×h, vẽ bằng lệnh canvas */
export function layer(w, h, paint) { const c = canvas(w * S, h * S), x = c.getContext("2d"); x.scale(S, S); paint(x); return c; }
/* lớp tính từng điểm ảnh: fn(X, y) trả [r,g,b,a] hoặc null */
export function raster(w, h, fn) {
  const c = canvas(w * S, h * S), x = c.getContext("2d"), im = x.createImageData(c.width, c.height), d = im.data;
  for (let py = 0; py < c.height; py++) for (let px = 0; px < c.width; px++) { const q = fn(px / S, py / S); if (!q) continue; const i = (py * c.width + px) * 4; d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2]; d[i + 3] = q[3] === undefined ? 255 : q[3]; }
  x.putImageData(im, 0, 0); return c;
}
export function grad(g, x0, y0, x1, y1, stops) { const q = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((v, i) => q.addColorStop(i / (stops.length - 1), v)); return q; }
export function shape(g, d, fill, line, lw = 1.2) { const p = new Path2D(d); g.fillStyle = fill; g.fill(p); if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(p); } }
export function oval(g, x, y, rx, ry, col, rot = 0) { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.fill(); }

/* bầu trời có mây: stops = 4 màu từ đỉnh xuống chân trời */
export function sky(h, stops, cloud, shadow, amount = 1) {
  return raster(900, h, (X, y) => {
    const k = (y / h) * 3, i = Math.min(2, k | 0), base = mix(stops[i], stops[i + 1], k - i);
    const n = fbm(X * 0.009, y * 0.028, 6), cov = sm(0.5, 0.78, n) * sm(0, 0.25, y / h) * 0.9, low = sm(0.52, 0.8, fbm(X * 0.006 + 40, y * 0.02, 5));
    const shade = cl((n - fbm(X * 0.009, (y + 9) * 0.028, 6)) * 6 + 0.45);
    return mix(base, mix(shadow, cloud, shade), cl(Math.max(cov, low * 0.5 * sm(0.4, 0.9, y / h)) * amount));
  });
}
export function sun(g, x, y, r, core, halo, size = 200) {
  g.globalCompositeOperation = "lighter";
  const q = g.createRadialGradient(x, y, 4, x, y, size); q.addColorStop(0, rgb(halo, 0.85)); q.addColorStop(0.18, rgb(halo, 0.3)); q.addColorStop(1, rgb(halo, 0));
  g.fillStyle = q; g.fillRect(x - size, y - size, size * 2, size * 2); g.globalCompositeOperation = "source-over";
  oval(g, x, y, r, r, rgb(core));
}
export function glow(g, x, y, r, col, a) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, rgb(col, a)); q.addColorStop(1, rgb(col, 0)); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
export function mist(g, W, y, h, col, a) { g.fillStyle = grad(g, 0, y - h, 0, y + h, [rgb(col, 0), rgb(col, a), rgb(col, 0)]); g.fillRect(0, y - h, W, h * 2); }
export function vignette(g, W, a = 0.38) { const q = g.createRadialGradient(W / 2, H * 0.48, H * 0.3, W / 2, H * 0.48, Math.max(H * 0.68, W * 0.7)); q.addColorStop(0, "rgba(0,0,0,0)"); q.addColorStop(1, `rgba(4,14,28,${a})`); g.fillStyle = q; g.fillRect(0, 0, W, H); }
export function birds(g, W, t, y0, col, n = 5) { g.lineCap = "round"; g.strokeStyle = col; g.lineWidth = 1.8; for (let i = 0; i < n; i++) { const x = wrap(i * 29 + t * 22, W + 260) - 130, y = y0 + ((i * 23) % 55) + Math.sin(t + i) * 5, f = Math.sin(t * 6 + i * 1.7) * 5; g.beginPath(); g.moveTo(x - 9, y - f); g.quadraticCurveTo(x - 4, y - 3, x, y); g.quadraticCurveTo(x + 4, y - 3, x + 9, y - f); g.stroke(); } }
/* cuộn một lớp lặp; base = đáy lớp */
export function scroll(g, W, img, off, base) { const s = img.s || S, w = img.width / s, h = img.height / s; for (let o = -wrap(off, w); o < W; o += w) g.drawImage(img, o, base - h, w, h); }
/* bóng phản chiếu gợn sóng theo dải ngang */
export function reflect(g, W, t, img, off, base, alpha = 0.62) {
  const s = img.s || S, w = img.width / s, h = img.height / s;
  for (let k = 0; k < 230 && base + k * 0.8 < H; k += 2.5) {
    const sy = (h - k - 2.5) * s; if (sy < 0) break;
    const dx = (Math.sin(k * 0.21 - t * 2.1) + Math.sin(k * 0.073 + t * 1.3)) * (1 + k * 0.035);
    g.globalAlpha = alpha * (1 - k / 250);
    for (let o = -wrap(off, w); o < W; o += w) g.drawImage(img, 0, sy, img.width, 2.5 * s, o + dx, base + k * 0.8, w, 2.6);
  }
  g.globalAlpha = 1;
}
export function water(g, W, y, stops) { g.fillStyle = grad(g, 0, y, 0, H, stops); g.fillRect(0, y, W, H - y); }
export function ripples(g, W, t, off, hz, n = 240) { for (let i = 0; i < n; i++) { const k = Math.pow((i * 0.618) % 1, 1.6), y = hz + 4 + k * (H - hz), x = wrap(i * 137.5 - off * (0.15 + k * 1.5), W + 80) - 40, f = Math.sin(t * 1.7 + i * 2.3); oval(g, x, y, 3 + k * 24, 0.6 + k * 1.5, f > 0 ? `rgba(235,252,250,${f * 0.2})` : `rgba(5,35,55,${-f * 0.18})`); } }
export function glitter(g, t, sx, hz, col, a) { g.globalCompositeOperation = "lighter"; for (let i = 0; i < 170; i++) { const k = (i * 0.7548) % 1, y = hz + 2 + k * k * 250, x = sx + Math.sin(i * 91.7) * (14 + k * 110), f = Math.max(0, Math.sin(t * 3 + i * 5.1)); oval(g, x, y, 2 + k * 11, 0.7 + k, rgb(col, f * f * a * (1 - k * 0.6))); } g.globalCompositeOperation = "source-over"; }

/* núi đá vôi: list = [tâm x, rộng, cao] */
export function karst(seed, list, haze, air, dusk, lush = 0) {
  const LH = 420, cv = canvas(TILE * S, LH * S), x = cv.getContext("2d"), im = x.createImageData(cv.width, cv.height), d = im.data, r = rnd(seed);
  const rockA = dusk ? [74, 58, 66] : [96, 108, 104], rockB = dusk ? [214, 142, 104] : [206, 202, 182], leafA = dusk ? [24, 34, 34] : [22, 58, 42], leafB = dusk ? [132, 110, 52] : [112, 152, 62];
  for (const [cx, w, h] of list) {
    const o = r() * 90, x0 = Math.max(0, Math.floor((cx - w * 0.75) * S)), x1 = Math.min(cv.width, Math.ceil((cx + w * 0.75) * S)), y0 = Math.max(0, Math.floor((LH - h * 1.3) * S));
    for (let py = y0; py < cv.height; py++) {
      const y = py / S, up = (LH - y) / h;
      for (let px = x0; px < x1; px++) {
        const X = px / S, warp = (fbm(X * 0.035 + o, y * 0.035, 4) - 0.5) * 0.34, u = (X - cx) / (w * 0.5) + warp;
        const top = 0.74 + 0.52 * fbm(u * 2.1 + o, o, 4) - 0.3 * u * u * u * u;
        const side = 0.86 + 0.3 * fbm(up * 4 + o, u > 0 ? 3 : 9, 3) - 0.1 * sm(0.5, 1, up) - 0.34 * (1 - sm(0.015, 0.075, up));
        const edge = Math.min((top - up - warp * 0.35) * h, (side - Math.abs(u)) * w * 0.5);
        if (edge < 0) continue;
        const rock = (a, b) => fbm(a * 0.06 + o, b * 0.017, 5) * 0.65 + fbm(a * 0.14, b * 0.11 + o, 3) * 0.35;
        const lit = cl(0.52 + (rock(X, y) - rock(X + 3, y - 1.5)) * 5.5 - u * 0.34 + (fbm(X * 0.018, y * 0.012 + o, 3) - 0.5) * 0.9);
        let col = mix(rockA, rockB, lit);
        col = mix(col, dusk ? [58, 44, 54] : [62, 70, 68], sm(0.55, 0.75, fbm(X * 0.09 + o, y * 0.012, 3)) * 0.6);
        const vf = fbm(X * 0.028 + o * 2, y * 0.03, 4) + sm(0.45, 1.05, up) * 0.22 - 0.02 + lush;
        const cover = sm(0.5, 0.6, vf + (fbm(X * 0.13, y * 0.13, 4) - 0.5) * 0.5) * sm(0.04, 0.14, up);
        if (cover > 0) { const cr = (a, b) => fbm(a * 0.12 + o, b * 0.15, 3) * 0.78 + noise(a * 0.55, b * 0.55) * 0.22; col = mix(col, mix(leafA, leafB, cl(0.45 + (cr(X, y) - cr(X + 3, y + 3.6)) * 4 - u * 0.3 + (up - 0.5) * 0.25)), cover); }
        if (up < 0.07) col = mix(col, [28, 34, 34], (1 - up / 0.07) * 0.75);
        col = mix(col, haze, cl(air + (1 - sm(0, 0.35, up)) * air * 0.8));
        const i = (py * cv.width + px) * 4, al = cl(edge * 0.9) * 255;
        if (al >= d[i + 3]) { d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = al; }
      }
    }
  }
  x.putImageData(im, 0, 0); return cv;
}
/* dãy núi đất phủ rừng, lặp liền mạch. base = chân, amp = độ cao */
export function ridge(h, seed, base, amp, freq, lo, hi, haze, air) {
  return raster(TILE, h, (X, y) => {
    const top = base - amp * per((a) => sm(0.22, 0.8, fbm(a * freq + seed, seed, 5)), X);
    if (y < top - 1) return null;
    const tex = (a, b) => per((q) => fbm(q * 0.03 + b * 0.014 + seed, b * 0.035, 5) * 0.7 + noise(q * 0.3, b * 0.3) * 0.3, a);
    const lit = cl(0.5 + (tex(X, y) - tex(X + 5, y - 2)) * 3.6 - sm(0, 1, (y - top) / (h - top)) * 0.15);
    const c = mix(mix(lo, hi, lit), haze, cl(air + sm(0.3, 1, (y - top) / (h - top)) * air));
    return [c[0], c[1], c[2], cl(y - top + 1) * 255];
  });
}
/* tán cây: chùm lá nhỏ, sáng phía phải */
export function crown(g, r, x, y, rx, ry, dark, light, n = 260) {
  for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()), px = x + Math.cos(a) * d * rx, py = y + Math.sin(a) * d * ry, l = cl(0.45 + Math.cos(a) * d * 0.4 - Math.sin(a) * d * 0.45 + (r() - 0.5) * 0.45); oval(g, px, py, 3 + r() * 5, 2 + r() * 3, rgb(mix(dark, light, l)), r() * 3); }
}
/* mái ngói cong kiểu Việt: tâm x, đỉnh y, rộng nửa mái, cao */
export function roof(g, x, y, w, h, dusk) {
  const d = `M${x - w * 0.62} ${y} Q${x} ${y + h * 0.1} ${x + w * 0.62} ${y} Q${x + w * 0.75} ${y + h * 0.75} ${x + w * 1.12} ${y + h * 0.72} Q${x + w * 1.02} ${y + h * 0.95} ${x + w * 0.9} ${y + h} L${x - w * 0.9} ${y + h} Q${x - w * 1.02} ${y + h * 0.95} ${x - w * 1.12} ${y + h * 0.72} Q${x - w * 0.75} ${y + h * 0.75} ${x - w * 0.62} ${y} Z`;
  shape(g, d, grad(g, 0, y, 0, y + h, dusk ? ["#6e3b3c", "#38212c"] : ["#a9573a", "#6a3326"]), "#2c1712");
  g.save(); g.clip(new Path2D(d));
  for (let i = -w * 1.2; i < w * 1.2; i += 7) { g.strokeStyle = "rgba(35,12,8,.45)"; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x + i * 0.62, y); g.quadraticCurveTo(x + i * 0.75, y + h * 0.7, x + i, y + h); g.stroke(); g.strokeStyle = "rgba(255,200,150,.16)"; g.lineWidth = 1; g.beginPath(); g.moveTo(x + i * 0.62 + 2.4, y); g.quadraticCurveTo(x + i * 0.75 + 2.4, y + h * 0.7, x + i + 2.4, y + h); g.stroke(); }
  g.restore();
  shape(g, `M${x - w * 0.66} ${y - 3} Q${x} ${y + h * 0.08} ${x + w * 0.66} ${y - 3} L${x + w * 0.62} ${y + 4} Q${x} ${y + h * 0.15} ${x - w * 0.62} ${y + 4} Z`, "#4a2418");
  for (const s of [-1, 1]) shape(g, `M${x + s * w * 0.62} ${y + 2} q${s * 8} -4 ${s * 9} -13 q${s * -2} 8 ${s * -12} 8 Z`, "#4a2418");
}

/* Quốc kỳ Việt Nam đúng quy cách: nền đỏ, tỉ lệ 2:3, sao vàng năm cánh giữa cờ,
   bán kính sao = 1/5 chiều dài cờ, một cánh hướng lên. */
let flagImg;
function flagFlat() {
  if (flagImg) return flagImg;
  flagImg = canvas(300, 200); const x = flagImg.getContext("2d");
  x.fillStyle = "#da251d"; x.fillRect(0, 0, 300, 200); x.fillStyle = "#ffff00"; x.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 60 * 0.382 : 60; i ? x.lineTo(150 + Math.cos(a) * r, 100 + Math.sin(a) * r) : x.moveTo(150 + Math.cos(a) * r, 100 + Math.sin(a) * r); }
  x.fill(); return flagImg;
}
/* (x, y) = góc trên ở cán cờ; dir = 1 bay sang phải, -1 bay sang trái */
export function vnFlag(g, x, y, w, t, dir = 1) {
  const img = flagFlat(), n = 14, h = (w * 2) / 3;
  for (let i = 0; i < n; i++) {
    const u = i / n, wave = Math.sin(t * 5 - u * 5) * w * 0.05 * u, X = dir > 0 ? x + u * w : x - (u + 1 / n) * w;
    g.drawImage(img, (dir > 0 ? i : n - 1 - i) * (300 / n), 0, 300 / n, 200, X, y + wave, w / n + 0.5, h);
  }
}
