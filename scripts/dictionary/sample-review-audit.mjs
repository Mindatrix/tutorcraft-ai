#!/usr/bin/env node
/**
 * Script đọc-chỉ kiểm tra tự động toàn bộ 9.282 mục từ điển tĩnh và lấy mẫu phân tầng 120 mục
 * để gia sư quyết định duyệt hàng loạt. KHÔNG sửa public/data/dictionary/** hay scripts/dictionary/content/**.
 *
 * Đầu ra:
 * - docs/dictionary-sample-review.md
 * - docs/dictionary-sample-review.csv
 * - docs/dictionary-sample-summary.md
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const LEVELS_DIR = path.join(ROOT, "public/data/dictionary/levels");
const DOCS_DIR = path.join(ROOT, "docs");
const SAMPLE_MD_PATH = path.join(DOCS_DIR, "dictionary-sample-review.md");
const SAMPLE_CSV_PATH = path.join(DOCS_DIR, "dictionary-sample-review.csv");
const SUMMARY_MD_PATH = path.join(DOCS_DIR, "dictionary-sample-summary.md");

const LEVEL_KEYS = ["a1", "a2", "b1", "b2", "c1", "c2"];
const SEED = 20261221;
const SAMPLE_PER_LEVEL = 20; // 6 cấp × 20 = 120 mục

// PRNG tuyến tính cố định (Mulberry32) để mẫu lặp lại hoàn toàn nhất quán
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

function shuffleWithRng(list, rng) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Kiểm tra IPA hợp lệ (bọc trong /.../ và chỉ dùng ký tự IPA chuẩn)
const VALID_IPA_CHARS = /^\/[a-zA-Zɑɒæɐɔəɚɛɜɝɪʊʌðθŋʃʒɹɾɫʔɡʍɱɳʰᵊˈˌːˑ\u0303\u031E\u0320\u0329\u032F\u0361.\s()'-]+\/$/;

function hasWeirdIpa(entry) {
  const ipa = String(entry.ipa || "").trim();
  const ipaUk = String(entry.ipaUk || "").trim();
  if (!ipa && !ipaUk) return "thiếu IPA";
  if (ipa && /ˈˈ|ˌˌ|ˈˌ|ˌˈ/.test(ipa)) return `IPA lặp dấu nhấn (${ipa})`;
  if (ipaUk && /ˈˈ|ˌˌ|ˈˌ|ˌˈ/.test(ipaUk)) return `IPA UK lặp dấu nhấn (${ipaUk})`;
  if (ipa && !VALID_IPA_CHARS.test(ipa)) return `IPA lạ (${ipa})`;
  if (ipaUk && !VALID_IPA_CHARS.test(ipaUk)) return `IPA UK lạ (${ipaUk})`;
  return null;
}

const STOP_WORDS = new Set([
  "a", "an", "the", "of", "to", "in", "on", "at", "for", "with", "by", "from",
  "be", "one's", "ones", "someone", "something", "sb", "sth", "...",
]);

const IRREGULAR_MAP = {
  be: ["am", "is", "are", "was", "were", "been", "being"],
  have: ["has", "had", "having"],
  do: ["does", "did", "done", "doing"],
  go: ["goes", "went", "gone", "going"],
  make: ["makes", "made", "making"],
  take: ["takes", "took", "taken", "taking"],
  get: ["gets", "got", "gotten", "getting"],
  give: ["gives", "gave", "given", "giving"],
  come: ["comes", "came", "coming"],
  see: ["sees", "saw", "seen", "seeing"],
  know: ["knows", "knew", "known"],
  think: ["thinks", "thought", "thinking"],
  find: ["finds", "found", "finding"],
  tell: ["tells", "told", "telling"],
  keep: ["keeps", "kept", "keeping"],
  let: ["lets", "letting"],
  put: ["puts", "putting"],
  run: ["runs", "ran", "running"],
  set: ["sets", "setting"],
  sit: ["sits", "sat", "sitting"],
  stand: ["stands", "stood", "standing"],
  lose: ["loses", "lost", "losing"],
  pay: ["pays", "paid", "paying"],
  meet: ["meets", "met", "meeting"],
  lead: ["leads", "led", "leading"],
  break: ["breaks", "broke", "broken", "breaking"],
  fall: ["falls", "fell", "fallen", "falling"],
  catch: ["catches", "caught", "catching"],
  bring: ["brings", "brought", "bringing"],
  hold: ["holds", "held", "holding"],
  draw: ["draws", "drew", "drawn", "drawing"],
  speak: ["speaks", "spoke", "spoken", "speaking"],
  write: ["writes", "wrote", "written", "writing"],
  spend: ["spends", "spent", "spending"],
  grow: ["grows", "grew", "grown", "growing"],
  feel: ["feels", "felt", "feeling"],
  leave: ["leaves", "left", "leaving"],
  cut: ["cuts", "cutting"],
  hit: ["hits", "hitting"],
  win: ["wins", "won", "winning"],
  buy: ["buys", "bought", "buying"],
  sell: ["sells", "sold", "selling"],
  send: ["sends", "sent", "sending"],
  build: ["builds", "built", "building"],
  eat: ["eats", "ate", "eaten", "eating"],
  drink: ["drinks", "drank", "drunk", "drinking"],
  sleep: ["sleeps", "slept", "sleeping"],
  wake: ["wakes", "woke", "woken", "waking"],
  wear: ["wears", "wore", "worn", "wearing"],
  begin: ["begins", "began", "begun", "beginning"],
  choose: ["chooses", "chose", "chosen", "choosing"],
  drive: ["drives", "drove", "driven", "driving"],
  fly: ["flies", "flew", "flown", "flying"],
  forget: ["forgets", "forgot", "forgotten", "forgetting"],
  hear: ["hears", "heard", "hearing"],
  hide: ["hides", "hid", "hidden", "hiding"],
  lend: ["lends", "lent", "lending"],
  lie: ["lies", "lay", "lain", "lying"],
  ride: ["rides", "rode", "ridden", "riding"],
  ring: ["rings", "rang", "rung", "ringing"],
  rise: ["rises", "rose", "risen", "rising"],
  say: ["says", "said", "saying"],
  shake: ["shakes", "shook", "shaken", "shaking"],
  show: ["shows", "showed", "shown", "showing"],
  shut: ["shuts", "shutting"],
  sing: ["sings", "sang", "sung", "singing"],
  sink: ["sinks", "sank", "sunk", "sinking"],
  steal: ["steals", "stole", "stolen", "stealing"],
  stick: ["sticks", "stuck", "sticking"],
  strike: ["strikes", "struck", "striking"],
  swim: ["swims", "swam", "swum", "swimming"],
  teach: ["teaches", "taught", "teaching"],
  tear: ["tears", "tore", "torn", "tearing"],
  throw: ["throws", "threw", "thrown", "throwing"],
  understand: ["understands", "understood", "understanding"],
  bite: ["bites", "bit", "bitten", "biting"],
  blow: ["blows", "blew", "blown", "blowing"],
  burn: ["burns", "burned", "burnt", "burning"],
  child: ["children"],
  man: ["men"],
  woman: ["women"],
  foot: ["feet"],
  tooth: ["teeth"],
  mouse: ["mice"],
  person: ["people"],
  good: ["better", "best"],
  bad: ["worse", "worst"],
  leaf: ["leaves"],
  goose: ["geese"],
  flee: ["flees", "fled", "fleeing"],
  outshine: ["outshines", "outshone", "outshining"],
  redo: ["redoes", "redid", "redone", "redoing"],
  stride: ["strides", "strode", "stridden", "striding"],
};

function buildWordVariants(token) {
  const w = token.toLowerCase();
  const variants = new Set([w]);
  if (IRREGULAR_MAP[w]) {
    for (const v of IRREGULAR_MAP[w]) variants.add(v);
  }
  variants.add(`${w}s`);
  variants.add(`${w}es`);
  variants.add(`${w}ed`);
  variants.add(`${w}d`);
  variants.add(`${w}ing`);
  variants.add(`${w}er`);
  variants.add(`${w}est`);
  if (w.endsWith("e") && w.length > 2) {
    const stem = w.slice(0, -1);
    variants.add(`${stem}ing`);
    variants.add(`${stem}ed`);
    variants.add(`${stem}er`);
    variants.add(`${stem}est`);
  }
  if (w.endsWith("y") && w.length > 2) {
    const stem = w.slice(0, -1);
    variants.add(`${stem}ies`);
    variants.add(`${stem}ied`);
    variants.add(`${stem}ier`);
    variants.add(`${stem}iest`);
  }
  if (w.length >= 3 && /[bcdfghjklmnpqrstvwxz]$/.test(w)) {
    const last = w[w.length - 1];
    variants.add(`${w}${last}ed`);
    variants.add(`${w}${last}ing`);
    variants.add(`${w}${last}er`);
    variants.add(`${w}${last}est`);
  }
  return variants;
}

function exampleContainsHeadword(word, exampleEn) {
  const exLower = String(exampleEn || "").toLowerCase();
  if (!exLower.trim()) return true; // xử lý riêng ở luật ví dụ rỗng
  const exWords = new Set(exLower.match(/[a-z]+(?:'[a-z]+)?/g) || []);
  const rawTokens = word
    .toLowerCase()
    .replace(/[’']/g, "'")
    .split(/[\s/-]+/)
    .filter(Boolean);

  const meaningful = rawTokens.filter((t) => !STOP_WORDS.has(t));
  const targetTokens = meaningful.length > 0 ? meaningful : rawTokens;

  if (targetTokens.length === 1) {
    const variants = buildWordVariants(targetTokens[0]);
    for (const v of variants) {
      if (exWords.has(v)) return true;
    }
    return exLower.includes(targetTokens[0]);
  }

  // Cụm nhiều từ: yêu cầu xuất hiện ít nhất các từ nội dung chính (>= 60% số từ nội dung)
  let matched = 0;
  for (const tok of targetTokens) {
    const variants = buildWordVariants(tok);
    let ok = false;
    for (const v of variants) {
      if (exWords.has(v)) {
        ok = true;
        break;
      }
    }
    if (ok) matched++;
  }
  return matched >= Math.max(1, Math.ceil(targetTokens.length * 0.6));
}

function isViIdenticalToEn(word, vi) {
  const cleanEn = String(word || "").trim().toLowerCase().replace(/[.!?,;:]+$/g, "");
  const cleanVi = String(vi || "").trim().toLowerCase().replace(/[.!?,;:]+$/g, "");
  if (!cleanEn || !cleanVi) return false;
  return cleanEn === cleanVi;
}

function hasNoteOrDraftArtifact(vi) {
  const s = String(vi || "").trim();
  if (!s) return false;
  return /(\[\[|\{\{|\bTODO\b|\bFIXME\b|chưa có|chưa điền|^xem\s+)/i.test(s);
}

function escapeMd(val) {
  return String(val ?? "")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ")
    .trim();
}

function escapeCsv(val) {
  const s = String(val ?? "").replace(/\r?\n/g, " ");
  if (/[",]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function main() {
  const allEntries = [];
  for (const lv of LEVEL_KEYS) {
    const filePath = path.join(LEVELS_DIR, `${lv}.json`);
    const payload = JSON.parse(fs.readFileSync(filePath, "utf8"));
    for (const entry of payload.entries) {
      allEntries.push(entry);
    }
  }

  // Đếm ví dụ trùng nhau giữa các mục từ khác nhau
  const exampleToEntryIds = new Map();
  for (const entry of allEntries) {
    const seenInEntry = new Set();
    for (const s of entry.senses || []) {
      const normEx = String(s.exampleEn || "").trim().toLowerCase().replace(/\s+/g, " ");
      if (!normEx) continue;
      if (seenInEntry.has(normEx)) continue;
      seenInEntry.add(normEx);
      if (!exampleToEntryIds.has(normEx)) exampleToEntryIds.set(normEx, []);
      exampleToEntryIds.get(normEx).push(entry.id);
    }
  }

  const RULE_LABELS = {
    missing_vi: "Thiếu nghĩa tiếng Việt",
    missing_or_weird_ipa: "Thiếu IPA hoặc IPA có ký tự lạ",
    missing_pos: "Thiếu từ loại (hoặc 'other')",
    example_missing_word: "Ví dụ không chứa từ khóa/biến thể",
    duplicate_example: "Ví dụ trùng nhau giữa các mục",
    vi_equals_en: "Nghĩa tiếng Việt trùng hoàn toàn tiếng Anh",
    empty_example_or_note: "Ví dụ rỗng hoặc có ghi chú/dẫn chiếu",
  };

  const ruleCounts = Object.fromEntries(Object.keys(RULE_LABELS).map((k) => [k, 0]));
  const ruleExamples = {};
  const byLevel = {};
  const byPos = {};
  const evaluated = [];

  for (const entry of allEntries) {
    const lv = entry.level || "UNKNOWN";
    const primaryPos = entry.senses?.[0]?.partOfSpeech || "missing";
    if (!byLevel[lv]) byLevel[lv] = { total: 0, flagged: 0, rules: {} };
    if (!byPos[primaryPos]) byPos[primaryPos] = { total: 0, flagged: 0, rules: {} };
    byLevel[lv].total++;
    byPos[primaryPos].total++;

    const warnings = [];
    const triggeredRules = new Set();
    const senses = Array.isArray(entry.senses) ? entry.senses : [];

    // 1. Thiếu nghĩa VI
    if (senses.length === 0 || senses.some((s) => !String(s.vietnamese || "").trim())) {
      triggeredRules.add("missing_vi");
      warnings.push("thiếu nghĩa VI");
    }

    // 2. Thiếu IPA hoặc IPA lạ
    const ipaIssue = hasWeirdIpa(entry);
    if (ipaIssue) {
      triggeredRules.add("missing_or_weird_ipa");
      warnings.push(ipaIssue);
    }

    // 3. Thiếu từ loại
    if (
      senses.length === 0 ||
      senses.some((s) => !String(s.partOfSpeech || "").trim() || s.partOfSpeech === "other")
    ) {
      triggeredRules.add("missing_pos");
      warnings.push("thiếu/khác từ loại");
    }

    // 4-7. Kiểm tra từng sense
    for (const s of senses) {
      const exEn = String(s.exampleEn || "").trim();
      const exVi = String(s.exampleVi || "").trim();
      const vi = String(s.vietnamese || "").trim();

      if (!exEn || !exVi) {
        triggeredRules.add("empty_example_or_note");
        warnings.push(!exEn ? "ví dụ EN rỗng" : "ví dụ VI rỗng");
      } else {
        if (!exampleContainsHeadword(entry.word, exEn)) {
          triggeredRules.add("example_missing_word");
          warnings.push("ví dụ không chứa từ khóa");
        }
        const normEx = exEn.toLowerCase().replace(/\s+/g, " ");
        const owners = exampleToEntryIds.get(normEx) || [];
        if (owners.length > 1) {
          triggeredRules.add("duplicate_example");
          warnings.push(`ví dụ trùng (${owners.length} mục)`);
        }
      }

      if (isViIdenticalToEn(entry.word, vi)) {
        triggeredRules.add("vi_equals_en");
        warnings.push("nghĩa VI trùng EN");
      }

      if (hasNoteOrDraftArtifact(vi)) {
        triggeredRules.add("empty_example_or_note");
        warnings.push("nghĩa có ghi chú/dẫn chiếu");
      }
    }

    const uniqueWarnings = [...new Set(warnings)];
    if (triggeredRules.size > 0) {
      byLevel[lv].flagged++;
      byPos[primaryPos].flagged++;
      for (const r of triggeredRules) {
        ruleCounts[r]++;
        byLevel[lv].rules[r] = (byLevel[lv].rules[r] || 0) + 1;
        byPos[primaryPos].rules[r] = (byPos[primaryPos].rules[r] || 0) + 1;
        if (!ruleExamples[r]) {
          ruleExamples[r] = {
            word: entry.word,
            level: lv,
            pos: primaryPos,
            detail: uniqueWarnings.join("; "),
          };
        }
      }
    }

    evaluated.push({
      entry,
      level: lv,
      pos: primaryPos,
      warnings: uniqueWarnings,
      ruleCount: triggeredRules.size,
      rules: [...triggeredRules],
    });
  }

  // VIỆC 2: Lấy mẫu phân tầng 120 mục (20 mỗi cấp A1..C2, chia đều theo loại từ bằng round-robin)
  const rng = createRng(SEED);
  const sample = [];
  const LEVEL_ORDER = ["A1", "A2", "B1", "B2", "C1", "C2"];

  for (const lv of LEVEL_ORDER) {
    const levelPool = evaluated.filter((x) => x.level === lv);
    const byPosBuckets = new Map();
    for (const item of levelPool) {
      if (!byPosBuckets.has(item.pos)) byPosBuckets.set(item.pos, []);
      byPosBuckets.get(item.pos).push(item);
    }
    const posKeys = [...byPosBuckets.keys()].sort();
    for (const k of posKeys) {
      byPosBuckets.set(k, shuffleWithRng(byPosBuckets.get(k), rng));
    }

    const picked = [];
    let guard = 0;
    while (picked.length < SAMPLE_PER_LEVEL && guard < 1000) {
      guard++;
      let progressed = false;
      for (const k of posKeys) {
        if (picked.length >= SAMPLE_PER_LEVEL) break;
        const bucket = byPosBuckets.get(k);
        if (bucket && bucket.length > 0) {
          picked.push(bucket.pop());
          progressed = true;
        }
      }
      if (!progressed) break;
    }
    sample.push(...picked);
  }

  // Xuất docs/dictionary-sample-review.md
  const mdLines = [
    "# Mẫu phân tầng 120 mục từ điển chờ gia sư rà soát",
    "",
    `- **Hạt giống cố định (seed):** \`${SEED}\` (20 mục mỗi cấp A1–C2, chia đều theo loại từ).`,
    "- **Cách dùng:** Đạt/Claude điền `Đúng` / `Sai` / `Chưa chắc` vào cột cuối để ước lượng chất lượng trước khi quyết định gỡ nhãn `chưa duyệt`.",
    "",
    "| # | Cấp | Từ | Loại từ | IPA | Nghĩa tiếng Việt | Ví dụ tiếng Anh | Cảnh báo tự động | Đúng / Sai / Chưa chắc |",
    "|---:|---|---|---|---|---|---|---|---|",
  ];

  const csvLines = [
    ["STT", "Cap", "Tu", "LoaiTu", "IPA", "NghiaVI", "ViDuEN", "CanhBaoTuDong", "DanhGia_Dung_Sai_ChuaChac"].join(","),
  ];

  sample.forEach((item, idx) => {
    const s0 = item.entry.senses?.[0] || {};
    const ipaText = [item.entry.ipa, item.entry.ipaUk ? `UK ${item.entry.ipaUk}` : ""]
      .filter(Boolean)
      .join(" / ");
    const warnText = item.warnings.length > 0 ? item.warnings.join("; ") : "—";

    mdLines.push(
      `| ${idx + 1} | ${item.level} | \`${escapeMd(item.entry.word)}\` | ${escapeMd(item.pos)} | ${escapeMd(ipaText || "(trống)")} | ${escapeMd(s0.vietnamese || "")} | ${escapeMd(s0.exampleEn || "")} | ${escapeMd(warnText)} |  |`,
    );

    csvLines.push(
      [
        idx + 1,
        item.level,
        item.entry.word,
        item.pos,
        ipaText,
        s0.vietnamese || "",
        s0.exampleEn || "",
        item.warnings.join("; "),
        "",
      ]
        .map(escapeCsv)
        .join(","),
    );
  });

  fs.writeFileSync(SAMPLE_MD_PATH, mdLines.join("\n") + "\n", "utf8");
  fs.writeFileSync(SAMPLE_CSV_PATH, csvLines.join("\n") + "\n", "utf8");

  // Top 20 mục đáng ngờ nhất (ưu tiên nhiều luật vi phạm nhất, rồi ưu tiên cấp thấp hơn / IPA / thiếu nghĩa)
  const severityWeight = (r) => {
    if (r === "missing_vi" || r === "vi_equals_en") return 5;
    if (r === "missing_or_weird_ipa") return 4;
    if (r === "empty_example_or_note" || r === "duplicate_example") return 3;
    if (r === "example_missing_word") return 2;
    return 1;
  };
  const top20 = [...evaluated]
    .filter((x) => x.ruleCount > 0)
    .sort((a, b) => {
      const scoreA = a.rules.reduce((s, r) => s + severityWeight(r), 0);
      const scoreB = b.rules.reduce((s, r) => s + severityWeight(r), 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      if (b.warnings.length !== a.warnings.length) return b.warnings.length - a.warnings.length;
      return a.entry.word.localeCompare(b.entry.word, "en");
    })
    .slice(0, 20);

  const totalFlagged = evaluated.filter((x) => x.ruleCount > 0).length;
  const pct = (n, d) => (d > 0 ? `${((n / d) * 100).toFixed(2)}%` : "0%");

  const sortedRules = Object.entries(ruleCounts).sort((a, b) => b[1] - a[1]);

  const summaryLines = [
    "# Tổng kết kiểm tra tự động & lấy mẫu duyệt từ điển (9.282 mục)",
    "",
    `- **Phạm vi:** Toàn bộ **${allEntries.length.toLocaleString("en-US")} mục** trong \`public/data/dictionary/levels/a1..c2.json\` (chỉ đọc, chưa đổi \`reviewStatus\`).`,
    `- **Tổng số mục có ít nhất 1 cảnh báo tự động:** **${totalFlagged}** / ${allEntries.length} (**${pct(totalFlagged, allEntries.length)}**).`,
    `- **File mẫu 120 mục (seed \`${SEED}\`):** [dictionary-sample-review.md](./dictionary-sample-review.md) và [dictionary-sample-review.csv](./dictionary-sample-review.csv).`,
    "",
    "## 1. Tỷ lệ mục vi phạm theo cấp độ CEFR",
    "",
    "| Cấp | Tổng mục | Có cảnh báo | Tỷ lệ cảnh báo | Thiếu/lạ IPA | Thiếu/khác từ loại | Ví dụ không chứa từ khóa | Ví dụ trùng | Nghĩa VI = EN | Ghi chú/rỗng |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
  ];

  for (const lv of LEVEL_ORDER) {
    const s = byLevel[lv] || { total: 0, flagged: 0, rules: {} };
    summaryLines.push(
      `| ${lv} | ${s.total} | ${s.flagged} | ${pct(s.flagged, s.total)} | ${s.rules.missing_or_weird_ipa || 0} | ${s.rules.missing_pos || 0} | ${s.rules.example_missing_word || 0} | ${s.rules.duplicate_example || 0} | ${s.rules.vi_equals_en || 0} | ${s.rules.empty_example_or_note || 0} |`,
    );
  }
  summaryLines.push(
    `| **Tổng** | **${allEntries.length}** | **${totalFlagged}** | **${pct(totalFlagged, allEntries.length)}** | **${ruleCounts.missing_or_weird_ipa}** | **${ruleCounts.missing_pos}** | **${ruleCounts.example_missing_word}** | **${ruleCounts.duplicate_example}** | **${ruleCounts.vi_equals_en}** | **${ruleCounts.empty_example_or_note}** |`,
    "",
    "## 2. Thống kê theo loại từ (từ loại chính)",
    "",
    "| Loại từ | Tổng mục | Có cảnh báo | Tỷ lệ cảnh báo |",
    "|---|---:|---:|---:|",
  );

  for (const [pos, s] of Object.entries(byPos).sort((a, b) => b[1].total - a[1].total)) {
    summaryLines.push(`| \`${pos}\` | ${s.total} | ${s.flagged} | ${pct(s.flagged, s.total)} |`);
  }

  summaryLines.push(
    "",
    "## 3. Phân bổ theo 7 quy tắc kiểm tra tự động",
    "",
    "| Quy tắc | Số mục | Tỷ lệ | Ví dụ tiêu biểu |",
    "|---|---:|---:|---|",
  );
  for (const [key, count] of sortedRules) {
    const ex = ruleExamples[key];
    const exStr = ex ? `\`${ex.word}\` (${ex.level}, ${ex.pos}) — ${ex.detail}` : "—";
    summaryLines.push(`| ${RULE_LABELS[key]} | ${count} | ${pct(count, allEntries.length)} | ${exStr} |`);
  }

  summaryLines.push(
    "",
    "## 4. Top 20 mục đáng ngờ nhất nên xem trước",
    "",
    "| # | Cấp | Từ | Loại từ | IPA | Nghĩa VI (rút gọn) | Cảnh báo |",
    "|---:|---|---|---|---|---|---|",
  );
  top20.forEach((item, idx) => {
    const s0 = item.entry.senses?.[0] || {};
    const viShort = String(s0.vietnamese || "").slice(0, 60);
    summaryLines.push(
      `| ${idx + 1} | ${item.level} | \`${escapeMd(item.entry.word)}\` | ${escapeMd(item.pos)} | ${escapeMd(item.entry.ipa || "(trống)")} | ${escapeMd(viShort)} | ${escapeMd(item.warnings.join("; "))} |`,
    );
  });

  // Đề xuất dựa trực tiếp trên tỷ lệ cảnh báo theo cấp độ
  const levelRates = LEVEL_ORDER.map((lv) => ({
    lv,
    rate: byLevel[lv] ? (byLevel[lv].flagged / byLevel[lv].total) * 100 : 0,
    flagged: byLevel[lv]?.flagged || 0,
    total: byLevel[lv]?.total || 0,
  })).sort((a, b) => a.rate - b.rate);

  const lowRisk = levelRates.filter((x) => x.rate < 3).map((x) => `${x.lv} (${x.rate.toFixed(2)}%)`);
  const medRisk = levelRates.filter((x) => x.rate >= 3 && x.rate < 8).map((x) => `${x.lv} (${x.rate.toFixed(2)}%)`);
  const highRisk = levelRates.filter((x) => x.rate >= 8).map((x) => `${x.lv} (${x.rate.toFixed(2)}%)`);

  summaryLines.push(
    "",
    "## 5. Đề xuất nhóm duyệt hàng loạt vs nhóm cần xem kỹ",
    "",
    `- **Nhóm ít cảnh báo (< 3% — có thể cân nhắc duyệt hàng loạt sau khi Đạt kiểm nhanh mẫu 120 mục):** ${lowRisk.length ? lowRisk.join(", ") : "chưa có cấp nào dưới 3%"}.`,
    `- **Nhóm cảnh báo trung bình (3% – < 8% — nên rà nhanh danh sách cảnh báo trước khi duyệt):** ${medRisk.length ? medRisk.join(", ") : "không có"}.`,
    `- **Nhóm cảnh báo cao (>= 8% — cần xem kỹ trước khi gỡ nhãn chưa duyệt):** ${highRisk.length ? highRisk.join(", ") : "không có"}.`,
    "- **Gợi ý quy trình an toàn:** Xử lý sạch các mục lỗi nặng ở Mục 4 (thiếu/lạ IPA, nghĩa VI trùng EN, ví dụ trùng) trước, rồi mới chốt gỡ nhãn `chưa duyệt` theo từng cấp độ thay vì gỡ đồng loạt toàn bộ 9.282 mục.",
  );

  fs.writeFileSync(SUMMARY_MD_PATH, summaryLines.join("\n") + "\n", "utf8");

  // In tóm tắt ngắn ra stdout
  console.log("=== HOÀN TẤT KIỂM TRA & LẤY MẪU 120 MỤC ===");
  console.log(`Tổng mục: ${allEntries.length} | Có cảnh báo: ${totalFlagged} (${pct(totalFlagged, allEntries.length)})`);
  for (const lv of LEVEL_ORDER) {
    const s = byLevel[lv];
    console.log(`  ${lv}: ${s.flagged}/${s.total} (${pct(s.flagged, s.total)})`);
  }
  console.log("Top 5 lỗi:");
  for (const [key, count] of sortedRules.slice(0, 5)) {
    const ex = ruleExamples[key];
    console.log(`  - ${RULE_LABELS[key]}: ${count} | VD: ${ex ? `${ex.word} (${ex.level})` : "—"}`);
  }
}

main();
