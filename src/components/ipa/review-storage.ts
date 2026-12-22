import {
  REVIEW_CATEGORY_LABELS,
  type ReviewAutoIssue,
  type ReviewableItem,
  type ReviewCategory,
} from './review-checks';

export type ReviewDecision = 'pass' | 'needs_fix';

export type EffectiveDecision = 'unreviewed' | ReviewDecision;

export type AudioReviewDecision = 'approved' | 'needs_rerecord';

export interface SavedReviewRecord {
  itemId: string;
  category: ReviewCategory;
  decision: ReviewDecision;
  note: string;
  /** Trạng thái duyệt âm thanh mẫu (nếu gia sư đã rà file âm thanh của mục này) */
  audioDecision?: AudioReviewDecision;
  /** Dấu vân nội dung tại thời điểm rà */
  contentFingerprint: string;
  updatedAt: string;
}

export interface ReviewSessionState {
  reviewerName: string;
  records: Record<string, SavedReviewRecord>;
}

export interface EffectiveReviewState {
  effectiveDecision: EffectiveDecision;
  isStale: boolean;
  savedRecord: SavedReviewRecord | null;
}

export interface ReviewExportPayload {
  schemaVersion: 1;
  reviewerName: string;
  exportedAt: string;
  exportedDate: string;
  note: string;
  summary: {
    totalItems: number;
    reviewedValid: number;
    passCount: number;
    needsFixCount: number;
    unreviewedCount: number;
    staleCount: number;
    autoIssueCount: number;
  };
  autoIssues: ReviewAutoIssue[];
  decisions: Array<{
    itemId: string;
    category: ReviewCategory;
    title: string;
    effectiveDecision: EffectiveDecision;
    audioDecision?: AudioReviewDecision;
    isStale: boolean;
    note: string;
    contentFingerprint: string;
    updatedAt: string | null;
    autoIssues: ReviewAutoIssue[];
  }>;
}

const REVIEW_STORAGE_KEY = 'tutorcraft_ipa_review_v1';

/**
 * Xác định trạng thái hiệu lực của một mục rà dựa trên dấu vân nội dung:
 * Nếu nội dung hiện tại khác `contentFingerprint` lúc rà -> tự động về `'unreviewed'`
 * và gắn cờ `isStale: true` ("đã thay đổi từ lần rà trước").
 */
export function resolveEffectiveReviewState(
  savedRecord: SavedReviewRecord | undefined,
  currentFingerprint: string,
): EffectiveReviewState {
  if (!savedRecord) {
    return { effectiveDecision: 'unreviewed', isStale: false, savedRecord: null };
  }
  if (savedRecord.contentFingerprint !== currentFingerprint) {
    return {
      effectiveDecision: 'unreviewed',
      isStale: true,
      savedRecord,
    };
  }
  return {
    effectiveDecision: savedRecord.decision,
    isStale: false,
    savedRecord,
  };
}

export function loadReviewSession(): ReviewSessionState {
  if (typeof window === 'undefined') {
    return { reviewerName: '', records: {} };
  }
  try {
    const raw = window.localStorage.getItem(REVIEW_STORAGE_KEY);
    if (!raw) return { reviewerName: '', records: {} };
    const parsed = JSON.parse(raw) as Partial<ReviewSessionState>;
    return {
      reviewerName:
        typeof parsed.reviewerName === 'string' ? parsed.reviewerName : '',
      records:
        parsed.records && typeof parsed.records === 'object'
          ? parsed.records
          : {},
    };
  } catch {
    return { reviewerName: '', records: {} };
  }
}

