#!/usr/bin/env node
/**
 * Xuất bảng duyệt nội dung từ điển cho giáo viên:
 *   - docs/dictionary-review.md  (dễ đọc trên điện thoại / GitHub, có ô tick)
 *   - docs/dictionary-review.csv (UTF-8 có BOM, mở trực tiếp bằng Excel / Google Sheets)
 *
 * Chỉ ĐỌC dữ liệu từ điển hiện có (không sửa bất kỳ file dữ liệu nào).
 * Kết quả hoàn toàn tất định (deterministic): chạy nhiều lần cho ra byte giống hệt nhau.
 *
 * Chạy: node scripts/dictionary/export-review-sheet.mjs
 */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();
const OVERRIDES_PATH = path.join(ROOT, "scripts/dictionary/overrides-a1.csv");
const MOCK_ENTRIES_PATH = path.join(ROOT, "src/components/dictionary/mock-entries.ts");
const SHARDS_DIR = path.join(ROOT, "public/data/dictionary/shards");
const OUT_MD_PATH = path.join(ROOT, "docs/dictionary-review.md");
const OUT_CSV_PATH = path.join(ROOT, "docs/dictionary-review.csv");

export const SAMPLE_SEED = 20261208;
export const CSV_HEADERS = [
  "STT",
  "Từ",
  "Loại từ",
  "Cấp",
  "IPA",
  "Nghĩa",
  "Ví dụ",
  "Nguồn",
  "Nghĩa đúng",
  "Ví dụ đúng",
  "Đã duyệt",
  "Ghi chú",
];

const POS_VI_MAP = {
  noun: "Danh từ",
  verb: "Động từ",
  "be-verb": "Động từ (to be)",
  "modal auxiliary": "Động từ khuyết thiếu",
  adjective: "Tính từ",
  "adjective/adverb": "Tính từ / Trạng từ",
  "adjective/noun": "Tính từ / Danh từ",
  adverb: "Trạng từ",
  phrase: "Cụm từ",
  preposition: "Giới từ",
  conjunction: "Liên từ",
  pronoun: "Đại từ",
  "determiner/pronoun": "Từ hạn định / Đại từ",
  interjection: "Thán từ",
  other: "Khác",
};

