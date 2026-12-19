import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import type { DictionaryLevelPayload } from '../src/components/dictionary/static-store';

const CMU_SCRIPT_PATH = path.resolve(
  process.cwd(),
  'scripts/dictionary/build-ipa-from-cmu.mjs',
);
const IPA_CMU_JSON_PATH = path.resolve(
  process.cwd(),
  'scripts/dictionary/ipa-cmu.json',
);
const LEVELS_DIR = path.resolve(process.cwd(), 'public/data/dictionary/levels');
const META_PATH = path.resolve(process.cwd(), 'public/data/dictionary/meta.json');

interface CmuModule {
  VALID_IPA_RE: RegExp;
  isValidUsIpa: (ipa: string) => boolean;
  isStrictValidUsIpa: (ipa: string) => boolean;
  parseCmuDict: (content: string) => Map<string, string[]>;
  parseCmuDictVariants: (content: string) => Map<string, string[][]>;
  arpabetToIpa: (phonemes: string[]) => string;
  lookupCmuIpa: (word: string, cmuMap: Map<string, string[]>) => string;
}

const cjsRequire = createRequire(__filename);

async function loadCmuModule(): Promise<CmuModule> {
  return cjsRequire(CMU_SCRIPT_PATH) as CmuModule;
}

test('D03B CMU IPA: chuyen doi ARPAbet -> IPA US dung cho cac tu mau (cake, early, bottle, cum tu)', async () => {
  const { parseCmuDict, arpabetToIpa, lookupCmuIpa } = await loadCmuModule();

  // Kiểm tra trực tiếp hàm chuyển đổi theo bảng ARPAbet
  assert.equal(`/${arpabetToIpa(['K', 'EY1', 'K'])}/`, '/keɪk/');
  assert.equal(`/${arpabetToIpa(['ER1', 'L', 'IY0'])}/`, '/ˈɝli/');
  assert.equal(`/${arpabetToIpa(['B', 'AA1', 'T', 'AH0', 'L'])}/`, '/ˈbɑtəl/');

  // Kiểm tra đặt trọng âm trên cụm phụ âm đầu hợp lệ (str-, pl-, tr-) và không hợp lệ
  // express: IH0 K S P R EH1 S -> cụm hợp lệ 'spɹ' -> /ɪkˈspɹɛs/ hoặc 'pɹ'
  assert.equal(
    `/${arpabetToIpa(['IH0', 'K', 'S', 'P', 'R', 'EH1', 'S'])}/`,
    '/ɪkˈspɹɛs/',
  );
  // someone: S AH1 M W AH2 N -> 'mw' không hợp lệ -> đặt trước 'w' -> /ˈsʌmˌwʌn/
  assert.equal(
    `/${arpabetToIpa(['S', 'AH1', 'M', 'W', 'AH2', 'N'])}/`,
    '/ˈsʌmˌwʌn/',
  );

  // Quy tắc 1 (ER0 + nguyên âm -> ə + ɹ; giữ nguyên ER1 'ɝ')
  assert.equal(`/${arpabetToIpa(['JH', 'ER0', 'AE1', 'F'])}/`, '/dʒəˈɹæf/'); // giraffe
  assert.equal(`/${arpabetToIpa(['ER0', 'AW1', 'N', 'D'])}/`, '/əˈɹaʊnd/'); // around
  assert.equal(`/${arpabetToIpa(['K', 'AE1', 'M', 'ER0', 'AH0'])}/`, '/ˈkæməɹə/'); // camera
  assert.equal(`/${arpabetToIpa(['S', 'T', 'ER1', 'IH0', 'NG'])}/`, '/ˈstɝɪŋ/'); // stirring (ER1 không đổi)

  // Quy tắc 2 (>= 2 dấu nhấn chính ˈ -> giữ ˈ cuối, hạ ˈ trước thành ˌ)
  assert.equal(
    `/${arpabetToIpa(['R', 'IY1', 'L', 'AH0', 'Z', 'EY1', 'SH', 'AH0', 'N'])}/`,
    '/ˌɹiləˈzeɪʃən/',
  ); // realization
  assert.equal(`/${arpabetToIpa(['EY1', 'T', 'IY1', 'N'])}/`, '/ˌeɪˈtin/'); // eighteen

  // Quy tắc 3 (sm/sn giữa từ tách 's' về trước; sm/sn đầu từ giữ nguyên)
  assert.equal(
    `/${arpabetToIpa(['B', 'IH1', 'Z', 'N', 'AH0', 'S', 'M', 'AE2', 'N'])}/`,
    '/ˈbɪznəsˌmæn/',
  ); // businessman
  assert.equal(`/${arpabetToIpa(['S', 'M', 'AY1', 'L'])}/`, '/smaɪl/'); // smile (đầu từ không đổi)
  assert.equal(`/${arpabetToIpa(['S', 'M', 'AY1', 'L', 'IH0', 'NG'])}/`, '/ˈsmaɪlɪŋ/'); // smiling (đầu từ không đổi)

  // Kiểm tra parseCmuDict bỏ comment ;;;, bỏ inline # và bỏ biến thể (2)
  const sampleDict = [
    ';;; comment line',
    'cake K EY1 K',
    'cake(2) K AA1 K',
    'early ER1 L IY0 # inline comment',
    'bottle B AA1 T AH0 L',
    'get G EH1 T',
    'up AH1 P',
    "one's W AH1 N Z",
  ].join('\n');

  const cmuMap = parseCmuDict(sampleDict);
  assert.equal(lookupCmuIpa('cake', cmuMap), '/keɪk/');
  assert.equal(lookupCmuIpa('early', cmuMap), '/ˈɝli/');
  assert.equal(lookupCmuIpa('bottle', cmuMap), '/ˈbɑtəl/');
  assert.equal(lookupCmuIpa('get up', cmuMap), '/ɡɛt ʌp/');
  assert.equal(lookupCmuIpa("one's", cmuMap), '/wʌnz/');

  // Mục không có trong CMU (hoặc cụm thiếu 1 từ) -> để trống ""
  assert.equal(lookupCmuIpa('zzznonexistentword', cmuMap), '');
  assert.equal(lookupCmuIpa('get zzzmissing', cmuMap), '');
});

