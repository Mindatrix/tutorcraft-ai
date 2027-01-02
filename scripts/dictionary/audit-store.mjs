#!/usr/bin/env node
/**
 * Công cụ quét toàn bộ kho từ điển (Beginner, A1..C2) tìm lỗi ở 3 nhóm:
 *   - Nghĩa (meaning_empty, meaning_cross_ref, meaning_too_many, meaning_primary_secondary_clue)
 *   - Phiên âm (ipa_missing, ipa_no_slashes, ipa_invalid_chars)
 *   - Ví dụ (example_missing_en, example_missing_word, example_fragment, example_missing_vi)
 *
 * Đầu ra:
 *   - tmp/audit/report.md            : bảng tổng hợp lỗi theo cấp và theo loại (trước / sau khi áp lớp nội dung)
 *   - tmp/audit/queue-<cap>.json     : hàng đợi sửa cho beginner, a1, a2, b1, b2, c1, c2 (xếp nhiều lỗi trước)
 *
 * Cách chạy:
 *   node scripts/dictionary/audit-store.mjs --save-baseline   (lưu mốc trước khi áp lớp nội dung)
 *   node scripts/dictionary/audit-store.mjs                   (quét sau và so sánh với mốc trước nếu có)
 */

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const LEVELS_DIR = path.join(ROOT, "public/data/dictionary/levels");
const AUDIT_DIR = path.join(ROOT, "tmp/audit");
const BASELINE_PATH = path.join(AUDIT_DIR, "baseline-before.json");
const REPORT_PATH = path.join(AUDIT_DIR, "report.md");

const ALL_LEVELS = ["Beginner", "A1", "A2", "B1", "B2", "C1", "C2"];
const STATIC_LEVEL_FILES = ["a1", "a2", "b1", "b2", "c1", "c2"];

// Tái sử dụng hàm lemmatize sẵn có từ .test-build nếu đã biên dịch, hoặc fallback quy tắc cơ bản
function loadLemmatizeHelpers() {
  const builtPath = path.join(ROOT, ".test-build/src/components/dictionary/lemmatize.js");
  if (fs.existsSync(builtPath)) {
    const mod = require(builtPath);
    if (typeof mod.getLemmaCandidates === "function") {
      return {
        getLemmaCandidates: mod.getLemmaCandidates,
        cleanLookupQuery: mod.cleanLookupQuery,
      };
    }
  }
  return {
    cleanLookupQuery: (s) =>
      String(s || "")
        .replace(/[’‘]/g, "'")
        .trim()
        .replace(/^[\s.,!?;:"()[\]{}…—–-]+|[\s.,!?;:"()[\]{}…—–-]+$/g, "")
        .replace(/\s+/g, " ")
        .toLowerCase(),
    getLemmaCandidates: (w) => {
      const s = String(w || "").toLowerCase();
      const out = [];
      if (s.endsWith("ies") && s.length > 4) out.push(s.slice(0, -3) + "y");
      if (s.endsWith("es") && s.length > 3) out.push(s.slice(0, -2));
      if (s.endsWith("s") && s.length > 2) out.push(s.slice(0, -1));
      if (s.endsWith("ied") && s.length > 4) out.push(s.slice(0, -3) + "y");
      if (s.endsWith("ed") && s.length > 3) {
        out.push(s.slice(0, -2), s.slice(0, -1));
      }
      if (s.endsWith("ing") && s.length > 4) {
        out.push(s.slice(0, -3), s.slice(0, -3) + "e");
      }
      return out;
    },
  };
}

const { getLemmaCandidates, cleanLookupQuery } = loadLemmatizeHelpers();

// Đọc 23 từ mẫu từ .test-build nếu có (chủ yếu lấy 2 mục Beginner & 3 mục chỉ có ở mock)
function loadMockEntries() {
  const builtPath = path.join(ROOT, ".test-build/src/components/dictionary/mock-entries.js");
  if (fs.existsSync(builtPath)) {
    const mod = require(builtPath);
    if (Array.isArray(mod.MOCK_DICTIONARY_ENTRIES)) {
      return mod.MOCK_DICTIONARY_ENTRIES;
    }
  }
  return [];
}