export function saveReviewSession(state: ReviewSessionState): boolean {
  if (typeof window === 'undefined') return true;
  try {
    window.localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearReviewSession(): ReviewSessionState {
  const empty: ReviewSessionState = { reviewerName: '', records: {} };
  saveReviewSession(empty);
  return empty;
}

export function buildReviewExportPayload(params: {
  items: ReviewableItem[];
  session: ReviewSessionState;
  autoIssues: ReviewAutoIssue[];
  onlyNeedsFix?: boolean;
  exportedAtIso?: string;
}): ReviewExportPayload {
  const {
    items,
    session,
    autoIssues,
    onlyNeedsFix = false,
    exportedAtIso = new Date().toISOString(),
  } = params;

  const issuesByItem = new Map<string, ReviewAutoIssue[]>();
  for (const iss of autoIssues) {
    const list = issuesByItem.get(iss.itemId) ?? [];
    list.push(iss);
    issuesByItem.set(iss.itemId, list);
  }

  let passCount = 0;
  let needsFixCount = 0;
  let staleCount = 0;

  const allEntries = items.map((item) => {
    const eff = resolveEffectiveReviewState(
      session.records[item.id],
      item.fingerprint,
    );
    if (eff.effectiveDecision === 'pass') passCount++;
    else if (eff.effectiveDecision === 'needs_fix') needsFixCount++;
    if (eff.isStale) staleCount++;

    return {
      itemId: item.id,
      category: item.category,
      title: item.title,
      effectiveDecision: eff.effectiveDecision,
      ...(eff.savedRecord?.audioDecision
        ? { audioDecision: eff.savedRecord.audioDecision }
        : {}),
      isStale: eff.isStale,
      note: eff.savedRecord?.note ?? '',
      contentFingerprint: item.fingerprint,
      updatedAt: eff.savedRecord?.updatedAt ?? null,
      autoIssues: issuesByItem.get(item.id) ?? [],
    };
  });

  const reviewedValid = passCount + needsFixCount;
  const unreviewedCount = items.length - reviewedValid;

  const filteredDecisions = onlyNeedsFix
    ? allEntries.filter(
        (e) => e.effectiveDecision === 'needs_fix' || e.isStale,
      )
    : allEntries;

  return {
    schemaVersion: 1,
    reviewerName: session.reviewerName.trim() || '(Chưa nhập tên người rà)',
    exportedAt: exportedAtIso,
    exportedDate: exportedAtIso.slice(0, 10),
    note: 'File xuất kết quả rà nội dung IPA & Luyện nghe. Không tự đổi trạng thái dữ liệu gốc.',
    summary: {
      totalItems: items.length,
      reviewedValid,
      passCount,
      needsFixCount,
      unreviewedCount,
      staleCount,
      autoIssueCount: autoIssues.length,
    },
    autoIssues,
    decisions: filteredDecisions,
  };
}

export function buildReviewExportMarkdown(payload: ReviewExportPayload): string {
  const lines: string[] = [];
  lines.push('# Báo cáo rà nội dung IPA & Luyện nghe');
  lines.push('');
  lines.push(`- **Người rà:** ${payload.reviewerName}`);
  lines.push(`- **Ngày xuất:** ${payload.exportedDate} (${payload.exportedAt})`);
  lines.push(
    `- **Tổng hợp:** Đã rà ${payload.summary.reviewedValid}/${payload.summary.totalItems} · Đạt: ${payload.summary.passCount} · Cần sửa: ${payload.summary.needsFixCount} · Chưa rà: ${payload.summary.unreviewedCount} · Đổi sau khi rà: ${payload.summary.staleCount}`,
  );
  lines.push(`- **Cảnh báo tự động:** ${payload.summary.autoIssueCount}`);
  lines.push('');

  lines.push('## 1. Cảnh báo tự kiểm tra');
  if (payload.autoIssues.length === 0) {
    lines.push('- Không phát hiện lỗi tự động.');
  } else {
    for (const iss of payload.autoIssues) {
      lines.push(
        `- [${iss.severity.toUpperCase()}] \`${iss.itemId}\` (${REVIEW_CATEGORY_LABELS[iss.category]}): ${iss.message}`,
      );
    }
  }
  lines.push('');

  lines.push('## 2. Chi tiết kết quả rà');
  const needsFix = payload.decisions.filter(
    (d) => d.effectiveDecision === 'needs_fix',
  );
  const stale = payload.decisions.filter((d) => d.isStale);
  const passed = payload.decisions.filter((d) => d.effectiveDecision === 'pass');

  lines.push(`### Cần sửa (${needsFix.length})`);
  if (needsFix.length === 0) {
    lines.push('- Không có mục nào đánh dấu Cần sửa.');
  } else {
    for (const d of needsFix) {
      lines.push(
        `- \`${d.itemId}\` (${REVIEW_CATEGORY_LABELS[d.category]}) — **${d.title}** | Dấu vân: \`${d.contentFingerprint}\`${d.note ? ` | Ghi chú: ${d.note}` : ''}`,
      );
    }
  }
  lines.push('');

  if (stale.length > 0) {
    lines.push(`### Đã thay đổi từ lần rà trước (${stale.length})`);
    for (const d of stale) {
      lines.push(
        `- \`${d.itemId}\` — **${d.title}** (cần rà lại, dấu vân mới \`${d.contentFingerprint}\`)`,
      );
    }
    lines.push('');
  }

  lines.push(`### Đạt (${passed.length})`);
  if (passed.length === 0) {
    lines.push('- Chưa có mục nào đánh dấu Đạt.');
  } else {
    for (const d of passed) {
      lines.push(
        `- \`${d.itemId}\` (${REVIEW_CATEGORY_LABELS[d.category]}) — ${d.title} \`[${d.contentFingerprint}]\`${d.note ? ` — ${d.note}` : ''}`,
      );
    }
  }

  return lines.join('\n');
}

/**
 * Nhập lại file JSON đã xuất từ trang /ipa-demo/review (hỗ trợ cả trạng thái duyệt nội dung & âm thanh).
 * Trả về phiên rà hợp nhất hoặc báo lỗi rõ nếu file sai định dạng.
 */
export function parseReviewImportJson(
  rawText: string,
): { ok: true; session: ReviewSessionState; importedCount: number } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'File không phải JSON hợp lệ.' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Cấu trúc file JSON không đúng.' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.schemaVersion !== 1 || !Array.isArray(obj.decisions)) {
    return {
      ok: false,
      error: 'File không đúng định dạng báo cáo rà IPA (schemaVersion: 1).',
    };
  }

  const records: Record<string, SavedReviewRecord> = {};
  let importedCount = 0;

  for (const rawDec of obj.decisions) {
    if (!rawDec || typeof rawDec !== 'object') continue;
    const d = rawDec as Record<string, unknown>;
    const itemId = typeof d.itemId === 'string' ? d.itemId.trim() : '';
    const category = typeof d.category === 'string' ? (d.category as ReviewCategory) : null;
    const fp = typeof d.contentFingerprint === 'string' ? d.contentFingerprint : '';
    const eff = d.effectiveDecision;
    const audioDec =
      d.audioDecision === 'approved' || d.audioDecision === 'needs_rerecord'
        ? d.audioDecision
        : undefined;

    if (!itemId || !category || !fp) continue;
    if (eff !== 'pass' && eff !== 'needs_fix' && !audioDec) continue;

    records[itemId] = {
      itemId,
      category,
      decision: eff === 'pass' ? 'pass' : 'needs_fix',
      note: typeof d.note === 'string' ? d.note : '',
      ...(audioDec ? { audioDecision: audioDec } : {}),
      contentFingerprint: fp,
      updatedAt:
        typeof d.updatedAt === 'string' && d.updatedAt
          ? d.updatedAt
          : new Date().toISOString(),
    };
    importedCount++;
  }

  const reviewerName =
    typeof obj.reviewerName === 'string' &&
    obj.reviewerName !== '(Chưa nhập tên người rà)'
      ? obj.reviewerName
      : '';

  return {
    ok: true,
    session: { reviewerName, records },
    importedCount,
  };
}
