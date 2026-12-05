#!/usr/bin/env node
/**
 * Khảo sát & làm sạch nguồn dữ liệu từ điển Anh–Việt (Kaikki viwiktionary + CEFR-J).
 *
 * Chỉ sử dụng các file thô đã có trong data-raw/ (không gọi mạng, không dùng thư viện ngoài):
 *   1. data-raw/raw-wiktextract-data.jsonl.gz
 *   2. data-raw/cefrj-vocabulary-profile-1.5.csv (A1–B2)
 *   3. data-raw/octanove-vocabulary-profile-c1c2-1.0.csv (C1–C2)
 *
 * Đầu ra:
 *   - In tóm tắt số liệu trước/sau lọc rác ra stdout
 *   - Ghi kết quả JSON chi tiết vào data-raw/survey-summary.json
 */

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import zlib from "node:zlib";
import { applyManualOverride, loadOverridesFile } from "./overrides.mjs";

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, "data-raw");
const WIKT_PATH = path.join(RAW_DIR, "raw-wiktextract-data.jsonl.gz");
const CEFRJ_PATH = path.join(RAW_DIR, "cefrj-vocabulary-profile-1.5.csv");
const OCTANOVE_PATH = path.join(RAW_DIR, "octanove-vocabulary-profile-c1c2-1.0.csv");
const OVERRIDES_A1_PATH = path.join(ROOT, "scripts/dictionary/overrides-a1.csv");
const SUMMARY_OUT = path.join(RAW_DIR, "survey-summary.json");

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const LEVEL_RANK = Object.fromEntries(LEVELS.map((l, i) => [l, i]));

/** Ánh xạ từ loại CEFR-J sang mã pos của viwiktionary. */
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

/** 100 từ A1 thông dụng (chọn hoàn toàn từ tập A1 của CEFR-J, đa dạng từ loại & chủ đề cơ bản). */
const COMMON_A1_100 = [
  // Động từ thiết yếu (24)
  "be", "have", "do", "go", "come", "get", "make", "see", "know", "want",
  "like", "love", "eat", "drink", "read", "write", "play", "run", "walk", "work",
  "study", "live", "can", "should",
  // Danh từ gia đình, con người, trường học (24)
  "family", "mother", "father", "baby", "grandpa", "child", "friend", "man", "woman", "boy",
  "girl", "name", "teacher", "student", "school", "classroom", "book", "pen", "paper", "class",
  "office", "job", "doctor", "people",
  // Danh từ đời sống, đồ ăn, thiên nhiên, thời gian (28)
  "water", "food", "apple", "banana", "bread", "milk", "coffee", "house", "home", "room",
  "bed", "table", "chair", "door", "window", "bag", "phone", "computer", "car", "bus",
  "cat", "dog", "bird", "sun", "time", "day", "morning", "night",
  // Tính từ cơ bản (14)
  "good", "bad", "best", "big", "small", "new", "old", "happy", "hot", "cold",
  "nice", "easy", "fast", "long",
  // Đại từ, giới từ, từ chức năng (10)
  "I", "you", "he", "she", "his", "hers", "this", "in", "on", "of",
];

/** Parse một dòng CSV đơn giản có hỗ trợ dấu ngoặc kép. */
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

