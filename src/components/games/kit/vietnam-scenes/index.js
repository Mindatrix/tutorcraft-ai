/* Bộ cảnh Việt Nam TutorCraft. createVietnamScene(canvas, { id, dusk, actors, still }) */
import { H } from "./core.js";
import { loadHD } from "./hd.js";
import { halong } from "./scenes-water.js";
import { trangan, hagiang, ruongbacthang, bangioc, dongvan } from "./scenes-nature.js";
import { hoian, sandinh, vanmieu } from "./scenes-village.js";
import { doigiong, dongque } from "./scenes-extra.js";

export const SCENES = { halong, trangan, hagiang, hoian, ruongbacthang, sandinh, doigiong, dongque, vanmieu, bangioc, dongvan };

const MAXW = 1400;

export function createVietnamScene(canvas, opts = {}) {
  const def = SCENES[opts.id] || halong, g = canvas.getContext("2d");
  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const st = { W: 375, t: 0, dist: 0, dusk: !!opts.dusk, actors: !!opts.actors, junkNear: opts.junkNear !== false, boost: 0, progress: opts.progress || 0, still: !!opts.still || reduced };
  let oy = 0, target = st.progress, speed = 1, paused = !!opts.still || reduced, raf = 0, last = null, scale = 1;
  const cache = {};
  const id = SCENES[opts.id] ? opts.id : "halong", pre = {};
  /* có opts.assets thì dùng ảnh vẽ sẵn, không dựng nền trên máy người chơi; ảnh lỗi thì tự vẽ */
  const layers = () => (cache[st.dusk] ||= def.build(st.dusk, pre[st.dusk]));
  const ready = (d) => !opts.assets || d in pre;
  const fetchHD = (d) => ready(d) ? Promise.resolve() : loadHD(opts.assets, id, d).then((p) => { pre[d] = p; delete cache[d]; });
  const paint = () => { if (!ready(st.dusk)) { fetchHD(st.dusk).then(() => ready(st.dusk) && paint()); return; } g.setTransform(scale, 0, 0, scale, 0, oy); g.imageSmoothingQuality = "high"; def.draw(g, layers(), st); };
  function resize() {
    const dp = Math.min(window.devicePixelRatio || 1, 2), b = canvas.getBoundingClientRect();
    if (!b.width || !b.height) return;
    canvas.width = Math.round(b.width * dp); canvas.height = Math.round(b.height * dp);
    /* màn rộng hơn khung dựng (21:9...): phóng theo bề ngang, cắt bớt trời nhiều hơn đất */
    scale = Math.max(canvas.height / H, canvas.width / MAXW); oy = (canvas.height - H * scale) * 0.92; st.W = canvas.width / scale; paint();
  }
  function frame(now) {
    const dt = last === null ? 0 : Math.min((now - last) / 1000, 0.05); last = now;
    if (!paused && ready(st.dusk)) {
      st.t += dt; st.boost = Math.max(0, st.boost - dt * 0.5); st.dist += dt * (30 * speed + st.boost * 80);
      st.progress += (target - st.progress) * Math.min(1, dt * 2);
      paint();
    }
    raf = requestAnimationFrame(frame);
  }
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
  ro?.observe(canvas); resize(); raf = requestAnimationFrame(frame);
  const built = () => (ready(st.dusk) ? layers() : null);
  return {
    /* xong khi ảnh nền đã tải (hoặc ngay lập tức nếu không dùng ảnh); trước đó anchors() trả mảng rỗng */
    ready: fetchHD(st.dusk),
    setDusk(v) { st.dusk = !!v; paint(); },
    setProgress(p) { target = Math.max(0, Math.min(1, p)); if (paused) { st.progress = target; paint(); } },
    setSpeed(v) { speed = v; },
    boost() { st.boost = 1; },
    pause() { paused = true; },
    resume() { if (!reduced) paused = false; },
    resize,
    pointAt(p) { const L = built(), q = L && def.pointAt ? def.pointAt(L, st.W, p) : null; return q && canvas.height ? { x: q.x, y: (q.y * H * scale + oy) / canvas.height } : q; },
    /* chỗ đặt nhân vật game: x, y là tỉ lệ khung; h là chiều cao người, theo tỉ lệ chiều cao khung */
    anchors() { const L = built(), ch = canvas.height || H; return L && def.anchors ? def.anchors(L, st.W, st).map((a) => ({ ...a, x: a.x / st.W, y: (a.y * scale + oy) / ch, h: (a.h * scale) / ch })) : []; },
    destroy() { cancelAnimationFrame(raf); ro?.disconnect(); },
  };
}
