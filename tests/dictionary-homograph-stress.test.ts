import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { DictionaryEntry } from '../src/components/dictionary/types';

const LEVELS_DIR = path.resolve(process.cwd(), 'public/data/dictionary/levels');
const BATCH_PATH = path.resolve(
  process.cwd(),
  'scripts/dictionary/content/homograph-stress-batch-1.json',
);

interface PatchIpaItem {
  id: string;
  word: string;
  action: 'patch-ipa';
  ipaByPos: Record<string, { ipa: string; ipaUk: string }>;
}

function loadStoreById(): Map<string, DictionaryEntry> {
  const map = new Map<string, DictionaryEntry>();
  for (const lv of ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']) {
    const payload = JSON.parse(
      fs.readFileSync(path.join(LEVELS_DIR, `${lv}.json`), 'utf8'),
    ) as { entries: DictionaryEntry[] };
    for (const entry of payload.entries) {
      map.set(entry.id, entry);
    }
  }
  return map;
}

test('homograph stress: cac cap quan trong (record, present, object, permit, contract, produce, increase) co IPA dung theo tu loai', () => {
  const store = loadStoreById();

  const keyIds = [
    'viwikt-record',
    'viwikt-object',
    'viwikt-permit',
    'viwikt-contract',
    'viwikt-produce',
    'viwikt-increase',
    'viwikt-refuse',
    'viwikt-decrease',
    'viwikt-export',
    'viwikt-content',
  ];

  for (const id of keyIds) {
    const entry = store.get(id);
    assert.ok(entry, `Thiếu mục ${id} trong kho`);
    assert.ok(entry.ipa.startsWith('/') && entry.ipa.endsWith('/'), `${id} thiếu entry.ipa`);
    assert.ok(entry.ipaUk && entry.ipaUk.startsWith('/') && entry.ipaUk.endsWith('/'), `${id} thiếu entry.ipaUk`);

    // Nghĩa đầu tiên không ghi lặp sense.ipa / sense.ipaUk vì trùng với entry
    assert.equal(entry.senses[0].ipa, undefined, `${id}.senses[0] không được ghi lặp ipa giống mục từ`);
    assert.equal(entry.senses[0].ipaUk, undefined, `${id}.senses[0] không được ghi lặp ipaUk giống mục từ`);

    // Phải có ít nhất 1 nghĩa khác từ loại có IPA riêng khác với entry.ipa
    const diffSense = entry.senses.find((s) => s.ipa && s.ipa !== entry.ipa);
    assert.ok(diffSense, `${id} phải có ít nhất 1 nét nghĩa mang IPA khác với cấp mục từ`);
    assert.ok(diffSense.ipaUk && diffSense.ipaUk !== entry.ipaUk, `${id} phải có ipaUk khác ở nét nghĩa đổi trọng âm`);
  }

  // Kiểm tra riêng `present`: nghĩa đầu là noun -> IPA mặc định phải là danh từ /ˈpɹɛzənt/ (không còn lệch sang động từ /pɹiˈzɛnt/)
  const present = store.get('viwikt-present')!;
  assert.equal(present.senses[0].partOfSpeech, 'noun');
  assert.equal(present.ipa, '/ˈpɹɛzənt/');
  assert.equal(present.ipaUk, '/ˈprezənt/');
});

test('homograph stress batch 1: toan bo 50 cap hop le va khong ghi lap IPA trung cap muc tu', () => {
  const batch = JSON.parse(fs.readFileSync(BATCH_PATH, 'utf8')) as PatchIpaItem[];
  const store = loadStoreById();

  assert.equal(batch.length, 50);

  for (const item of batch) {
    const entry = store.get(item.id);
    assert.ok(entry, `Không tìm thấy ${item.id} trong kho`);
    for (const sense of entry.senses) {
      if (sense.ipa) {
        assert.notEqual(sense.ipa, entry.ipa, `${item.id} (${sense.id}) không được ghi lặp sense.ipa trùng entry.ipa`);
      }
      if (sense.ipaUk) {
        assert.notEqual(sense.ipaUk, entry.ipaUk, `${item.id} (${sense.id}) không được ghi lặp sense.ipaUk trùng entry.ipaUk`);
      }
    }
  }
});

test('homograph stress batch 2: 10 tu bo sung nghia thu hai + 3 tu cung tu loai doc khac (lead, tear, bow)', () => {
  const store = loadStoreById();

  const addedSenseIds = [
    'viwikt-desert',
    'viwikt-subject',
    'viwikt-wind',
    'viwikt-minute',
    'viwikt-house',
    'viwikt-combine',
    'viwikt-convert',
    'viwikt-digest',
    'viwikt-exploit',
    'viwikt-recess',
  ];

  for (const id of addedSenseIds) {
    const entry = store.get(id);
    assert.ok(entry, `Thiếu mục ${id} trong kho`);
    assert.ok(entry.senses.length >= 2 && entry.senses.length <= 3, `${id} phải có 2–3 nét nghĩa`);
    assert.equal(entry.senses[0].ipa, undefined, `${id}.senses[0] không được ghi lặp ipa trùng mục từ`);
    const diffSense = entry.senses.find((s) => s.ipa && s.ipa !== entry.ipa);
    assert.ok(diffSense, `${id} phải có ít nhất 1 nghĩa có IPA khác với IPA mặc định`);
    assert.ok(diffSense.ipaUk && diffSense.ipaUk !== entry.ipaUk, `${id} phải có ipaUk khác ở nghĩa đổi trọng âm/phát âm`);
  }

  // Kiểm tra 3 cặp cùng từ loại đọc khác theo nghĩa: lead, tear, bow
  const lead = store.get('viwikt-lead')!;
  assert.equal(lead.ipa, '/lid/');
  assert.equal(lead.ipaUk, '/liːd/');
  assert.equal(lead.senses[1].ipa, undefined); // noun "Vị trí dẫn đầu" đọc giống /lid/
  assert.equal(lead.senses[2].ipa, '/lɛd/');   // noun "Kim loại chì" đọc khác /lɛd/
  assert.equal(lead.senses[2].ipaUk, '/led/');

  const tear = store.get('viwikt-tear')!;
  assert.equal(tear.ipa, '/tɪɹ/');
  assert.equal(tear.ipaUk, '/tɪə/');
  assert.equal(tear.senses[0].ipa, undefined); // noun "Nước mắt" đọc /tɪɹ/
  assert.equal(tear.senses[1].ipa, '/tɛɹ/');   // verb "Xé" đọc /tɛɹ/
  assert.equal(tear.senses[2].ipa, '/tɛɹ/');   // noun "Chỗ rách" đọc /tɛɹ/
  assert.equal(tear.senses[2].ipaUk, '/teə/');

  const bow = store.get('viwikt-bow')!;
  assert.equal(bow.ipa, '/baʊ/');
  assert.equal(bow.ipaUk, '/baʊ/');
  assert.equal(bow.senses[1].ipa, '/boʊ/');    // noun "cái nơ" đọc /boʊ/
  assert.equal(bow.senses[1].ipaUk, '/bəʊ/');
  assert.equal(bow.senses[2].ipa, '/boʊ/');    // noun "cây cung" đọc /boʊ/
});
