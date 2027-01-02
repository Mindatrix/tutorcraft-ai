#!/usr/bin/env node
/**
 * Sinh dữ liệu từ điển tĩnh (static JSON) cho các từ CEFR-J / Octanove cấp A1 đến C2 có nghĩa tiếng Việt.
 *
 * Nguồn đầu vào (đều có sẵn cục bộ trong data-raw/, không gọi mạng, không dùng thư viện ngoài):
 *   1. data-raw/raw-wiktextract-data.jsonl.gz (viwiktionary từ kaikki.org)
 *   2. data-raw/cefrj-vocabulary-profile-1.5.csv (A1–B2)
 *   3. data-raw/octanove-vocabulary-profile-c1c2-1.0.csv (C1–C2)
 *   4. scripts/dictionary/overrides-a1.csv (bản sửa tay đã có người duyệt)
 *
 * Đầu ra trong public/data/dictionary/:
 *   - index.json          : chỉ mục nhẹ dạng tuple [word, level, pos, vietnamese, ipa, levelKey] để gợi ý nhanh (EN & VI)
 *   - levels/<level>.json : các file nhỏ chia theo cấp độ (a1..c2) để tải nhanh theo nhu cầu
 *   - shards/<key>.json   : các shard chữ cái đầu cho tập A1–A2 (giữ tương thích ngược cho Luyện nghe & bản duyệt A1–A2)
 *   - meta.json           : thống kê số từ đưa vào, số từ bị loại và dung lượng từng cấp
 */

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import zlib from "node:zlib";
import { isValidUsIpa } from "./build-ipa-from-cmu.mjs";
import { applyManualOverride, loadOverridesFile } from "./overrides.mjs";

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, "data-raw");
const WIKT_PATH = path.join(RAW_DIR, "raw-wiktextract-data.jsonl.gz");
const CEFRJ_PATH = path.join(RAW_DIR, "cefrj-vocabulary-profile-1.5.csv");
const OCTANOVE_PATH = path.join(RAW_DIR, "octanove-vocabulary-profile-c1c2-1.0.csv");
const OVERRIDES_A1_PATH = path.join(ROOT, "scripts/dictionary/overrides-a1.csv");
const PHRASES_BATCH_1_PATH = path.join(ROOT, "scripts/dictionary/phrases-batch-1.json");
const IPA_CMU_PATH = path.join(ROOT, "scripts/dictionary/ipa-cmu.json");
const CONTENT_LAYER_DIR = path.join(ROOT, "scripts/dictionary/content");
const FLAGGED_REMOVE_OUT_PATH = path.join(ROOT, "tmp/audit/flagged-remove.json");
const MOCK_ENTRIES_TS_PATH = path.join(ROOT, "src/components/dictionary/mock-entries.ts");

const OUT_DIR = path.join(ROOT, "public/data/dictionary");
const LEVELS_DIR = path.join(OUT_DIR, "levels");
const SHARDS_DIR = path.join(OUT_DIR, "shards");
const INDEX_PATH = path.join(OUT_DIR, "index.json");
const META_PATH = path.join(OUT_DIR, "meta.json");

const ALL_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const TARGET_LEVELS = new Set(ALL_LEVELS);
const LEVEL_RANK = { A1: 0, A2: 1, B1: 2, B2: 3, C1: 4, C2: 5 };

const CEFR_POS_TO_WIKT = {
  noun: "noun",
  verb: "verb",
  "be-verb": "verb",
  "do-verb": "verb",
  "have-verb": "verb",
  "modal auxiliary": "verb",
  adjective: "adj",
  adverb: "adv",
  preposition: "prep",
  conjunction: "conj",
  pronoun: "pron",
  determiner: "det",
  interjection: "intj",
  number: "num",
};

/** Ánh xạ mã pos sang PartOfSpeech của ứng dụng từ điển. */
function mapToAppPartOfSpeech(rawPos, word = "") {
  const p = String(rawPos || "").trim().toLowerCase();
  if (p === "noun" || p === "name") return "noun";
  if (
    p === "verb" ||
    p === "be-verb" ||
    p === "do-verb" ||
    p === "have-verb" ||
    p === "modal auxiliary"
  ) {
    return "verb";
  }
  if (p === "adj" || p === "adjective") return "adjective";
  if (p === "adv" || p === "adverb") return "adverb";
  if (p === "prep" || p === "preposition") return "preposition";
  if (p === "conj" || p === "conjunction") return "conjunction";
  if (
    p === "phrase" ||
    p === "phrasal verb" ||
    p === "idiom" ||
    p === "proverb" ||
    word.includes(" ")
  ) {
    return "phrase";
  }
  return "other";
}

function loadMockEntryWords(tsFilePath) {
  if (!fs.existsSync(tsFilePath)) return new Set();
  const text = fs.readFileSync(tsFilePath, "utf8");
  return new Set(
    [...text.matchAll(/word:\s*'([^']+)'/g)].map((m) => normKey(m[1]))
  );
}

function parseCsvLine(line) {
  const cols = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cols.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  cols.push(cur);
  return cols.map((c) => c.trim());
}

function normKey(str) {
  return String(str || "").trim().toLowerCase();
}

export function getShardKey(word) {
  const first = normKey(word).charAt(0);
  if (first >= "a" && first <= "z") return first;
  return "other";
}

