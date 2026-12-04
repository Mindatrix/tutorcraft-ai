import { normalizeAnswerText } from './dictation-grade';
import { IPA_SOUNDS } from './ipa-data';
import {
  countPhonemeDifferences,
  DICTATION_ITEMS,
  FILL_BLANK_ITEMS,
  MINIMAL_PAIR_ITEMS,
  WORD_CHOICE_ITEMS,
} from './listening-data';
import { IPA_CATEGORY_LABELS, type IpaSound } from './types';
import type {
  DictationItem,
  FillBlankItem,
  MinimalPairItem,
  WordChoiceItem,
} from './listening-types';

export type ReviewCategory =
  | 'ipa_sound'
  | 'minimal_pair'
  | 'word_choice'
  | 'fill_blank'
  | 'dictation';

export type ReviewIssueSeverity = 'error' | 'warning';

export interface ReviewAutoIssue {
  itemId: string;
  category: ReviewCategory;
  severity: ReviewIssueSeverity;
  code:
    | 'duplicate_id'
    | 'duplicate_sentence'
    | 'duplicate_pair'
    | 'duplicate_option'
    | 'missing_field'
    | 'sentence_mismatch'
    | 'minimal_pair_diff'
    | 'invalid_ipa_id'
    | 'malformed_ipa'
    | 'cross_table_ipa_mismatch';
  message: string;
}

export interface ReviewAudioSample {
  label: string;
  text: string;
  ipaUs?: string;
  ipaUk?: string;
  vietnamese?: string;
}

export interface ReviewableItem {
  id: string;
  category: ReviewCategory;
  levelLabel: string;
  title: string;
  subtitle: string;
  vietnamese: string;
  /** Mẹo đặt miệng hoặc ghi chú ngữ cảnh */
  extraText?: string;
  ipaIds: string[];
  reviewStatus: 'draft' | 'reviewed';
  /** Các từ/câu có thể nghe thử US/UK (không bao giờ gồm âm rời IPA) */
  audioSamples: ReviewAudioSample[];
  /** Dấu vân nội dung hiện tại để phát hiện thay đổi sau khi rà */
  fingerprint: string;
}

export const REVIEW_CATEGORY_LABELS: Record<ReviewCategory, string> = {
  ipa_sound: '44 âm IPA',
  minimal_pair: 'Cặp âm gần giống',
  word_choice: 'Nghe chọn từ',
  fill_blank: 'Điền từ câu ngắn',
  dictation: 'Chép chính tả',
};

/**
 * Tạo dấu vân ổn định (FNV-1a 32-bit hex) từ nội dung chuẩn hóa của một mục.
 * Bất kỳ thay đổi nào về chữ, phiên âm, nghĩa, mẹo đặt miệng hay câu ví dụ sẽ đổi dấu vân.
 */