test('D03B CMU IPA: moi gia tri trong ipa-cmu.json co dang /.../ va chi gom ky tu IPA cho phep', async () => {
  const { isValidUsIpa, VALID_IPA_RE } = await loadCmuModule();

  assert.ok(fs.existsSync(IPA_CMU_JSON_PATH), 'Phải tồn tại scripts/dictionary/ipa-cmu.json');
  const ipaCmu = JSON.parse(fs.readFileSync(IPA_CMU_JSON_PATH, 'utf8')) as Record<
    string,
    string
  >;
  const entries = Object.entries(ipaCmu);
  assert.ok(entries.length >= 3500, `Cần khoảng ~4.000 mục CMU, hiện có ${entries.length}`);

  for (const [id, ipa] of entries) {
    assert.ok(id.trim().length > 0, 'ID không được rỗng');
    assert.equal(typeof ipa, 'string', `${id}: IPA phải là chuỗi`);
    assert.ok(
      ipa.startsWith('/') && ipa.endsWith('/'),
      `${id}: IPA phải bọc trong /.../: ${ipa}`,
    );
    assert.ok(
      VALID_IPA_RE.test(ipa) && isValidUsIpa(ipa),
      `${id}: IPA chứa ký tự ngoài bảng IPA cho phép: ${ipa}`,
    );
    assert.ok(
      !ipa.includes('.'),
      `${id}: IPA sinh từ CMU không dùng dấu chấm tách âm tiết: ${ipa}`,
    );
  }
});

