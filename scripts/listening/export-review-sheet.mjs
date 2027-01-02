#!/usr/bin/env node
/**
 * Xuất toàn bộ bài nghe từ public/data/listening/lessons.json ra file Markdown
 * docs/listening-review.md để giáo viên đọc, rà soát và đánh dấu "Đã duyệt".
 *
 * Chạy: node scripts/listening/export-review-sheet.mjs
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const LESSONS_PATH = path.join(ROOT, "public/data/listening/lessons.json");
const OUT_PATH = path.join(ROOT, "docs/listening-review.md");

const LEVEL_ORDER = ["Beginner", "A1", "A2", "B1", "B2", "C1", "C2"];
const OPTION_LETTERS = ["A", "B", "C", "D", "E"];

export function buildListeningReviewMarkdown(dataset) {
  const lessons = Array.isArray(dataset?.lessons) ? dataset.lessons : [];
  const counts = Object.fromEntries(
    LEVEL_ORDER.map((lvl) => [lvl, lessons.filter((l) => l.level === lvl).length])
  );

  const lines = [];
  lines.push("# Bản duyệt nội dung Luyện nghe (Beginner – C2)");
  lines.push("");
  lines.push("## Cách dùng ngắn cho giáo viên duyệt");
  lines.push("1. Đọc lần lượt từng bài nghe: kiểm tra **lời thoại tiếng Anh**, **bản dịch tiếng Việt**, **câu hỏi trắc nghiệm**, **đáp án đúng** và **giải thích**.");
  lines.push("2. Nếu bài đạt yêu cầu (tự nhiên, đúng cấp độ, phù hợp học sinh, không lỗi chính tả), đánh dấu `[x]` vào ô **Đã duyệt** của bài đó.");
  lines.push("3. Nếu cần chỉnh sửa, giữ nguyên `[ ]` và ghi rõ nội dung cần sửa ngay ở dòng **Ghi chú sửa** của bài, rồi gửi lại file này cho đội phát triển cập nhật vào `public/data/listening/lessons.json`.");
  lines.push("4. Muốn xuất lại bản duyệt mới sau khi sửa JSON, chạy lệnh: `node scripts/listening/export-review-sheet.mjs`.");
  lines.push("");
  const countSummary = LEVEL_ORDER.map((lvl) => `${lvl}: ${counts[lvl]}`).join(", ");
  lines.push(`**Tổng số bài:** ${lessons.length} bài (${countSummary})`);
  lines.push("");

  for (const level of LEVEL_ORDER) {
    const group = lessons
      .filter((l) => l.level === level)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    lines.push("---");
    lines.push("");
    lines.push(`## Cấp ${level} (${group.length} bài)`);
    lines.push("");

    for (const lesson of group) {
      lines.push(`### [${lesson.level} · Bài ${lesson.order}] ${lesson.titleVi} (\`${lesson.id}\`)`);
      lines.push("");
      lines.push(`- **Chủ đề:** ${lesson.topicVi}`);
      lines.push(`- **Mô tả:** ${lesson.descriptionVi}`);
      lines.push("- [ ] **Đã duyệt** *(Người duyệt: ____________ · Ngày: ____/____/______)*");
      lines.push("- **Ghi chú sửa:** ");
      lines.push("");
      lines.push("#### Lời thoại & bản dịch");
      lines.push("");
      lines.push("| Câu | Nhân vật | Lời thoại tiếng Anh | Bản dịch tiếng Việt |");
      lines.push("|---:|---|---|---|");
      (lesson.lines || []).forEach((item, idx) => {
        const speaker = String(item.speaker || "").replace(/\|/g, "\\|");
        const en = String(item.en || "").replace(/\|/g, "\\|");
        const vi = String(item.vi || "").replace(/\|/g, "\\|");
        lines.push(`| ${idx + 1} | ${speaker} | ${en} | ${vi} |`);
      });
      lines.push("");

      lines.push("#### Câu hỏi trắc nghiệm");
      lines.push("");
      (lesson.questions || []).forEach((q, qIdx) => {
        const letter = OPTION_LETTERS[q.correctIndex] ?? String(q.correctIndex + 1);
        const correctText = q.options?.[q.correctIndex] ?? "";
        lines.push(`${qIdx + 1}. **${q.promptVi}**`);
        (q.options || []).forEach((opt, oIdx) => {
          const optLetter = OPTION_LETTERS[oIdx] ?? String(oIdx + 1);
          const mark = oIdx === q.correctIndex ? " **(Đáp án đúng)**" : "";
          lines.push(`   - ${optLetter}. ${opt}${mark}`);
        });
        lines.push(`   - **Đáp án đúng:** ${letter}. ${correctText}`);
        lines.push(`   - **Giải thích:** ${q.explanationVi}`);
      });
      lines.push("");
    }
  }

  return lines.join("\n");
}

function main() {
  if (!fs.existsSync(LESSONS_PATH)) {
    throw new Error(`Không tìm thấy file bài nghe: ${LESSONS_PATH}`);
  }
  const raw = JSON.parse(fs.readFileSync(LESSONS_PATH, "utf8"));
  const md = buildListeningReviewMarkdown(raw);
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, md, "utf8");
  console.log(`Đã xuất ${raw.lessons?.length ?? 0} bài nghe ra ${path.relative(ROOT, OUT_PATH)}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
