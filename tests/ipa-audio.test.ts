import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  parseIpaAudioManifest,
  resolveIpaAudioSource,
  type IpaAudioManifest,
} from '../src/components/ipa/ipa-audio';
import { collectAllReviewItems } from '../src/components/ipa/review-checks';
import {
  buildReviewExportPayload,
  parseReviewImportJson,
  type ReviewSessionState,
} from '../src/components/ipa/review-storage';

const POLLY_MANIFEST_PATH = path.resolve(
  process.cwd(),
  'scripts/ipa/polly-manifest.json',
);
const PUBLIC_MANIFEST_PATH = path.resolve(
  process.cwd(),
  'public/audio/ipa/manifest.json',
);
const POLLY_SCRIPT_PATH = path.resolve(
  process.cwd(),
  'scripts/ipa/generate-polly-audio.sh',
);

test('polly-manifest.json contains all 156 phase-1 files (88 P1 + 68 P2) with valid IPA SSML', () => {
  assert.ok(fs.existsSync(POLLY_MANIFEST_PATH), 'Thiếu scripts/ipa/polly-manifest.json');
  assert.ok(fs.existsSync(POLLY_SCRIPT_PATH), 'Thiếu scripts/ipa/generate-polly-audio.sh');

  const raw = JSON.parse(fs.readFileSync(POLLY_MANIFEST_PATH, 'utf8')) as {
    counts: { p1PhonemeFiles: number; p2MinimalPairWordFiles: number; totalFiles: number };
    characters: { billableTextChars: number; totalSsmlChars: number };
    items: Array<{
      id: string;
      priority: string;
      accent: string;
      text: string;
      ipa: string;
      ssml: string;
      outputFile: string;
    }>;
  };

  assert.equal(raw.counts.p1PhonemeFiles, 88);
  assert.equal(raw.counts.p2MinimalPairWordFiles, 68);
  assert.equal(raw.counts.totalFiles, 156);
  assert.equal(raw.items.length, 156);

  const seenIds = new Set<string>();
  const seenFiles = new Set<string>();
  let sumText = 0;
  let sumSsml = 0;

  for (const item of raw.items) {
    assert.ok(!seenIds.has(item.id), `Trùng id: ${item.id}`);
    seenIds.add(item.id);
    assert.ok(!seenFiles.has(item.outputFile), `Trùng file: ${item.outputFile}`);
    seenFiles.add(item.outputFile);
    assert.ok(item.accent === 'en-US' || item.accent === 'en-GB');
    assert.ok(item.text.trim().length > 0);
    assert.ok(item.ipa.trim().length > 0);
    assert.ok(
      item.ssml.startsWith('<speak><phoneme alphabet="ipa" ph="') &&
        item.ssml.endsWith('</phoneme></speak>'),
      `SSML không hợp lệ ở ${item.id}: ${item.ssml}`,
    );
    sumText += item.text.length;
    sumSsml += item.ssml.length;
  }

  assert.equal(raw.characters.billableTextChars, sumText);
  assert.equal(raw.characters.totalSsmlChars, sumSsml);

  // Đảm bảo script không chứa khóa AWS nào
  const scriptText = fs.readFileSync(POLLY_SCRIPT_PATH, 'utf8');
  assert.ok(!/AKIA[0-9A-Z]{16}/.test(scriptText), 'Không được đặt khóa AWS trong script');
  assert.ok(scriptText.includes('--dry-run'));
  assert.ok(scriptText.includes('--force'));
  assert.ok(scriptText.includes('aws polly synthesize-speech'));
});

test('parseIpaAudioManifest reads public/audio/ipa/manifest.json cleanly and handles corrupted input safely', () => {
  assert.ok(fs.existsSync(PUBLIC_MANIFEST_PATH), 'Thiếu public/audio/ipa/manifest.json');
  const raw = JSON.parse(fs.readFileSync(PUBLIC_MANIFEST_PATH, 'utf8'));
  const manifest = parseIpaAudioManifest(raw);

  assert.equal(manifest.totalExpected, 156);
  assert.equal(manifest.items.length, 156);
  assert.ok(manifest.items.every((it) => it.reviewStatus === 'draft'));

  // Dữ liệu hỏng không làm văng lỗi
  const broken = parseIpaAudioManifest({ items: [null, { id: 'bad' }] });
  assert.equal(broken.items.length, 0);
  assert.equal(broken.availableCount, 0);
});

