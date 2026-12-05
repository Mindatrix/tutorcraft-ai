import fs from "node:fs";

/** Parse một dòng CSV hỗ trợ dấu ngoặc kép và chuỗi "" thoát ngoặc. */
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

/** Chuẩn hóa key tra cứu không phân biệt hoa thường. */
export function normalizeOverrideKey(word) {
  return String(word || "").trim().toLowerCase();
}

function findColumnIndex(header, candidates) {
  const lowered = header.map((h) => h.replace(/^\uFEFF/, "").trim().toLowerCase());
  for (const name of candidates) {
    const idx = lowered.indexOf(name);
    if (idx !== -1) return idx;
  }
  return -1;
}

/**
 * Parse nội dung CSV override (hỗ trợ header tiếng Anh hoặc tiếng Việt, hỗ trợ UTF-8 BOM).
 * Quy tắc kích hoạt: chỉ áp dụng khi CẢ `reviewer` KHÔNG trống VÀ `meaning` KHÔNG trống.
 */
export function parseOverridesCsv(csvText) {
  const cleanedText = String(csvText || "").replace(/^\uFEFF/, "");
  const lines = cleanedText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    return { entries: [], activeByWord: new Map() };
  }

  const header = parseCsvLine(lines[0]);
  const wordIdx = findColumnIndex(header, ["word", "từ", "tu"]);
  const posIdx = findColumnIndex(header, ["pos", "từ loại", "tu loai"]);
  const meaningIdx = findColumnIndex(header, ["meaning", "nghĩa", "nghia"]);
  const reviewerIdx = findColumnIndex(header, ["reviewer", "người duyệt", "nguoi duyet"]);
  const noteIdx = findColumnIndex(header, ["note", "ghi chú", "ghi chu"]);

  if (wordIdx === -1 || meaningIdx === -1 || reviewerIdx === -1) {
    throw new Error(
      "Header CSV override phải có đủ cột word/từ, meaning/nghĩa, reviewer/người duyệt."
    );
  }

  const entries = [];
  const activeByWord = new Map();

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const word = (cols[wordIdx] || "").trim();
    if (!word) continue;

    const pos = posIdx >= 0 ? (cols[posIdx] || "").trim() : "";
    const meaning = (cols[meaningIdx] || "").trim();
    const reviewer = (cols[reviewerIdx] || "").trim();
    const note = noteIdx >= 0 ? (cols[noteIdx] || "").trim() : "";
    const isActive = reviewer.length > 0 && meaning.length > 0;

    const entry = {
      word,
      pos,
      meaning,
      reviewer,
      note,
      isActive,
      lineNumber: i + 1,
    };
    entries.push(entry);

    if (isActive) {
      activeByWord.set(normalizeOverrideKey(word), entry);
    }
  }

  return { entries, activeByWord };
}

/** Đọc file CSV override từ đĩa; trả về rỗng nếu file chưa tồn tại. */
export function loadOverridesFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return { entries: [], activeByWord: new Map() };
  }
  const text = fs.readFileSync(filePath, "utf8");
  return parseOverridesCsv(text);
}

/** Tìm active override khớp theo danh sách biến thể headword. */
export function findActiveOverride(variants, activeByWord) {
  if (!activeByWord || activeByWord.size === 0) return null;
  for (const v of variants) {
    const hit = activeByWord.get(normalizeOverrideKey(v));
    if (hit && hit.isActive) return hit;
  }
  return null;
}

/**
 * Ưu tiên nghĩa từ override đã có người duyệt; giữ nguyên autoRecord nếu chưa có override hợp lệ.
 */
export function applyManualOverride(variants, autoRecord, activeByWord) {
  const override = findActiveOverride(variants, activeByWord);
  if (!override) {
    return {
      record: autoRecord,
      overrideApplied: false,
      override: null,
    };
  }

  const fallbackPos = autoRecord?.primarySense?.pos || "";
  const prevPrimary = autoRecord?.primarySense || null;
  const secondarySense =
    prevPrimary && prevPrimary.gloss !== override.meaning
      ? prevPrimary
      : autoRecord?.secondarySense || null;

  return {
    record: {
      ...(autoRecord || {}),
      headword: autoRecord?.headword || override.word,
      status: "manual_override",
      primarySense: {
        pos: override.pos || fallbackPos,
        gloss: override.meaning,
      },
      secondarySense,
      reviewer: override.reviewer,
      overrideNote: override.note || null,
      flags: ["manual_override"],
    },
    overrideApplied: true,
    override,
  };
}
