#!/usr/bin/env node
/**
 * Sinh dữ liệu từ điển tĩnh (static JSON) cho các từ CEFR-J cấp A1 và A2 có nghĩa tiếng Việt.
 *
 * Nguồn đầu vào (đều có sẵn cục bộ, không gọi mạng, không dùng thư viện ngoài):
 *   1. data-raw/raw-wiktextract-data.jsonl.gz (viwiktionary từ kaikki.org)
 *   2. data-raw/cefrj-vocabulary-profile-1.5.csv (A1–A2)
 *   3. scripts/dictionary/overrides-a1.csv (bản sửa tay đã có người duyệt)
 *
 * Đầu ra trong public/data/dictionary/:
 *   - index.json          : chỉ mục nhẹ dạng tuple [word, level, pos, vietnamese, ipa, shard] để gợi ý nhanh (EN & VI)
 *   - shards/<key>.json   : các file nhỏ chia theo chữ cái đầu (a..z, other)
 *   - meta.json           : thống kê số từ đưa vào, số từ bị loại và lý do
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
const OVERRIDES_A1_PATH = path.join(ROOT, "scripts/dictionary/overrides-a1.csv");

const OUT_DIR = path.join(ROOT, "public/data/dictionary");
const SHARDS_DIR = path.join(OUT_DIR, "shards");
const INDEX_PATH = path.join(OUT_DIR, "index.json");
const META_PATH = path.join(OUT_DIR, "meta.json");

const TARGET_LEVELS = new Set(["A1", "A2"]);
const LEVEL_RANK = { A1: 0, A2: 1 };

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
  if (p === "phrase" || p === "proverb" || word.includes(" ")) return "phrase";
  return "other";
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

function loadCefrA1A2(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const header = parseCsvLine(lines[0]);
  const headwordIdx = header.indexOf("headword");
  const posIdx = header.indexOf("pos");
  const cefrIdx = header.indexOf("CEFR");
  if (headwordIdx === -1 || cefrIdx === -1) {
    throw new Error(`Thiếu cột headword/CEFR trong ${filePath}`);
  }

  const byCanonical = new Map();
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
  return byCanonical;
}

function toSafeSlug(word) {
  return normKey(word).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "entry";
}

function formatKB(bytes) {
  return Number((bytes / 1024).toFixed(1));
}

async function main() {
  for (const p of [WIKT_PATH, CEFRJ_PATH]) {
    if (!fs.existsSync(p)) {
      throw new Error(`Không tìm thấy file đầu vào: ${p}`);
    }
  }

  const cefrWords = loadCefrA1A2(CEFRJ_PATH);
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
        if (isUk) bucket.ipaUk.add(ipaStr);
        if (!isUs && !isUk) bucket.ipaGeneral.add(ipaStr);
      }
    }
  }

  const stats = {
    A1: { total: 0, included: 0, excluded: 0, manualOverride: 0, withIpa: 0, withExample: 0 },
    A2: { total: 0, included: 0, excluded: 0, manualOverride: 0, withIpa: 0, withExample: 0 },
    excludedReasons: {
      missing_no_en_entry: 0,
      missing_no_gloss: 0,
      missing_all_junk: 0,
    },
    excludedWords: {
      missing_no_en_entry: [],
      missing_no_gloss: [],
      missing_all_junk: [],
    },
  };

  const entriesByShard = new Map();
  const seenOutputWords = new Set();
  const indexTuples = [];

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

      autoRecord = {
        id: `viwikt-${toSafeSlug(found.matchedVariant)}`,
        word: found.matchedVariant,
        ipa: primaryIpa,
        ...(ipaUk && ipaUk !== primaryIpa ? { ipaUk } : {}),
        level: lvl,
        senses: dedupSenses,
        source: {
          name: "Wiktionary tiếng Việt (kaikki.org) · CEFR-J 1.5",
          license: "CC BY-SA 4.0 (Wiktionary) · CEFR-J 1.5 (TUFS)",
          reviewStatus: "draft",
        },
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

    stats[lvl].included++;
    if (finalEntry.ipa) stats[lvl].withIpa++;
    if (finalEntry.senses.some((s) => s.exampleEn)) stats[lvl].withExample++;

    const shardKey = getShardKey(finalEntry.word);
    if (!entriesByShard.has(shardKey)) entriesByShard.set(shardKey, []);
    entriesByShard.get(shardKey).push(finalEntry);

    const primary = finalEntry.senses[0];
    indexTuples.push([
      finalEntry.word,
      finalEntry.level,
      primary?.partOfSpeech || "other",
      primary?.vietnamese || "",
      finalEntry.ipa || "",
      shardKey,
    ]);
  }

  // Tạo thư mục đầu ra sạch
  fs.rmSync(SHARDS_DIR, { recursive: true, force: true });
  fs.mkdirSync(SHARDS_DIR, { recursive: true });

  // Sắp xếp và ghi các shard
  let totalShardBytes = 0;
  let totalShardGzipBytes = 0;
  const shardSummary = {};

  for (const [shardKey, list] of [...entriesByShard.entries()].sort((a, b) =>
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

  // Sắp xếp và ghi chỉ mục nhẹ index.json
  indexTuples.sort((a, b) => a[0].localeCompare(b[0], "en"));
  const indexPayload = JSON.stringify({
    version: 1,
    levels: ["A1", "A2"],
    fields: ["word", "level", "pos", "vietnamese", "ipa", "shard"],
    count: indexTuples.length,
    items: indexTuples,
  });
  fs.writeFileSync(INDEX_PATH, indexPayload, "utf8");
  const indexBytes = Buffer.byteLength(indexPayload, "utf8");
  const indexGzipBytes = zlib.gzipSync(indexPayload, { level: 9 }).length;

  const meta = {
    generatedAt: new Date().toISOString(),
    levels: ["A1", "A2"],
    sources: {
      viwiktionary: "https://kaikki.org/viwiktionary/rawdata.html (dump 2026-10-02, extracted 2026-11-03)",
      cefrj: "https://github.com/openlanguageprofiles/olp-en-cefrj (CEFR-J Vocabulary Profile 1.5)",
      overrides: "scripts/dictionary/overrides-a1.csv",
    },
    counts: {
      A1: stats.A1,
      A2: stats.A2,
      totalCandidates: stats.A1.total + stats.A2.total,
      totalIncluded: stats.A1.included + stats.A2.included,
      totalExcluded: stats.A1.excluded + stats.A2.excluded,
    },
    excludedReasons: stats.excludedReasons,
    excludedWords: stats.excludedWords,
    sizes: {
      indexKB: formatKB(indexBytes),
      indexGzipKB: formatKB(indexGzipBytes),
      shardsCount: entriesByShard.size,
      shardsTotalKB: formatKB(totalShardBytes),
      shardsTotalGzipKB: formatKB(totalShardGzipBytes),
      totalKB: formatKB(indexBytes + totalShardBytes),
      totalGzipKB: formatKB(indexGzipBytes + totalShardGzipBytes),
    },
    shards: shardSummary,
  };

  fs.writeFileSync(META_PATH, JSON.stringify(meta, null, 2), "utf8");

  console.log("=== SINH DỮ LIỆU TỪ ĐIỂN TĨNH A1–A2 ===");
  console.log(`A1: đưa vào ${stats.A1.included}/${stats.A1.total} (loại ${stats.A1.excluded}, IPA: ${stats.A1.withIpa}, ví dụ: ${stats.A1.withExample}, override: ${stats.A1.manualOverride})`);
  console.log(`A2: đưa vào ${stats.A2.included}/${stats.A2.total} (loại ${stats.A2.excluded}, IPA: ${stats.A2.withIpa}, ví dụ: ${stats.A2.withExample}, override: ${stats.A2.manualOverride})`);
  console.log(`Tổng đưa vào: ${meta.counts.totalIncluded} | Tổng loại: ${meta.counts.totalExcluded}`, stats.excludedReasons);
  console.log(`Dung lượng index.json: ${meta.sizes.indexKB} KB (gzip: ${meta.sizes.indexGzipKB} KB)`);
  console.log(`Dung lượng ${meta.sizes.shardsCount} shards: ${meta.sizes.shardsTotalKB} KB (gzip: ${meta.sizes.shardsTotalGzipKB} KB)`);
  console.log(`Tổng cộng: ${meta.sizes.totalKB} KB (gzip: ${meta.sizes.totalGzipKB} KB)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