test('resolveIpaAudioSource chooses file when available and falls back to speech_synthesis when missing', () => {
  const sampleManifest: IpaAudioManifest = {
    schemaVersion: 1,
    batch: 'test',
    sourceLabel: 'Polly',
    totalExpected: 3,
    availableCount: 2,
    items: [
      {
        id: 'us-ipa-i-long',
        priority: 'P1',
        kind: 'phoneme',
        targetKey: 'ipa-i-long',
        word: 'sheep',
        accent: 'en-US',
        path: '/audio/ipa/us/phonemes/ipa-i-long.mp3',
        available: true,
        reviewStatus: 'draft',
        source: 'amazon-polly',
      },
      {
        id: 'uk-ipa-i-long',
        priority: 'P1',
        kind: 'phoneme',
        targetKey: 'ipa-i-long',
        word: 'sheep',
        accent: 'en-GB',
        path: '/audio/ipa/uk/phonemes/ipa-i-long.mp3',
        available: false,
        reviewStatus: 'draft',
        source: 'amazon-polly',
      },
      {
        id: 'us-word-ship',
        priority: 'P2',
        kind: 'word',
        targetKey: 'ship',
        word: 'ship',
        accent: 'en-US',
        path: '/audio/ipa/us/words/ship.mp3',
        available: true,
        reviewStatus: 'approved',
        source: 'amazon-polly',
      },
    ],
  };

  // 1. Có file P1 US -> dùng file và giữ trạng thái chưa duyệt (draft)
  const usPhoneme = resolveIpaAudioSource(sampleManifest, {
    kind: 'phoneme',
    key: 'ipa-i-long',
    accent: 'en-US',
  });
  assert.equal(usPhoneme.source, 'file');
  assert.equal(usPhoneme.url, '/audio/ipa/us/phonemes/ipa-i-long.mp3');
  assert.equal(usPhoneme.reviewStatus, 'draft');

  // 2. Chưa có file P1 UK -> quay về speech_synthesis
  const ukPhoneme = resolveIpaAudioSource(sampleManifest, {
    kind: 'phoneme',
    key: 'ipa-i-long',
    accent: 'en-GB',
  });
  assert.equal(ukPhoneme.source, 'speech_synthesis');
  assert.equal(ukPhoneme.url, null);

  // 3. Có file P2 US đã duyệt -> dùng file với reviewStatus 'approved'
  const usWord = resolveIpaAudioSource(sampleManifest, {
    kind: 'word',
    key: 'ship',
    accent: 'en-US',
  });
  assert.equal(usWord.source, 'file');
  assert.equal(usWord.url, '/audio/ipa/us/words/ship.mp3');
  assert.equal(usWord.reviewStatus, 'approved');

  // 4. Tái sử dụng file P1 US cùng từ 'sheep' khi hỏi kind='word'
  const reusedWord = resolveIpaAudioSource(sampleManifest, {
    kind: 'word',
    key: 'sheep',
    accent: 'en-US',
  });
  assert.equal(reusedWord.source, 'file');
  assert.equal(reusedWord.url, '/audio/ipa/us/phonemes/ipa-i-long.mp3');

  // 5. Không có manifest -> fallback an toàn
  const noManifest = resolveIpaAudioSource(null, {
    kind: 'word',
    key: 'ship',
    accent: 'en-US',
  });
  assert.equal(noManifest.source, 'speech_synthesis');
  assert.equal(noManifest.url, null);
});

test('review export and import JSON preserve audioDecision (approved / needs_rerecord)', () => {
  const items = collectAllReviewItems();
  const first = items[0];
  const second = items[1];

  const session: ReviewSessionState = {
    reviewerName: 'Cô Minh Anh',
    records: {
      [first.id]: {
        itemId: first.id,
        category: first.category,
        decision: 'pass',
        audioDecision: 'approved',
        note: 'Giọng rõ',
        contentFingerprint: first.fingerprint,
        updatedAt: '2026-12-11T01:00:00.000Z',
      },
      [second.id]: {
        itemId: second.id,
        category: second.category,
        decision: 'needs_fix',
        audioDecision: 'needs_rerecord',
        note: 'Cần thu âm lại giọng UK',
        contentFingerprint: second.fingerprint,
        updatedAt: '2026-12-11T01:05:00.000Z',
      },
    },
  };

  const payload = buildReviewExportPayload({
    items,
    session,
    autoIssues: [],
    exportedAtIso: '2026-12-11T02:00:00.000Z',
  });

  const imported = parseReviewImportJson(JSON.stringify(payload));
  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.equal(imported.session.reviewerName, 'Cô Minh Anh');
    assert.equal(imported.importedCount, 2);
    assert.equal(imported.session.records[first.id]?.audioDecision, 'approved');
    assert.equal(imported.session.records[second.id]?.audioDecision, 'needs_rerecord');
  }

  const invalid = parseReviewImportJson('{"bad":true}');
  assert.equal(invalid.ok, false);
});