test('D04C CMU IPA: chuan hoa mau (additional, point, purpose, similar, officer), giu homograph hop le va khong co IPA US sai quy tac trong kho CMU', async () => {
  const { isStrictValidUsIpa } = await loadCmuModule();
  const ipaCmu = JSON.parse(fs.readFileSync(IPA_CMU_JSON_PATH, 'utf8')) as Record<
    string,
    string
  >;

  const byId = new Map<string, DictionaryLevelPayload['entries'][number]>();
  for (const lv of ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']) {
    const payload = JSON.parse(
      fs.readFileSync(path.join(LEVELS_DIR, `${lv}.json`), 'utf8'),
    ) as DictionaryLevelPayload;
    for (const e of payload.entries) {
      byId.set(e.id, e);
    }
  }

  // 1. Kiểm tra 5 từ mẫu từng sai IPA US nay đã chuẩn hoá đúng
  const expectedSamples: Array<[string, string]> = [
    ['viwikt-additional', '/əˈdɪʃənəl/'],
    ['viwikt-point', '/pɔɪnt/'],
    ['viwikt-purpose', '/ˈpɝpəs/'],
    ['viwikt-similar', '/ˈsɪməlɚ/'],
    ['viwikt-officer', '/ˈɔfəsɚ/'],
    ['tc-phrase-get-up', '/ɡɛt ʌp/'],
  ];
  for (const [id, expectedIpa] of expectedSamples) {
    const entry = byId.get(id);
    assert.ok(entry, `Phải có ${id} trong kho`);
    assert.equal(entry.ipa, expectedIpa, `${id} phải có IPA ${expectedIpa}`);
  }

  // 2. Homograph có IPA cũ hợp lệ (vd: present) KHÔNG bị tự ghi đè trong ipa-cmu.json
  //    (IPA mặc định nay do homograph-stress-batch-1.json chuẩn hóa theo nghĩa đầu tiên: noun /ˈpɹɛzənt/)
  const present = byId.get('viwikt-present');
  assert.ok(present, 'Phải có viwikt-present trong kho');
  assert.equal(present.ipa, '/ˈpɹɛzənt/');
  assert.equal(
    ipaCmu['viwikt-present'],
    undefined,
    'Homograph có IPA cũ hợp lệ không được nằm trong ipa-cmu.json',
  );

  // 3. Mọi mục trong ipa-cmu.json đều đạt chuẩn chặt (không ː/ɜ, không bắt đầu '.', không '/.', không 'ɑɪ')
  for (const [id, ipa] of Object.entries(ipaCmu)) {
    assert.ok(
      isStrictValidUsIpa(ipa),
      `${id} trong ipa-cmu.json vi phạm quy tắc IPA US chặt: ${ipa}`,
    );
    const entry = byId.get(id);
    if (entry && entry.ipa) {
      assert.ok(
        isStrictValidUsIpa(entry.ipa),
        `${id} trong levels/*.json vi phạm quy tắc IPA US chặt: ${entry.ipa}`,
      );
    }
  }

  // 4. Kiểm tra ghi nguồn CMU Pronouncing Dictionary trong meta.json
  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8')) as {
    sources?: { cmuPronouncingDict?: string };
    cmuIpa?: { appliedCount?: number; totalInFile?: number };
  };
  assert.ok(
    meta.sources?.cmuPronouncingDict?.includes('CMU Pronouncing Dictionary') &&
      meta.sources?.cmuPronouncingDict?.includes('BSD-2-Clause'),
    'meta.json phải ghi nguồn CMU Pronouncing Dictionary (BSD-2-Clause)',
  );
  assert.ok(
    (meta.cmuIpa?.appliedCount ?? 0) >= 7000,
    `meta.json phải ghi nhận số mục đã áp dụng IPA từ CMU (>= 7000), hiện có ${meta.cmuIpa?.appliedCount}`,
  );
});
