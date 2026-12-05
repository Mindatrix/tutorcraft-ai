#!/usr/bin/env node
/**
 * Khảo sát nguồn dữ liệu từ điển Anh–Việt (Kaikki viwiktionary + CEFR-J).
 *
 * Nguồn đầu vào (trong data-raw/, không commit):
 *   1. data-raw/raw-wiktextract-data.jsonl.gz
 *   2. data-raw/cefrj-vocabulary-profile-1.5.csv (A1–B2)
 *   3. data-raw/octanove-vocabulary-profile-c1c2-1.0.csv (C1–C2)
 *
 * Đầu ra:
 *   - In tóm tắt số liệu ra stdout
 *   - Ghi báo cáo JSON chi tiết vào data-raw/survey-summary.json
 *
 * Không dùng thư viện ngoài (chỉ dùng Node.js built-in modules).
 */

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import zlib from "node:zlib";

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, "data-raw");
const WIKT_PATH = path.join(RAW_DIR, "raw-wiktextract-data.jsonl.gz");
const CEFRJ_PATH = path.join(RAW_DIR, "cefrj-vocabulary-profile-1.5.csv");
const OCTANOVE_PATH = path.join(RAW_DIR, "octanove-vocabulary-profile-c1c2-1.0.csv");
const SUMMARY_OUT = path.join(RAW_DIR, "survey-summary.json");

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const LEVEL_RANK = Object.fromEntries(LEVELS.map((l, i) => [l, i]));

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
  if (headwordIdx === -1 || cefrIdx === -1) {
    throw new Error(`Thiếu cột headword/CEFR trong ${filePath}`);
  }

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const rawHeadword = cols[headwordIdx];
    const pos = posIdx >= 0 ? cols[posIdx] : "";
    const level = cols[cefrIdx];
    if (!rawHeadword || !LEVEL_RANK.hasOwnProperty(level)) continue;
    // Nhiều dòng có biến thể cách nhau bằng "/" (vd: "a.m./A.M./am/AM", "colour/color")
    const variants = rawHeadword
      .split("/")
      .map((v) => v.trim())
      .filter(Boolean);
    rows.push({
      rawHeadword,
      variants,
      pos,
      level,
      source: sourceName,
    });
  }
  return rows;
}

/** Chuẩn hóa key để tra cứu không phân biệt hoa thường. */
function normKey(str) {
  return str.trim().toLowerCase();
}

/** Phân loại tag IPA thành US / UK / other. */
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

/** Trích xuất nghĩa tiếng Việt từ danh sách senses. */
function extractSenses(rawSenses) {
  if (!Array.isArray(rawSenses)) return [];
  const out = [];
  for (const s of rawSenses) {
    const glosses = Array.isArray(s.glosses)
      ? s.glosses.map((g) => String(g).trim()).filter(Boolean)
      : [];
    const rawGlosses = Array.isArray(s.raw_glosses)
      ? s.raw_glosses.map((g) => String(g).trim()).filter(Boolean)
      : [];
    const chosen = glosses.length > 0 ? glosses : rawGlosses;
    if (chosen.length === 0) continue;

    const examples = Array.isArray(s.examples)
      ? s.examples
          .map((ex) => ({
            text: ex.text ? String(ex.text).trim() : "",
            translation: ex.translation ? String(ex.translation).trim() : "",
          }))
          .filter((ex) => ex.text)
      : [];

    out.push({
      glosses: chosen,
      tags: Array.isArray(s.tags) ? s.tags : [],
      examples,
    });
  }
  return out;
}

/** PRNG Mulberry32 cố định seed để mẫu 50 từ tái lập được. */
function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleArray(arr, count, rng) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