export function computeContentFingerprint(payload: unknown): string {
  const json = JSON.stringify(payload);
  let hash = 0x811c9dc5;
  for (let i = 0; i < json.length; i++) {
    hash ^= json.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export interface ReviewDatasetBundle {
  ipaSounds: IpaSound[];
  minimalPairs: MinimalPairItem[];
  wordChoices: WordChoiceItem[];
  fillBlanks: FillBlankItem[];
  dictations: DictationItem[];
}

export function getDefaultReviewDataset(): ReviewDatasetBundle {
  return {
    ipaSounds: IPA_SOUNDS,
    minimalPairs: MINIMAL_PAIR_ITEMS,
    wordChoices: WORD_CHOICE_ITEMS,
    fillBlanks: FILL_BLANK_ITEMS,
    dictations: DICTATION_ITEMS,
  };
}

/**
 * Gom toàn bộ 96 mục dữ liệu nháp thành danh sách thống nhất để rà (chỉ đọc, không sửa nguồn).
 */
export function collectAllReviewItems(
  dataset: ReviewDatasetBundle = getDefaultReviewDataset(),
): ReviewableItem[] {
  const items: ReviewableItem[] = [];

  for (const sound of dataset.ipaSounds) {
    const catLabel = IPA_CATEGORY_LABELS[sound.category].vi;
    const voicingText =
      sound.voicing === 'voiced'
        ? ' · Hữu thanh'
        : sound.voicing === 'voiceless'
          ? ' · Vô thanh'
          : '';
    const payload = {
      id: sound.id,
      symbol: sound.symbol,
      category: sound.category,
      voicing: sound.voicing ?? null,
      mouthTip: sound.mouthTip,
      humanAudioUrl: sound.humanAudioUrl,
      examples: sound.examples,
    };

    items.push({
      id: sound.id,
      category: 'ipa_sound',
      levelLabel: `${catLabel}${voicingText}`,
      title: `/${sound.symbol}/`,
      subtitle: sound.humanAudioUrl
        ? 'Đã gắn file âm rời người thật'
        : 'Âm rời: chờ gắn file người thật (không dùng TTS)',
      vietnamese: sound.examples
        .map((e) => `${e.word} (${e.vietnamese})`)
        .join(' · '),
      extraText: `Mẹo đặt miệng: ${sound.mouthTip}`,
      ipaIds: [sound.id],
      reviewStatus: sound.reviewStatus,
      audioSamples: sound.examples.map((e) => ({
        label: e.word,
        text: e.word,
        ipaUs: e.ipaUs,
        ipaUk: e.ipaUk,
        vietnamese: e.vietnamese,
      })),
      fingerprint: computeContentFingerprint(payload),
    });
  }

  for (const pair of dataset.minimalPairs) {
    const payload = {
      id: pair.id,
      level: pair.level,
      ipaIds: pair.ipaIds,
      contrastLabel: pair.contrastLabel,
      wordA: pair.wordA,
      wordB: pair.wordB,
    };
    items.push({
      id: pair.id,
      category: 'minimal_pair',
      levelLabel: pair.level,
      title: `${pair.wordA.word} ↔ ${pair.wordB.word}`,
      subtitle: `Cặp âm ${pair.contrastLabel} · US ${pair.wordA.ipaUs} / ${pair.wordB.ipaUs} · UK ${pair.wordA.ipaUk} / ${pair.wordB.ipaUk}`,
      vietnamese: `${pair.wordA.vietnamese} ↔ ${pair.wordB.vietnamese}`,
      ipaIds: [...pair.ipaIds],
      reviewStatus: pair.reviewStatus,
      audioSamples: [
        {
          label: pair.wordA.word,
          text: pair.wordA.word,
          ipaUs: pair.wordA.ipaUs,
          ipaUk: pair.wordA.ipaUk,
          vietnamese: pair.wordA.vietnamese,
        },
        {
          label: pair.wordB.word,
          text: pair.wordB.word,
          ipaUs: pair.wordB.ipaUs,
          ipaUk: pair.wordB.ipaUk,
          vietnamese: pair.wordB.vietnamese,
        },
      ],
      fingerprint: computeContentFingerprint(payload),
    });
  }

  for (const wc of dataset.wordChoices) {
    const payload = {
      id: wc.id,
      level: wc.level,
      ipaIds: wc.ipaIds,
      target: wc.target,
      distractors: wc.distractors,
    };
    items.push({
      id: wc.id,
      category: 'word_choice',
      levelLabel: wc.level,
      title: wc.target.word,
      subtitle: `US ${wc.target.ipaUs} · UK ${wc.target.ipaUk} · Nhiễu: ${wc.distractors.map((d) => d.word).join(', ')}`,
      vietnamese: wc.target.vietnamese,
      ipaIds: [...wc.ipaIds],
      reviewStatus: wc.reviewStatus,
      audioSamples: [
        {
          label: wc.target.word,
          text: wc.target.word,
          ipaUs: wc.target.ipaUs,
          ipaUk: wc.target.ipaUk,
          vietnamese: wc.target.vietnamese,
        },
      ],
      fingerprint: computeContentFingerprint(payload),
    });
  }

  for (const fb of dataset.fillBlanks) {
    const payload = {
      id: fb.id,
      level: fb.level,
      variant: fb.variant,
      ipaIds: fb.ipaIds,
      sentenceBefore: fb.sentenceBefore,
      sentenceAfter: fb.sentenceAfter,
      fullSentence: fb.fullSentence,
      vietnamese: fb.vietnamese,
      answer: fb.answer,
      distractors: fb.distractors ?? null,
    };
    const variantLabel = fb.variant === 'a2_choice' ? 'A2 · Chọn từ' : 'B1 · Gõ từ';
    items.push({
      id: fb.id,
      category: 'fill_blank',
      levelLabel: variantLabel,
      title: `${fb.sentenceBefore} [${fb.answer.word}] ${fb.sentenceAfter}`.replace(
        /\s+/g,
        ' ',
      ),
      subtitle:
        fb.variant === 'a2_choice' && fb.distractors
          ? `Đáp án: ${fb.answer.word} (${fb.answer.ipaUs}) · Nhiễu: ${fb.distractors.map((d) => d.word).join(', ')}`
          : `Đáp án gõ: ${fb.answer.word} (US ${fb.answer.ipaUs} · UK ${fb.answer.ipaUk})`,
      vietnamese: fb.vietnamese,
      ipaIds: [...fb.ipaIds],
      reviewStatus: fb.reviewStatus,
      audioSamples: [
        {
          label: 'Nghe cả câu',
          text: fb.fullSentence,
          vietnamese: fb.vietnamese,
        },
        {
          label: fb.answer.word,
          text: fb.answer.word,
          ipaUs: fb.answer.ipaUs,
          ipaUk: fb.answer.ipaUk,
          vietnamese: fb.answer.vietnamese,
        },
      ],
      fingerprint: computeContentFingerprint(payload),
    });
  }

  for (const dt of dataset.dictations) {
    const payload = {
      id: dt.id,
      level: dt.level,
      ipaIds: dt.ipaIds,
      sentence: dt.sentence,
      vietnamese: dt.vietnamese,
    };
    items.push({
      id: dt.id,
      category: 'dictation',
      levelLabel: dt.level,
      title: dt.sentence,
      subtitle: `${dt.sentence.trim().split(/\s+/).length} từ`,
      vietnamese: dt.vietnamese,
      ipaIds: [...dt.ipaIds],
      reviewStatus: dt.reviewStatus,
      audioSamples: [
        {
          label: 'Nghe câu',
          text: dt.sentence,
          vietnamese: dt.vietnamese,
        },
      ],
      fingerprint: computeContentFingerprint(payload),
    });
  }

  return items;
}

function isValidSlashIpa(ipa: string): boolean {
  const t = ipa.trim();
  return t.length >= 3 && t.startsWith('/') && t.endsWith('/');
}

/**
 * Tự động kiểm tra lỗi dễ thấy trên toàn bộ bộ dữ liệu IPA & Luyện nghe:
 * trùng ID, trùng câu, trùng cặp từ, thiếu nghĩa/mẹo, câu ghép không khớp,
 * cặp âm tối thiểu sai số âm vị, ipaId không tồn tại, và phiên âm lệch giữa các bảng.
 */
export function runReviewAutoChecks(
  dataset: ReviewDatasetBundle = getDefaultReviewDataset(),
): ReviewAutoIssue[] {
  const issues: ReviewAutoIssue[] = [];
  const validIpaIds = new Set(dataset.ipaSounds.map((s) => s.id));
  const seenIds = new Set<string>();
  const seenSentences = new Map<string, string>();
  const seenPairs = new Map<string, string>();

  // Theo dõi phiên âm theo từng từ tiếng Anh để phát hiện lệch giữa các bảng
  const wordIpaRegistry = new Map<
    string,
    { ipaUs: string; ipaUk: string; firstItemId: string }
  >();

  const registerId = (id: string, category: ReviewCategory) => {
    if (seenIds.has(id)) {
      issues.push({
        itemId: id,
        category,
        severity: 'error',
        code: 'duplicate_id',
        message: `Trùng mã định danh "${id}".`,
      });
    } else {
      seenIds.add(id);
    }
  };

  const checkWordIpa = (
    itemId: string,
    category: ReviewCategory,
    word: string,
    ipaUs: string,
    ipaUk: string,
    vietnamese: string,
  ) => {
    if (!word.trim() || !vietnamese.trim()) {
      issues.push({
        itemId,
        category,
        severity: 'error',
        code: 'missing_field',
        message: `Từ "${word || '(trống)'}" bị thiếu từ hoặc thiếu nghĩa tiếng Việt.`,
      });
    }
    if (!isValidSlashIpa(ipaUs) || !isValidSlashIpa(ipaUk)) {
      issues.push({
        itemId,
        category,
        severity: 'error',
        code: 'malformed_ipa',
        message: `Phiên âm của "${word}" chưa đúng định dạng /.../ (US: "${ipaUs}", UK: "${ipaUk}").`,
      });
      return;
    }

    const key = word.trim().toLowerCase();
    const prev = wordIpaRegistry.get(key);
    if (!prev) {
      wordIpaRegistry.set(key, { ipaUs, ipaUk, firstItemId: itemId });
    } else if (prev.ipaUs !== ipaUs || prev.ipaUk !== ipaUk) {
      issues.push({
        itemId,
        category,
        severity: 'warning',
        code: 'cross_table_ipa_mismatch',
        message: `Từ "${word}" có phiên âm (${ipaUs} / ${ipaUk}) khác với mục "${prev.firstItemId}" (${prev.ipaUs} / ${prev.ipaUk}).`,
      });
    }
  };

  // 1. Kiểm tra 44 âm IPA
  for (const sound of dataset.ipaSounds) {
    registerId(sound.id, 'ipa_sound');
    if (!sound.mouthTip.trim()) {
      issues.push({
        itemId: sound.id,
        category: 'ipa_sound',
        severity: 'error',
        code: 'missing_field',
        message: `Âm /${sound.symbol}/ bị thiếu mẹo đặt miệng.`,
      });
    }
    const exWords = new Set<string>();
    for (const ex of sound.examples) {
      const lower = ex.word.trim().toLowerCase();
      if (exWords.has(lower)) {
        issues.push({
          itemId: sound.id,
          category: 'ipa_sound',
          severity: 'error',
          code: 'duplicate_option',
          message: `Âm /${sound.symbol}/ bị trùng từ ví dụ "${ex.word}".`,
        });
      }
      exWords.add(lower);
      checkWordIpa(sound.id, 'ipa_sound', ex.word, ex.ipaUs, ex.ipaUk, ex.vietnamese);
    }
  }

  // 2. Kiểm tra Cặp âm gần giống
  for (const pair of dataset.minimalPairs) {
    registerId(pair.id, 'minimal_pair');
    checkWordIpa(
      pair.id,
      'minimal_pair',
      pair.wordA.word,
      pair.wordA.ipaUs,
      pair.wordA.ipaUk,
      pair.wordA.vietnamese,
    );
    checkWordIpa(
      pair.id,
      'minimal_pair',
      pair.wordB.word,
      pair.wordB.ipaUs,
      pair.wordB.ipaUk,
      pair.wordB.vietnamese,
    );

    const pairKey = [
      pair.wordA.word.trim().toLowerCase(),
      pair.wordB.word.trim().toLowerCase(),
    ]
      .sort()
      .join('::');
    const prevPairId = seenPairs.get(pairKey);
    if (prevPairId) {
      issues.push({
        itemId: pair.id,
        category: 'minimal_pair',
        severity: 'error',
        code: 'duplicate_pair',
        message: `Cặp "${pair.wordA.word} / ${pair.wordB.word}" trùng với mục "${prevPairId}".`,
      });
    } else {
      seenPairs.set(pairKey, pair.id);
    }

    const usDiff = countPhonemeDifferences(pair.wordA.ipaUs, pair.wordB.ipaUs);
    const ukDiff = countPhonemeDifferences(pair.wordA.ipaUk, pair.wordB.ipaUk);
    if (usDiff !== 1 || ukDiff !== 1) {
      issues.push({
        itemId: pair.id,
        category: 'minimal_pair',
        severity: 'error',
        code: 'minimal_pair_diff',
        message: `Cặp "${pair.wordA.word}/${pair.wordB.word}" phải khác đúng 1 âm vị (hiện US: ${usDiff}, UK: ${ukDiff}).`,
      });
    }

    for (const ipaId of pair.ipaIds) {
      if (!validIpaIds.has(ipaId)) {
        issues.push({
          itemId: pair.id,
          category: 'minimal_pair',
          severity: 'error',
          code: 'invalid_ipa_id',
          message: `Mã âm IPA "${ipaId}" không tồn tại trong bảng 44 âm.`,
        });
      }
    }
  }

  // 3. Kiểm tra Nghe chọn từ
  for (const wc of dataset.wordChoices) {
    registerId(wc.id, 'word_choice');
    const allOpts = [wc.target, ...wc.distractors];
    const seen = new Set<string>();
    for (const opt of allOpts) {
      const lower = opt.word.trim().toLowerCase();
      if (seen.has(lower)) {
        issues.push({
          itemId: wc.id,
          category: 'word_choice',
          severity: 'error',
          code: 'duplicate_option',
          message: `Trùng phương án "${opt.word}" trong câu nghe chọn từ.`,
        });
      }
      seen.add(lower);
      checkWordIpa(wc.id, 'word_choice', opt.word, opt.ipaUs, opt.ipaUk, opt.vietnamese);
    }
    for (const ipaId of wc.ipaIds) {
      if (!validIpaIds.has(ipaId)) {
        issues.push({
          itemId: wc.id,
          category: 'word_choice',
          severity: 'error',
          code: 'invalid_ipa_id',
          message: `Mã âm IPA "${ipaId}" không tồn tại trong bảng 44 âm.`,
        });
      }
    }
  }

  // 4. Kiểm tra Điền từ câu ngắn
  for (const fb of dataset.fillBlanks) {
    registerId(fb.id, 'fill_blank');
    if (!fb.vietnamese.trim() || !fb.fullSentence.trim()) {
      issues.push({
        itemId: fb.id,
        category: 'fill_blank',
        severity: 'error',
        code: 'missing_field',
        message: 'Thiếu câu hoàn chỉnh hoặc nghĩa tiếng Việt.',
      });
    }
    const rebuilt = `${fb.sentenceBefore} ${fb.answer.word} ${fb.sentenceAfter}`
      .replace(/\s+/g, ' ')
      .trim();
    if (rebuilt !== fb.fullSentence.trim()) {
      issues.push({
        itemId: fb.id,
        category: 'fill_blank',
        severity: 'error',
        code: 'sentence_mismatch',
        message: `Câu ghép "${rebuilt}" không khớp fullSentence "${fb.fullSentence}".`,
      });
    }
    const normSentence = normalizeAnswerText(fb.fullSentence);
    const prevSentenceId = seenSentences.get(normSentence);
    if (prevSentenceId) {
      issues.push({
        itemId: fb.id,
        category: 'fill_blank',
        severity: 'error',
        code: 'duplicate_sentence',
        message: `Câu "${fb.fullSentence}" bị trùng với mục "${prevSentenceId}".`,
      });
    } else {
      seenSentences.set(normSentence, fb.id);
    }

    checkWordIpa(
      fb.id,
      'fill_blank',
      fb.answer.word,
      fb.answer.ipaUs,
      fb.answer.ipaUk,
      fb.answer.vietnamese,
    );
    if (fb.variant === 'a2_choice' && fb.distractors) {
      const seen = new Set<string>([fb.answer.word.trim().toLowerCase()]);
      for (const d of fb.distractors) {
        const lower = d.word.trim().toLowerCase();
        if (seen.has(lower)) {
          issues.push({
            itemId: fb.id,
            category: 'fill_blank',
            severity: 'error',
            code: 'duplicate_option',
            message: `Trùng phương án nhiễu "${d.word}".`,
          });
        }
        seen.add(lower);
        checkWordIpa(fb.id, 'fill_blank', d.word, d.ipaUs, d.ipaUk, d.vietnamese);
      }
    }
    for (const ipaId of fb.ipaIds) {
      if (!validIpaIds.has(ipaId)) {
        issues.push({
          itemId: fb.id,
          category: 'fill_blank',
          severity: 'error',
          code: 'invalid_ipa_id',
          message: `Mã âm IPA "${ipaId}" không tồn tại trong bảng 44 âm.`,
        });
      }
    }
  }

  // 5. Kiểm tra Chép chính tả
  for (const dt of dataset.dictations) {
    registerId(dt.id, 'dictation');
    if (!dt.sentence.trim() || !dt.vietnamese.trim()) {
      issues.push({
        itemId: dt.id,
        category: 'dictation',
        severity: 'error',
        code: 'missing_field',
        message: 'Thiếu câu tiếng Anh hoặc nghĩa tiếng Việt.',
      });
    }
    const normSentence = normalizeAnswerText(dt.sentence);
    const prevSentenceId = seenSentences.get(normSentence);
    if (prevSentenceId) {
      issues.push({
        itemId: dt.id,
        category: 'dictation',
        severity: 'error',
        code: 'duplicate_sentence',
        message: `Câu "${dt.sentence}" bị trùng với mục "${prevSentenceId}".`,
      });
    } else {
      seenSentences.set(normSentence, dt.id);
    }
    for (const ipaId of dt.ipaIds) {
      if (!validIpaIds.has(ipaId)) {
        issues.push({
          itemId: dt.id,
          category: 'dictation',
          severity: 'error',
          code: 'invalid_ipa_id',
          message: `Mã âm IPA "${ipaId}" không tồn tại trong bảng 44 âm.`,
        });
      }
    }
  }

  return issues;
}
