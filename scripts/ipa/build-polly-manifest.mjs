#!/usr/bin/env node
/**
 * Sinh manifest 156 file âm thanh mẫu đợt 1 (P1: 44 âm IPA × 2 giọng = 88 file;
 * P2: 34 từ duy nhất của 18 cặp âm tối thiểu × 2 giọng = 68 file) từ
 * docs/ipa-audio-recording-list.md (đối khớp với ipa-data.ts & listening-data.ts).
 *
 * Đầu ra:
 *   1. scripts/ipa/polly-manifest.json   — đầu vào cho scripts/ipa/generate-polly-audio.sh
 *   2. public/audio/ipa/manifest.json    — manifest runtime cho ứng dụng (liệt kê file có sẵn & trạng thái duyệt)
 *
 * Chạy:
 *   node scripts/ipa/build-polly-manifest.mjs
 *   node scripts/ipa/build-polly-manifest.mjs --sync-public   (quét lại public/audio/ipa/ để cập nhật available)
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const RECORDING_LIST_PATH = path.join(ROOT, "docs/ipa-audio-recording-list.md");
const IPA_DATA_PATH = path.join(ROOT, "src/components/ipa/ipa-data.ts");
const POLLY_MANIFEST_PATH = path.join(ROOT, "scripts/ipa/polly-manifest.json");
const PUBLIC_AUDIO_DIR = path.join(ROOT, "public/audio/ipa");
const PUBLIC_MANIFEST_PATH = path.join(PUBLIC_AUDIO_DIR, "manifest.json");

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function stripSlashes(ipa) {
  return String(ipa || "").trim().replace(/^\/+|\/+$/g, "");
}

function buildSsml(word, ipa) {
  const cleanIpa = stripSlashes(ipa);
  if (!cleanIpa) {
    return `<speak>${escapeXml(word)}</speak>`;
  }
  return `<speak><phoneme alphabet="ipa" ph="${escapeXml(cleanIpa)}">${escapeXml(word)}</phoneme></speak>`;
}

/**
 * Đọc bảng IPA từ src/components/ipa/ipa-data.ts để lấy chính xác từ ví dụ đầu tiên
 * kèm phiên âm ipaUs / ipaUk cho từng âm trong 44 âm (P1).
 */