/** Đọc file CSV CEFR-J / Octanove. */
function loadCefrCsv(filePath, sourceName) {
  const raw = fs.readFileSync(filePath, "utf8");
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const header = parseCsvLine(lines[0]);
  const headwordIdx = header.indexOf("headword");
  const posIdx = header.indexOf("pos");
  const cefrIdx = header.indexOf("CEFR");
  const core1Idx = header.indexOf("CoreInventory 1");
  const core2Idx = header.indexOf("CoreInventory 2");
  if (headwordIdx === -1 || cefrIdx === -1) {
    throw new Error(`Thiếu cột headword/CEFR trong ${filePath}`);
  }

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const rawHeadword = cols[headwordIdx];
    const pos = posIdx >= 0 ? cols[posIdx] : "";
    const level = cols[cefrIdx];
    const core1 = core1Idx >= 0 ? cols[core1Idx] : "";
    const core2 = core2Idx >= 0 ? cols[core2Idx] : "";
    if (!rawHeadword || !LEVEL_RANK.hasOwnProperty(level)) continue;
    const variants = rawHeadword
      .split("/")
      .map((v) => v.trim())
      .filter(Boolean);
    rows.push({
      rawHeadword,
      variants,
      pos,
      wiktPos: CEFR_POS_TO_WIKT[pos] || "",
      level,
      core1,
      core2,
      source: sourceName,
    });
  }
  return rows;
}

function normKey(str) {
  return str.trim().toLowerCase();
}

/** Phân loại tag IPA thành US / UK / chung. */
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

/**
 * Làm sạch hình thức cơ bản (chỉ bỏ token rỗng/dấu câu mồ côi ở đầu, KHÔNG bịa nghĩa).
 */
function normalizeGlossText(gloss) {
  let g = String(gloss || "").trim();
  // Bỏ token wiki rỗng dạng "[[|]] " ở đầu chuỗi (vd: timetable, unstoppable)
  g = g.replace(/^(?:\[\[\|\]\]\s*)+/g, "");
  // Bỏ dấu phẩy/chấm phẩy mồ côi ở đầu (vd: ", (thông tục) bạn thân." -> "(thông tục) bạn thân.")
  g = g.replace(/^[,;:]+\s*/, "");
  return g.trim();
}

/**
 * Kiểm tra một chuỗi gloss (sau khi normalize) có phải nghĩa rác không.
 * Trả về mã lý do nếu là rác, hoặc null nếu hợp lệ.
 */
function detectJunkGloss(gloss, word) {
  const g = gloss.trim();
  if (!g) return "empty";

  // 1. Chỉ gồm dấu câu, ký hiệu, khoảng trắng (vd: ".", ",", "-", "()")
  if (/^[\s\p{P}\p{S}]+$/u.test(g)) {
    return "punct_only";
  }

  // 2. Lỗi mã hóa / cắt cụt dữ liệu cũ kết thúc bằng "&." hoặc "&"
  //    (vd: "Nhuấy &.", "nhuốm &.", "She got the grumps &.")
  //    Ngoại lệ hợp lệ: từ "ampersand" hoặc chuỗi có "ký hiệu &"
  const isLegitAmpersand =
    normKey(word) === "ampersand" || /ký hiệu\s*&/i.test(g);
  if (!isLegitAmpersand && (/(?:nhuấy|nhuốm)\s*&/i.test(g) || /&\s*\.?$/.test(g))) {
    return "corrupted_ampersand";
  }

  // 3. Chứa wiki markup chưa tách còn sót ({{...}}, [[...]])
  if (/\{\{|\}\}|\[\[|\]\]/.test(g)) {
    return "raw_wiki_markup";
  }

  return null;
}

