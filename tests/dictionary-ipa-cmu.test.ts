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
  parseCmuDict: (content: string) => Map<string, string[]>;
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

test('D03B CMU IPA: khong ghi de IPA hop le, khong dung ipaUk, va ghi nguon CMU trong meta.json', () => {
  const ipaCmu = JSON.parse(fs.readFileSync(IPA_CMU_JSON_PATH, 'utf8')) as Record<
    string,
    string
  >;

  // Kiểm tra các mục đã có IPA US hợp lệ từ Wiktionary không bị đưa vào ipa-cmu.json
  // (ví dụ "reality" đã có /ɹiˈæləti/ hợp lệ từ Wiktionary)
  const b1 = JSON.parse(
    fs.readFileSync(path.join(LEVELS_DIR, 'b1.json'), 'utf8'),
  ) as DictionaryLevelPayload;
  const reality = b1.entries.find((e) => e.id === 'viwikt-reality');
  assert.ok(reality, 'Phải có viwikt-reality trong b1.json');
  assert.ok(reality.ipa && reality.ipa.startsWith('/') && reality.ipa.endsWith('/'));
  assert.equal(
    ipaCmu['viwikt-reality'],
    undefined,
    'Mục đã có IPA hợp lệ không được nằm trong ipa-cmu.json để ghi đè',
  );

  // Kiểm tra một cụm từ đã được điền IPA từ CMU (vd: tc-phrase-get-up -> /ɡɛt ʌp/)
  const a1 = JSON.parse(
    fs.readFileSync(path.join(LEVELS_DIR, 'a1.json'), 'utf8'),
  ) as DictionaryLevelPayload;
  const getUp = a1.entries.find((e) => e.id === 'tc-phrase-get-up');
  assert.ok(getUp, 'Phải có tc-phrase-get-up trong a1.json');
  assert.equal(getUp.ipa, '/ɡɛt ʌp/');

  // Kiểm tra ghi nguồn CMU Pronouncing Dictionary trong meta.json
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
    (meta.cmuIpa?.appliedCount ?? 0) >= 3500,
    'meta.json phải ghi nhận số mục đã áp dụng IPA từ CMU',
  );
});