/** Parse một dòng CSV chuẩn RFC 4180. */
export function parseCsvLine(line) {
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

/** Escape một ô CSV an toàn cho Excel & Google Sheets. */
export function escapeCsvCell(value) {
  const str = String(value ?? "").replace(/\r?\n/g, " ");
  if (/[",]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatPosLabel(pos) {
  const cleaned = String(pos || "").trim();
  if (!cleaned) return "";
  return POS_VI_MAP[cleaned.toLowerCase()] ?? cleaned;
}

/** PRNG Mulberry32 cố định seed để chọn mẫu 60 từ hoàn toàn tất định. */
function createSeededRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function selectSeededSample(items, count, seed = SAMPLE_SEED) {
  const copy = [...items];
  const rng = createSeededRng(seed);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

/** Đọc 47 từ A1 trong scripts/dictionary/overrides-a1.csv. */
export function parseOverridesA1Csv(csvText) {
  const cleaned = String(csvText || "").replace(/^\uFEFF/, "");
  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const wordIdx = header.indexOf("word");
  const posIdx = header.indexOf("pos");
  const meaningIdx = header.indexOf("meaning");
  const reviewerIdx = header.indexOf("reviewer");
  const noteIdx = header.indexOf("note");

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const word = cols[wordIdx] || "";
    if (!word) continue;
    rows.push({
      word,
      pos: cols[posIdx] || "",
      meaning: cols[meaningIdx] || "",
      reviewer: cols[reviewerIdx] || "",
      note: cols[noteIdx] || "",
    });
  }
  return rows;
}

/** Đọc 23 từ mẫu từ src/components/dictionary/mock-entries.ts (không cần compiler ngoài). */
export function parseMockEntriesTs(tsText) {
  const startMarker = "export const MOCK_DICTIONARY_ENTRIES: DictionaryEntry[] = ";
  const startIdx = tsText.indexOf(startMarker);
  if (startIdx === -1) {
    throw new Error("Không tìm thấy MOCK_DICTIONARY_ENTRIES trong mock-entries.ts");
  }
  const arrayCode = tsText
    .slice(startIdx + startMarker.length)
    .trim()
    .replace(/;\s*$/, "");

  const sandbox = {
    DRAFT_SOURCE: {
      name: "TutorCraft Mẫu (tự soạn)",
      license: "Nội bộ dự án — nháp thử nghiệm",
      reviewStatus: "draft",
    },
  };
  const entries = vm.runInNewContext(`(${arrayCode})`, sandbox, { timeout: 1000 });
  if (!Array.isArray(entries)) {
    throw new Error("MOCK_DICTIONARY_ENTRIES không phải mảng hợp lệ");
  }
  return entries;
}

/** Đọc toàn bộ mục từ tĩnh A1–A2 trong public/data/dictionary/shards/*.json. */
export function loadAllStaticShardEntries(shardsDir = SHARDS_DIR) {
  const files = fs
    .readdirSync(shardsDir)
    .filter((f) => f.endsWith(".json"))
    .sort((a, b) => a.localeCompare(b, "en"));

  const all = [];
  for (const file of files) {
    const payload = JSON.parse(fs.readFileSync(path.join(shardsDir, file), "utf8"));
    if (Array.isArray(payload.entries)) {
      all.push(...payload.entries);
    }
  }
  all.sort((a, b) => a.word.localeCompare(b.word, "en"));
  return all;
}

function formatExamplePair(exampleEn, exampleVi) {
  const en = String(exampleEn || "").trim();
  const vi = String(exampleVi || "").trim();
  if (en && vi) return `${en} — ${vi}`;
  return en || vi || "";
}

function formatIpaPair(ipa, ipaUk) {
  const us = String(ipa || "").trim();
  const uk = String(ipaUk || "").trim();
  if (us && uk && us !== uk) return `US: ${us} | UK: ${uk}`;
  return us || uk || "";
}

/**
 * Kiểm tra dấu vết markup còn sót trong nghĩa hoặc ví dụ ("{{", "[[", "<", "&").
 */
export function detectMarkupArtifacts(text) {
  const s = String(text || "");
  const found = [];
  if (s.includes("{{")) found.push("{{");
  if (s.includes("[[")) found.push("[[");
  if (s.includes("<")) found.push("<");
  if (s.includes("&")) found.push("&");
  return found;
}

/**
 * Bộ đếm chất lượng tự động (dùng được cho cả dữ liệu thật lẫn dữ liệu thử nhỏ trong test).
 * Mỗi mục đầu vào có dạng: { word, pos, level, meaning, example, source }
 */
export function analyzeDictionaryQuality(entries) {
  let missingMeaning = 0;
  let missingPos = 0;
  let missingExample = 0;
  let longMeaningOver120 = 0;
  let hasMarkupCount = 0;

  const meaningGroups = new Map();

  for (const item of entries) {
    const meaning = String(item.meaning || "").trim();
    const pos = String(item.pos || "").trim();
    const example = String(item.example || "").trim();

    if (!meaning) missingMeaning++;
    if (!pos || pos.toLowerCase() === "other" || pos.toLowerCase() === "khác") {
      missingPos++;
    }
    if (!example) missingExample++;
    if (meaning.length > 120) longMeaningOver120++;

    const markupHits = [
      ...detectMarkupArtifacts(meaning),
      ...detectMarkupArtifacts(example),
    ];
    if (markupHits.length > 0) hasMarkupCount++;

    if (meaning) {
      const normMeaning = meaning
        .toLowerCase()
        .replace(/[.。]+$/g, "")
        .replace(/\s+/g, " ")
        .trim();
      if (normMeaning) {
        if (!meaningGroups.has(normMeaning)) {
          meaningGroups.set(normMeaning, []);
        }
        meaningGroups.get(normMeaning).push(item.word);
      }
    }
  }

  const duplicateMeaningGroups = [];
  const duplicateWordSet = new Set();
  for (const [normMeaning, words] of meaningGroups.entries()) {
    const uniqueWords = [...new Set(words.map((w) => String(w)))].sort((a, b) =>
      a.localeCompare(b, "en")
    );
    if (uniqueWords.length >= 2) {
      duplicateMeaningGroups.push({ meaning: normMeaning, words: uniqueWords });
      for (const w of uniqueWords) duplicateWordSet.add(w.toLowerCase());
    }
  }
  duplicateMeaningGroups.sort(
    (a, b) =>
      b.words.length - a.words.length || a.meaning.localeCompare(b.meaning, "vi")
  );

  // Chấm điểm mức độ đáng ngờ để chọn tối đa 10 mục đáng ngờ nhất
  const scoredSuspects = [];
  for (const item of entries) {
    const meaning = String(item.meaning || "").trim();
    const pos = String(item.pos || "").trim();
    const example = String(item.example || "").trim();
    const reasons = [];
    let severity = 0;

    if (!meaning) {
      reasons.push("thiếu nghĩa tiếng Việt");
      // Ưu tiên thấp hơn lỗi ẩn trong Wiktionary nếu là dòng override chủ đích đang chờ điền
      const isPendingOverride = String(item.source || "").includes("tự biên tập");
      severity += isPendingOverride ? 40 : 100;
    }

    const markupSet = new Set([
      ...detectMarkupArtifacts(meaning),
      ...detectMarkupArtifacts(example),
    ]);
    if (markupSet.size > 0) {
      reasons.push(`còn dấu vết markup (${[...markupSet].join(", ")})`);
      severity += 120;
    }

    if (meaning.length > 120) {
      reasons.push(`nghĩa quá dài (${meaning.length} ký tự > 120)`);
      severity += 90;
    }

    if (duplicateWordSet.has(String(item.word || "").toLowerCase())) {
      reasons.push("nghĩa trùng với từ khác");
      severity += 30;
    }

    if (!pos || pos.toLowerCase() === "other" || pos.toLowerCase() === "khác") {
      reasons.push("thiếu hoặc chưa rõ loại từ");
      severity += 15;
    }

    if (severity > 0) {
      if (!example) {
        reasons.push("thiếu ví dụ");
        severity += 5;
      }
      scoredSuspects.push({
        word: item.word,
        level: item.level || "",
        source: item.source || "",
        meaningPreview: meaning ? meaning.slice(0, 90) : "(trống)",
        reasons,
        severity,
      });
    }
  }

  scoredSuspects.sort(
    (a, b) => b.severity - a.severity || a.word.localeCompare(b.word, "en")
  );

  return {
    totalChecked: entries.length,
    missingMeaning,
    missingPos,
    missingExample,
    longMeaningOver120,
    hasMarkupCount,
    duplicateMeaningGroupCount: duplicateMeaningGroups.length,
    duplicateMeaningWordCount: duplicateWordSet.size,
    duplicateMeaningSamples: duplicateMeaningGroups.slice(0, 5),
    topSuspects: scoredSuspects.slice(0, 10),
  };
}

/** Xây dựng toàn bộ 3 mục A, B, C và báo cáo chất lượng D từ dữ liệu hiện có. */
export function buildReviewDataset(options = {}) {
  const overridesPath = options.overridesPath ?? OVERRIDES_PATH;
  const mockEntriesPath = options.mockEntriesPath ?? MOCK_ENTRIES_PATH;
  const shardsDir = options.shardsDir ?? SHARDS_DIR;

  const overrideRows = parseOverridesA1Csv(fs.readFileSync(overridesPath, "utf8"));
  const mockEntries = parseMockEntriesTs(fs.readFileSync(mockEntriesPath, "utf8"));
  const staticEntries = loadAllStaticShardEntries(shardsDir);

  const staticByWord = new Map();
  for (const e of staticEntries) {
    staticByWord.set(e.word.toLowerCase(), e);
  }

  // Mục A: 47 từ A1 tự biên tập (overrides-a1.csv)
  const sectionA = overrideRows.map((row) => {
    const staticHit = staticByWord.get(row.word.toLowerCase()) ?? null;
    const firstSense = staticHit?.senses?.[0] ?? null;
    return {
      word: row.word,
      pos: formatPosLabel(row.pos),
      rawPos: row.pos,
      level: "A1",
      ipa: staticHit ? formatIpaPair(staticHit.ipa, staticHit.ipaUk) : "",
      meaning: row.meaning,
      example: firstSense
        ? formatExamplePair(firstSense.exampleEn, firstSense.exampleVi)
        : "",
      source: "TutorCraft tự biên tập",
      initialNote: row.note,
    };
  });

  // Mục B: 23 từ mẫu (mock-entries.ts)
  const sectionB = mockEntries.map((entry) => {
    const first = entry.senses[0];
    const allVi = entry.senses.map((s) => s.vietnamese).filter(Boolean).join("; ");
    return {
      word: entry.word,
      pos: formatPosLabel(first?.partOfSpeech || ""),
      rawPos: first?.partOfSpeech || "",
      level: entry.level,
      ipa: formatIpaPair(entry.ipa, entry.ipaUk),
      meaning: allVi,
      example: first ? formatExamplePair(first.exampleEn, first.exampleVi) : "",
      source: "TutorCraft mẫu (tự soạn)",
      initialNote: "",
    };
  });

  // Mục C: mẫu 60 từ A1-A2 chọn cố định theo seed từ Wiktionary (30 A1 + 30 A2, không trùng A & B)
  const excludeSet = new Set([
    ...sectionA.map((x) => x.word.toLowerCase()),
    ...sectionB.map((x) => x.word.toLowerCase()),
  ]);

  const poolA1 = staticEntries.filter(
    (e) => e.level === "A1" && !excludeSet.has(e.word.toLowerCase())
  );
  const poolA2 = staticEntries.filter(
    (e) => e.level === "A2" && !excludeSet.has(e.word.toLowerCase())
  );

  const pickedA1 = selectSeededSample(poolA1, 30, SAMPLE_SEED);
  const pickedA2 = selectSeededSample(poolA2, 30, SAMPLE_SEED + 1);
  const sectionC = [...pickedA1, ...pickedA2]
    .sort(
      (a, b) =>
        (a.level === b.level ? 0 : a.level === "A1" ? -1 : 1) ||
        a.word.localeCompare(b.word, "en")
    )
    .map((entry) => {
      const first = entry.senses[0];
      return {
        word: entry.word,
        pos: formatPosLabel(first?.partOfSpeech || ""),
        rawPos: first?.partOfSpeech || "",
        level: entry.level,
        ipa: formatIpaPair(entry.ipa, entry.ipaUk),
        meaning: first?.vietnamese || "",
        example: first ? formatExamplePair(first.exampleEn, first.exampleVi) : "",
        source: "Wiktionary (CC BY-SA 4.0)",
        initialNote: "",
      };
    });

  // Mục D: báo cáo chất lượng tự động trên toàn bộ tập từ điển (A + B + toàn bộ Wiktionary còn lại)
  const qualityPoolMap = new Map();
  for (const item of sectionA) {
    qualityPoolMap.set(item.word.toLowerCase(), {
      word: item.word,
      pos: item.rawPos,
      level: item.level,
      meaning: item.meaning,
      example: item.example,
      source: item.source,
    });
  }
  for (const item of sectionB) {
    const k = item.word.toLowerCase();
    if (!qualityPoolMap.has(k)) {
      qualityPoolMap.set(k, {
        word: item.word,
        pos: item.rawPos,
        level: item.level,
        meaning: item.meaning,
        example: item.example,
        source: item.source,
      });
    }
  }
  for (const entry of staticEntries) {
    const k = entry.word.toLowerCase();
    if (!qualityPoolMap.has(k)) {
      const first = entry.senses[0];
      qualityPoolMap.set(k, {
        word: entry.word,
        pos: first?.partOfSpeech || "",
        level: entry.level,
        meaning: first?.vietnamese || "",
        example: first ? formatExamplePair(first.exampleEn, first.exampleVi) : "",
        source: "Wiktionary (CC BY-SA 4.0)",
      });
    }
  }

  const qualityReport = analyzeDictionaryQuality([...qualityPoolMap.values()]);

  return {
    sectionA,
    sectionB,
    sectionC,
    combinedRows: [...sectionA, ...sectionB, ...sectionC],
    qualityReport,
  };
}

function renderMarkdownItem(item, index) {
  const lines = [];
  lines.push(`### ${index}. ${item.word} (${item.level})`);
  lines.push(`- **Từ:** \`${item.word}\``);
  lines.push(`- **Loại từ:** ${item.pos || "(chưa rõ)"}`);
  lines.push(`- **Cấp:** ${item.level}`);
  lines.push(`- **IPA:** ${item.ipa || "(chưa có)"}`);
  lines.push(`- **Nghĩa tiếng Việt:** ${item.meaning || "(chưa điền)"}`);
  lines.push(`- **Ví dụ:** ${item.example || "(chưa có)"}`);
  lines.push(`- **Nguồn:** ${item.source}`);
  lines.push("- [ ] Nghĩa đúng");
  lines.push("- [ ] Ví dụ đúng");
  lines.push("- [ ] Đã duyệt");
  lines.push(`- **Ghi chú:** ${item.initialNote ? `*(${item.initialNote})* ` : ""}`);
  lines.push("");
  return lines.join("\n");
}

/** Sinh nội dung docs/dictionary-review.md (không in giờ hiện tại). */
export function buildReviewMarkdown(dataset) {
  const { sectionA, sectionB, sectionC, qualityReport } = dataset;
  const lines = [];

  lines.push("# Bảng duyệt nội dung Từ điển Anh–Việt (TutorCraft)");
  lines.push("");
  lines.push("## Hướng dẫn cho giáo viên");
  lines.push("1. Đọc từng mục từ theo thứ tự: kiểm tra **nghĩa tiếng Việt**, **loại từ**, **IPA** và **ví dụ** xem có tự nhiên, chính xác và phù hợp với học sinh hay không.");
  lines.push("2. Đánh dấu `[x]` vào 3 ô **Nghĩa đúng**, **Ví dụ đúng**, **Đã duyệt** nếu mục đạt yêu cầu; nếu cần sửa, để trống ô tương ứng.");
  lines.push("3. Viết nội dung cần chỉnh hoặc nghĩa đề xuất vào dòng **Ghi chú:** (nếu thích làm trên bảng tính, mở file `docs/dictionary-review.csv` bằng Google Sheets hoặc Excel).");
  lines.push("");
  lines.push(
    `**Phạm vi bảng duyệt:** ${sectionA.length + sectionB.length + sectionC.length} mục (Mục A: ${sectionA.length} từ A1 tự biên tập · Mục B: ${sectionB.length} từ mẫu · Mục C: ${sectionC.length} từ mẫu Wiktionary A1–A2 chọn cố định theo seed \`${SAMPLE_SEED}\`).`
  );
  lines.push("");

  lines.push("---");
  lines.push("");
  lines.push(`## Mục A · ${sectionA.length} từ A1 tự biên tập (overrides)`);
  lines.push("");
  sectionA.forEach((item, idx) => {
    lines.push(renderMarkdownItem(item, idx + 1));
  });

  lines.push("---");
  lines.push("");
  lines.push(`## Mục B · ${sectionB.length} từ mẫu hiện có`);
  lines.push("");
  sectionB.forEach((item, idx) => {
    lines.push(renderMarkdownItem(item, idx + 1));
  });

  lines.push("---");
  lines.push("");
  lines.push(`## Mục C · Mẫu ${sectionC.length} từ A1–A2 trích từ Wiktionary (seed ${SAMPLE_SEED})`);
  lines.push("");
  sectionC.forEach((item, idx) => {
    lines.push(renderMarkdownItem(item, idx + 1));
  });

  lines.push("---");
  lines.push("");
  lines.push("## Mục D · Báo cáo chất lượng tự động");
  lines.push("");
  lines.push(`Phạm vi quét: toàn bộ **${qualityReport.totalChecked} mục từ** (47 từ A1 overrides + 23 từ mẫu + các mục tĩnh A1–A2 còn lại từ Wiktionary).`);
  lines.push("");
  lines.push("| Tiêu chí kiểm tra | Số lượng |");
  lines.push("|---|---:|");
  lines.push(`| Thiếu nghĩa tiếng Việt | ${qualityReport.missingMeaning} |`);
  lines.push(`| Thiếu hoặc chưa rõ loại từ (\`other\` / trống) | ${qualityReport.missingPos} |`);
  lines.push(`| Thiếu câu ví dụ | ${qualityReport.missingExample} |`);
  lines.push(`| Nghĩa dài hơn 120 ký tự | ${qualityReport.longMeaningOver120} |`);
  lines.push(`| Còn dấu vết markup (\`{{\`, \`[[\`, \`<\`, \`&\`) | ${qualityReport.hasMarkupCount} |`);
  lines.push(
    `| Nghĩa trùng giữa nhiều từ | ${qualityReport.duplicateMeaningGroupCount} nhóm (${qualityReport.duplicateMeaningWordCount} từ) |`
  );
  lines.push("");

  lines.push("### Top 10 mục đáng ngờ nhất cần ưu tiên rà soát");
  lines.push("");
  if (qualityReport.topSuspects.length === 0) {
    lines.push("Không phát hiện mục đáng ngờ nào.");
  } else {
    lines.push("| # | Từ | Cấp | Nguồn | Lý do đáng ngờ |");
    lines.push("|---:|---|---|---|---|");
    qualityReport.topSuspects.forEach((s, idx) => {
      const reasons = s.reasons.join("; ").replace(/\|/g, "\\|");
      lines.push(
        `| ${idx + 1} | \`${s.word}\` | ${s.level} | ${s.source} | ${reasons} |`
      );
    });
  }
  lines.push("");

  return lines.join("\n");
}

/** Sinh nội dung docs/dictionary-review.csv (UTF-8 có BOM, gộp A+B+C, 3 cột tick để trống). */
export function buildReviewCsv(combinedRows) {
  const rows = [CSV_HEADERS.map(escapeCsvCell).join(",")];
  combinedRows.forEach((item, idx) => {
    rows.push(
      [
        idx + 1,
        item.word,
        item.pos,
        item.level,
        item.ipa,
        item.meaning,
        item.example,
        item.source,
        "", // Nghĩa đúng (để trống cho giáo viên tick)
        "", // Ví dụ đúng (để trống cho giáo viên tick)
        "", // Đã duyệt (để trống cho giáo viên tick)
        item.initialNote || "",
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  });
  return `\uFEFF${rows.join("\n")}\n`;
}

export function exportReviewFiles(options = {}) {
  const dataset = buildReviewDataset(options);
  const md = buildReviewMarkdown(dataset);
  const csv = buildReviewCsv(dataset.combinedRows);

  const mdPath = options.outMdPath ?? OUT_MD_PATH;
  const csvPath = options.outCsvPath ?? OUT_CSV_PATH;
  fs.mkdirSync(path.dirname(mdPath), { recursive: true });
  fs.writeFileSync(mdPath, md, "utf8");
  fs.writeFileSync(csvPath, csv, "utf8");

  return { dataset, md, csv };
}

function main() {
  const { dataset } = exportReviewFiles();
  const q = dataset.qualityReport;
  console.log("=== XUẤT BẢNG DUYỆT TỪ ĐIỂN ===");
  console.log(
    `Mục A: ${dataset.sectionA.length} | Mục B: ${dataset.sectionB.length} | Mục C: ${dataset.sectionC.length} | Tổng CSV: ${dataset.combinedRows.length}`
  );
  console.log("Báo cáo chất lượng (Mục D):", {
    totalChecked: q.totalChecked,
    missingMeaning: q.missingMeaning,
    missingPos: q.missingPos,
    missingExample: q.missingExample,
    longMeaningOver120: q.longMeaningOver120,
    hasMarkupCount: q.hasMarkupCount,
    duplicateMeaningGroupCount: q.duplicateMeaningGroupCount,
    duplicateMeaningWordCount: q.duplicateMeaningWordCount,
  });
  console.log("Top 10 mục đáng ngờ:");
  q.topSuspects.forEach((s, idx) => {
    console.log(`  ${idx + 1}. ${s.word} (${s.level}) [${s.source}]: ${s.reasons.join("; ")}`);
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