// Bảng ký tự IPA hợp lệ (khớp với audit-store.mjs) dùng để chuẩn hóa / lọc ipaUk từ nguồn Wiktionary
const VALID_UK_IPA_RE =
  /^\/[\s,.;:'"()\-a-zA-Zɑɒɐæɓʙβɔɕçɗɖðʤəɘɚɛɜɝɞɟʄɡɠɢʛɦɧħɥʜɨɪʝɭɬɫɮʟɱɯɰŋɳɲɴøɵɸθœɶʘɹɺɾɻʀʁɽʂʃʈʧʉʊʋⱱʌɣɤʍχʎʏʑʐʒʔʡʕʢǀǁǂǃˈˌːˑ~̩̯̞̃͜͡ʰʷʲˠˤᵊ̥̬̤̰̺̻̹̜̟̠̈̽̚˞ʼ]+\/$/;

/**
 * Chuẩn hóa phiên âm IPA Anh (UK):
 * - Đổi ngoặc [...] sang /.../, chuẩn hóa dấu hai chấm ASCII ':' -> 'ː', gộp khoảng trắng thừa.
 * - Loại bỏ chuỗi không phải IPA (vd: ký hiệu đọc theo kiểu enPR như /ə-bŭvʹ/, /äm/, /bôl/).
 * Trả về chuỗi /.../ hợp lệ hoặc "" nếu không phải IPA hợp lệ.
 */
export function normalizeUkIpa(rawIpa) {
  let s = String(rawIpa || "").trim();
  if (!s) return "";
  if ((s.startsWith("[") && s.endsWith("]")) || (s.startsWith("/") && s.endsWith("/"))) {
    s = s.slice(1, -1).trim();
  }
  if (!s) return "";
  s = s.replace(/\s+/g, " ").replace(/:/g, "ː");
  const wrapped = `/${s}/`;
  if (!VALID_UK_IPA_RE.test(wrapped)) return "";
  return wrapped;
}

function formatIpa(rawIpa) {
  const s = String(rawIpa || "").trim();
  if (!s) return "";
  if ((s.startsWith("/") && s.endsWith("/")) || (s.startsWith("[") && s.endsWith("]"))) {
    return s;
  }
  return `/${s}/`;
}

function classifyIpaSound(sound) {
  const tags = Array.isArray(sound.tags) ? sound.tags : [];
  const rawTags = Array.isArray(sound.raw_tags) ? sound.raw_tags : [];
  const allLower = [...tags, ...rawTags].map((t) => String(t).toLowerCase());

  const isUs =
    tags.includes("US") ||
    tags.includes("General-American") ||
    allLower.some(
      (t) =>
        t === "mỹ" ||
        t.includes("hoa kỳ") ||
        t.includes("hoa kì") ||
        t.includes("general american") ||
        t === "ga" ||
        t.includes("us ")
    );

  const isUk =
    tags.includes("UK") ||
    tags.includes("Received-Pronunciation") ||
    allLower.some(
      (t) =>
        t === "anh" ||
        t.includes("vương quốc anh") ||
        t.includes("nước anh") ||
        t.includes("luân đôn") ||
        t === "rp" ||
        t === "ssb" ||
        t === "ssbe" ||
        t.includes("received pronunciation")
    );

  return { isUs, isUk };
}

function normalizeGlossText(gloss) {
  let g = String(gloss || "").trim();
  g = g.replace(/^(?:\[\[\|\]\]\s*)+/g, "");
  g = g.replace(/^[,;:]+\s*/, "");
  return g.trim();
}

function detectJunkGloss(gloss, word) {
  const g = gloss.trim();
  if (!g) return "empty";
  if (/^[\s\p{P}\p{S}]+$/u.test(g)) return "punct_only";
  const isLegitAmpersand =
    normKey(word) === "ampersand" || /ký hiệu\s*&/i.test(g);
  if (!isLegitAmpersand && (/(?:nhuấy|nhuốm)\s*&/i.test(g) || /&\s*\.?$/.test(g))) {
    return "corrupted_ampersand";
  }
  if (/\{\{|\}\}|\[\[|\]\]/.test(g)) return "raw_wiki_markup";
  return null;
}

function isCrossRefGloss(gloss) {
  const g = gloss.trim();
  if (/^(?:\([^)]+\)\s*)*\(?xem\)?\s+[a-z0-9éèêàâôûç'\- ]+\.?$/i.test(g)) {
    const rest = g.replace(/^(?:\([^)]+\)\s*)*\(?xem\)?\s+/i, "").trim();
    if (
      !/[ăâđêôơưáàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i.test(rest) ||
      /^café\.?$/i.test(rest)
    ) {
      return true;
    }
  }
  if (/^như\s+[a-z0-9'\- ]+\.?$/i.test(g)) return true;
  if (/^(?:dạng|thì|ngôi|số nhiều|quá khứ|phân từ|so sánh)\s+.*\bcủa\b/i.test(g)) {
    return true;
  }
  return false;
}

const DEMOTED_TAGS = new Set([
  "obsolete",
  "archaic",
  "dated",
  "slang",
  "vulgar",
  "dialectal",
  "rare",
  "nonstandard",
  "colloquial",
  "humorous",
  "offensive",
  "derogatory",
]);

const DEMOTED_PREFIX_RE =
  /^\((?:từ cổ|từ lóng|tiếng lóng|thông tục|thổ ngữ|hiếm|nhiếp ảnh|giải phẫu|thực vật|động vật|sinh học|toán học|hóa học|vật lý|y học|dược học|quân sự|hàng hải|hàng không|tôn giáo|sử học|pháp lý|luật|kỹ thuật|cơ khí|điện|địa chất|thiên văn|ngôn ngữ học|văn học|âm nhạc|kiến trúc|từ mỹ|từ anh|nghĩa bóng|số nhiều|địa phương|cổ|lóng)/i;

const DEMOTED_INLINE_DOMAIN_RE =
  /\((?:nhiếp ảnh|từ cổ|từ lóng|thổ ngữ|giải phẫu|y học|quân sự|hàng hải|tôn giáo|sử học|toán học|hóa học|thực vật học|động vật học|nghĩa bóng)\)\)?\s*\.?$/i;

function isArchaicOrDomainGloss(sense) {
  const tags = Array.isArray(sense.tags) ? sense.tags : [];
  if (tags.some((t) => DEMOTED_TAGS.has(String(t).toLowerCase()))) return true;
  const g = sense.gloss.trim();
  return DEMOTED_PREFIX_RE.test(g) || DEMOTED_INLINE_DOMAIN_RE.test(g);
}

function isEchoSingleChar(gloss, word) {
  const cleaned = gloss.replace(/[\s\p{P}\p{S}]/gu, "").toLowerCase();
  return cleaned.length === 1 && cleaned === normKey(word);
}

function rankSenses(cleanSenses, preferredWiktPoses, word, preferAuxiliary = false) {
  return cleanSenses
    .map((s, idx) => {
      let score = 0;
      const crossRef = isCrossRefGloss(s.gloss);
      const archaicOrDomain = isArchaicOrDomainGloss(s);
      const echoChar = isEchoSingleChar(s.gloss, word);
      const posMatch =
        preferredWiktPoses.size === 0 || preferredWiktPoses.has(s.pos);
      const isAux = Array.isArray(s.tags) && s.tags.includes("auxiliary");

      if (crossRef) score += 1000;
      if (!posMatch) score += 200;
      if (preferAuxiliary && !isAux) score += 50;
      if (archaicOrDomain) score += 100;
      if (echoChar) score += 80;

      return { ...s, _rank: score, _origIdx: idx };
    })
    .sort((a, b) => a._rank - b._rank || a._origIdx - b._origIdx);
}

function loadCefrProfiles(filePaths) {
  const byCanonical = new Map();
  for (const filePath of filePaths) {
    const raw = fs.readFileSync(filePath, "utf8");
    const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const header = parseCsvLine(lines[0]);
    const headwordIdx = header.indexOf("headword");
    const posIdx = header.indexOf("pos");
    const cefrIdx = header.indexOf("CEFR");
    if (headwordIdx === -1 || cefrIdx === -1) {
      throw new Error(`Thiếu cột headword/CEFR trong ${filePath}`);
    }

    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const rawHeadword = cols[headwordIdx];
      const pos = posIdx >= 0 ? cols[posIdx] : "";
      const level = cols[cefrIdx];
      if (!rawHeadword || !TARGET_LEVELS.has(level)) continue;

      const wiktPos = CEFR_POS_TO_WIKT[pos] || "";
      const variants = rawHeadword
        .split("/")
        .map((v) => v.trim())
        .filter(Boolean);
      const key = normKey(rawHeadword);
      const existing = byCanonical.get(key);

      if (!existing) {
        byCanonical.set(key, {
          rawHeadword,
          variants,
          minLevel: level,
          minLevelWiktPoses: new Set(wiktPos ? [wiktPos] : []),
          poses: new Set(pos ? [pos] : []),
        });
      } else {
        if (pos) existing.poses.add(pos);
        if (LEVEL_RANK[level] < LEVEL_RANK[existing.minLevel]) {
          existing.minLevel = level;
          existing.minLevelWiktPoses = new Set(wiktPos ? [wiktPos] : []);
        } else if (level === existing.minLevel && wiktPos) {
          existing.minLevelWiktPoses.add(wiktPos);
        }
      }
    }
  }
  return byCanonical;
}

function toSafeSlug(word) {
  return normKey(word).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "entry";
}

function formatKB(bytes) {
  return Number((bytes / 1024).toFixed(1));
}

async function main() {
  for (const p of [WIKT_PATH, CEFRJ_PATH, OCTANOVE_PATH]) {
    if (!fs.existsSync(p)) {
      throw new Error(`Không tìm thấy file đầu vào: ${p}`);
    }
  }

  const cefrWords = loadCefrProfiles([CEFRJ_PATH, OCTANOVE_PATH]);
  const overridesData = loadOverridesFile(OVERRIDES_A1_PATH);

  // Tập các biến thể cần giữ lại khi stream viwiktionary (giảm RAM tối đa)
  const neededVariants = new Set();
  for (const item of cefrWords.values()) {
    for (const v of item.variants) neededVariants.add(normKey(v));
  }

  const enEntriesByWord = new Map();
  const rl = readline.createInterface({
    input: fs.createReadStream(WIKT_PATH).pipe(zlib.createGunzip()),
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    if (!line) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    if (obj.lang_code !== "en") continue;
    const word = String(obj.word || "").trim();
    if (!word) continue;
    const key = normKey(word);
    if (!neededVariants.has(key)) continue;

    let bucket = enEntriesByWord.get(key);
    if (!bucket) {
      bucket = {
        word,
        rawSenseCount: 0,
        cleanSenses: [],
        junkReasons: [],
        ipaUs: new Set(),
        ipaUk: new Set(),
        ipaGeneral: new Set(),
      };
      enEntriesByWord.set(key, bucket);
    }

    const entryTags = Array.isArray(obj.tags) ? obj.tags : [];
    if (Array.isArray(obj.senses)) {
      for (const s of obj.senses) {
        const tags = [...entryTags, ...(Array.isArray(s.tags) ? s.tags : [])];
        const glosses = Array.isArray(s.glosses)
          ? s.glosses.map((g) => String(g).trim()).filter(Boolean)
          : [];
        const rawGlosses = Array.isArray(s.raw_glosses)
          ? s.raw_glosses.map((g) => String(g).trim()).filter(Boolean)
          : [];
        const chosen = glosses.length > 0 ? glosses[0] : rawGlosses[0] || "";
        if (!chosen) continue;

        bucket.rawSenseCount++;
        const normalized = normalizeGlossText(chosen);
        const junkReason = detectJunkGloss(normalized, word);
        if (junkReason) {
          bucket.junkReasons.push(junkReason);
          continue;
        }

        const examples = Array.isArray(s.examples)
          ? s.examples
              .map((ex) => ({
                text: ex.text ? String(ex.text).trim() : "",
                translation: ex.translation ? String(ex.translation).trim() : "",
              }))
              .filter((ex) => ex.text)
          : [];

        bucket.cleanSenses.push({
          pos: obj.pos || "",
          gloss: normalized,
          tags,
          examples,
        });
      }
    }

    if (Array.isArray(obj.sounds)) {
      for (const snd of obj.sounds) {
        if (!snd.ipa) continue;
        const ipaStr = formatIpa(snd.ipa);
        if (!ipaStr) continue;
        const { isUs, isUk } = classifyIpaSound(snd);
        if (isUs) bucket.ipaUs.add(ipaStr);
        if (isUk) {
          const cleanUk = normalizeUkIpa(ipaStr);
          if (cleanUk) bucket.ipaUk.add(cleanUk);
        }
        if (!isUs && !isUk) bucket.ipaGeneral.add(ipaStr);
      }
    }
  }

  const makeLevelStat = () => ({
    total: 0,
    included: 0,
    excluded: 0,
    manualOverride: 0,
    withIpa: 0,
    withIpaUs: 0,
    withIpaUk: 0,
    withExample: 0,
  });

  const stats = {
    A1: makeLevelStat(),
    A2: makeLevelStat(),
    B1: makeLevelStat(),
    B2: makeLevelStat(),
    C1: makeLevelStat(),
    C2: makeLevelStat(),
    excludedReasons: {
      missing_no_en_entry: 0,
      missing_no_gloss: 0,
      missing_all_junk: 0,
      "content-flag-remove": 0,
    },
    excludedWords: {
      missing_no_en_entry: [],
      missing_no_gloss: [],
      missing_all_junk: [],
    },
  };

  const entriesByLevel = new Map(ALL_LEVELS.map((lv) => [lv.toLowerCase(), []]));
  const entriesByA1A2Shard = new Map();
  const seenOutputWords = new Set();
  const seenOutputIds = new Set();
  let indexTuples = [];

  for (const item of cefrWords.values()) {
    const lvl = item.minLevel;
    stats[lvl].total++;

    let found = null;
    for (const v of item.variants) {
      const hit = enEntriesByWord.get(normKey(v));
      if (hit) {
        found = { matchedVariant: v, entry: hit };
        break;
      }
    }

    let autoRecord = null;
    let excludeReason = null;

    if (!found) {
      excludeReason = "missing_no_en_entry";
    } else if (found.entry.rawSenseCount === 0) {
      excludeReason = "missing_no_gloss";
    } else if (found.entry.cleanSenses.length === 0) {
      excludeReason = "missing_all_junk";
    } else {
      const ranked = rankSenses(
        found.entry.cleanSenses,
        item.minLevelWiktPoses,
        found.matchedVariant,
        item.poses.has("modal auxiliary")
      );

      // Khử trùng nghĩa tiếng Việt giống hệt nhau, giữ tối đa 5 nét nghĩa
      const dedupSenses = [];
      const seenGloss = new Set();
      for (const s of ranked) {
        const gKey = `${s.pos}|${s.gloss.toLowerCase()}`;
        if (seenGloss.has(gKey)) continue;
        seenGloss.add(gKey);
        const firstEx = s.examples[0] || null;
        dedupSenses.push({
          id: `${toSafeSlug(found.matchedVariant)}-${dedupSenses.length + 1}`,
          partOfSpeech: mapToAppPartOfSpeech(s.pos, found.matchedVariant),
          vietnamese: s.gloss,
          englishDef: "",
          exampleEn: firstEx?.text || "",
          exampleVi: firstEx?.translation || "",
        });
        if (dedupSenses.length >= 5) break;
      }

      const ipaUs = [...found.entry.ipaUs][0] || "";
      const ipaUk = [...found.entry.ipaUk][0] || "";
      const ipaGen = [...found.entry.ipaGeneral][0] || "";
      const primaryIpa = ipaUs || ipaGen || ipaUk || "";
      const isC1C2 = lvl === "C1" || lvl === "C2";

      autoRecord = {
        id: `viwikt-${toSafeSlug(found.matchedVariant)}`,
        word: found.matchedVariant,
        ipa: primaryIpa,
        ...(ipaUk && ipaUk !== primaryIpa ? { ipaUk } : {}),
        level: lvl,
        senses: dedupSenses,
        source: {
          name: isC1C2
            ? "Wiktionary tiếng Việt (kaikki.org) · Octanove C1/C2 1.0"
            : "Wiktionary tiếng Việt (kaikki.org) · CEFR-J 1.5",
          license: isC1C2
            ? "CC BY-SA 4.0 (Wiktionary & Octanove C1/C2 1.0)"
            : "CC BY-SA 4.0 (Wiktionary) · CEFR-J 1.5 (TUFS)",
          reviewStatus: "draft",
        },
        _hasIpaUs: Boolean(ipaUs),
        _hasIpaUk: Boolean(ipaUk),
      };
    }

    // Kiểm tra override đã được người duyệt (chỉ kích hoạt khi có cả meaning & reviewer)
    const { record: overridden, overrideApplied, override } = applyManualOverride(
      item.variants,
      autoRecord
        ? {
            headword: autoRecord.word,
            primarySense: {
              pos: autoRecord.senses[0]?.partOfSpeech || "",
              gloss: autoRecord.senses[0]?.vietnamese || "",
            },
          }
        : null,
      overridesData.activeByWord
    );

    let finalEntry = autoRecord;
    if (overrideApplied && override) {
      stats[lvl].manualOverride++;
      const wordText = autoRecord?.word || override.word;
      const overridePos = mapToAppPartOfSpeech(
        override.pos || autoRecord?.senses[0]?.partOfSpeech || [...item.poses][0] || "",
        wordText
      );
      const overrideSense = {
        id: `${toSafeSlug(wordText)}-override-1`,
        partOfSpeech: overridePos,
        vietnamese: override.meaning,
        englishDef: "",
        exampleEn: autoRecord?.senses[0]?.exampleEn || "",
        exampleVi: autoRecord?.senses[0]?.exampleVi || "",
      };
      const extraSenses = (autoRecord?.senses || [])
        .filter((s) => s.vietnamese.toLowerCase() !== override.meaning.toLowerCase())
        .slice(0, 4);

      finalEntry = {
        id: `override-${toSafeSlug(wordText)}`,
        word: wordText,
        ipa: autoRecord?.ipa || "",
        ...(autoRecord?.ipaUk ? { ipaUk: autoRecord.ipaUk } : {}),
        level: lvl,
        senses: [overrideSense, ...extraSenses],
        source: {
          name: `TutorCraft (đã duyệt bởi ${overridden.reviewer}) · CEFR-J 1.5`,
          license: "Nội bộ TutorCraft · CEFR-J 1.5 (TUFS)",
          reviewStatus: "reviewed",
        },
      };
    }

    if (!finalEntry) {
      stats[lvl].excluded++;
      stats.excludedReasons[excludeReason]++;
      stats.excludedWords[excludeReason].push(`${item.rawHeadword} (${lvl})`);
      continue;
    }

    const outKey = normKey(finalEntry.word);
    if (seenOutputWords.has(outKey)) continue;
    seenOutputWords.add(outKey);
    seenOutputIds.add(finalEntry.id);

    const hasIpaUs = Boolean(autoRecord?._hasIpaUs);
    const hasIpaUk = Boolean(autoRecord?._hasIpaUk);
    const cleanEntry = { ...finalEntry };
    delete cleanEntry._hasIpaUs;
    delete cleanEntry._hasIpaUk;

    stats[lvl].included++;
    if (cleanEntry.ipa || cleanEntry.ipaUk) stats[lvl].withIpa++;
    if (hasIpaUs) stats[lvl].withIpaUs++;
    if (hasIpaUk) stats[lvl].withIpaUk++;
    if (cleanEntry.senses.some((s) => s.exampleEn)) stats[lvl].withExample++;

    const levelKey = lvl.toLowerCase();
    entriesByLevel.get(levelKey).push(cleanEntry);

    // Giữ shards A1–A2 theo chữ cái đầu để tương thích ngược với Luyện nghe & bản duyệt A1–A2
    if (lvl === "A1" || lvl === "A2") {
      const shardKey = getShardKey(cleanEntry.word);
      if (!entriesByA1A2Shard.has(shardKey)) entriesByA1A2Shard.set(shardKey, []);
      entriesByA1A2Shard.get(shardKey).push(cleanEntry);
    }

    const primary = cleanEntry.senses[0];
    indexTuples.push([
      cleanEntry.word,
      cleanEntry.level,
      primary?.partOfSpeech || "other",
      primary?.vietnamese || "",
      cleanEntry.ipa || "",
      levelKey,
    ]);
  }

  // Nạp các cụm từ tự soạn từ scripts/dictionary/phrases-batch-1.json (không ghi đè mục đã có)
  const mockEntryWords = loadMockEntryWords(MOCK_ENTRIES_TS_PATH);
  const phrasesStats = {
    sourceFile: "scripts/dictionary/phrases-batch-1.json",
    totalInBatch: 0,
    included: 0,
    skippedDuplicates: [],
  };

  if (fs.existsSync(PHRASES_BATCH_1_PATH)) {
    const rawBatch = JSON.parse(fs.readFileSync(PHRASES_BATCH_1_PATH, "utf8"));
    const batchItems = Array.isArray(rawBatch) ? rawBatch : [];
    phrasesStats.totalInBatch = batchItems.length;

    for (const rawItem of batchItems) {
      const word = String(rawItem?.word || "").trim();
      const id = String(rawItem?.id || "").trim();
      const lvl = String(rawItem?.level || "").trim();
      if (!word || !id || !TARGET_LEVELS.has(lvl)) continue;

      const outKey = normKey(word);
      if (seenOutputWords.has(outKey) || seenOutputIds.has(id)) {
        phrasesStats.skippedDuplicates.push({
          id,
          word,
          level: lvl,
          reason: "duplicate_static",
        });
        continue;
      }
      if (mockEntryWords.has(outKey)) {
        phrasesStats.skippedDuplicates.push({
          id,
          word,
          level: lvl,
          reason: "duplicate_mock",
        });
        continue;
      }

      const mappedSenses = (Array.isArray(rawItem.senses) ? rawItem.senses : []).map(
        (s, idx) => ({
          id: String(s.id || `${toSafeSlug(word)}-${idx + 1}`),
          partOfSpeech: mapToAppPartOfSpeech(s.partOfSpeech, word),
          vietnamese: String(s.vietnamese || "").trim(),
          englishDef: String(s.englishDef || "").trim(),
          exampleEn: String(s.exampleEn || "").trim(),
          exampleVi: String(s.exampleVi || "").trim(),
        })
      );
      if (mappedSenses.length === 0) continue;

      const cleanEntry = {
        id,
        word,
        ipa: String(rawItem.ipa || "").trim(),
        ...(rawItem.ipaUk ? { ipaUk: String(rawItem.ipaUk).trim() } : {}),
        level: lvl,
        senses: mappedSenses,
        source: {
          name: String(rawItem.source?.name || "TutorCraft (tự soạn)"),
          license: String(
            rawItem.source?.license || "Nội bộ dự án (tự soạn, chờ gia sư duyệt)"
          ),
          reviewStatus: rawItem.source?.reviewStatus === "reviewed" ? "reviewed" : "draft",
        },
      };

      seenOutputWords.add(outKey);
      seenOutputIds.add(id);
      phrasesStats.included++;
      stats[lvl].total++;
      stats[lvl].included++;
      if (cleanEntry.ipa || cleanEntry.ipaUk) stats[lvl].withIpa++;
      if (cleanEntry.senses.some((s) => s.exampleEn)) stats[lvl].withExample++;

      const levelKey = lvl.toLowerCase();
      entriesByLevel.get(levelKey).push(cleanEntry);

      const primary = cleanEntry.senses[0];
      indexTuples.push([
        cleanEntry.word,
        cleanEntry.level,
        primary?.partOfSpeech || "phrase",
        primary?.vietnamese || "",
        cleanEntry.ipa || "",
        levelKey,
      ]);
    }
  }

  // Nạp lớp nội dung viết lại từ scripts/dictionary/content/*.json (SAU khi gộp nguồn, overrides & phrases)
  const entryById = new Map();
  for (const list of entriesByLevel.values()) {
    for (const entry of list) {
      entryById.set(entry.id, entry);
    }
  }
  const indexTupleByWord = new Map();
  for (const tuple of indexTuples) {
    indexTupleByWord.set(normKey(tuple[0]), tuple);
  }

  // Nạp phiên âm IPA Mỹ (US) dự phòng từ CMU Pronouncing Dictionary (SAU nguồn/overrides/phrases, TRƯỚC lớp nội dung)
  const cmuIpaStats = {
    file: "scripts/dictionary/ipa-cmu.json",
    totalInFile: 0,
    appliedCount: 0,
    skippedValidCount: 0,
  };
  if (fs.existsSync(IPA_CMU_PATH)) {
    const cmuIpaMap = JSON.parse(fs.readFileSync(IPA_CMU_PATH, "utf8"));
    const cmuEntries = Object.entries(cmuIpaMap);
    cmuIpaStats.totalInFile = cmuEntries.length;

    for (const [id, cmuIpa] of cmuEntries) {
      const targetEntry = entryById.get(id);
      if (!targetEntry) continue;
      // ipa-cmu.json đã lọc sẵn theo quy tắc D04C (ghi đè từ đơn 1 cách đọc + thay IPA hỏng; giữ homograph hợp lệ).
      // KHÔNG đụng ipaUk; lớp nội dung (content/*.json) áp sau nên vẫn thắng nếu có trường ipa.
      if (!isValidUsIpa(cmuIpa)) continue;

      targetEntry.ipa = cmuIpa;
      const tuple = indexTupleByWord.get(normKey(targetEntry.word));
      if (tuple) {
        tuple[4] = cmuIpa;
      }
      cmuIpaStats.appliedCount++;
    }
  }

  const contentLayerStats = {
    dir: "scripts/dictionary/content",
    files: [],
    appliedCount: 0,
    addedCount: 0,
    rewriteCount: 0,
    keepMeaningAddExampleCount: 0,
    flaggedRemoveCount: 0,
  };
  const flaggedRemoveItems = [];
  const flaggedRemoveIds = new Set();
  const flaggedRemoveWordKeys = new Set();
  const seenContentIds = new Map(); // id -> filename
  const VALID_CONTENT_ACTIONS = new Set([
    "add",
    "rewrite",
    "keep-meaning-add-example",
    "flag-remove",
    "patch-ipa",
  ]);
  const seenPatchIpaIds = new Set();
  const pendingIpaPatches = [];

  function attachOptionalSenseIpa(sense, rawIpa, rawIpaUk, entryIpa, entryIpaUk, id, fileName) {
    if (typeof rawIpa === "string" && rawIpa.trim().length > 0) {
      const normalized = formatIpa(rawIpa);
      if (normalized && normalized !== entryIpa) {
        sense.ipa = normalized;
      }
    }
    if (typeof rawIpaUk === "string" && rawIpaUk.trim().length > 0) {
      const normalizedUk = normalizeUkIpa(rawIpaUk);
      if (!normalizedUk) {
        throw new Error(
          `Trường sense.ipaUk không hợp lệ cho "${id}" trong ${fileName}: "${rawIpaUk}"`
        );
      }
      if (normalizedUk !== entryIpaUk) {
        sense.ipaUk = normalizedUk;
      }
    }
  }

  if (fs.existsSync(CONTENT_LAYER_DIR)) {
    const contentFiles = fs
      .readdirSync(CONTENT_LAYER_DIR)
      .filter((f) => f.endsWith(".json") && f !== "phrase-kinds.json")
      .sort((a, b) => a.localeCompare(b, "en"));

    for (const fileName of contentFiles) {
      const fullPath = path.join(CONTENT_LAYER_DIR, fileName);
      const rawContent = JSON.parse(fs.readFileSync(fullPath, "utf8"));
      if (!Array.isArray(rawContent)) {
        throw new Error(`File lớp nội dung ${fileName} phải là một mảng JSON.`);
      }
      contentLayerStats.files.push(fileName);

      for (const item of rawContent) {
        const id = String(item?.id || "").trim();
        const action = String(item?.action || "").trim();
        if (!id || !VALID_CONTENT_ACTIONS.has(action)) {
          throw new Error(
            `Mục không hợp lệ trong ${fileName}: id="${id}", action="${action}"`
          );
        }
        if (action === "patch-ipa") {
          if (seenPatchIpaIds.has(id)) {
            throw new Error(
              `Trùng id patch-ipa "${id}" trong ${fileName}`
            );
          }
          seenPatchIpaIds.add(id);
          pendingIpaPatches.push({ id, item, fileName });
          continue;
        }
        if (seenContentIds.has(id)) {
          throw new Error(
            `Trùng id "${id}" giữa hai file lớp nội dung: ${seenContentIds.get(id)} và ${fileName}`
          );
        }
        seenContentIds.set(id, fileName);

        if (action === "add") {
          const word = String(item.word || "").trim();
          const lvl = String(item.level || "").trim();
          if (!word || !TARGET_LEVELS.has(lvl)) {
            throw new Error(
              `Mục add "${id}" trong ${fileName} thiếu word hoặc level hợp lệ (A1-C2).`
            );
          }
          const outKey = normKey(word);
          if (seenOutputWords.has(outKey) || seenOutputIds.has(id) || mockEntryWords.has(outKey)) {
            throw new Error(
              `Mục add "${id}" ("${word}") trong ${fileName} bị trùng với mục đã có trong kho.`
            );
          }
          if (!Array.isArray(item.senses) || item.senses.length === 0) {
            throw new Error(
              `Mục add "${id}" trong ${fileName} phải có ít nhất 1 nét nghĩa trong senses.`
            );
          }
          const nextSenses = item.senses.map((s, idx) => ({
            id: `${toSafeSlug(word)}-c-${idx + 1}`,
            partOfSpeech: mapToAppPartOfSpeech(s.partOfSpeech, word),
            vietnamese: String(s.vietnamese || "").trim(),
            englishDef: String(s.englishDef || "").trim(),
            exampleEn: String(s.exampleEn || "").trim(),
            exampleVi: String(s.exampleVi || "").trim(),
          }));
          const rawIpa = typeof item.ipa === "string" && item.ipa.trim() ? formatIpa(item.ipa) : "";
          const rawIpaUk =
            typeof item.ipaUk === "string" && item.ipaUk.trim() ? normalizeUkIpa(item.ipaUk) : "";
          const newEntry = {
            id,
            word,
            ipa: rawIpa,
            ...(rawIpaUk ? { ipaUk: rawIpaUk } : {}),
            level: lvl,
            senses: nextSenses,
            source: {
              name: String(item.source?.name || "TutorCraft (tự soạn)"),
              license: String(
                item.source?.license || "Nội bộ dự án (tự soạn, chờ gia sư duyệt)"
              ),
              reviewStatus: "draft",
            },
            contentOrigin: "ai-rewrite",
          };

          seenOutputWords.add(outKey);
          seenOutputIds.add(id);
          entryById.set(id, newEntry);
          stats[lvl].total++;
          stats[lvl].included++;
          if (newEntry.ipa || newEntry.ipaUk) stats[lvl].withIpa++;
          if (newEntry.ipa) stats[lvl].withIpaUs++;
          if (newEntry.ipaUk) stats[lvl].withIpaUk++;
          if (newEntry.senses.some((s) => s.exampleEn)) stats[lvl].withExample++;

          const levelKey = lvl.toLowerCase();
          entriesByLevel.get(levelKey).push(newEntry);
          if (lvl === "A1" || lvl === "A2") {
            const shardKey = getShardKey(word);
            if (!entriesByA1A2Shard.has(shardKey)) entriesByA1A2Shard.set(shardKey, []);
            entriesByA1A2Shard.get(shardKey).push(newEntry);
          }
          const primary = newEntry.senses[0];
          const newTuple = [
            newEntry.word,
            newEntry.level,
            primary?.partOfSpeech || "phrase",
            primary?.vietnamese || "",
            newEntry.ipa || "",
            levelKey,
          ];
          indexTuples.push(newTuple);
          indexTupleByWord.set(outKey, newTuple);

          contentLayerStats.appliedCount++;
          contentLayerStats.addedCount++;
          continue;
        }

        const targetEntry = entryById.get(id);
        if (!targetEntry) {
          throw new Error(
            `Không tìm thấy id "${id}" (trong ${fileName}) trong kho từ điển.`
          );
        }

        if (action === "flag-remove") {
          contentLayerStats.flaggedRemoveCount++;
          flaggedRemoveItems.push({
            id: targetEntry.id,
            word: targetEntry.word,
            level: targetEntry.level,
            file: fileName,
            reason: String(item.reason || item.note || "").trim(),
          });
          flaggedRemoveIds.add(targetEntry.id);
          flaggedRemoveWordKeys.add(normKey(targetEntry.word));
          const lvStat = stats[targetEntry.level];
          if (lvStat) {
            lvStat.included = Math.max(0, lvStat.included - 1);
            lvStat.excluded++;
          }
          stats.excludedReasons["content-flag-remove"]++;
          continue;
        }

        if (!Array.isArray(item.senses) || item.senses.length === 0) {
          throw new Error(
            `Mục "${id}" (${action}) trong ${fileName} phải có ít nhất 1 nét nghĩa trong senses.`
          );
        }

        const nextSenses = item.senses.map((s, idx) => ({
          id: `${toSafeSlug(targetEntry.word)}-c-${idx + 1}`,
          partOfSpeech: mapToAppPartOfSpeech(s.partOfSpeech, targetEntry.word),
          vietnamese: String(s.vietnamese || "").trim(),
          englishDef: String(s.englishDef || "").trim(),
          exampleEn: String(s.exampleEn || "").trim(),
          exampleVi: String(s.exampleVi || "").trim(),
        }));

        targetEntry.senses = nextSenses;
        if (typeof item.ipa === "string" && item.ipa.trim().length > 0) {
          targetEntry.ipa = formatIpa(item.ipa);
        }
        if (typeof item.ipaUk === "string" && item.ipaUk.trim().length > 0) {
          const normalizedUk = normalizeUkIpa(item.ipaUk);
          if (!normalizedUk) {
            throw new Error(
              `Trường ipaUk không hợp lệ cho "${id}" trong ${fileName}: "${item.ipaUk}"`
            );
          }
          targetEntry.ipaUk = normalizedUk;
        }
        item.senses.forEach((s, idx) => {
          attachOptionalSenseIpa(
            nextSenses[idx],
            s.ipa,
            s.ipaUk,
            targetEntry.ipa || "",
            targetEntry.ipaUk || "",
            id,
            fileName
          );
        });
        targetEntry.contentOrigin = "ai-rewrite";
        // Giữ nguyên source cũ và giữ reviewStatus là 'draft' chờ gia sư duyệt
        if (targetEntry.source) {
          targetEntry.source.reviewStatus = "draft";
        }

        const tuple = indexTupleByWord.get(normKey(targetEntry.word));
        if (tuple) {
          tuple[2] = nextSenses[0]?.partOfSpeech || "other";
          tuple[3] = nextSenses[0]?.vietnamese || "";
          tuple[4] = targetEntry.ipa || "";
        }

        contentLayerStats.appliedCount++;
        if (action === "rewrite") contentLayerStats.rewriteCount++;
        else contentLayerStats.keepMeaningAddExampleCount++;
      }
    }

    for (const { id, item, fileName } of pendingIpaPatches) {
      const targetEntry = entryById.get(id);
      if (!targetEntry) {
        throw new Error(`Mục patch-ipa "${id}" trong ${fileName} không tồn tại trong kho từ điển.`);
      }
      const ipaByPos = item.ipaByPos && typeof item.ipaByPos === "object" ? item.ipaByPos : null;
      if (!ipaByPos) {
        throw new Error(`Mục patch-ipa "${id}" trong ${fileName} thiếu ipaByPos.`);
      }
      const firstPos = targetEntry.senses[0]?.partOfSpeech;
      const primaryPosIpa = firstPos ? ipaByPos[firstPos] : null;
      if (primaryPosIpa) {
        if (typeof primaryPosIpa.ipa === "string" && primaryPosIpa.ipa.trim()) {
          targetEntry.ipa = formatIpa(primaryPosIpa.ipa);
        }
        if (typeof primaryPosIpa.ipaUk === "string" && primaryPosIpa.ipaUk.trim()) {
          const normalizedUk = normalizeUkIpa(primaryPosIpa.ipaUk);
          if (!normalizedUk) {
            throw new Error(
              `Trường ipaUk không hợp lệ cho "${id}" (${firstPos}) trong ${fileName}: "${primaryPosIpa.ipaUk}"`
            );
          }
          targetEntry.ipaUk = normalizedUk;
        }
      }
      for (const sense of targetEntry.senses) {
        delete sense.ipa;
        delete sense.ipaUk;
        const posIpa = ipaByPos[sense.partOfSpeech];
        if (!posIpa) continue;
        attachOptionalSenseIpa(
          sense,
          posIpa.ipa,
          posIpa.ipaUk,
          targetEntry.ipa || "",
          targetEntry.ipaUk || "",
          id,
          fileName
        );
      }
      const tuple = indexTupleByWord.get(normKey(targetEntry.word));
      if (tuple) {
        tuple[4] = targetEntry.ipa || "";
      }
    }
  }

  // Loại các mục flag-remove khỏi mọi đầu ra (levels, shards, index)
  if (flaggedRemoveIds.size > 0) {
    for (const [levelKey, list] of entriesByLevel.entries()) {
      entriesByLevel.set(
        levelKey,
        list.filter((entry) => !flaggedRemoveIds.has(entry.id))
      );
    }
    for (const [shardKey, list] of entriesByA1A2Shard.entries()) {
      const next = list.filter((entry) => !flaggedRemoveIds.has(entry.id));
      if (next.length > 0) entriesByA1A2Shard.set(shardKey, next);
      else entriesByA1A2Shard.delete(shardKey);
    }
    indexTuples = indexTuples.filter(
      (tuple) => !flaggedRemoveWordKeys.has(normKey(tuple[0]))
    );
  }

  // Ghi danh sách flag-remove ra tmp/audit/flagged-remove.json (đã loại khỏi dữ liệu xuất ra)
  fs.mkdirSync(path.dirname(FLAGGED_REMOVE_OUT_PATH), { recursive: true });
  fs.writeFileSync(
    FLAGGED_REMOVE_OUT_PATH,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        count: flaggedRemoveItems.length,
        items: flaggedRemoveItems,
      },
      null,
      2
    ) + "\n",
    "utf8"
  );

  // Đếm tổng số cụm nhiều từ (có dấu cách) trong kho tĩnh sau khi gộp
  let multiWordCount = 0;
  for (const list of entriesByLevel.values()) {
    for (const entry of list) {
      if (/\s/.test(entry.word)) multiWordCount++;
    }
  }

  // Tạo thư mục đầu ra sạch cho levels/ và shards/
  fs.rmSync(LEVELS_DIR, { recursive: true, force: true });
  fs.mkdirSync(LEVELS_DIR, { recursive: true });
  fs.rmSync(SHARDS_DIR, { recursive: true, force: true });
  fs.mkdirSync(SHARDS_DIR, { recursive: true });

  // Sắp xếp và ghi các file theo cấp độ (a1..c2)
  let totalLevelBytes = 0;
  let totalLevelGzipBytes = 0;
  const levelsSummary = {};

  for (const lv of ALL_LEVELS) {
    const levelKey = lv.toLowerCase();
    const list = entriesByLevel.get(levelKey) || [];
    list.sort((a, b) => a.word.localeCompare(b.word, "en"));
    const payload = JSON.stringify({ level: lv, count: list.length, entries: list });
    const outFile = path.join(LEVELS_DIR, `${levelKey}.json`);
    fs.writeFileSync(outFile, payload, "utf8");
    const rawBytes = Buffer.byteLength(payload, "utf8");
    const gzBytes = zlib.gzipSync(payload, { level: 9 }).length;
    totalLevelBytes += rawBytes;
    totalLevelGzipBytes += gzBytes;
    levelsSummary[lv] = {
      file: `levels/${levelKey}.json`,
      count: list.length,
      kb: formatKB(rawBytes),
      gzipKb: formatKB(gzBytes),
    };
  }

  // Sắp xếp và ghi các shard chữ cái đầu A1–A2 (giữ tương thích ngược)
  let totalShardBytes = 0;
  let totalShardGzipBytes = 0;
  const shardSummary = {};

  for (const [shardKey, list] of [...entriesByA1A2Shard.entries()].sort((a, b) =>
    a[0].localeCompare(b[0])
  )) {
    list.sort((a, b) => a.word.localeCompare(b.word, "en"));
    const payload = JSON.stringify({ shard: shardKey, count: list.length, entries: list });
    const outFile = path.join(SHARDS_DIR, `${shardKey}.json`);
    fs.writeFileSync(outFile, payload, "utf8");
    const rawBytes = Buffer.byteLength(payload, "utf8");
    const gzBytes = zlib.gzipSync(payload, { level: 9 }).length;
    totalShardBytes += rawBytes;
    totalShardGzipBytes += gzBytes;
    shardSummary[shardKey] = {
      count: list.length,
      kb: formatKB(rawBytes),
      gzipKb: formatKB(gzBytes),
    };
  }

  // Sắp xếp và ghi chỉ mục nhẹ index.json (toàn bộ A1–C2)
  indexTuples.sort((a, b) => a[0].localeCompare(b[0], "en"));
  const indexPayload = JSON.stringify({
    version: 2,
    levels: ALL_LEVELS,
    fields: ["word", "level", "pos", "vietnamese", "ipa", "levelFile"],
    count: indexTuples.length,
    items: indexTuples,
  });
  fs.writeFileSync(INDEX_PATH, indexPayload, "utf8");
  const indexBytes = Buffer.byteLength(indexPayload, "utf8");
  const indexGzipBytes = zlib.gzipSync(indexPayload, { level: 9 }).length;

  const totalCandidates = ALL_LEVELS.reduce((sum, lv) => sum + stats[lv].total, 0);
  const totalIncluded = ALL_LEVELS.reduce((sum, lv) => sum + stats[lv].included, 0);
  const totalExcluded = ALL_LEVELS.reduce((sum, lv) => sum + stats[lv].excluded, 0);

  const meta = {
    generatedAt: new Date().toISOString(),
    levels: ALL_LEVELS,
    sources: {
      viwiktionary: "https://kaikki.org/viwiktionary/rawdata.html (dump 2026-10-02, extracted 2026-11-03)",
      cefrj: "https://github.com/openlanguageprofiles/olp-en-cefrj (CEFR-J Vocabulary Profile 1.5 · A1–B2)",
      octanove: "https://github.com/openlanguageprofiles/olp-en-cefrj (Octanove Vocabulary Profile C1/C2 1.0 · C1–C2)",
      overrides: "scripts/dictionary/overrides-a1.csv",
      phrasesBatch1: "scripts/dictionary/phrases-batch-1.json",
      cmuPronouncingDict: "Phát âm: CMU Pronouncing Dictionary, Carnegie Mellon University, giấy phép BSD-2-Clause",
    },
    counts: {
      A1: stats.A1,
      A2: stats.A2,
      B1: stats.B1,
      B2: stats.B2,
      C1: stats.C1,
      C2: stats.C2,
      totalCandidates,
      totalIncluded,
      totalExcluded,
      multiWordCount,
      singleWordCount: totalIncluded - multiWordCount,
    },
    phrasesBatch1: phrasesStats,
    cmuIpa: cmuIpaStats,
    contentLayer: contentLayerStats,
    excludedReasons: stats.excludedReasons,
    excludedWords: stats.excludedWords,
    sizes: {
      indexKB: formatKB(indexBytes),
      indexGzipKB: formatKB(indexGzipBytes),
      levelsCount: ALL_LEVELS.length,
      levelsTotalKB: formatKB(totalLevelBytes),
      levelsTotalGzipKB: formatKB(totalLevelGzipBytes),
      shardsCount: entriesByA1A2Shard.size,
      shardsTotalKB: formatKB(totalShardBytes),
      shardsTotalGzipKB: formatKB(totalShardGzipBytes),
      totalKB: formatKB(indexBytes + totalLevelBytes),
      totalGzipKB: formatKB(indexGzipBytes + totalLevelGzipBytes),
    },
    levelFiles: levelsSummary,
    shards: shardSummary,
  };

  fs.writeFileSync(META_PATH, JSON.stringify(meta, null, 2), "utf8");

  // Kiểm tra và sao chép phân loại cụm từ (scripts/dictionary/content/phrase-kinds.json -> public/data/dictionary/phrase-kinds.json)
  const PHRASE_KINDS_SRC = path.join(CONTENT_LAYER_DIR, "phrase-kinds.json");
  const PHRASE_KINDS_OUT = path.join(OUT_DIR, "phrase-kinds.json");
  if (fs.existsSync(PHRASE_KINDS_SRC)) {
    const rawText = fs.readFileSync(PHRASE_KINDS_SRC, "utf8");
    const itemsBlockMatch = rawText.match(/"items"\s*:\s*\{([\s\S]*?)\}/);
    if (itemsBlockMatch) {
      const seenRawKeys = new Set();
      for (const m of itemsBlockMatch[1].matchAll(/"([^"]+)"\s*:/g)) {
        if (seenRawKeys.has(m[1])) {
          throw new Error(`Trùng id "${m[1]}" trong scripts/dictionary/content/phrase-kinds.json`);
        }
        seenRawKeys.add(m[1]);
      }
    }
    const parsedKinds = JSON.parse(rawText);
    if (!parsedKinds || typeof parsedKinds !== "object" || Array.isArray(parsedKinds)) {
      throw new Error("phrase-kinds.json phải là đối tượng JSON hợp lệ.");
    }
    const validKindKeys = new Set(Object.keys(parsedKinds.kinds || {}));
    if (validKindKeys.size === 0) {
      throw new Error("phrase-kinds.json thiếu danh mục kinds hợp lệ.");
    }
    const itemsObj = parsedKinds.items && typeof parsedKinds.items === "object" ? parsedKinds.items : null;
    if (!itemsObj || Array.isArray(itemsObj)) {
      throw new Error("phrase-kinds.json thiếu đối tượng items.");
    }
    for (const [entryId, kindKey] of Object.entries(itemsObj)) {
      if (!validKindKeys.has(kindKey)) {
        throw new Error(`phrase-kinds.json: mã loại "${kindKey}" của "${entryId}" không nằm trong kinds.`);
      }
      const target = entryById.get(entryId);
      if (!target || flaggedRemoveIds.has(entryId)) {
        throw new Error(`phrase-kinds.json: id "${entryId}" không tồn tại trong kho từ điển.`);
      }
      const hasPhrasePos = Array.isArray(target.senses) && target.senses.some((s) => s.partOfSpeech === "phrase");
      if (!hasPhrasePos) {
        throw new Error(`phrase-kinds.json: id "${entryId}" không có partOfSpeech "phrase".`);
      }
    }
    fs.writeFileSync(PHRASE_KINDS_OUT, JSON.stringify(parsedKinds, null, 2) + "\n", "utf8");
  }

  console.log("=== SINH DỮ LIỆU TỪ ĐIỂN TĨNH A1–C2 ===");
  for (const lv of ALL_LEVELS) {
    const s = stats[lv];
    const f = levelsSummary[lv];
    console.log(
      `${lv}: đưa vào ${s.included}/${s.total} (loại ${s.excluded}, IPA: ${s.withIpa} [US:${s.withIpaUs}/UK:${s.withIpaUk}], ví dụ: ${s.withExample}, override: ${s.manualOverride}) -> ${f.file} (${f.kb} KB / gzip ${f.gzipKb} KB)`
    );
  }
  console.log(`Tổng đưa vào: ${totalIncluded}/${totalCandidates} | Tổng loại: ${totalExcluded}`, stats.excludedReasons);
  console.log(`Dung lượng index.json: ${meta.sizes.indexKB} KB (gzip: ${meta.sizes.indexGzipKB} KB)`);
  console.log(`Dung lượng 6 file levels/: ${meta.sizes.levelsTotalKB} KB (gzip: ${meta.sizes.levelsTotalGzipKB} KB)`);
  console.log(`Tổng cộng (index + levels): ${meta.sizes.totalKB} KB (gzip: ${meta.sizes.totalGzipKB} KB)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
