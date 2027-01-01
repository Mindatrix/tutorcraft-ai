/* Ảnh nền vẽ sẵn: <assets>/<id>-<ngay|chieu>[-lớp].webp. s = số điểm ảnh trên một đơn vị khung. */
export const HD_FILES = {
  halong: ["far", "mid", "near"], doigiong: ["far", "mid", "village", "ground"], dongque: ["map"],
  trangan: ["img"], hagiang: ["img"], hoian: ["img"], ruongbacthang: ["img"], sandinh: ["img"], vanmieu: ["img"], bangioc: ["img"], dongvan: ["img"],
};
const S_LAYER = 2.5;
/* đò Tràng An bị núi che ở các đoạn này (đo khi vẽ ảnh) */
export const HIDDEN = { trangan: [[1100, 1200], [1280, 1350], [1400, 1830]] };
export const fileName = (id, d, key) => `${id}-${d ? "chieu" : "ngay"}${key === "img" ? "" : "-" + key}.webp`;
export function loadHD(base, id, d) {
  const out = {};
  return Promise.all(HD_FILES[id].map((key) => new Promise((ok, fail) => {
    const im = new Image(); im.onload = () => { im.s = S_LAYER; out[key] = im; ok(); }; im.onerror = fail; im.src = base + fileName(id, d, key);
  }))).then(() => { if (HIDDEN[id]) out.see = (sx, sy, z) => !HIDDEN[id].some(([a, b]) => z >= a && z <= b); return out; }, () => null);
}
