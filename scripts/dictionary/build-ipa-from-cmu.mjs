#!/usr/bin/env node
/**
 * Sinh file phiên âm IPA Mỹ (US) dự phòng từ CMU Pronouncing Dictionary (tmp/cmudict.dict).
 *
 * Chỉ tạo phiên âm cho các mục trong kho (8.360 mục) có ipa:
 *   - rỗng, HOẶC
 *   - thiếu dấu /.../, HOẶC
 *   - chứa ký tự lạ ngoài bảng IPA chuẩn (nhóm phiên âm kiểu Mỹ AHD hoặc lỗi mã hoá).
 * KHÔNG ghi đè các mục đã có IPA hợp lệ. KHÔNG đụng ipaUk. KHÔNG gọi mạng.
 *
 * Đầu ra: scripts/dictionary/ipa-cmu.json dạng { "<id>": "/ipa/" }
 * Nguồn: CMU Pronouncing Dictionary, Carnegie Mellon University (BSD-2-Clause).
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const CMU_DICT_PATH = path.join(ROOT, "tmp/cmudict.dict");
const LEVELS_DIR = path.join(ROOT, "public/data/dictionary/levels");
const OUT_PATH = path.join(ROOT, "scripts/dictionary/ipa-cmu.json");

// Bảng ký tự IPA chuẩn (đồng bộ với scripts/dictionary/audit-store.mjs)
export const VALID_IPA_RE =
  /^[/[\]\s,.;:'"()\-a-zA-Zɑɒɐæɓʙβɔɕçɗɖðʤəɘɚɛɜɝɞɟʄɡɠɢʛɦɧħɥʜɨɪʝɭɬɫɮʟɱɯɰŋɳɲɴøɵɸθœɶʘɹɺɾɻʀʁɽʂʃʈʧʉʊʋⱱʌɣɤʍχʎʏʑʐʒʔʡʕʢǀǁǂǃˈˌːˑ~̩̯̞̃͜͡ʰʷʲˠˤᵊ̥̬̤̰̺̻̹̜̟̠̈̽̚˞ʼ]+$/;

const CONSONANT_MAP = {
  B: "b",
  CH: "tʃ",
  D: "d",
  DH: "ð",
  F: "f",
  G: "ɡ",
  HH: "h",
  JH: "dʒ",
  K: "k",
  L: "l",
  M: "m",
  N: "n",
  NG: "ŋ",
  P: "p",
  R: "ɹ",
  S: "s",
  SH: "ʃ",
  T: "t",
  TH: "θ",
  V: "v",
  W: "w",
  Y: "j",
  Z: "z",
  ZH: "ʒ",
};

const VOWEL_MAP = {
  AA: { stressed: "ɑ", unstressed: "ɑ" },
  AE: { stressed: "æ", unstressed: "æ" },
  AH: { stressed: "ʌ", unstressed: "ə" },
  AO: { stressed: "ɔ", unstressed: "ɔ" },
  AW: { stressed: "aʊ", unstressed: "aʊ" },
  AY: { stressed: "aɪ", unstressed: "aɪ" },
  EH: { stressed: "ɛ", unstressed: "ɛ" },
  ER: { stressed: "ɝ", unstressed: "ɚ" },
  EY: { stressed: "eɪ", unstressed: "eɪ" },
  IH: { stressed: "ɪ", unstressed: "ɪ" },
  IY: { stressed: "i", unstressed: "i" },
  OW: { stressed: "oʊ", unstressed: "oʊ" },
  OY: { stressed: "ɔɪ", unstressed: "ɔɪ" },
  UH: { stressed: "ʊ", unstressed: "ʊ" },
  UW: { stressed: "u", unstressed: "u" },
};

// Cụm phụ âm đầu âm tiết hợp lệ trong tiếng Anh (theo ký hiệu IPA)
const VALID_ONSETS_3 = new Set(["spɹ", "stɹ", "skɹ", "spl", "skw"]);
const VALID_ONSETS_2 = new Set([
  "pɹ",
  "bɹ",
  "tɹ",
  "dɹ",
  "kɹ",
  "ɡɹ",
  "fɹ",
  "θɹ",
  "ʃɹ",
  "pl",
  "bl",
  "kl",
  "ɡl",
  "fl",
  "sl",
  "sp",
  "st",
  "sk",
  "sm",
  "sn",
  "sw",
  "tw",
  "kw",
]);

/** Kiểm tra chuỗi IPA US có hợp lệ chưa (có /.../ và chỉ chứa ký tự IPA cho phép). */
export function isValidUsIpa(ipa) {
  const s = String(ipa || "").trim();
  if (!s) return false;
  if (!(s.startsWith("/") && s.endsWith("/"))) return false;
  return VALID_IPA_RE.test(s);
}

