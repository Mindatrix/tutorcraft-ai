import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

interface OverrideEntry {
  word: string;
  pos: string;
  meaning: string;
  reviewer: string;
  note: string;
  isActive: boolean;
  lineNumber: number;
}

interface OverridesModule {
  parseOverridesCsv: (csvText: string) => {
    entries: OverrideEntry[];
    activeByWord: Map<string, OverrideEntry>;
  };
  loadOverridesFile: (filePath: string) => {
    entries: OverrideEntry[];
    activeByWord: Map<string, OverrideEntry>;
  };
  applyManualOverride: (
    variants: string[],
    autoRecord: Record<string, unknown> | null,
    activeByWord: Map<string, OverrideEntry>
  ) => {
    record: Record<string, unknown> | null;
    overrideApplied: boolean;
    override: OverrideEntry | null;
  };
}

let cachedMod: OverridesModule | null = null;
async function getOverridesModule(): Promise<OverridesModule> {
  if (cachedMod) return cachedMod;
  const modPath = path.resolve(process.cwd(), "scripts/dictionary/overrides.mjs");
  const dynamicImport = new Function("p", "return import(p)") as (
    p: string
  ) => Promise<OverridesModule>;
  cachedMod = await dynamicImport(pathToFileURL(modPath).href);
  return cachedMod;
}

test("overrides-a1.csv contains 47 A1 entries with empty meaning and reviewer", async () => {
  const { loadOverridesFile } = await getOverridesModule();
  const csvPath = path.resolve(process.cwd(), "scripts/dictionary/overrides-a1.csv");
  const { entries, activeByWord } = loadOverridesFile(csvPath);

  assert.equal(entries.length, 47, "Phải có đúng 38 từ A1 thiếu + 9 từ nghi lệch = 47 dòng");
  assert.equal(activeByWord.size, 0, "Chưa có dòng nào được duyệt nên không được kích hoạt override");

  const seen = new Set<string>();
  for (const e of entries) {
    const k = e.word.toLowerCase();
    assert.ok(!seen.has(k), `Từ bị trùng trong overrides-a1.csv: ${e.word}`);
    seen.add(k);
    assert.equal(e.meaning, "", `Không tự viết nghĩa cho từ: ${e.word}`);
    assert.equal(e.reviewer, "", `Không tự điền người duyệt cho từ: ${e.word}`);
    assert.equal(e.isActive, false);
  }

  for (const required of ["eat", "baby", "best", "his", "hers", "grandpa", "should", "classroom", "office"]) {
    assert.ok(seen.has(required), `Thiếu từ bắt buộc trong overrides-a1.csv: ${required}`);
  }
});

test("parseOverridesCsv only activates rows where BOTH reviewer and meaning are non-empty", async () => {
  const { parseOverridesCsv } = await getOverridesModule();
  const csv = [
    "\uFEFFword,pos,meaning,reviewer,note",
    'eat,verb,"Nghĩa mẫu 1",Minh,"Đã duyệt"',
    'baby,noun,"Nghĩa nháp chưa duyệt",,"Chờ duyệt"',
    'best,adjective,,"Minh","Có người duyệt nhưng quên điền nghĩa"',
    'CD,noun,"Đĩa mẫu",Lan,"Khớp không phân biệt hoa thường"',
  ].join("\n");

  const { entries, activeByWord } = parseOverridesCsv(csv);
  assert.equal(entries.length, 4);
  assert.equal(activeByWord.size, 2);
  assert.equal(activeByWord.has("eat"), true);
  assert.equal(activeByWord.has("cd"), true);
  assert.equal(activeByWord.has("baby"), false);
  assert.equal(activeByWord.has("best"), false);
});

test("parseOverridesCsv supports Vietnamese headers", async () => {
  const { parseOverridesCsv } = await getOverridesModule();
  const csv = [
    "từ,từ loại,nghĩa,người duyệt,ghi chú",
    'office,noun,"Nghĩa thử nghiệm, có dấu phẩy",An,ghi chú',
  ].join("\n");

  const { activeByWord } = parseOverridesCsv(csv);
  const entry = activeByWord.get("office");
  assert.ok(entry);
  assert.equal(entry.meaning, "Nghĩa thử nghiệm, có dấu phẩy");
  assert.equal(entry.reviewer, "An");
  assert.equal(entry.pos, "noun");
});

test("applyManualOverride prioritizes approved override and preserves unapproved autoRecord", async () => {
  const { parseOverridesCsv, applyManualOverride } = await getOverridesModule();
  const csv = [
    "word,pos,meaning,reviewer,note",
    'eat,verb,"Nghĩa đã duyệt A",Minh,"Bổ sung no-gloss"',
    'classroom,noun,"Nghĩa đã duyệt B",Minh,"Sửa lệch nghĩa"',
    'office,noun,"Nghĩa chưa duyệt",,"Trống người duyệt"',
  ].join("\n");

  const { activeByWord } = parseOverridesCsv(csv);

  // 1. Từ thiếu nghĩa -> được thay bằng override đã duyệt
  const missingAuto = {
    headword: "eat",
    cefr: "A1",
    status: "missing_no_gloss",
    primarySense: null,
    secondarySense: null,
    flags: ["missing_no_gloss"],
  };
  const eatRes = applyManualOverride(["eat"], missingAuto, activeByWord);
  assert.equal(eatRes.overrideApplied, true);
  assert.equal(eatRes.record?.status, "manual_override");
  assert.equal(eatRes.record?.reviewer, "Minh");
  assert.deepEqual(eatRes.record?.primarySense, { pos: "verb", gloss: "Nghĩa đã duyệt A" });

  // 2. Từ nghi lệch -> ưu tiên nghĩa override, giữ nghĩa tự động cũ làm secondarySense
  const wrongAuto = {
    headword: "classroom",
    cefr: "A1",
    status: "ok",
    primarySense: { pos: "noun", gloss: "Phòng đọc." },
    secondarySense: null,
    flags: [],
  };
  const classRes = applyManualOverride(["classroom"], wrongAuto, activeByWord);
  assert.equal(classRes.overrideApplied, true);
  assert.deepEqual(classRes.record?.primarySense, { pos: "noun", gloss: "Nghĩa đã duyệt B" });
  assert.deepEqual(classRes.record?.secondarySense, { pos: "noun", gloss: "Phòng đọc." });

  // 3. Từ trống người duyệt -> giữ nguyên autoRecord
  const officeAuto = {
    headword: "office",
    cefr: "A1",
    status: "ok",
    primarySense: { pos: "noun", gloss: "Sự giúp đỡ." },
    secondarySense: null,
    flags: ["possible_related_spill"],
  };
  const officeRes = applyManualOverride(["office"], officeAuto, activeByWord);
  assert.equal(officeRes.overrideApplied, false);
  assert.equal(officeRes.record, officeAuto);
});