/** Kiểm tra nghĩa có phải dạng dẫn chiếu chéo / biến cách (không giải thích nghĩa trực tiếp). */
function isCrossRefGloss(gloss) {
  const g = gloss.trim();
  // "Xem <từ tiếng Anh>" (không bắt nhầm "Xem được, vừa vừa")
  if (/^(?:\([^)]+\)\s*)*\(?xem\)?\s+[a-z0-9éèêàâôûç'\- ]+\.?$/i.test(g)) {
    // Nếu phần sau "Xem " không có dấu tiếng Việt -> dẫn chiếu sang headword tiếng Anh
    const rest = g.replace(/^(?:\([^)]+\)\s*)*\(?xem\)?\s+/i, "").trim();
    if (!/[ăâđêôơưáàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i.test(rest) || /^café\.?$/i.test(rest)) {
      return true;
    }
  }
  // "Như dad", "Như dogfish" (chỉ theo sau bởi từ tiếng Anh), KHÔNG bắt "Như giấy; mỏng như giấy."
  if (/^như\s+[a-z0-9'\- ]+\.?$/i.test(g)) return true;
  if (/^(?:dạng|thì|ngôi|số nhiều|quá khứ|phân từ|so sánh)\s+.*\bcủa\b/i.test(g)) {
    return true;
  }
  return false;
}

/** Kiểm tra nghĩa có thuộc nhãn cổ / lóng / thổ ngữ / chuyên ngành hẹp không. */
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
  if (DEMOTED_PREFIX_RE.test(g) || DEMOTED_INLINE_DOMAIN_RE.test(g)) return true;
  return false;
}

/** Kiểm tra nghĩa chỉ lặp lại 1 chữ cái/headword (vd: b -> "B."). */
function isEchoSingleChar(gloss, word) {
  const cleaned = gloss.replace(/[\s\p{P}\p{S}]/gu, "").toLowerCase();
  return cleaned.length === 1 && cleaned === normKey(word);
}

/**
 * Chấm điểm ưu tiên chọn nghĩa chính (điểm thấp hơn = ưu tiên cao hơn).
 * Quy tắc:
 *   1. Tránh dẫn chiếu chéo (+1000)
 *   2. Khớp từ loại ở cấp CEFR thấp nhất (+0 nếu khớp, +200 nếu khác pos)
 *   3. Đẩy nghĩa cổ / lóng / nghĩa bóng / chuyên ngành hẹp xuống sau (+100)
 *   4. Đẩy nghĩa lặp lại 1 ký tự (+80)
 *   5. Hòa điểm: GIỮ NGUYÊN thứ tự gốc trên Wiktionary (nghĩa đầu tiên của
 *      từ điển thường là nghĩa phổ thông nhất; không ưu tiên nghĩa có ví dụ
 *      vì nghĩa phụ/nghĩa bóng thường có ví dụ trong khi nghĩa chính rất ngắn).
 */
function rankSenses(cleanSenses, preferredWiktPoses, word, preferAuxiliary = false) {
  return cleanSenses
    .map((s, idx) => {
      let score = 0;
      const crossRef = isCrossRefGloss(s.gloss);
      const archaicOrDomain = isArchaicOrDomainGloss(s);
      const echoChar = isEchoSingleChar(s.gloss, word);
      const posMatch =
        preferredWiktPoses.size === 0 || preferredWiktPoses.has(s.pos);
      const isAux =
        Array.isArray(s.tags) && s.tags.includes("auxiliary");

      if (crossRef) score += 1000;
      if (!posMatch) score += 200;
      if (preferAuxiliary && !isAux) score += 50;
      if (archaicOrDomain) score += 100;
      if (echoChar) score += 80;

      return {
        ...s,
        _rank: score,
        _origIdx: idx,
        _flags: { crossRef, archaicOrDomain, echoChar, posMatch },
      };
    })
    .sort((a, b) => a._rank - b._rank || a._origIdx - b._origIdx);
}

async function main() {
  for (const p of [WIKT_PATH, CEFRJ_PATH, OCTANOVE_PATH]) {
    if (!fs.existsSync(p)) {
      throw new Error(`Không tìm thấy file đầu vào: ${p}`);
    }
  }

  // 1. Nạp CEFR-J (A1–B2) và Octanove (C1–C2)
  const cefrjRows = loadCefrCsv(CEFRJ_PATH, "cefrj-1.5");
  const octanoveRows = loadCefrCsv(OCTANOVE_PATH, "octanove-1.0");
  const allCefrRows = [...cefrjRows, ...octanoveRows];

  const uniqueCefrWords = new Map();
  for (const row of allCefrRows) {
    const canonicalKey = normKey(row.rawHeadword);
    const existing = uniqueCefrWords.get(canonicalKey);
    if (!existing) {
      uniqueCefrWords.set(canonicalKey, {
        rawHeadword: row.rawHeadword,
        variants: row.variants,
        minLevel: row.level,
        minLevelWiktPoses: new Set(row.wiktPos ? [row.wiktPos] : []),
        levels: new Set([row.level]),
        poses: new Set(row.pos ? [row.pos] : []),
        core1: row.core1,
        core2: row.core2,
        sources: new Set([row.source]),
      });
    } else {
      existing.levels.add(row.level);
      if (row.pos) existing.poses.add(row.pos);
      if (row.core1 && !existing.core1) existing.core1 = row.core1;
      if (row.core2 && !existing.core2) existing.core2 = row.core2;
      existing.sources.add(row.source);
      if (LEVEL_RANK[row.level] < LEVEL_RANK[existing.minLevel]) {
        existing.minLevel = row.level;
        existing.minLevelWiktPoses = new Set(row.wiktPos ? [row.wiktPos] : []);
      } else if (row.level === existing.minLevel && row.wiktPos) {
        existing.minLevelWiktPoses.add(row.wiktPos);
      }
    }
  }

  // 2. Stream-parse raw-wiktextract-data.jsonl.gz (lưu cả mục có no-gloss để chẩn đoán chính xác)
  const enEntriesByWord = new Map();
  const junkCountsAllEn = {
    empty: 0,
    punct_only: 0,
    corrupted_ampersand: 0,
    raw_wiki_markup: 0,
  };
  let normalizedGlossCount = 0;
  let totalJsonlLines = 0;
  let totalEnLines = 0;
  let totalNoGlossLines = 0;

  const rl = readline.createInterface({
    input: fs.createReadStream(WIKT_PATH).pipe(zlib.createGunzip()),
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    if (!line) continue;
    totalJsonlLines++;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }

    if (obj.lang_code !== "en") continue;
    totalEnLines++;

    const word = String(obj.word || "").trim();
    if (!word) continue;
    const key = normKey(word);

    let bucket = enEntriesByWord.get(key);
    if (!bucket) {
      bucket = {
        word,
        poses: new Set(),
        rawSenseCount: 0,
        noGlossSenseCount: 0,
        junkSenses: [],
        cleanSenses: [],
        hasRelatedSpill: false,
        relatedSpillSamples: [],
        ipaUs: new Set(),
        ipaUk: new Set(),
        ipaGeneral: new Set(),
      };
      enEntriesByWord.set(key, bucket);
    }

    if (obj.pos) bucket.poses.add(obj.pos);

    if (Array.isArray(obj.related)) {
      for (const r of obj.related) {
        if (Array.isArray(r.senses) && r.senses.length >= 2) {
          bucket.hasRelatedSpill = true;
          if (bucket.relatedSpillSamples.length < 3) {
            bucket.relatedSpillSamples.push({
              relatedWord: r.word || "",
              sensesCount: r.senses.length,
              extraSensesPreview: r.senses.slice(1, 3),
            });
          }
        }
      }
    }

    let lineHadNoGloss = false;
    if (Array.isArray(obj.senses)) {
      for (const s of obj.senses) {
        const entryTags = Array.isArray(obj.tags) ? obj.tags : [];
        const tags = [...entryTags, ...(Array.isArray(s.tags) ? s.tags : [])];
        const glosses = Array.isArray(s.glosses)
          ? s.glosses.map((g) => String(g).trim()).filter(Boolean)
          : [];
        const rawGlosses = Array.isArray(s.raw_glosses)
          ? s.raw_glosses.map((g) => String(g).trim()).filter(Boolean)
          : [];
        const chosen = glosses.length > 0 ? glosses[0] : rawGlosses[0] || "";

        if (!chosen) {
          if (tags.includes("no-gloss")) {
            bucket.noGlossSenseCount++;
            lineHadNoGloss = true;
          }
          continue;
        }

        bucket.rawSenseCount++;
        const normalized = normalizeGlossText(chosen);
        if (normalized !== chosen) normalizedGlossCount++;

        const junkReason = detectJunkGloss(normalized, word);
        if (junkReason) {
          junkCountsAllEn[junkReason] = (junkCountsAllEn[junkReason] || 0) + 1;
          bucket.junkSenses.push({ pos: obj.pos || "", gloss: chosen, reason: junkReason });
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
    if (lineHadNoGloss) totalNoGlossLines++;

    if (Array.isArray(obj.sounds)) {
      for (const snd of obj.sounds) {
        if (!snd.ipa) continue;
        const ipaStr = String(snd.ipa).trim();
        if (!ipaStr) continue;
        const { isUs, isUk } = classifyIpaSound(snd);
        if (isUs) bucket.ipaUs.add(ipaStr);
        if (isUk) bucket.ipaUk.add(ipaStr);
        if (!isUs && !isUk) bucket.ipaGeneral.add(ipaStr);
      }
    }
  }

  function lookupCefrItem(variants) {
    for (const v of variants) {
      const hit = enEntriesByWord.get(normKey(v));
      if (hit) return { matchedVariant: v, entry: hit };
    }
    return null;
  }

  // 3. Nạp file sửa tay (override) và đo lại độ phủ trước & sau lọc rác theo cấp độ
  const overridesData = loadOverridesFile(OVERRIDES_A1_PATH);

  const statsByLevel = Object.fromEntries(
    LEVELS.map((l) => [
      l,
      {
        total: 0,
        beforeCleanMatched: 0,
        afterCleanMatched: 0,
        manualOverrideCount: 0,
        droppedAllJunk: 0,
        missingNoEnEntry: 0,
        missingNoGloss: 0,
        suspectOnlyCrossRef: 0,
        suspectArchaicOrDomainOnly: 0,
        suspectEchoSingleChar: 0,
        suspectPossibleRelatedSpill: 0,
        missingWords: {
          noEnEntry: [],
          noGloss: [],
          allJunk: [],
        },
        suspectWords: {
          onlyCrossRef: [],
          archaicOrDomainOnly: [],
          echoSingleChar: [],
        },
      },
    ])
  );

  const cefrResolvedByKey = new Map();

  function saveResolved(item, record) {
    cefrResolvedByKey.set(normKey(item.rawHeadword), record);
    for (const v of item.variants) {
      if (!cefrResolvedByKey.has(normKey(v))) {
        cefrResolvedByKey.set(normKey(v), record);
      }
    }
  }

  for (const item of uniqueCefrWords.values()) {
    const lvl = item.minLevel;
    const st = statsByLevel[lvl];
    st.total++;

    const found = lookupCefrItem(item.variants);
    const hadRawGloss = Boolean(found && found.entry.rawSenseCount > 0);
    if (hadRawGloss) st.beforeCleanMatched++;

    // Xây dựng bản ghi tự động từ viwiktionary trước
    let autoRecord = null;
    let autoState = "ok";
    let ranked = [];

    if (!found) {
      autoState = "missing_no_en_entry";
      autoRecord = {
        headword: item.rawHeadword,
        cefr: lvl,
        cefrPos: [...item.poses],
        status: "missing_no_en_entry",
        primarySense: null,
        secondarySense: null,
        flags: ["missing_no_en_entry"],
      };
    } else if (!hadRawGloss) {
      autoState = "missing_no_gloss";
      autoRecord = {
        headword: found.matchedVariant,
        cefr: lvl,
        cefrPos: [...item.poses],
        status: "missing_no_gloss",
        primarySense: null,
        secondarySense: null,
        flags: ["missing_no_gloss"],
      };
    } else if (found.entry.cleanSenses.length === 0) {
      autoState = "missing_all_junk";
      autoRecord = {
        headword: found.matchedVariant,
        cefr: lvl,
        cefrPos: [...item.poses],
        status: "missing_all_junk",
        primarySense: null,
        secondarySense: null,
        removedJunk: found.entry.junkSenses.map((j) => j.gloss),
        flags: ["missing_all_junk"],
      };
    } else {
      ranked = rankSenses(
        found.entry.cleanSenses,
        item.minLevelWiktPoses,
        found.matchedVariant,
        item.poses.has("modal auxiliary")
      );
      const top = ranked[0];
      const flags = [];
      if (ranked.every((s) => s._flags.crossRef)) flags.push("only_cross_ref");
      if (ranked.every((s) => s._flags.archaicOrDomain)) flags.push("archaic_or_domain_only");
      if (top._flags.echoChar) flags.push("echo_single_char");
      if (found.entry.hasRelatedSpill) flags.push("possible_related_spill");

      autoRecord = {
        headword: found.matchedVariant,
        cefr: lvl,
        cefrPos: [...item.poses],
        status: flags.some((f) => f !== "possible_related_spill") ? "suspect" : "ok",
        primarySense: { pos: top.pos, gloss: top.gloss },
        secondarySense: ranked[1] ? { pos: ranked[1].pos, gloss: ranked[1].gloss } : null,
        removedJunkCount: found.entry.junkSenses.length,
        relatedSpillPreview: found.entry.hasRelatedSpill
          ? found.entry.relatedSpillSamples[0]
          : null,
        flags,
      };
    }

    // Ưu tiên nghĩa sửa tay khi người duyệt không trống (và nghĩa không trống)
    const { record: finalRecord, overrideApplied } = applyManualOverride(
      item.variants,
      autoRecord,
      overridesData.activeByWord
    );

    if (overrideApplied) {
      st.afterCleanMatched++;
      st.manualOverrideCount++;
      saveResolved(item, finalRecord);
      continue;
    }

    if (autoState === "missing_no_en_entry") {
      st.missingNoEnEntry++;
      st.missingWords.noEnEntry.push(item.rawHeadword);
      saveResolved(item, finalRecord);
      continue;
    }
    if (autoState === "missing_no_gloss") {
      st.missingNoGloss++;
      st.missingWords.noGloss.push(item.rawHeadword);
      saveResolved(item, finalRecord);
      continue;
    }
    if (autoState === "missing_all_junk") {
      st.droppedAllJunk++;
      st.missingWords.allJunk.push({
        word: item.rawHeadword,
        removedGlosses: found.entry.junkSenses.map((j) => `${j.gloss} (${j.reason})`),
      });
      saveResolved(item, finalRecord);
      continue;
    }

    st.afterCleanMatched++;
    const top = ranked[0];
    if (finalRecord.flags.includes("only_cross_ref")) {
      st.suspectOnlyCrossRef++;
      st.suspectWords.onlyCrossRef.push({ word: finalRecord.headword, gloss: top.gloss });
    }
    if (finalRecord.flags.includes("archaic_or_domain_only")) {
      st.suspectArchaicOrDomainOnly++;
      st.suspectWords.archaicOrDomainOnly.push({ word: finalRecord.headword, gloss: top.gloss });
    }
    if (finalRecord.flags.includes("echo_single_char")) {
      st.suspectEchoSingleChar++;
      st.suspectWords.echoSingleChar.push({ word: finalRecord.headword, gloss: top.gloss });
    }
    if (finalRecord.flags.includes("possible_related_spill")) {
      st.suspectPossibleRelatedSpill++;
    }

    saveResolved(item, finalRecord);
  }

  // 4. Xuất 100 từ A1 thông dụng kèm nghĩa sau lọc
  const commonA1List = COMMON_A1_100.map((w) => {
    const rec = cefrResolvedByKey.get(normKey(w));
    if (!rec) {
      return { word: w, error: "NOT_IN_CEFR_MAP" };
    }
    return {
      word: w,
      cefr: rec.cefr,
      cefrPos: rec.cefrPos,
      status: rec.status,
      primarySense: rec.primarySense,
      secondarySense: rec.secondarySense,
      removedJunk: rec.removedJunk || null,
      relatedSpillPreview: rec.relatedSpillPreview || null,
      flags: rec.flags,
    };
  });

  // 5. Tổng hợp số liệu toàn tập
  function sumLevels(lvls) {
    const acc = {
      total: 0,
      beforeCleanMatched: 0,
      afterCleanMatched: 0,
      manualOverrideCount: 0,
      droppedAllJunk: 0,
      missingNoEnEntry: 0,
      missingNoGloss: 0,
      suspectOnlyCrossRef: 0,
      suspectArchaicOrDomainOnly: 0,
      suspectEchoSingleChar: 0,
      suspectPossibleRelatedSpill: 0,
    };
    for (const l of lvls) {
      const s = statsByLevel[l];
      for (const k of Object.keys(acc)) acc[k] += s[k];
    }
    return acc;
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    rawStats: {
      totalJsonlLines,
      totalEnLines,
      totalNoGlossLines,
      normalizedGlossCount,
      junkCountsAllEn,
    },
    overrides: {
      file: path.relative(ROOT, OVERRIDES_A1_PATH),
      totalRows: overridesData.entries.length,
      activeApprovedRows: overridesData.activeByWord.size,
      pendingRows: overridesData.entries.length - overridesData.activeByWord.size,
    },
    statsByLevel,
    totals: {
      a1ToB2: sumLevels(["A1", "A2", "B1", "B2"]),
      c1ToC2: sumLevels(["C1", "C2"]),
      allA1ToC2: sumLevels(LEVELS),
    },
    commonA1_100: commonA1List,
  };

  fs.writeFileSync(SUMMARY_OUT, JSON.stringify(summary, null, 2), "utf8");

  console.log("=== KẾT QUẢ LỌC RÁC & ĐO LẠI ĐỘ PHỦ CEFR-J ===");
  console.log("Nghĩa rác bị loại (toàn bộ EN):", junkCountsAllEn);
  console.log(
    `Overrides (${summary.overrides.file}): ${summary.overrides.activeApprovedRows} đang áp dụng / ${summary.overrides.totalRows} dòng (${summary.overrides.pendingRows} chờ duyệt)`
  );
  console.log("\nĐộ phủ theo cấp (Trước lọc -> Sau lọc | Thiếu no-en / no-gloss / toàn rác | Nghi sai):");
  for (const l of LEVELS) {
    const s = statsByLevel[l];
    const bPct = ((s.beforeCleanMatched / s.total) * 100).toFixed(1);
    const aPct = ((s.afterCleanMatched / s.total) * 100).toFixed(1);
    console.log(
      `  ${l}: ${s.beforeCleanMatched} (${bPct}%) -> ${s.afterCleanMatched}/${s.total} (${aPct}%) [override=${s.manualOverrideCount}] | thiếu: no-en=${s.missingNoEnEntry}, no-gloss=${s.missingNoGloss}, all-junk=${s.droppedAllJunk} | nghi sai: crossRef=${s.suspectOnlyCrossRef}, domain=${s.suspectArchaicOrDomainOnly}, relatedSpill=${s.suspectPossibleRelatedSpill}`
    );
  }
  const all = summary.totals.allA1ToC2;
  console.log(
    `  TỔNG A1-C2: ${all.beforeCleanMatched} (${((all.beforeCleanMatched / all.total) * 100).toFixed(1)}%) -> ${all.afterCleanMatched}/${all.total} (${((all.afterCleanMatched / all.total) * 100).toFixed(1)}%) | no-en=${all.missingNoEnEntry}, no-gloss=${all.missingNoGloss}, all-junk=${all.droppedAllJunk}`
  );
  const notInCefr = commonA1List.filter((x) => x.error);
  console.log("\n100 từ A1 thông dụng:", commonA1List.length, "| lỗi map:", notInCefr.length);
  console.log("Đã ghi chi tiết tại:", path.relative(ROOT, SUMMARY_OUT));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
