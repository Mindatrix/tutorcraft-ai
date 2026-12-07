import assert from 'node:assert/strict';
import test from 'node:test';
import {
  collectAllReviewItems,
  computeContentFingerprint,
  getDefaultReviewDataset,
  runReviewAutoChecks,
} from '../src/components/ipa/review-checks';
import {
  buildReviewExportMarkdown,
  buildReviewExportPayload,
  resolveEffectiveReviewState,
  type SavedReviewRecord,
} from '../src/components/ipa/review-storage';

test('collectAllReviewItems aggregates all 96 draft items without mutating source', () => {
  const items = collectAllReviewItems();
  assert.equal(items.length, 96);

  const byCat = items.reduce<Record<string, number>>((acc, item) => {
    acc[item.category] = (acc[item.category] ?? 0) + 1;
    return acc;
  }, {});

  assert.equal(byCat.ipa_sound, 44);
  assert.equal(byCat.minimal_pair, 18);
  assert.equal(byCat.word_choice, 12);
  assert.equal(byCat.fill_blank, 12);
  assert.equal(byCat.dictation, 10);

  for (const item of items) {
    assert.equal(item.reviewStatus, 'draft');
    assert.equal(item.fingerprint.length, 8);
  }
});

test('runReviewAutoChecks reports zero errors on the current 96-item dataset', () => {
  const issues = runReviewAutoChecks();
  const errors = issues.filter((i) => i.severity === 'error');
  assert.equal(
    errors.length,
    0,
    `Expected 0 auto-check errors, got: ${errors.map((e) => `${e.itemId}:${e.message}`).join('; ')}`,
  );
});

test('runReviewAutoChecks detects duplicate sentences, missing meanings, and IPA mismatches', () => {
  const base = getDefaultReviewDataset();

  const mutated = {
    ...base,
    ipaSounds: base.ipaSounds.map((s, idx) =>
      idx === 0 ? { ...s, mouthTip: '   ' } : s,
    ),
    minimalPairs: base.minimalPairs.map((p, idx) =>
      idx === 0
        ? {
            ...p,
            wordB: { ...p.wordB, ipaUs: '/bed/', ipaUk: '/bed/' },
          }
        : p,
    ),
    dictations: [
      ...base.dictations,
      {
        ...base.dictations[0],
        id: 'dt-dup-sentence',
        sentence: base.dictations[0].sentence.toUpperCase(),
        vietnamese: '',
      },
    ],
  };

  const issues = runReviewAutoChecks(mutated);
  assert.ok(
    issues.some((i) => i.code === 'missing_field' && i.itemId === base.ipaSounds[0].id),
    'should detect empty mouthTip',
  );
  assert.ok(
    issues.some((i) => i.code === 'minimal_pair_diff' && i.itemId === base.minimalPairs[0].id),
    'should detect minimal pair diff != 1',
  );
  assert.ok(
    issues.some((i) => i.code === 'duplicate_sentence' && i.itemId === 'dt-dup-sentence'),
    'should detect duplicate sentence (case-insensitive)',
  );
  assert.ok(
    issues.some((i) => i.code === 'missing_field' && i.itemId === 'dt-dup-sentence'),
    'should detect empty vietnamese meaning',
  );
});

test('content fingerprint changes when content changes and reverts decision to unreviewed (stale)', () => {
  const fp1 = computeContentFingerprint({ word: 'pool', vietnamese: 'hồ bơi' });
  const fp2 = computeContentFingerprint({ word: 'pool', vietnamese: 'bể bơi' });
  assert.notEqual(fp1, fp2);

  const saved: SavedReviewRecord = {
    itemId: 'mp-pool-pull',
    category: 'minimal_pair',
    decision: 'pass',
    note: 'Ổn',
    contentFingerprint: fp1,
    updatedAt: '2026-12-04T12:00:00.000Z',
  };

  const unchanged = resolveEffectiveReviewState(saved, fp1);
  assert.equal(unchanged.effectiveDecision, 'pass');
  assert.equal(unchanged.isStale, false);

  const changed = resolveEffectiveReviewState(saved, fp2);
  assert.equal(changed.effectiveDecision, 'unreviewed');
  assert.equal(changed.isStale, true);
  assert.equal(changed.savedRecord?.note, 'Ổn');
});

test('export JSON and Markdown include reviewer name, date, fingerprints, and auto warnings', () => {
  const items = collectAllReviewItems();
  const autoIssues = runReviewAutoChecks();
  const target = items[0];

  const payload = buildReviewExportPayload({
    items,
    autoIssues,
    exportedAtIso: '2026-12-04T15:30:00.000Z',
    session: {
      reviewerName: 'Cô Minh Anh',
      records: {
        [target.id]: {
          itemId: target.id,
          category: target.category,
          decision: 'needs_fix',
          note: 'Rút gọn mẹo đặt miệng',
          contentFingerprint: target.fingerprint,
          updatedAt: '2026-12-04T15:25:00.000Z',
        },
      },
    },
  });

  assert.equal(payload.reviewerName, 'Cô Minh Anh');
  assert.equal(payload.exportedDate, '2026-12-04');
  assert.equal(payload.summary.totalItems, 96);
  assert.equal(payload.summary.needsFixCount, 1);
  assert.equal(payload.summary.autoIssueCount, autoIssues.length);

  const md = buildReviewExportMarkdown(payload);
  assert.ok(md.includes('Cô Minh Anh'));
  assert.ok(md.includes('2026-12-04'));
  assert.ok(md.includes('Rút gọn mẹo đặt miệng'));
  assert.ok(md.includes(target.fingerprint));
  assert.ok(md.includes('## 1. Cảnh báo tự kiểm tra'));
});
