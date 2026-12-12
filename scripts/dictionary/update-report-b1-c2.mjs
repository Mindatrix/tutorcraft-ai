#!/usr/bin/env node
/**
 * Cập nhật docs/dictionary-data-report.md từ dữ liệu đã sinh trong public/data/dictionary/:
 *   - Thống kê số từ theo từng cấp A1, A2, B1, B2, C1, C2 (kèm IPA US/UK, ví dụ, dung lượng).
 *   - Xuất 50 mục ngẫu nhiên (seed cố định, tái lập 100%) cho MỖI cấp B1, B2, C1, C2 để gia sư duyệt.
 *
 * Chạy: node scripts/dictionary/update-report-b1-c2.mjs
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const DICT_DIR = path.join(ROOT, "public/data/dictionary");
const META_PATH = path.join(DICT_DIR, "meta.json");
const LEVELS_DIR = path.join(DICT_DIR, "levels");
const REPORT_PATH = path.join(ROOT, "docs/dictionary-data-report.md");

const ALL_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const REVIEW_LEVELS = ["B1", "B2", "C1", "C2"];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleDeterministic(items, count, seed) {
  const arr = [...items];
  const rand = mulberry32(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, Math.min(count, arr.length));
}

function escMd(text) {
  return String(text || "")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ")
    .trim();
}

function formatIpaCell(entry) {
  const parts = [];
  if (entry.ipa) parts.push(`US/Chung: \`${escMd(entry.ipa)}\``);
  if (entry.ipaUk) parts.push(`UK: \`${escMd(entry.ipaUk)}\``);
  return parts.length > 0 ? parts.join(" · ") : "—";
}

function main() {
  if (!fs.existsSync(META_PATH)) {
    throw new Error(`Không tìm thấy ${META_PATH}. Hãy chạy build-static-dictionary.mjs trước.`);
  }
  const meta = JSON.parse(fs.readFileSync(META_PATH, "utf8"));

  const lines = [];
  lines.push("# Báo cáo dữ liệu Từ điển Anh–Việt (A1–C2 · viwiktionary + CEFR-J / Octanove)");
  lines.push("");
  lines.push("Ngày cập nhật: `2026-12-10`  ");
  lines.push("Script sinh dữ liệu: [`scripts/dictionary/build-static-dictionary.mjs`](../scripts/dictionary/build-static-dictionary.mjs)  ");
  lines.push("Script sinh báo cáo: [`scripts/dictionary/update-report-b1-c2.mjs`](../scripts/dictionary/update-report-b1-c2.mjs)  ");
  lines.push("Dữ liệu thô: lưu cục bộ trong `data-raw/` (nằm trong `.gitignore`, không commit).");
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("## 1. Nguồn dữ liệu & Giấy phép (từ 2 nguồn được phép)");
  lines.push("");
  lines.push("1. **Wiktionary tiếng Việt qua Kaikki.org (`viwiktionary`)**: `https://kaikki.org/viwiktionary/rawdata.html` (`raw-wiktextract-data.jsonl.gz`, dump `2026-10-02`, trích xuất `2026-11-03`). Giấy phép **CC BY-SA 4.0** (`https://creativecommons.org/licenses/by-sa/4.0/`).");
  lines.push("2. **Open Language Profiles — CEFR-J & Octanove (`olp-en-cefrj`)**: `https://github.com/openlanguageprofiles/olp-en-cefrj`");
  lines.push("   - `cefrj-vocabulary-profile-1.5.csv` (A1–B2): bản quyền Tono Laboratory (TUFS), dùng miễn phí cho nghiên cứu & thương mại khi ghi công đúng chuẩn.");
  lines.push("   - `octanove-vocabulary-profile-c1c2-1.0.csv` (C1–C2): giấy phép **CC BY-SA 4.0**.");
  lines.push("");
  lines.push("Quy tắc lọc dữ liệu:");
  lines.push("- Chỉ giữ mục tiếng Anh có **nghĩa tiếng Việt sạch** (đã lọc rác: chỉ dấu câu, lỗi `Nhuấy &.`, raw wiki markup) và có **cấp độ CEFR-J / Octanove**.");
  lines.push("- Khi một từ xuất hiện ở nhiều cấp, giữ cấp CEFR thấp nhất.");
  lines.push("- Giữ **IPA US và UK** nếu có trong nguồn; thiếu thì để trống (`\"\"`), **không tự bịa**.");
  lines.push("- Lưu tĩnh trong `public/data/dictionary/levels/<a1..c2>.json` (chia theo cấp để tải theo nhu cầu) kèm chỉ mục nhẹ `public/data/dictionary/index.json` và giữ lại `public/data/dictionary/shards/*.json` cho tập A1–A2 để tương thích ngược.");
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("## 2. Số lượng từ và dung lượng theo từng cấp độ (A1–C2)");
  lines.push("");
  lines.push("| Cấp độ | Nguồn cấp | Tổng từ duy nhất | Đưa vào từ điển | Tỉ lệ phủ | Bị loại | Có IPA (tổng) | Có IPA US | Có IPA UK | Có ví dụ | File tĩnh | Dung lượng (gốc / gzip) |");
  lines.push("| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- | ---: |");

  let sumTotal = 0;
  let sumInc = 0;
  let sumEx = 0;
  let sumIpa = 0;
  let sumUs = 0;
  let sumUk = 0;
  let sumExmp = 0;

  for (const lv of ALL_LEVELS) {
    const s = meta.counts[lv];
    const f = meta.levelFiles[lv];
    const src = lv === "C1" || lv === "C2" ? "Octanove 1.0" : "CEFR-J 1.5";
    const pct = s.total > 0 ? ((s.included / s.total) * 100).toFixed(1) : "0.0";
    sumTotal += s.total;
    sumInc += s.included;
    sumEx += s.excluded;
    sumIpa += s.withIpa;
    sumUs += s.withIpaUs;
    sumUk += s.withIpaUk;
    sumExmp += s.withExample;
    lines.push(
      `| **${lv}** | ${src} | ${s.total.toLocaleString("en-US")} | **${s.included.toLocaleString("en-US")}** | ${pct}% | ${s.excluded} | ${s.withIpa.toLocaleString("en-US")} | ${s.withIpaUs.toLocaleString("en-US")} | ${s.withIpaUk.toLocaleString("en-US")} | ${s.withExample.toLocaleString("en-US")} | \`${f.file}\` | ${f.kb} KB / **${f.gzipKb} KB** |`
    );
  }

  const totalPct = sumTotal > 0 ? ((sumInc / sumTotal) * 100).toFixed(1) : "0.0";
  lines.push(
    `| **TỔNG A1–C2** | **Cả 2 nguồn** | **${sumTotal.toLocaleString("en-US")}** | **${sumInc.toLocaleString("en-US")}** | **${totalPct}%** | **${sumEx}** | **${sumIpa.toLocaleString("en-US")}** | **${sumUs.toLocaleString("en-US")}** | **${sumUk.toLocaleString("en-US")}** | **${sumExmp.toLocaleString("en-US")}** | 6 file \`levels/\` | ${meta.sizes.levelsTotalKB} KB / **${meta.sizes.levelsTotalGzipKB} KB** |`
  );
  lines.push("");
  lines.push(`- **Chỉ mục nhẹ \`index.json\`**: ${meta.sizes.indexKB} KB (gzip: **${meta.sizes.indexGzipKB} KB**) cho toàn bộ **${sumInc.toLocaleString("en-US")} từ** (cộng thêm 23 từ mẫu đã biên tập sẵn trong ứng dụng).`);
  lines.push(`- **Lý do bị loại (${sumEx} mục)**: không có mục tiếng Anh trong \`viwiktionary\` (${meta.excludedReasons.missing_no_en_entry}), lỗi \`no-gloss\` (${meta.excludedReasons.missing_no_gloss}), toàn nghĩa rác sau lọc (${meta.excludedReasons.missing_all_junk}).`);
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("## 3. Mẫu 50 mục ngẫu nhiên mỗi cấp B1, B2, C1, C2 để gia sư duyệt");
  lines.push("");
  lines.push("Mỗi cấp lấy ngẫu nhiên đúng **50 mục** bằng hạt giống cố định (tái lập được 100%), giữ nguyên nghĩa và IPA trích từ nguồn (thiếu IPA ghi `—`, không tự bịa).");
  lines.push("");

  const seeds = { B1: 202612101, B2: 202612102, C1: 202612103, C2: 202612104 };

  for (const lv of REVIEW_LEVELS) {
    const levelPath = path.join(LEVELS_DIR, `${lv.toLowerCase()}.json`);
    const payload = JSON.parse(fs.readFileSync(levelPath, "utf8"));
    const sample = sampleDeterministic(payload.entries, 50, seeds[lv]);

    lines.push(`### 3.${REVIEW_LEVELS.indexOf(lv) + 1}. Cấp ${lv} — 50 mục ngẫu nhiên (trên tổng ${payload.count.toLocaleString("en-US")} từ · seed \`${seeds[lv]}\`)`);
    lines.push("");
    lines.push("| STT | Từ | Từ loại | IPA (US / UK) | Nghĩa tiếng Việt (chính) | Duyệt |");
    lines.push("|---:|---|---|---|---|---|");

    sample.forEach((entry, idx) => {
      const primary = entry.senses?.[0];
      const pos = primary?.partOfSpeech || "other";
      const meaning = escMd(primary?.vietnamese || "").slice(0, 140);
      lines.push(
        `| ${idx + 1} | \`${escMd(entry.word)}\` | ${pos} | ${formatIpaCell(entry)} | ${meaning} | [ ] |`
      );
    });
    lines.push("");
  }

  fs.writeFileSync(REPORT_PATH, lines.join("\n") + "\n", "utf8");
  console.log(`Đã cập nhật ${path.relative(ROOT, REPORT_PATH)} với bảng thống kê A1–C2 và 200 mục mẫu (50/cấp B1–C2).`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