const SECONDARY_CLUE_RE =
  /^\((?:từ cổ|từ lóng|tiếng lóng|thông tục|thổ ngữ|hiếm|nhiếp ảnh|giải phẫu|thực vật|động vật|sinh học|toán học|hóa học|vật lý|y học|dược học|quân sự|hàng hải|hàng không|tôn giáo|sử học|pháp lý|luật|kỹ thuật|cơ khí|điện|địa chất|thiên văn|ngôn ngữ học|văn học|âm nhạc|kiến trúc|nghĩa bóng|địa phương|cổ|lóng)/i;

const TRAILING_FRAGMENT_WORDS = new Set([
  "by",
  "a",
  "an",
  "the",
  "of",
  "to",
  "in",
  "on",
  "at",
  "for",
  "with",
  "from",
  "into",
  "onto",
  "about",
  "as",
  "or",
  "and",
  "but",
]);

// Ký tự hợp lệ trong chuỗi phiên âm IPA tiếng Anh
const VALID_IPA_RE =
  /^[/[\]\s,.;:'"()\-a-zA-Zɑɒɐæɓʙβɔɕçɗɖðʤəɘɚɛɜɝɞɟʄɡɠɢʛɦɧħɥʜɨɪʝɭɬɫɮʟɱɯɰŋɳɲɴøɵɸθœɶʘɹɺɾɻʀʁɽʂʃʈʧʉʊʋⱱʌɣɤʍχʎʏʑʐʒʔʡʕʢǀǁǂǃˈˌːˑ~̩̯̞̃͜͡ʰʷʲˠˤᵊ̥̬̤̰̺̻̹̜̟̠̈̽̚˞ʼ]+$/;

export function exampleContainsWordOrVariant(exampleEn, targetWord) {
  const normEx = cleanLookupQuery(exampleEn);
  const normTarget = cleanLookupQuery(targetWord);
  if (!normEx || !normTarget) return false;

  // Khớp nguyên văn (bỏ qua hoa thường, có ranh giới từ)
  const escapedTarget = normTarget.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`(^|[^a-z])${escapedTarget}([^a-z]|$)`, "i").test(normEx)) {
    return true;
  }

  const exTokens = normEx
    .split(/[^a-z']+/)
    .map((t) => t.replace(/^'+|'+$/g, ""))
    .filter(Boolean);

  // Tập các token và lemma của chúng trong câu ví dụ
  const exTokenAndLemmas = new Set();
  for (const tok of exTokens) {
    exTokenAndLemmas.add(tok);
    for (const lem of getLemmaCandidates(tok)) {
      exTokenAndLemmas.add(lem);
    }
    // Biến thể thêm 'k' sau đuôi '-c' (vd: frolicked/frolicking -> frolic, panicked -> panic)
    if (tok.endsWith("cked") && tok.length > 5) {
      exTokenAndLemmas.add(tok.slice(0, -3));
    }
    if (tok.endsWith("cking") && tok.length > 6) {
      exTokenAndLemmas.add(tok.slice(0, -4));
    }
  }

  // Trường hợp từ đơn
  if (!normTarget.includes(" ") && !normTarget.includes("-")) {
    if (exTokenAndLemmas.has(normTarget)) return true;
    // Trường hợp targetWord tự nó là biến thể (vd: better -> good)
    for (const tLem of getLemmaCandidates(normTarget)) {
      if (exTokenAndLemmas.has(tLem)) return true;
    }
    return false;
  }

  // Trường hợp cụm nhiều từ (vd: "make up one's mind", "get up", "look forward to")
  const targetTokens = normTarget
    .split(/[\s-]+/)
    .map((t) => t.replace(/^'+|'+$/g, ""))
    .filter((t) => t && t !== "one's" && t !== "someone" && t !== "something" && t !== "sb" && t !== "sth");

  if (targetTokens.length === 0) return false;
  // Mọi từ lõi trong cụm đều xuất hiện (nguyên dạng hoặc dạng biến thể) trong câu ví dụ
  return targetTokens.every((tt) => exTokenAndLemmas.has(tt));
}

export function auditEntry(entry) {
  const errors = [];
  const addErr = (code, detail) => {
    if (!errors.some((e) => e.code === code && e.detail === detail)) {
      errors.push({ code, detail });
    }
  };

  const senses = Array.isArray(entry.senses) ? entry.senses : [];

  // 1. NGHĨA
  if (senses.length === 0) {
    addErr("meaning_empty", "Không có nét nghĩa nào");
  } else {
    if (senses.length > 3) {
      addErr("meaning_too_many", `Có ${senses.length} nghĩa (> 3)`);
    }
    const firstVi = String(senses[0]?.vietnamese || "").trim();
    if (SECONDARY_CLUE_RE.test(firstVi)) {
      addErr("meaning_primary_secondary_clue", `Nghĩa đầu có dấu hiệu nghĩa phụ/chuyên ngành: ${firstVi.slice(0, 50)}`);
    }

    senses.forEach((s, idx) => {
      const vi = String(s?.vietnamese || "").trim();
      if (!vi) {
        addErr("meaning_empty", `Nghĩa #${idx + 1} rỗng`);
      } else if (
        /^xem\s+/i.test(vi) ||
        /phân\s*từ|phan\s*tu|quá\s*khứ\s*của|qua\s*khu\s*cua|dạng\s+quá\s+khứ|số\s+nhiều\s+của/i.test(vi)
      ) {
        addErr("meaning_cross_ref", `Nghĩa #${idx + 1} là dẫn chiếu/biến thể: ${vi.slice(0, 60)}`);
      }
    });
  }

  // 2. PHIÊN ÂM
  const ipa = String(entry.ipa || "").trim();
  if (!ipa) {
    addErr("ipa_missing", "Thiếu phiên âm IPA (US)");
  } else {
    if (!(ipa.startsWith("/") && ipa.endsWith("/"))) {
      addErr("ipa_no_slashes", `IPA không bọc trong dấu /.../: ${ipa}`);
    }
    if (!VALID_IPA_RE.test(ipa)) {
      addErr("ipa_invalid_chars", `IPA có ký tự lạ ngoài bảng IPA: ${ipa}`);
    }
    const suspiciousReasons = [];
    if (/[ːɜ]/.test(ipa)) suspiciousReasons.push("chứa ː hoặc ɜ");
    if (/^\/?\./.test(ipa)) suspiciousReasons.push("có dấu chấm ở đầu hoặc ngay sau /");
    if (ipa.includes("ɑɪ")) suspiciousReasons.push("chứa ɑɪ (nên là aɪ)");
    if (suspiciousReasons.length > 0) {
      addErr("ipa_us_suspicious", `IPA US đáng ngờ (${suspiciousReasons.join(", ")}): ${ipa}`);
    }
  }
  const ipaUk = String(entry.ipaUk || "").trim();
  if (ipaUk && !VALID_IPA_RE.test(ipaUk)) {
    addErr("ipa_invalid_chars", `IPA UK có ký tự lạ ngoài bảng IPA: ${ipaUk}`);
  }
  senses.forEach((s, idx) => {
    const sIpa = String(s?.ipa || "").trim();
    if (sIpa) {
      if (!(sIpa.startsWith("/") && sIpa.endsWith("/"))) {
        addErr("ipa_no_slashes", `Nghĩa #${idx + 1} IPA không bọc trong dấu /.../: ${sIpa}`);
      }
      if (!VALID_IPA_RE.test(sIpa)) {
        addErr("ipa_invalid_chars", `Nghĩa #${idx + 1} IPA có ký tự lạ ngoài bảng IPA: ${sIpa}`);
      }
      const sSuspicious = [];
      if (/[ːɜ]/.test(sIpa)) sSuspicious.push("chứa ː hoặc ɜ");
      if (/^\/?\./.test(sIpa)) sSuspicious.push("có dấu chấm ở đầu hoặc ngay sau /");
      if (sIpa.includes("ɑɪ")) sSuspicious.push("chứa ɑɪ (nên là aɪ)");
      if (sSuspicious.length > 0) {
        addErr("ipa_us_suspicious", `Nghĩa #${idx + 1} IPA US đáng ngờ (${sSuspicious.join(", ")}): ${sIpa}`);
      }
    }
    const sIpaUk = String(s?.ipaUk || "").trim();
    if (sIpaUk) {
      if (!(sIpaUk.startsWith("/") && sIpaUk.endsWith("/"))) {
        addErr("ipa_no_slashes", `Nghĩa #${idx + 1} IPA UK không bọc trong dấu /.../: ${sIpaUk}`);
      }
      if (!VALID_IPA_RE.test(sIpaUk)) {
        addErr("ipa_invalid_chars", `Nghĩa #${idx + 1} IPA UK có ký tự lạ ngoài bảng IPA: ${sIpaUk}`);
      }
    }
  });

  // 3. VÍ DỤ
  let missingEnCount = 0;
  let missingViCount = 0;
  let missingWordCount = 0;
  let fragmentCount = 0;

  senses.forEach((s, idx) => {
    const exEn = String(s?.exampleEn || "").trim();
    const exVi = String(s?.exampleVi || "").trim();
    if (!exEn) {
      missingEnCount++;
    } else {
      if (!exampleContainsWordOrVariant(exEn, entry.word)) {
        missingWordCount++;
      }
      const words = exEn
        .replace(/[.,!?;:"()[\]{}…]+$/g, "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      const lastWord = (words[words.length - 1] || "").toLowerCase().replace(/[^a-z]/g, "");
      if (words.length <= 4 || TRAILING_FRAGMENT_WORDS.has(lastWord)) {
        fragmentCount++;
      }
      if (!exVi) {
        missingViCount++;
      }
    }
    // Ghi nhận thêm nếu thiếu exampleVi ngay cả khi không có exampleEn? Chỉ tính thiếu exampleVi khi có exampleEn hoặc riêng
    if (!exEn && !exVi && idx === 0) {
      // Đã tính vào example_missing_en
    }
  });

  if (missingEnCount > 0) {
    addErr("example_missing_en", `${missingEnCount}/${senses.length} nghĩa thiếu ví dụ tiếng Anh`);
  }
  if (missingWordCount > 0) {
    addErr("example_missing_word", `${missingWordCount} ví dụ không chứa từ "${entry.word}" hay biến thể`);
  }
  if (fragmentCount > 0) {
    addErr("example_fragment", `${fragmentCount} ví dụ là câu cụt (1–4 từ hoặc kết thúc bằng giới/mạo từ)`);
  }
  if (missingViCount > 0) {
    addErr("example_missing_vi", `${missingViCount} ví dụ thiếu bản dịch tiếng Việt`);
  }

  return errors;
}

function loadCombinedStore() {
  const byWord = new Map();
  for (const lv of STATIC_LEVEL_FILES) {
    const fp = path.join(LEVELS_DIR, `${lv}.json`);
    if (!fs.existsSync(fp)) continue;
    const payload = JSON.parse(fs.readFileSync(fp, "utf8"));
    for (const entry of payload.entries || []) {
      byWord.set(entry.word.toLowerCase(), entry);
    }
  }
  for (const mockEntry of loadMockEntries()) {
    const key = mockEntry.word.toLowerCase();
    const existing = byWord.get(key);
    if (!existing || existing.source?.reviewStatus !== "reviewed") {
      byWord.set(key, mockEntry);
    }
  }
  return [...byWord.values()];
}

function runAudit() {
  const entries = loadCombinedStore();
  const byLevel = {};
  for (const lv of ALL_LEVELS) {
    byLevel[lv] = {
      total: 0,
      withAnyError: 0,
      meaningErrors: 0,
      ipaErrors: 0,
      exampleErrors: 0,
      ipaMissing: 0,
      exampleMissingEn: 0,
      byCode: {},
      queue: [],
    };
  }

  const totalByCode = {};

  for (const entry of entries) {
    const lv = ALL_LEVELS.includes(entry.level) ? entry.level : "A1";
    const bucket = byLevel[lv];
    bucket.total++;

    const errors = auditEntry(entry);
    if (errors.length === 0) continue;

    bucket.withAnyError++;
    const codes = new Set(errors.map((e) => e.code));
    if (
      codes.has("meaning_empty") ||
      codes.has("meaning_cross_ref") ||
      codes.has("meaning_too_many") ||
      codes.has("meaning_primary_secondary_clue")
    ) {
      bucket.meaningErrors++;
    }
    if (
      codes.has("ipa_missing") ||
      codes.has("ipa_no_slashes") ||
      codes.has("ipa_invalid_chars") ||
      codes.has("ipa_us_suspicious")
    ) {
      bucket.ipaErrors++;
    }
    if (codes.has("ipa_missing")) bucket.ipaMissing++;
    if (
      codes.has("example_missing_en") ||
      codes.has("example_missing_word") ||
      codes.has("example_fragment") ||
      codes.has("example_missing_vi")
    ) {
      bucket.exampleErrors++;
    }
    if (codes.has("example_missing_en")) bucket.exampleMissingEn++;

    for (const c of codes) {
      bucket.byCode[c] = (bucket.byCode[c] || 0) + 1;
      totalByCode[c] = (totalByCode[c] || 0) + 1;
    }

    bucket.queue.push({
      id: entry.id,
      word: entry.word,
      level: entry.level,
      current: {
        ipa: entry.ipa || "",
        ...(entry.ipaUk ? { ipaUk: entry.ipaUk } : {}),
        senses: entry.senses,
        source: entry.source,
        ...(entry.contentOrigin ? { contentOrigin: entry.contentOrigin } : {}),
      },
      errors,
    });
  }

  // Sắp xếp hàng đợi: mục nhiều lỗi trước, sau đó theo bảng chữ cái
  for (const lv of ALL_LEVELS) {
    byLevel[lv].queue.sort(
      (a, b) => b.errors.length - a.errors.length || a.word.localeCompare(b.word, "en")
    );
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    totalEntries: entries.length,
    totalWithAnyError: ALL_LEVELS.reduce((s, lv) => s + byLevel[lv].withAnyError, 0),
    totalIpaMissing: ALL_LEVELS.reduce((s, lv) => s + byLevel[lv].ipaMissing, 0),
    totalExampleMissingEn: ALL_LEVELS.reduce((s, lv) => s + byLevel[lv].exampleMissingEn, 0),
    byCode: totalByCode,
    byLevel: Object.fromEntries(
      ALL_LEVELS.map((lv) => {
        const b = byLevel[lv];
        return [
          lv,
          {
            total: b.total,
            withAnyError: b.withAnyError,
            meaningErrors: b.meaningErrors,
            ipaErrors: b.ipaErrors,
            exampleErrors: b.exampleErrors,
            ipaMissing: b.ipaMissing,
            exampleMissingEn: b.exampleMissingEn,
            byCode: b.byCode,
          },
        ];
      })
    ),
  };

  return { summary, byLevel };
}

function buildReportMarkdown(currentSummary, baselineSummary) {
  const lines = [];
  lines.push("# Báo cáo quét lỗi toàn kho Từ điển (Bước D03A)");
  lines.push("");
  lines.push(`- **Tổng số mục quét:** ${currentSummary.totalEntries.toLocaleString("en-US")} mục (Beginner + A1–C2)`);
  lines.push(`- **Tổng mục có ít nhất 1 lỗi:** ${currentSummary.totalWithAnyError.toLocaleString("en-US")}` +
    (baselineSummary ? ` (trước lớp nội dung: ${baselineSummary.totalWithAnyError.toLocaleString("en-US")})` : ""));
  lines.push(`- **Thiếu phiên âm IPA (US):** ${currentSummary.totalIpaMissing.toLocaleString("en-US")}` +
    (baselineSummary ? ` (trước: ${baselineSummary.totalIpaMissing.toLocaleString("en-US")})` : ""));
  lines.push(`- **Thiếu ví dụ tiếng Anh:** ${currentSummary.totalExampleMissingEn.toLocaleString("en-US")}` +
    (baselineSummary ? ` (trước: ${baselineSummary.totalExampleMissingEn.toLocaleString("en-US")})` : ""));
  lines.push("");

  lines.push("## 1. Bảng số mục có lỗi theo cấp độ (Trước → Sau khi áp lớp nội dung)");
  lines.push("");
  lines.push("| Cấp độ | Tổng mục | Có lỗi (Trước → Sau) | Lỗi nghĩa (Trước → Sau) | Lỗi IPA (Trước → Sau) | Lỗi ví dụ (Trước → Sau) | Thiếu IPA | Thiếu ví dụ EN |");
  lines.push("| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");

  const fmtDiff = (beforeVal, afterVal) =>
    baselineSummary ? `${beforeVal} → **${afterVal}**` : `**${afterVal}**`;

  for (const lv of ALL_LEVELS) {
    const cur = currentSummary.byLevel[lv];
    const prev = baselineSummary?.byLevel?.[lv];
    lines.push(
      `| **${lv}** | ${cur.total} | ${fmtDiff(prev?.withAnyError ?? cur.withAnyError, cur.withAnyError)} | ${fmtDiff(prev?.meaningErrors ?? cur.meaningErrors, cur.meaningErrors)} | ${fmtDiff(prev?.ipaErrors ?? cur.ipaErrors, cur.ipaErrors)} | ${fmtDiff(prev?.exampleErrors ?? cur.exampleErrors, cur.exampleErrors)} | ${cur.ipaMissing} | ${cur.exampleMissingEn} |`
    );
  }
  lines.push("");

  lines.push("## 2. Thống kê theo loại lỗi");
  lines.push("");
  lines.push("| Mã lỗi | Mô tả | Trước | Sau | Thay đổi |");
  lines.push("| :--- | :--- | ---: | ---: | ---: |");

  const ERROR_LABELS = [
    ["meaning_empty", "Nghĩa tiếng Việt rỗng"],
    ["meaning_cross_ref", "Nghĩa dẫn chiếu ('Xem ...', 'phân từ', 'quá khứ của')"],
    ["meaning_too_many", "Nhiều hơn 3 nét nghĩa"],
    ["meaning_primary_secondary_clue", "Nghĩa đầu có dấu hiệu nghĩa phụ/chuyên ngành (cần người xem)"],
    ["ipa_missing", "Thiếu phiên âm IPA (US)"],
    ["ipa_no_slashes", "IPA không bọc dấu /.../"],
    ["ipa_invalid_chars", "IPA có ký tự lạ ngoài bảng IPA"],
    ["ipa_us_suspicious", "IPA US đáng ngờ (chứa ː/ɜ, bắt đầu bằng '.', có '/.' hoặc 'ɑɪ')"],
    ["example_missing_en", "Nghĩa thiếu câu ví dụ tiếng Anh"],
    ["example_missing_word", "Câu ví dụ không chứa từ đang xét hoặc biến thể"],
    ["example_fragment", "Câu ví dụ cụt (1–4 từ hoặc kết thúc bằng giới/mạo từ)"],
    ["example_missing_vi", "Câu ví dụ thiếu bản dịch tiếng Việt"],
  ];

  for (const [code, label] of ERROR_LABELS) {
    const afterVal = currentSummary.byCode[code] || 0;
    const beforeVal = baselineSummary ? baselineSummary.byCode[code] || 0 : afterVal;
    const delta = afterVal - beforeVal;
    const deltaStr = delta === 0 ? "0" : delta > 0 ? `+${delta}` : `${delta}`;
    lines.push(`| \`${code}\` | ${label} | ${beforeVal} | **${afterVal}** | ${deltaStr} |`);
  }
  lines.push("");
  return lines.join("\n");
}

function main() {
  const saveBaseline = process.argv.includes("--save-baseline");
  fs.mkdirSync(AUDIT_DIR, { recursive: true });

  const { summary, byLevel } = runAudit();

  if (saveBaseline) {
    fs.writeFileSync(BASELINE_PATH, JSON.stringify(summary, null, 2) + "\n", "utf8");
    console.log(`Đã lưu mốc kiểm tra TRƯỚC lớp nội dung tại ${path.relative(ROOT, BASELINE_PATH)}`);
    console.log(`Tổng mục: ${summary.totalEntries} | Có lỗi: ${summary.totalWithAnyError} | Thiếu IPA: ${summary.totalIpaMissing} | Thiếu ví dụ EN: ${summary.totalExampleMissingEn}`);
    return;
  }

  let baseline = null;
  if (fs.existsSync(BASELINE_PATH)) {
    try {
      baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, "utf8"));
    } catch {
      baseline = null;
    }
  }

  for (const lv of ALL_LEVELS) {
    const queueFile = path.join(AUDIT_DIR, `queue-${lv.toLowerCase()}.json`);
    fs.writeFileSync(
      queueFile,
      JSON.stringify(
        {
          level: lv,
          totalInLevel: byLevel[lv].total,
          queuedCount: byLevel[lv].queue.length,
          items: byLevel[lv].queue,
        },
        null,
        2
      ) + "\n",
      "utf8"
    );
  }

  const md = buildReportMarkdown(summary, baseline);
  fs.writeFileSync(REPORT_PATH, md, "utf8");

  console.log(`Đã xuất báo cáo quét lỗi tại ${path.relative(ROOT, REPORT_PATH)} và 7 file tmp/audit/queue-*.json`);
  console.log(`Tổng mục: ${summary.totalEntries} | Có lỗi: ${summary.totalWithAnyError} | Thiếu IPA: ${summary.totalIpaMissing} | Thiếu ví dụ EN: ${summary.totalExampleMissingEn}`);
  for (const lv of ALL_LEVELS) {
    const b = summary.byLevel[lv];
    const p = baseline?.byLevel?.[lv];
    console.log(
      `  ${lv.padEnd(8)} total=${b.total} | anyErr: ${p ? `${p.withAnyError}->` : ""}${b.withAnyError} | mean: ${p ? `${p.meaningErrors}->` : ""}${b.meaningErrors} | ipa: ${p ? `${p.ipaErrors}->` : ""}${b.ipaErrors} | ex: ${p ? `${p.exampleErrors}->` : ""}${b.exampleErrors}`
    );
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
