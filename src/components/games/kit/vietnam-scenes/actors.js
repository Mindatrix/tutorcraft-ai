/* Người chèo dùng cho bản xem thử (actors: true). Game dùng nhân vật riêng thì tắt. */
import { grad, shape, oval, rgb, vnFlag } from "./core.js";
export function rower(g, t, x, y, shirt, dark, ph) {
  const a = Math.sin(ph), lean = a * 0.2;
  g.save(); g.translate(x, y); g.rotate(lean);
  shape(g, "M-9 2 C-12 -14 -9 -30 -1 -31 C9 -32 12 -18 10 2 Z", grad(g, -10, -20, 11, -6, [shirt, dark]));
  oval(g, 1, -39, 6.6, 6.6, "#dba87e");
  shape(g, "M-22 -40 Q-6 -50 1 -58 Q10 -49 23 -41 Q1 -34 -22 -40 Z", grad(g, -20, -56, 22, -38, ["#fdf0bd", "#d8b468", "#8d6c38"]), "rgba(80,55,20,.7)");
  g.restore();
  const sx = x + Math.sin(lean) * 24, hx = x + 15 + a * 11, hy = y - 12, ex = x + 34 + a * 28, ey = y + 22 - Math.max(0, Math.cos(ph)) * 13;
  g.lineCap = "round"; g.strokeStyle = "#6e4526"; g.lineWidth = 3.6; g.beginPath(); g.moveTo(hx - 9, hy - 12); g.lineTo(ex, ey); g.stroke();
  oval(g, ex + 4, ey + 4, 5, 12, "#6a401f", -0.75);
  g.strokeStyle = dark; g.lineWidth = 5; g.beginPath(); g.moveTo(sx, y - 24); g.quadraticCurveTo(sx + 4, y - 8, hx - 3, hy - 4); g.stroke();
  oval(g, hx - 3, hy - 4, 3, 3, "#e2ab82");
}
export function boat(g, t, x, y, s, shirt, dark, speed, crew = 3) {
  g.save(); g.translate(x, y + Math.sin(t * 2.6 + y) * 2.4); g.scale(s, s);
  oval(g, 4, 18, 104, 20, "rgba(8,30,38,.3)");
  for (let k = 0; k < 40; k++) { const q = (t * speed * 0.45 + k * 0.618) % 1, o = q * 170, side = ((k * 0.754) % 1) - 0.5; oval(g, -84 - o, 11 + side * (6 + o * 0.22), 2 + q * 9 + (k % 4), 0.7 + (1 - q) * 1.3, rgb([232, 250, 250], 0.5 * (1 - q) * (1 - q))); }
  shape(g, "M-86 -8 L92 -10 L74 2 L-70 2 Z", "#2b1a10");
  for (let i = 0; i < crew; i++) rower(g, t, crew === 1 ? -20 : -46 + i * 44, 2, shirt, dark, t * speed * 3.6 + i * 0.3);
  shape(g, "M-112 -20 C-92 -6 -80 -2 -62 -1 L66 -2 C88 -4 100 -12 120 -26 C110 -2 96 12 72 16 C30 21 -30 21 -68 16 C-90 12 -104 0 -112 -20 Z", grad(g, 0, -18, 0, 20, ["#c58a50", "#8a5430", "#3a2012"]), "#2a170c");
  g.strokeStyle = "#f0c46a"; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-108, -18); g.bezierCurveTo(-78, 3, -60, 2, 0, 2); g.bezierCurveTo(70, 2, 96, -6, 117, -24); g.stroke();
  g.restore();
}
export function junk(g, t, x, y, s, dusk) {
  const art = () => {
    for (const [px, h, w] of [[-42, 84, 36], [2, 122, 46], [46, 72, 32]]) {
      g.fillStyle = "#3a2418"; g.fillRect(px - 1.2, -h - 24, 2.4, h + 24);
      shape(g, `M${px - w * 0.42} -14 C${px - w * 0.55} ${-h * 0.5} ${px - w * 0.3} ${-h * 0.85} ${px - w * 0.12} ${-h - 8} C${px + w * 0.25} ${-h - 16} ${px + w * 0.5} ${-h * 0.75} ${px + w * 0.6} ${-h * 0.55} C${px + w * 0.45} ${-h * 0.35} ${px + w * 0.55} -30 ${px + w * 0.48} -14 Z`, grad(g, px - w * 0.5, -h, px + w * 0.6, -10, [dusk ? "#f08a4a" : "#e8874a", dusk ? "#a03c30" : "#b34a2c"]), "#5f2820");
      g.strokeStyle = "rgba(50,20,12,.55)"; g.lineWidth = 1; for (let k = 1; k < 7; k++) { const yy = -14 - ((h - 10) * k) / 7; g.beginPath(); g.moveTo(px - w * 0.42, yy + 4); g.quadraticCurveTo(px, yy + 1, px + w * 0.52, yy - 4); g.stroke(); }
    }
    shape(g, "M-86 -24 L-60 -14 L56 -14 L80 -32 L90 -30 L68 2 C40 8 -40 8 -68 2 Z", grad(g, 0, -30, 0, 6, ["#a8713f", "#6b3f22", "#2e1a10"]), "#24140c");
    shape(g, "M-40 -30 L30 -30 L36 -14 L-46 -14 Z", "#7c4c2a", "#24140c");
    g.fillStyle = "#4a2e18"; g.fillRect(-85, -66, 2.4, 44); vnFlag(g, -85, -66, 30, t + x * 0.01, -1);
    g.fillStyle = "#f2c879"; for (let k = -38; k < 28; k += 10) g.fillRect(k, -26, 5, 6);
  };
  g.save(); g.translate(x, y + Math.sin(t * 1.1 + x * 0.01) * 1.5); g.scale(s, s); oval(g, 0, 6, 92, 7, "rgba(8,30,38,.3)"); art(); g.restore();
}