function formatMB(bytes) {
  return Number((bytes / (1024 * 1024)).toFixed(2));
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

  // Gom theo từ duy nhất (ưu tiên cấp độ thấp nhất nếu một từ có nhiều từ loại)
  const uniqueCefrWords = new Map();
  for (const row of allCefrRows) {
    const canonicalKey = normKey(row.rawHeadword);
    const existing = uniqueCefrWords.get(canonicalKey);
    if (!existing) {
      uniqueCefrWords.set(canonicalKey, {
        rawHeadword: row.rawHeadword,
        variants: row.variants,
        minLevel: row.level,
        levels: new Set([row.level]),
        poses: new Set(row.pos ? [row.pos] : []),
        sources: new Set([row.source]),
      });
    } else {
      existing.levels.add(row.level);
      if (row.pos) existing.poses.add(row.pos);
      existing.sources.add(row.source);
      if (LEVEL_RANK[row.level] < LEVEL_RANK[existing.minLevel]) {
        existing.minLevel = row.level;
      }
    }
  }

  // 2. Stream-parse raw-wiktextract-data.jsonl.gz
  const enEntriesByWord = new Map();
  let totalJsonlLines = 0;
  let totalUncompressedBytes = 0;
  let totalEnLines = 0;
  let totalEnLinesWithGloss = 0;

  const gunzip = zlib.createGunzip();
  gunzip.on("data", (chunk) => {
    totalUncompressedBytes += chunk.length;
  });

  const rl = readline.createInterface({
    input: fs.createReadStream(WIKT_PATH).pipe(gunzip),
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

    const senses = extractSenses(obj.senses);
    if (senses.length === 0) continue;
    totalEnLinesWithGloss++;

    const word = String(obj.word || "").trim();
    if (!word) continue;
    const key = normKey(word);

    let bucket = enEntriesByWord.get(key);
    if (!bucket) {
      bucket = {
        word,
        poses: new Set(),
        senses: [],
        ipaUs: new Set(),
        ipaUk: new Set(),
        ipaGeneral: new Set(),
        hasAudio: false,
      };
      enEntriesByWord.set(key, bucket);
    }

    if (obj.pos) bucket.poses.add(obj.pos);
    for (const s of senses) {
      bucket.senses.push({ pos: obj.pos || "", ...s });
    }

    if (Array.isArray(obj.sounds)) {
      for (const snd of obj.sounds) {
        if (snd.audio || snd.ogg_url || snd.mp3_url) {
          bucket.hasAudio = true;
        }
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

  // Hàm tra cứu một mục CEFR (hỗ trợ biến thể cách nhau bằng "/")
  function lookupCefrItem(variants) {
    for (const v of variants) {
      const hit = enEntriesByWord.get(normKey(v));
      if (hit) return { matchedVariant: v, entry: hit };
    }
    return null;
  }

  // 3. Thống kê theo dòng CSV (headword + pos) và theo từ duy nhất (minLevel)
  const rowStatsByLevel = Object.fromEntries(
    LEVELS.map((l) => [l, { total: 0, matched: 0 }])
  );
  for (const row of allCefrRows) {
    rowStatsByLevel[row.level].total++;
    if (lookupCefrItem(row.variants)) {
      rowStatsByLevel[row.level].matched++;
    }
  }

  const uniqueStatsByLevel = Object.fromEntries(
    LEVELS.map((l) => [
      l,
      {
        total: 0,
        matched: 0,
        missingSamples: [],
        ipa: {
          any: 0,
          bothUsUk: 0,
          usOnly: 0,
          ukOnly: 0,
          generalOnly: 0,
          none: 0,
          hasUs: 0,
          hasUk: 0,
          hasAudio: 0,
        },
      },
    ])
  );

  const matchedCefrRecords = [];
  const matchedByLevel = Object.fromEntries(LEVELS.map((l) => [l, []]));

  for (const item of uniqueCefrWords.values()) {
    const lvl = item.minLevel;
    const stat = uniqueStatsByLevel[lvl];
    stat.total++;

    const found = lookupCefrItem(item.variants);
    if (!found) {
      if (stat.missingSamples.length < 15) {
        stat.missingSamples.push(item.rawHeadword);
      }
      continue;
    }

    stat.matched++;
    const { entry, matchedVariant } = found;
    const hasUs = entry.ipaUs.size > 0;
    const hasUk = entry.ipaUk.size > 0;
    const hasGen = entry.ipaGeneral.size > 0;
    const hasAny = hasUs || hasUk || hasGen;

    if (hasAny) stat.ipa.any++;
    if (hasUs) stat.ipa.hasUs++;
    if (hasUk) stat.ipa.hasUk++;
    if (hasUs && hasUk) stat.ipa.bothUsUk++;
    else if (hasUs) stat.ipa.usOnly++;
    else if (hasUk) stat.ipa.ukOnly++;
    else if (hasGen) stat.ipa.generalOnly++;
    else stat.ipa.none++;
    if (entry.hasAudio) stat.ipa.hasAudio++;

    const compactRecord = {
      word: matchedVariant,
      cefr: lvl,
      cefrLevels: [...item.levels].sort((a, b) => LEVEL_RANK[a] - LEVEL_RANK[b]),
      pos: [...entry.poses],
      ipa: {
        us: [...entry.ipaUs][0] || null,
        uk: [...entry.ipaUk][0] || null,
        general: [...entry.ipaGeneral][0] || null,
      },
      senses: entry.senses.slice(0, 5).map((s) => ({
        pos: s.pos,
        gloss: s.glosses[0],
        example: s.examples[0] || null,
      })),
    };

    matchedCefrRecords.push(compactRecord);
    matchedByLevel[lvl].push(compactRecord);
  }

  // 4. Ước tính dung lượng dữ liệu
  const rawGzBytes = fs.statSync(WIKT_PATH).size;
  const cefrjCsvBytes = fs.statSync(CEFRJ_PATH).size;
  const octanoveCsvBytes = fs.statSync(OCTANOVE_PATH).size;

  const matchedCefrJson = JSON.stringify(matchedCefrRecords);
  const matchedCefrJsonBytes = Buffer.byteLength(matchedCefrJson, "utf8");
  const matchedCefrGzipBytes = zlib.gzipSync(matchedCefrJson, { level: 9 }).length;

  // Ước tính toàn bộ tập EN-VI thu gọn (mỗi từ tối đa 5 nghĩa)
  const allEnCompact = [];
  for (const entry of enEntriesByWord.values()) {
    allEnCompact.push({
      w: entry.word,
      p: [...entry.poses],
      iu: [...entry.ipaUs][0] || undefined,
      ik: [...entry.ipaUk][0] || undefined,
      ig: [...entry.ipaGeneral][0] || undefined,
      s: entry.senses.slice(0, 5).map((s) => s.glosses[0]),
    });
  }
  const allEnJson = JSON.stringify(allEnCompact);
  const allEnJsonBytes = Buffer.byteLength(allEnJson, "utf8");
  const allEnGzipBytes = zlib.gzipSync(allEnJson, { level: 9 }).length;

  // 5. Chọn 50 mục ngẫu nhiên phân tầng theo A1–C2 (9+9+9+9+7+7 = 50)
  const rng = createRng(20261205);
  const quotas = { A1: 9, A2: 9, B1: 9, B2: 9, C1: 7, C2: 7 };
  const sample50 = [];
  for (const lvl of LEVELS) {
    const picked = sampleArray(matchedByLevel[lvl], quotas[lvl], rng);
    sample50.push(...picked);
  }

  // Tổng hợp IPA toàn tập CEFR-J (A1–C2) và A1–B2
  function sumIpa(levels) {
    const acc = {
      total: 0,
      matched: 0,
      any: 0,
      bothUsUk: 0,
      usOnly: 0,
      ukOnly: 0,
      generalOnly: 0,
      none: 0,
      hasUs: 0,
      hasUk: 0,
      hasAudio: 0,
    };
    for (const l of levels) {
      const s = uniqueStatsByLevel[l];
      acc.total += s.total;
      acc.matched += s.matched;
      for (const k of Object.keys(s.ipa)) {
        acc[k] += s.ipa[k];
      }
    }
    return acc;
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    rawStats: {
      rawGzBytes,
      rawGzMB: formatMB(rawGzBytes),
      uncompressedBytes: totalUncompressedBytes,
      uncompressedMB: formatMB(totalUncompressedBytes),
      cefrjCsvBytes,
      octanoveCsvBytes,
      totalJsonlLines,
      totalEnLines,
      totalEnLinesWithGloss,
      uniqueEnWordsWithGloss: enEntriesByWord.size,
    },
    cefrRowCounts: {
      cefrj15Rows: cefrjRows.length,
      octanove10Rows: octanoveRows.length,
      totalRows: allCefrRows.length,
      uniqueWords: uniqueCefrWords.size,
      rowStatsByLevel,
    },
    uniqueStatsByLevel,
    totals: {
      a1ToB2: sumIpa(["A1", "A2", "B1", "B2"]),
      c1ToC2: sumIpa(["C1", "C2"]),
      allA1ToC2: sumIpa(LEVELS),
    },
    sizeEstimates: {
      cefrMatchedWords: matchedCefrRecords.length,
      cefrMatchedJsonBytes: matchedCefrJsonBytes,
      cefrMatchedJsonMB: formatMB(matchedCefrJsonBytes),
      cefrMatchedGzipBytes: matchedCefrGzipBytes,
      cefrMatchedGzipMB: formatMB(matchedCefrGzipBytes),
      allEnCompactWords: allEnCompact.length,
      allEnJsonBytes,
      allEnJsonMB: formatMB(allEnJsonBytes),
      allEnGzipBytes,
      allEnGzipMB: formatMB(allEnGzipBytes),
    },
    sample50,
  };

  fs.writeFileSync(SUMMARY_OUT, JSON.stringify(summary, null, 2), "utf8");

  console.log("=== TÓM TẮT KHẢO SÁT DỮ LIỆU TỪ ĐIỂN ===");
  console.log("Raw JSONL.gz:", summary.rawStats.rawGzMB, "MB -> giải nén:", summary.rawStats.uncompressedMB, "MB");
  console.log("Tổng dòng JSONL:", totalJsonlLines, "| Dòng EN:", totalEnLines, "| EN có nghĩa VI:", totalEnLinesWithGloss, "| Từ EN duy nhất có nghĩa VI:", enEntriesByWord.size);
  console.log("\nTỉ lệ phủ CEFR-J (từ duy nhất theo cấp thấp nhất):");
  for (const l of LEVELS) {
    const s = uniqueStatsByLevel[l];
    const pct = ((s.matched / s.total) * 100).toFixed(1);
    const ipaPct = s.matched ? ((s.ipa.any / s.matched) * 100).toFixed(1) : "0.0";
    const bothPct = s.matched ? ((s.ipa.bothUsUk / s.matched) * 100).toFixed(1) : "0.0";
    console.log(
      `  ${l}: ${s.matched}/${s.total} (${pct}%) | IPA bất kỳ: ${s.ipa.any} (${ipaPct}%) | US: ${s.ipa.hasUs} | UK: ${s.ipa.hasUk} | Cả US&UK: ${s.ipa.bothUsUk} (${bothPct}%) | Chung: ${s.ipa.generalOnly} | Thiếu IPA: ${s.ipa.none}`
    );
  }
  const all = summary.totals.allA1ToC2;
  console.log(
    `  TỔNG A1-C2: ${all.matched}/${all.total} (${((all.matched / all.total) * 100).toFixed(1)}%) | IPA bất kỳ: ${all.any} (${((all.any / all.matched) * 100).toFixed(1)}%) | Cả US&UK: ${all.bothUsUk} (${((all.bothUsUk / all.matched) * 100).toFixed(1)}%)`
  );
  console.log("\nDung lượng ước tính:");
  console.log(`  Tập CEFR A1-C2 (${summary.sizeEstimates.cefrMatchedWords} từ): JSON ${summary.sizeEstimates.cefrMatchedJsonMB} MB | gzip -9: ${summary.sizeEstimates.cefrMatchedGzipMB} MB`);
  console.log(`  Toàn bộ EN-VI (${summary.sizeEstimates.allEnCompactWords} từ): JSON ${summary.sizeEstimates.allEnJsonMB} MB | gzip -9: ${summary.sizeEstimates.allEnGzipMB} MB`);
  console.log("\nĐã ghi chi tiết tại:", path.relative(ROOT, SUMMARY_OUT));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
