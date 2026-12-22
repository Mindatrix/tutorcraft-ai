#!/usr/bin/env node
/**
 * Chuẩn hóa phiên âm IPA Mỹ (US) từ CMU Pronouncing Dictionary (tmp/cmudict.dict).
 *
 * Quy tắc (Bước D04C):
 * - Từ đơn có ĐÚNG 1 cách đọc trong CMU: ghi đè ipa US bằng bản CMU đổi sang IPA.
 * - Từ đơn có >= 2 cách đọc trong CMU (word(2)...): KHÔNG tự ghi đè nếu ipa cũ đạt chuẩn
 *   (có /.../, không bắt đầu bằng '.', không chứa 'ː' hoặc 'ɜ', không chứa 'ɑɪ', không ký tự lạ);
 *   nếu ipa cũ không hợp lệ thì dùng cách đọc đầu tiên của CMU.
 *   Xuất toàn bộ từ nhiều cách đọc ra tmp/audit/ipa-homographs.csv để duyệt.
 * - Cụm nhiều từ / từ gạch nối: chỉ tính lại từ các từ thành phần nếu tất cả có trong CMU
 *   VÀ ipa hiện tại không hợp lệ; ngược lại giữ nguyên.
 * - KHÔNG đụng ipaUk. KHÔNG gọi mạng. Lớp nội dung (content/*.json) có trường ipa vẫn thắng.
 *
 * Đầu ra:
 *   - scripts/dictionary/ipa-cmu.json dạng { "<id>": "/ipa/" }
 *   - tmp/audit/ipa-homographs.csv (UTF-8 có BOM)
 *   - tmp/audit/d04c-changes.json (nhật ký trước/sau để kiểm tra)
 * Nguồn: CMU Pronouncing Dictionary, Carnegie Mellon University (BSD-2-Clause).
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const CMU_DICT_PATH = path.join(ROOT, "tmp/cmudict.dict");
const LEVELS_DIR = path.join(ROOT, "public/data/dictionary/levels");
const OUT_PATH = path.join(ROOT, "scripts/dictionary/ipa-cmu.json");
const HOMOGRAPHS_CSV_PATH = path.join(ROOT, "tmp/audit/ipa-homographs.csv");
const CHANGES_JSON_PATH = path.join(ROOT, "tmp/audit/d04c-changes.json");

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
  "sw",
  "tw",
  "kw",
]);

/** Kiểm tra cơ bản chuỗi IPA US có /.../ và chỉ chứa ký tự IPA cho phép. */
export function isValidUsIpa(ipa) {
  const s = String(ipa || "").trim();
  if (!s) return false;
  if (!(s.startsWith("/") && s.endsWith("/"))) return false;
  return VALID_IPA_RE.test(s);
}

/**
 * Kiểm tra chặt chuỗi IPA US (Bước D04C):
 * - Có /.../ và chỉ chứa ký tự IPA hợp lệ
 * - Không bắt đầu bằng '.' và không có '.' ngay sau '/'
 * - Không chứa 'ː' hoặc 'ɜ'
 * - Không chứa 'ɑɪ' (nên là 'aɪ')
 */
export function isStrictValidUsIpa(ipa) {
  const s = String(ipa || "").trim();
  if (!isValidUsIpa(s)) return false;
  if (/^\/?\./.test(s)) return false;
  if (/[ːɜ]/.test(s)) return false;
  if (s.includes("ɑɪ")) return false;
  return true;
}

/**
 * Đọc nội dung tmp/cmudict.dict thành Map<wordLower, string[]> (chỉ giữ bản đầu tiên (1)).
 * Giữ lại để tương thích ngược với các test hiện có.
 */
export function parseCmuDict(content) {
  const variantsMap = parseCmuDictVariants(content);
  const firstOnly = new Map();
  for (const [k, list] of variantsMap.entries()) {
    if (list.length > 0) firstOnly.set(k, list[0]);
  }
  return firstOnly;
}

/**
 * Đọc nội dung tmp/cmudict.dict thành Map<wordLower, string[][]> (gom mọi biến thể (1), (2), ...).
 */