function parseIpaFirstExamples(tsText) {
  const map = new Map();
  const blockRe =
    /id:\s*'([^']+)'[\s\S]*?symbol:\s*'([^']+)'[\s\S]*?examples:\s*\[\s*\{\s*word:\s*'([^']+)',\s*ipaUs:\s*'([^']+)',\s*ipaUk:\s*'([^']+)'/g;
  let m;
  while ((m = blockRe.exec(tsText)) !== null) {
    map.set(m[1], {
      ipaId: m[1],
      symbol: m[2],
      exampleWord: m[3],
      ipaUs: m[4],
      ipaUk: m[5],
    });
  }
  return map;
}

/**
 * Đọc bảng P1 (44 âm) và P2B (34 từ duy nhất) từ docs/ipa-audio-recording-list.md.
 */
function parseRecordingList(mdText, ipaExamplesMap) {
  const lines = mdText.split(/\r?\n/);
  const p1Rows = [];
  const p2Rows = [];
  let section = null;

  for (const line of lines) {
    if (line.startsWith("### Ưu tiên 1")) {
      section = "P1";
      continue;
    }
    if (line.startsWith("#### 2B.")) {
      section = "P2B";
      continue;
    }
    if (line.startsWith("### Ưu tiên 3") || line.startsWith("### Ưu tiên 4")) {
      section = null;
      continue;
    }
    if (!section || !line.startsWith("|")) continue;
    const cols = line
      .split("|")
      .slice(1, -1)
      .map((c) => c.trim());
    if (cols.length < 7 || !/^\d+$/.test(cols[0])) continue;

    if (section === "P1") {
      const ipaId = cols[1].replace(/`/g, "");
      const symbol = cols[2].replace(/`/g, "");
      const fileUs = cols[5].replace(/`/g, "");
      const fileUk = cols[6].replace(/`/g, "");
      const ex = ipaExamplesMap.get(ipaId);
      if (!ex) {
        throw new Error(`Không tìm thấy từ ví dụ cho ${ipaId} trong ipa-data.ts`);
      }
      p1Rows.push({
        ipaId,
        symbol,
        exampleWord: ex.exampleWord,
        ipaUs: ex.ipaUs,
        ipaUk: ex.ipaUk,
        fileUs,
        fileUk,
      });
    } else if (section === "P2B") {
      const word = cols[1].replace(/\*\*/g, "").trim();
      const ipaUs = cols[2].trim();
      const ipaUk = cols[3].trim();
      const vietnamese = cols[4].trim();
      const fileUs = cols[5].replace(/`/g, "");
      const fileUk = cols[6].replace(/`/g, "");
      p2Rows.push({ word, ipaUs, ipaUk, vietnamese, fileUs, fileUk });
    }
  }

  return { p1Rows, p2Rows };
}

function main() {
  const mdText = fs.readFileSync(RECORDING_LIST_PATH, "utf8");
  const ipaTsText = fs.readFileSync(IPA_DATA_PATH, "utf8");
  const ipaExamplesMap = parseIpaFirstExamples(ipaTsText);
  const { p1Rows, p2Rows } = parseRecordingList(mdText, ipaExamplesMap);

  if (p1Rows.length !== 44) {
    throw new Error(`Kỳ vọng 44 âm P1, đọc được ${p1Rows.length}`);
  }
  if (p2Rows.length !== 34) {
    throw new Error(`Kỳ vọng 34 từ P2, đọc được ${p2Rows.length}`);
  }

  // Đọc manifest public hiện có (nếu có) để giữ nguyên reviewStatus đã duyệt của gia sư
  const existingStatusById = new Map();
  if (fs.existsSync(PUBLIC_MANIFEST_PATH)) {
    try {
      const prev = JSON.parse(fs.readFileSync(PUBLIC_MANIFEST_PATH, "utf8"));
      if (Array.isArray(prev.items)) {
        for (const it of prev.items) {
          if (it?.id && it?.reviewStatus) {
            existingStatusById.set(it.id, it.reviewStatus);
          }
        }
      }
    } catch {
      // Bỏ qua file cũ hỏng
    }
  }

  const pollyItems = [];
  const publicItems = [];

  for (const row of p1Rows) {
    for (const accent of ["en-US", "en-GB"]) {
      const accentShort = accent === "en-US" ? "us" : "uk";
      const ipa = accent === "en-US" ? row.ipaUs : row.ipaUk;
      const outputFile = accent === "en-US" ? row.fileUs : row.fileUk;
      const id = `${accentShort}-${row.ipaId}`;
      const ssml = buildSsml(row.exampleWord, ipa);
      const absPublicPath = path.join(PUBLIC_AUDIO_DIR, outputFile);
      const available = fs.existsSync(absPublicPath) && fs.statSync(absPublicPath).size > 0;

      pollyItems.push({
        id,
        priority: "P1",
        kind: "phoneme",
        targetId: row.ipaId,
        symbol: row.symbol,
        accent,
        text: row.exampleWord,
        ipa: stripSlashes(ipa),
        ssml,
        outputFile,
        spokenMode: "example-word-in-context",
      });

      publicItems.push({
        id,
        priority: "P1",
        kind: "phoneme",
        targetKey: row.ipaId,
        word: row.exampleWord,
        accent,
        path: `/audio/ipa/${outputFile}`,
        available,
        reviewStatus: existingStatusById.get(id) ?? "draft",
        source: "amazon-polly",
      });
    }
  }

  for (const row of p2Rows) {
    for (const accent of ["en-US", "en-GB"]) {
      const accentShort = accent === "en-US" ? "us" : "uk";
      const ipa = accent === "en-US" ? row.ipaUs : row.ipaUk;
      const outputFile = accent === "en-US" ? row.fileUs : row.fileUk;
      const slug = row.word.toLowerCase();
      const id = `${accentShort}-word-${slug}`;
      const ssml = buildSsml(row.word, ipa);
      const absPublicPath = path.join(PUBLIC_AUDIO_DIR, outputFile);
      const available = fs.existsSync(absPublicPath) && fs.statSync(absPublicPath).size > 0;

      pollyItems.push({
        id,
        priority: "P2",
        kind: "word",
        targetId: slug,
        accent,
        text: row.word,
        ipa: stripSlashes(ipa),
        ssml,
        outputFile,
        spokenMode: "word",
      });

      publicItems.push({
        id,
        priority: "P2",
        kind: "word",
        targetKey: slug,
        word: row.word,
        accent,
        path: `/audio/ipa/${outputFile}`,
        available,
        reviewStatus: existingStatusById.get(id) ?? "draft",
        source: "amazon-polly",
      });
    }
  }

  const totalBillableTextChars = pollyItems.reduce((sum, x) => sum + x.text.length, 0);
  const totalSsmlChars = pollyItems.reduce((sum, x) => sum + x.ssml.length, 0);
  const availableCount = publicItems.filter((x) => x.available).length;

  const pollyPayload = {
    schemaVersion: 1,
    batch: "phase-1-156-files",
    source: "docs/ipa-audio-recording-list.md",
    noteVi:
      "P1 (88 file của 44 âm IPA) đọc từ ví dụ đầu tiên chứa âm đó kèm thẻ <phoneme alphabet=\"ipa\"> vì giọng máy Polly không đọc chuẩn âm phụ âm vô thanh rời; P2 (68 file của 34 từ thuộc 18 cặp tối thiểu) đọc từng từ kèm IPA US/UK.",
    counts: {
      p1PhonemeFiles: p1Rows.length * 2,
      p2MinimalPairWordFiles: p2Rows.length * 2,
      totalFiles: pollyItems.length,
    },
    characters: {
      billableTextChars: totalBillableTextChars,
      totalSsmlChars,
    },
    items: pollyItems,
  };

  const publicPayload = {
    schemaVersion: 1,
    batch: "phase-1-156-files",
    sourceLabel: "Âm thanh mẫu (Amazon Polly · giọng máy)",
    totalExpected: publicItems.length,
    availableCount,
    items: publicItems,
  };

  fs.mkdirSync(path.dirname(POLLY_MANIFEST_PATH), { recursive: true });
  fs.mkdirSync(PUBLIC_AUDIO_DIR, { recursive: true });
  fs.writeFileSync(POLLY_MANIFEST_PATH, JSON.stringify(pollyPayload, null, 2) + "\n", "utf8");
  fs.writeFileSync(PUBLIC_MANIFEST_PATH, JSON.stringify(publicPayload, null, 2) + "\n", "utf8");

  console.log(
    `Đã sinh ${pollyItems.length} mục (P1: ${p1Rows.length * 2}, P2: ${p2Rows.length * 2}).`
  );
  console.log(
    `Tổng ký tự tính phí (text thuần): ${totalBillableTextChars} | Tổng ký tự gồm thẻ SSML: ${totalSsmlChars}`
  );
  console.log(
    `File sẵn có trong public/audio/ipa/: ${availableCount}/${publicItems.length}`
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