/**
 * Đọc nội dung tmp/cmudict.dict thành Map<wordLower, string[]>.
 * Bỏ dòng chú thích `;;;`, bỏ chú thích cuối dòng `# ...`,
 * bỏ biến thể `word(2)`, `word(3)`... để chỉ giữ bản đầu tiên (1).
 */
export function parseCmuDict(content) {
  const map = new Map();
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith(";;;")) continue;

    const noComment = trimmed.split("#")[0].trim();
    if (!noComment) continue;

    const parts = noComment.split(/\s+/);
    if (parts.length < 2) continue;

    const rawWord = parts[0];
    // Bỏ biến thể word(2), word(3)... chỉ lấy bản đầu tiên
    if (/\(\d+\)$/.test(rawWord)) continue;

    const key = rawWord.toLowerCase();
    if (!map.has(key)) {
      map.set(key, parts.slice(1));
    }
  }

  return map;
}

/**
 * Đổi mảng âm vị ARPAbet sang chuỗi IPA US (không gồm dấu /.../).
 * Đặt dấu trọng âm ˈ (1) / ˌ (2) trước cụm phụ âm đầu hợp lệ của âm tiết.
 * Từ 1 âm tiết không đặt dấu trọng âm. Không dùng dấu chấm tách âm tiết.
 */
export function arpabetToIpa(phonemes) {
  if (!Array.isArray(phonemes) || phonemes.length === 0) return "";

  const items = [];
  const vowelIndices = [];

  for (const rawTok of phonemes) {
    const tok = String(rawTok || "").trim().toUpperCase();
    if (!tok) continue;
    const match = tok.match(/^([A-Z]+)([012])?$/);
    if (!match) return "";
    const base = match[1];
    const stress = match[2] !== undefined ? Number(match[2]) : null;

    if (VOWEL_MAP[base]) {
      const ipa =
        stress === 1 || stress === 2
          ? VOWEL_MAP[base].stressed
          : VOWEL_MAP[base].unstressed;
      vowelIndices.push(items.length);
      items.push({ kind: "V", ipa, stress: stress ?? 0 });
    } else if (CONSONANT_MAP[base]) {
      items.push({ kind: "C", ipa: CONSONANT_MAP[base], stress: null });
    } else {
      return "";
    }
  }

  if (vowelIndices.length === 0) return "";

  // Từ một âm tiết: không đặt dấu trọng âm
  if (vowelIndices.length === 1) {
    return items.map((x) => x.ipa).join("");
  }

  // Tính vị trí chèn dấu trọng âm cho từng âm tiết có trọng âm 1 hoặc 2
  const stressInsertBefore = new Map(); // itemIndex -> 'ˈ' | 'ˌ'

  for (let sylIdx = 0; sylIdx < vowelIndices.length; sylIdx++) {
    const vPos = vowelIndices[sylIdx];
    const stress = items[vPos].stress;
    if (stress !== 1 && stress !== 2) continue;

    const mark = stress === 1 ? "ˈ" : "ˌ";

    if (sylIdx === 0) {
      // Âm tiết đầu của từ: đặt dấu ngay đầu từ
      stressInsertBefore.set(0, mark);
      continue;
    }

    const prevVPos = vowelIndices[sylIdx - 1];
    const consCount = vPos - prevVPos - 1;

    if (consCount <= 0) {
      stressInsertBefore.set(vPos, mark);
    } else if (consCount === 1) {
      stressInsertBefore.set(vPos - 1, mark);
    } else {
      // Cụm >= 2 phụ âm: ưu tiên lấy cụm 3 phụ âm hợp lệ, rồi 2 phụ âm hợp lệ, cuối cùng 1 phụ âm cuối
      let onsetLen = 1;
      if (consCount >= 3) {
        const c3 =
          items[vPos - 3].ipa + items[vPos - 2].ipa + items[vPos - 1].ipa;
        if (VALID_ONSETS_3.has(c3)) {
          onsetLen = 3;
        }
      }
      if (onsetLen === 1 && consCount >= 2) {
        const c2 = items[vPos - 2].ipa + items[vPos - 1].ipa;
        if (VALID_ONSETS_2.has(c2)) {
          onsetLen = 2;
        }
      }
      stressInsertBefore.set(vPos - onsetLen, mark);
    }
  }

  let out = "";
  for (let i = 0; i < items.length; i++) {
    if (stressInsertBefore.has(i)) {
      out += stressInsertBefore.get(i);
    }
    out += items[i].ipa;
  }
  return out;
}