export function parseCmuDictVariants(content) {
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
    const baseKey = rawWord.replace(/\(\d+\)$/, "").toLowerCase();
    if (!baseKey) continue;

    const phonemes = parts.slice(1);
    if (!map.has(baseKey)) {
      map.set(baseKey, [phonemes]);
    } else {
      map.get(baseKey).push(phonemes);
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

  // Quy tắc 2: Nếu từ có >= 2 dấu nhấn chính ˈ thì giữ dấu ˈ cuối cùng, hạ các dấu ˈ trước thành ˌ
  const primaryIndices = [];
  for (let i = 0; i < items.length; i++) {
    if (stressInsertBefore.get(i) === "ˈ") {
      primaryIndices.push(i);
    }
  }
  if (primaryIndices.length >= 2) {
    for (let k = 0; k < primaryIndices.length - 1; k++) {
      stressInsertBefore.set(primaryIndices[k], "ˌ");
    }
  }

  let out = "";
  for (let i = 0; i < items.length; i++) {
    if (stressInsertBefore.has(i)) {
      out += stressInsertBefore.get(i);
    }
    // Quy tắc 1: ER0 ('ɚ') đứng ngay trước nguyên âm -> đổi thành 'ə' và chèn 'ɹ' trước nguyên âm đó (sau dấu nhấn nếu có)
    if (
      i > 0 &&
      items[i].kind === "V" &&
      items[i - 1].kind === "V" &&
      items[i - 1].ipa === "ɚ"
    ) {
      out += "ɹ";
    }
    if (
      items[i].kind === "V" &&
      items[i].ipa === "ɚ" &&
      i + 1 < items.length &&
      items[i + 1].kind === "V"
    ) {
      out += "ə";
    } else {
      out += items[i].ipa;
    }
  }
  return out;
}

/** Tra các biến thể phát âm của một từ đơn trong cmuVariantsMap. */
function getSingleWordVariants(token, cmuVariantsMap) {
  const clean = String(token || "")
    .trim()
    .replace(/[’‘]/g, "'")
    .toLowerCase();
  if (!clean) return [];

  let variants = cmuVariantsMap.get(clean);
  if ((!variants || variants.length === 0) && clean.includes("'")) {
    variants = cmuVariantsMap.get(clean.replace(/'/g, ""));
  }
  return variants || [];
}

/** Tra một từ đơn trong cmuMap (Map<string, string[]>). */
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
 * Tra IPA US dạng /.../ cho một từ đơn hoặc cụm từ / từ ghép gạch nối (dùng bản đầu tiên).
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

  if (!clean.includes(" ") && clean.includes("-")) {
    const exact = lookupSingleToken(clean, cmuMap);
    if (exact) return `/${exact}/`;
  }

  return "";
}

function csvEsc(val) {
  const s = String(val ?? "");
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function main() {
  if (!fs.existsSync(CMU_DICT_PATH)) {
    console.error(`Không tìm thấy file CMU Dict tại: ${CMU_DICT_PATH}`);
    process.exit(1);
  }

  const cmuContent = fs.readFileSync(CMU_DICT_PATH, "utf8");
  const cmuVariantsMap = parseCmuDictVariants(cmuContent);
  const cmuFirstMap = new Map();
  for (const [k, list] of cmuVariantsMap.entries()) {
    if (list.length > 0) cmuFirstMap.set(k, list[0]);
  }

  // Đọc ipa-cmu.json cũ (nếu có) để biết mục nào trước đó thiếu/hỏng IPA ở Wiktionary gốc
  // (tránh làm rơi IPA khi build-static-dictionary.mjs build lại từ data-raw/)
  const prevCmuMap = fs.existsSync(OUT_PATH)
    ? JSON.parse(fs.readFileSync(OUT_PATH, "utf8"))
    : {};

  const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const output = {};
  const homographs = [];
  const changes = [];
  const stats = {};

  for (const lv of levels) {
    const filePath = path.join(LEVELS_DIR, `${lv.toLowerCase()}.json`);
    if (!fs.existsSync(filePath)) continue;
    const payload = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const entries = Array.isArray(payload.entries) ? payload.entries : [];

    stats[lv] = {
      total: entries.length,
      singleChanged: 0,
      singleSame: 0,
      homographKeptOld: 0,
      homographFixedInvalid: 0,
      phraseFixed: 0,
      unchanged: 0,
    };

    for (const entry of entries) {
      const oldIpa = String(entry.ipa || "").trim();
      const cameFromPrevCmu =
        Boolean(prevCmuMap[entry.id]) && oldIpa === prevCmuMap[entry.id];
      const oldStrictValid = !cameFromPrevCmu && isStrictValidUsIpa(oldIpa);
      const cleanWord = String(entry.word || "")
        .trim()
        .replace(/[’‘]/g, "'")
        .toLowerCase();
      const isSingleWord = !cleanWord.includes(" ") && !cleanWord.includes("-");

      if (isSingleWord) {
        const variants = getSingleWordVariants(cleanWord, cmuVariantsMap);

        if (variants.length === 1) {
          const inner = arpabetToIpa(variants[0]);
          const cmuIpa = inner ? `/${inner}/` : "";
          if (cmuIpa && isStrictValidUsIpa(cmuIpa)) {
            output[entry.id] = cmuIpa;
            if (cmuIpa !== oldIpa) {
              stats[lv].singleChanged++;
              changes.push({
                id: entry.id,
                word: entry.word,
                level: lv,
                oldIpa,
                newIpa: cmuIpa,
                oldInvalid: !oldStrictValid,
                reason: "cmu-single",
              });
            } else {
              stats[lv].singleSame++;
            }
          } else {
            stats[lv].unchanged++;
          }
          continue;
        }

        if (variants.length >= 2) {
          const cmuIpas = [];
          for (const v of variants) {
            const inner = arpabetToIpa(v);
            if (!inner) continue;
            const formatted = `/${inner}/`;
            if (!cmuIpas.includes(formatted)) cmuIpas.push(formatted);
          }

          const posList = [
            ...new Set(
              (entry.senses || []).map((s) => s.partOfSpeech).filter(Boolean)
            ),
          ].join(", ");

          homographs.push({
            id: entry.id,
            word: entry.word,
            level: lv,
            posList,
            oldIpa,
            cmuIpas: cmuIpas.join(" | "),
            oldInvalid: !oldStrictValid,
          });

          if (!oldStrictValid && cmuIpas.length > 0 && isStrictValidUsIpa(cmuIpas[0])) {
            output[entry.id] = cmuIpas[0];
            if (cmuIpas[0] !== oldIpa) {
              stats[lv].homographFixedInvalid++;
              changes.push({
                id: entry.id,
                word: entry.word,
                level: lv,
                oldIpa,
                newIpa: cmuIpas[0],
                oldInvalid: true,
                reason: "homograph-invalid-fallback",
              });
            }
          } else {
            stats[lv].homographKeptOld++;
          }
          continue;
        }

        // Không có trong CMU -> giữ nguyên
        stats[lv].unchanged++;
      } else {
        // Cụm nhiều từ / từ gạch nối: chỉ tính lại khi ipa hiện tại KHÔNG hợp lệ theo kiểm tra chặt
        if (!oldStrictValid) {
          const cmuIpa = lookupCmuIpa(entry.word, cmuFirstMap);
          if (cmuIpa && isStrictValidUsIpa(cmuIpa)) {
            output[entry.id] = cmuIpa;
            stats[lv].phraseFixed++;
            if (cmuIpa !== oldIpa) {
              changes.push({
                id: entry.id,
                word: entry.word,
                level: lv,
                oldIpa,
                newIpa: cmuIpa,
                oldInvalid: true,
                reason: "phrase-invalid-fallback",
              });
            }
            continue;
          }
        }
        stats[lv].unchanged++;
      }
    }
  }

  // Sắp xếp khoá theo thứ tự chữ cái để diff sạch và ổn định
  const sortedOutput = {};
  for (const key of Object.keys(output).sort((a, b) => a.localeCompare(b, "en"))) {
    sortedOutput[key] = output[key];
  }
  fs.writeFileSync(OUT_PATH, JSON.stringify(sortedOutput, null, 2) + "\n", "utf8");

  // Xuất danh sách homographs ra tmp/audit/ipa-homographs.csv (UTF-8 có BOM)
  fs.mkdirSync(path.dirname(HOMOGRAPHS_CSV_PATH), { recursive: true });
  const csvLines = [
    "id,word,cap,loai tu cac nghia,ipa hien tai,cac cach doc CMU da doi sang IPA",
  ];
  for (const h of homographs) {
    csvLines.push(
      [h.id, h.word, h.level, h.posList, h.oldIpa, h.cmuIpas].map(csvEsc).join(",")
    );
  }
  fs.writeFileSync(HOMOGRAPHS_CSV_PATH, "\uFEFF" + csvLines.join("\n") + "\n", "utf8");

  // Lưu log thay đổi ra tmp/audit/d04c-changes.json
  fs.writeFileSync(
    CHANGES_JSON_PATH,
    JSON.stringify({ totalChanges: changes.length, stats, changes }, null, 2) + "\n",
    "utf8"
  );

  console.log("=== CHUẨN HÓA PHIÊN ÂM IPA US TỪ CMU (D04C) ===");
  for (const lv of levels) {
    const s = stats[lv];
    if (!s) continue;
    const changed = s.singleChanged + s.homographFixedInvalid + s.phraseFixed;
    console.log(
      `  ${lv}: tổng ${s.total} | đổi ${changed} (đơn=${s.singleChanged}, homograph-hỏng=${s.homographFixedInvalid}, cụm=${s.phraseFixed}) | homograph giữ cũ=${s.homographKeptOld}`
    );
  }
  console.log(
    `Tổng ipa-cmu.json: ${Object.keys(sortedOutput).length} mục | Tổng đổi IPA US: ${changes.length} | Homographs CSV: ${homographs.length} mục -> ${HOMOGRAPHS_CSV_PATH}`
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