/** Tra một từ đơn trong cmuMap (thử nguyên bản, nếu chứa ' mà không thấy thì bỏ '). */
function lookupSingleToken(token, cmuMap) {
  const clean = String(token || "").trim().toLowerCase();
  if (!clean) return "";

  let phonemes = cmuMap.get(clean);
  if (!phonemes && clean.includes("'")) {
    phonemes = cmuMap.get(clean.replace(/'/g, ""));
  }
  if (!phonemes) return "";
  return arpabetToIpa(phonemes);
}

/**
 * Tra IPA US dạng /.../ cho một từ đơn hoặc cụm từ / từ ghép gạch nối.
 * Không tìm thấy (hoặc cụm có từ thành phần không có trong CMU) -> trả về "".
 */
export function lookupCmuIpa(word, cmuMap) {
  const clean = String(word || "")
    .trim()
    .replace(/[’‘]/g, "'")
    .toLowerCase();
  if (!clean) return "";

  if (!clean.includes(" ") && !clean.includes("-")) {
    const inner = lookupSingleToken(clean, cmuMap);
    return inner ? `/${inner}/` : "";
  }

  // Từ có dấu cách hoặc gạch nối: tách theo khoảng trắng và gạch nối, tất cả thành phần phải có trong CMU
  const tokens = clean.split(/[\s-]+/).filter(Boolean);
  if (tokens.length === 0) return "";

  const ipaParts = [];
  let allFound = true;
  for (const tok of tokens) {
    const part = lookupSingleToken(tok, cmuMap);
    if (!part) {
      allFound = false;
      break;
    }
    ipaParts.push(part);
  }

  if (allFound) {
    return `/${ipaParts.join(" ")}/`;
  }

  // Dự phòng cho từ ghép gạch nối có mục riêng trong CMU (vd: co-operate, x-ray)
  if (!clean.includes(" ") && clean.includes("-")) {
    const exact = lookupSingleToken(clean, cmuMap);
    if (exact) return `/${exact}/`;
  }

  return "";
}

function main() {
  if (!fs.existsSync(CMU_DICT_PATH)) {
    console.error(`Không tìm thấy file CMU Dict tại: ${CMU_DICT_PATH}`);
    process.exit(1);
  }

  const cmuContent = fs.readFileSync(CMU_DICT_PATH, "utf8");
  const cmuMap = parseCmuDict(cmuContent);

  const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const output = {};
  const stats = {};

  for (const lv of levels) {
    const filePath = path.join(LEVELS_DIR, `${lv.toLowerCase()}.json`);
    if (!fs.existsSync(filePath)) continue;
    const payload = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const entries = Array.isArray(payload.entries) ? payload.entries : [];

    stats[lv] = { total: entries.length, needed: 0, filled: 0, notFound: 0 };

    for (const entry of entries) {
      if (isValidUsIpa(entry.ipa)) continue;
      stats[lv].needed++;

      const ipa = lookupCmuIpa(entry.word, cmuMap);
      if (ipa && isValidUsIpa(ipa)) {
        output[entry.id] = ipa;
        stats[lv].filled++;
      } else {
        stats[lv].notFound++;
      }
    }
  }

  // Sắp xếp khoá theo thứ tự chữ cái để diff sạch và ổn định
  const sortedOutput = {};
  for (const key of Object.keys(output).sort((a, b) => a.localeCompare(b, "en"))) {
    sortedOutput[key] = output[key];
  }

  fs.writeFileSync(OUT_PATH, JSON.stringify(sortedOutput, null, 2) + "\n", "utf8");

  const totalNeeded = Object.values(stats).reduce((s, x) => s + x.needed, 0);
  const totalFilled = Object.values(stats).reduce((s, x) => s + x.filled, 0);
  const totalNotFound = Object.values(stats).reduce((s, x) => s + x.notFound, 0);

  console.log(`=== SINH PHIÊN ÂM IPA US TỪ CMU ===`);
  console.log(`CMU entries loaded: ${cmuMap.size}`);
  for (const lv of levels) {
    const s = stats[lv];
    if (!s) continue;
    console.log(
      `  ${lv}: tổng ${s.total} | cần điền ${s.needed} | điền được ${s.filled} | không thấy ${s.notFound}`
    );
  }
  console.log(
    `Tổng cộng: cần điền ${totalNeeded} | điền được ${totalFilled} | không thấy ${totalNotFound}`
  );
  console.log(`Đã ghi: ${OUT_PATH} (${Object.keys(sortedOutput).length} mục)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
