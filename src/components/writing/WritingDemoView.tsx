'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Download,
  FileText,
  GraduationCap,
  Info,
  PenLine,
  Plus,
  RotateCcw,
  Shuffle,
  Upload,
  X,
} from 'lucide-react';
import StudyBackLink from '../learn/StudyBackLink';
import { basicRuleBasedGrader, countWords } from './grader';
import {
  getPromptById,
  SELF_CHECK_CRITERIA,
  WRITING_LEVEL_LABELS_VI,
  WRITING_LEVELS,
  WRITING_PROMPTS,
  WRITING_TOPICS,
} from './prompts';
import {
  createEmptyTutorReview,
  createEmptyWritingStore,
  exportWritingBackupJson,
  importWritingBackup,
  loadWritingStore,
  parseAndValidateWritingBackup,
  restoreWritingPreReplaceBackup,
  saveWritingStore,
  upsertWritingSubmission,
  type WritingBackupPayload,
  type WritingImportMode,
} from './storage';
import type {
  WritingGrader,
  WritingLengthKind,
  WritingLevel,
  WritingStoreSnapshot,
  WritingSubmission,
  WritingTopic,
} from './types';

interface WritingDemoViewProps {
  /** Bộ chấm tách riêng qua interface WritingGrader để sau này cắm thêm bộ chấm AI mà không sửa UI */
  grader?: WritingGrader;
}

export default function WritingDemoView({
  grader = basicRuleBasedGrader,
}: WritingDemoViewProps) {
  const [loaded, setLoaded] = useState(false);
  const [store, setStore] = useState<WritingStoreSnapshot>(
    createEmptyWritingStore,
  );
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  // Bộ lọc ngân hàng đề (cấp độ, độ dài, chủ đề)
  const [selectedLevel, setSelectedLevel] = useState<'all' | WritingLevel>(
    'Beginner',
  );
  const [lengthFilter, setLengthFilter] = useState<'all' | WritingLengthKind>(
    'all',
  );
  const [topicFilter, setTopicFilter] = useState<'all' | WritingTopic>('all');
  const [selectedPromptId, setSelectedPromptId] = useState<string>(
    WRITING_PROMPTS[0].id,
  );

  // Vai trò xem: học viên viết & xem nhận xét vs gia sư chấm & ghi nhận xét
  const [viewRole, setViewRole] = useState<'student' | 'tutor'>('student');
  const [saveStatus, setSaveStatus] = useState<string>('Tự động lưu trên máy');

  // Xuất / Nhập JSON + Hoàn tác sau khi thay thế
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [undoReplaceKey, setUndoReplaceKey] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    payload: WritingBackupPayload;
    summary: {
      version: number;
      exportedAt: string;
      submissionCount: number;
      reviewedCount: number;
    };
  } | null>(null);
  const [importMode, setImportMode] = useState<WritingImportMode>('merge');

  // Nạp dữ liệu localStorage sau khi mount (không làm lệch hydration)
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const res = loadWritingStore();
      setStore(res.store);
      if (res.corrupted) {
        setStorageWarning(
          'Dữ liệu luyện viết trước đó bị lỗi định dạng JSON nên đã tạm khởi tạo danh sách trống.',
        );
      }
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Đóng hộp thoại Nhập JSON bằng phím Esc
  useEffect(() => {
    if (!pendingImport) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setPendingImport(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingImport]);

  const filteredPrompts = useMemo(() => {
    return WRITING_PROMPTS.filter((p) => {
      if (selectedLevel !== 'all' && p.level !== selectedLevel) return false;
      if (lengthFilter !== 'all' && p.lengthKind !== lengthFilter) return false;
      if (topicFilter !== 'all' && p.topic !== topicFilter) return false;
      return true;
    });
  }, [selectedLevel, lengthFilter, topicFilter]);

  const activePrompt = useMemo(() => {
    return getPromptById(selectedPromptId) ?? WRITING_PROMPTS[0];
  }, [selectedPromptId]);

  const submissionsByPromptId = useMemo(() => {
    const map = new Map<string, WritingSubmission>();
    for (const s of store.submissions) {
      map.set(s.promptId, s);
    }
    return map;
  }, [store.submissions]);

  const activeSubmission: WritingSubmission = useMemo(() => {
    const existing = submissionsByPromptId.get(activePrompt.id);
    if (existing) return existing;
    return {
      id: `ws-${activePrompt.id}`,
      promptId: activePrompt.id,
      content: '',
      checkedItemIds: [],
      tutorReview: createEmptyTutorReview(),
      status: 'draft',
      createdAt: '',
      updatedAt: '',
    };
  }, [submissionsByPromptId, activePrompt.id]);

  // Chấm tự kiểm + kiểm tra cơ bản qua interface WritingGrader
  const gradeResult = useMemo(() => {
    return grader.grade({
      content: activeSubmission.content,
      prompt: activePrompt,
      checkedItemIds: activeSubmission.checkedItemIds,
    });
  }, [grader, activeSubmission.content, activePrompt, activeSubmission.checkedItemIds]);

  const persistSubmission = (
    updater: (prev: WritingSubmission) => WritingSubmission,
    statusLabel = 'Đã tự động lưu trên máy',
  ) => {
    const nowIso = new Date().toISOString();
    const base: WritingSubmission = {
      ...activeSubmission,
      createdAt: activeSubmission.createdAt || nowIso,
      updatedAt: nowIso,
    };
    const updated = updater(base);
    const nextStore = upsertWritingSubmission(store, updated);
    setStore(nextStore);
    const saved = saveWritingStore(nextStore);
    if (!saved.ok) {
      setStorageWarning(
        saved.error === 'quota_exceeded'
          ? 'Bộ nhớ trình duyệt đã đầy, không thể tự lưu bản nháp. Hãy xuất JSON để giữ bài.'
          : 'Không thể lưu bản nháp vào bộ nhớ trình duyệt.',
      );
      setSaveStatus('Lưu thất bại');
    } else {
      setStorageWarning(null);
      setSaveStatus(statusLabel);
    }
  };

  const handleSelectLevel = (level: 'all' | WritingLevel) => {
    setSelectedLevel(level);
    const firstMatch = WRITING_PROMPTS.find(
      (p) =>
        (level === 'all' || p.level === level) &&
        (lengthFilter === 'all' || p.lengthKind === lengthFilter) &&
        (topicFilter === 'all' || p.topic === topicFilter),
    );
    if (firstMatch) {
      setSelectedPromptId(firstMatch.id);
    }
  };

  const handlePickRandomPrompt = () => {
    if (filteredPrompts.length === 0) return;
    const candidates =
      filteredPrompts.length > 1
        ? filteredPrompts.filter((p) => p.id !== activePrompt.id)
        : filteredPrompts;
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    if (picked) {
      setSelectedPromptId(picked.id);
    }
  };

  const handleResetFilters = () => {
    setSelectedLevel('all');
    setLengthFilter('all');
    setTopicFilter('all');
  };

  const handleInsertStarter = (sentence: string) => {
    persistSubmission((prev) => {
      const trimmed = prev.content.trimEnd();
      const separator = trimmed.length === 0 ? '' : trimmed.endsWith('\n') ? '' : ' ';
      return {
        ...prev,
        content: `${trimmed}${separator}${sentence}`,
      };
    }, 'Đã chèn câu mẫu & tự lưu');
  };

  const handleToggleChecklistItem = (itemId: string) => {
    persistSubmission((prev) => {
      const has = prev.checkedItemIds.includes(itemId);
      const nextIds = has
        ? prev.checkedItemIds.filter((id) => id !== itemId)
        : [...prev.checkedItemIds, itemId];
      return { ...prev, checkedItemIds: nextIds };
    }, 'Đã lưu bảng tự kiểm');
  };

  const handleToggleSubmitStatus = () => {
    persistSubmission(
      (prev) => ({
        ...prev,
        status: prev.status === 'submitted' ? 'draft' : 'submitted',
      }),
      activeSubmission.status === 'submitted'
        ? 'Đã chuyển về bản nháp'
        : 'Đã đánh dấu nộp bài',
    );
  };

  const handleUpdateTutorField = (
    patch: Partial<WritingSubmission['tutorReview']>,
  ) => {
    const nowIso = new Date().toISOString();
    persistSubmission(
      (prev) => ({
        ...prev,
        tutorReview: {
          ...prev.tutorReview,
          ...patch,
          reviewedAt: nowIso,
        },
      }),
      'Đã lưu nhận xét gia sư',
    );
  };

  const handleExportJson = () => {
    setImportError(null);
    try {
      const json = exportWritingBackupJson(store);
      const stamp = new Date().toISOString().slice(0, 10);
      const filename = `tutorcraft-writing-backup-v1-${stamp}.json`;
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setNotice(`Đã xuất ${store.submissions.length} bài viết ra tệp ${filename}.`);
    } catch {
      setImportError('Không thể tạo tệp xuất JSON trên trình duyệt này.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    setNotice(null);
    try {
      const text = await file.text();
      const validated = parseAndValidateWritingBackup(text);
      if (!validated.ok) {
        setImportError(validated.error);
        return;
      }
      setImportMode('merge');
      setPendingImport({
        fileName: file.name,
        payload: validated.payload,
        summary: validated.summary,
      });
    } catch {
      setImportError('Không thể đọc tệp đã chọn. Dữ liệu hiện tại được giữ nguyên.');
    }
  };

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    const res = importWritingBackup(store, pendingImport.payload, importMode);
    if (!res.ok) {
      setImportError(res.error ?? 'Không thể nhập dữ liệu từ tệp.');
      setPendingImport(null);
      return;
    }
    setStore(res.store);
    setPendingImport(null);
    if (importMode === 'replace') {
      setUndoReplaceKey(res.backupKey ?? null);
      setNotice(
        'Đã thay thế toàn bộ bài viết. Bản cũ đã được sao lưu tạm — bấm Hoàn tác để lấy lại.',
      );
    } else {
      setUndoReplaceKey(null);
      setNotice(
        `Đã nhập chế độ Thêm: +${res.addedCount} bài mới, cập nhật ${res.updatedCount} bài.`,
      );
    }
  };

  const handleUndoReplace = () => {
    if (!undoReplaceKey) return;
    const restored = restoreWritingPreReplaceBackup(undoReplaceKey);
    if (!restored.ok) {
      setImportError(restored.error);
      return;
    }
    setStore(restored.store);
    setUndoReplaceKey(null);
    setNotice('Đã hoàn tác và khôi phục lại toàn bộ bài viết trước khi thay thế.');
  };

  const wordCountPct = Math.min(
    100,
    Math.round((gradeResult.wordCount / Math.max(1, activePrompt.minWords)) * 100),
  );
  const hasTutorReview =
    activeSubmission.tutorReview.score !== null ||
    activeSubmission.tutorReview.comment.trim().length > 0;

  return (
    <div className="min-h-screen bg-white text-[#1D1D1F] antialiased">
      {/* Sticky Header */}
      <header className="sticky top-0 z-40 h-14 border-b border-black/10 bg-[#FBFBFD]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <StudyBackLink />
            <span
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0071E3] text-white"
              aria-hidden="true"
            >
              <PenLine className="h-3.5 w-3.5" />
            </span>
            <span className="truncate text-sm font-bold tracking-tight text-[#1D1D1F] sm:text-[15px]">
              Luyện viết
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/20 bg-white px-3 text-xs font-semibold text-[#1D1D1F] hover:border-[#0071E3] hover:text-[#0071E3]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Xuất JSON</span>
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/20 bg-white px-3 text-xs font-semibold text-[#1D1D1F] hover:border-[#0071E3] hover:text-[#0071E3]"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Nhập JSON</span>
            </button>
          </div>
        </div>
      </header>

      <input
        ref={importInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Chọn tệp JSON sao lưu bài viết"
      />

      {/* Hộp thoại Nhập JSON (Thêm / Thay thế, đóng bằng Esc) */}
      {pendingImport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="writing-import-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="w-full max-w-md border border-black/15 bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2
                  id="writing-import-title"
                  className="text-base font-bold text-[#1D1D1F]"
                >
                  Nhập bài viết từ tệp JSON
                </h2>
                <p className="mt-0.5 break-all text-xs text-[#6E6E73]">
                  {pendingImport.fileName} · Phiên bản{' '}
                  {pendingImport.summary.version}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                aria-label="Đóng hộp thoại nhập JSON"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[#515154] hover:bg-black/5"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3 border border-black/10 bg-[#F5F5F7] px-3 py-2 text-xs text-[#1D1D1F]">
              Tệp có <strong>{pendingImport.summary.submissionCount} bài viết</strong>{' '}
              (trong đó{' '}
              <strong>{pendingImport.summary.reviewedCount} bài</strong> có nhận
              xét/điểm gia sư).
            </div>

            <fieldset className="mt-4 space-y-2.5">
              <legend className="text-xs font-semibold uppercase tracking-[0.06em] text-[#515154]">
                Chọn chế độ nhập
              </legend>

              <label
                className={`flex min-h-[48px] cursor-pointer items-start gap-3 border p-3 text-sm ${
                  importMode === 'merge'
                    ? 'border-[#0071E3] bg-[#EDF5FF]'
                    : 'border-black/15 bg-white'
                }`}
              >
                <input
                  type="radio"
                  name="writing-import-mode"
                  value="merge"
                  checked={importMode === 'merge'}
                  onChange={() => setImportMode('merge')}
                  className="mt-1 h-4 w-4 accent-[#0071E3]"
                />
                <span>
                  <span className="block font-bold text-[#1D1D1F]">
                    Thêm vào (giữ bài hiện có)
                  </span>
                  <span className="mt-0.5 block text-xs text-[#515154]">
                    Thêm các bài mới và ghép nhận xét gia sư nếu trên máy chưa
                    có.
                  </span>
                </span>
              </label>

              <label
                className={`flex min-h-[48px] cursor-pointer items-start gap-3 border p-3 text-sm ${
                  importMode === 'replace'
                    ? 'border-[#D9531E] bg-[#FDF1EB]'
                    : 'border-black/15 bg-white'
                }`}
              >
                <input
                  type="radio"
                  name="writing-import-mode"
                  value="replace"
                  checked={importMode === 'replace'}
                  onChange={() => setImportMode('replace')}
                  className="mt-1 h-4 w-4 accent-[#D9531E]"
                />
                <span>
                  <span className="block font-bold text-[#A63608]">
                    Thay thế toàn bộ
                  </span>
                  <span className="mt-0.5 block text-xs text-[#515154]">
                    Tự động lưu bản sao dự phòng trước khi thay toàn bộ danh
                    sách bài viết trên máy.
                  </span>
                </span>
              </label>
            </fieldset>

            {importMode === 'replace' && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 border border-[#D9531E]/40 bg-[#FDF1EB] px-3 py-2 text-xs text-[#A63608]"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#D9531E]"
                  aria-hidden="true"
                />
                <span>
                  Cảnh báo: Chế độ Thay thế sẽ ghi đè bài viết hiện có (hệ thống
                  tự sao lưu bản cũ trước khi thay).
                </span>
              </div>
            )}

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="inline-flex min-h-[44px] items-center rounded-full border border-black/20 px-4 text-xs font-semibold text-[#1D1D1F]"
              >
                Hủy (Esc)
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                className={`inline-flex min-h-[44px] items-center rounded-full px-5 text-xs font-semibold text-white ${
                  importMode === 'replace'
                    ? 'bg-[#D9531E] hover:bg-[#B84316]'
                    : 'bg-[#0071E3] hover:bg-[#0076DF]'
                }`}
              >
                {importMode === 'replace'
                  ? 'Xác nhận thay thế'
                  : 'Xác nhận thêm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hero Band */}
      <section className="border-b border-black/10 bg-[#F5F5F7]">
        <div className="mx-auto max-w-[1280px] px-4 py-6 md:px-8 md:py-8">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#0071E3]">
            Luyện viết tiếng Anh · Lưu cục bộ · Không dùng AI
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-[-0.025em] text-[#1D1D1F] md:text-3xl">
            Ngân hàng đề &amp; Góc viết bài
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#515154]">
            Chọn trong {WRITING_PROMPTS.length} đề viết theo cấp độ Beginner –
            C1, viết bài kèm đếm từ thời gian thực, tự kiểm 4 tiêu chí, nhận gợi
            ý cơ bản trên máy và lưu nhận xét của gia sư.
          </p>

          {/* Bộ lọc theo cấp độ, loại (ngắn/dài), chủ đề và nút Đề ngẫu nhiên */}
          <div className="mt-4 space-y-2.5">
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label="Chọn cấp độ đề viết"
            >
              <button
                type="button"
                aria-pressed={selectedLevel === 'all'}
                onClick={() => handleSelectLevel('all')}
                className={`inline-flex min-h-[44px] items-center rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                  selectedLevel === 'all'
                    ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                    : 'border-black/15 bg-white text-[#515154] hover:border-black/35 hover:text-[#1D1D1F]'
                }`}
              >
                Tất cả cấp ({WRITING_PROMPTS.length})
              </button>
              {WRITING_LEVELS.map((lv) => {
                const active = selectedLevel === lv;
                return (
                  <button
                    key={lv}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectLevel(lv)}
                    className={`inline-flex min-h-[44px] items-center rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                        : 'border-black/15 bg-white text-[#515154] hover:border-black/35 hover:text-[#1D1D1F]'
                    }`}
                  >
                    {lv}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className="flex flex-wrap gap-1.5"
                role="group"
                aria-label="Lọc theo độ dài đề"
              >
                {(
                  [
                    { id: 'all', label: 'Tất cả' },
                    { id: 'short', label: 'Đề ngắn (1 đoạn)' },
                    { id: 'long', label: 'Đề dài (bài đầy đủ)' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={lengthFilter === opt.id}
                    onClick={() => {
                      setLengthFilter(opt.id);
                      const first = WRITING_PROMPTS.find(
                        (p) =>
                          (selectedLevel === 'all' ||
                            p.level === selectedLevel) &&
                          (opt.id === 'all' || p.lengthKind === opt.id) &&
                          (topicFilter === 'all' || p.topic === topicFilter),
                      );
                      if (first) setSelectedPromptId(first.id);
                    }}
                    className={`inline-flex min-h-[44px] items-center rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                      lengthFilter === opt.id
                        ? 'border-[#0071E3] bg-[#EDF5FF] text-[#005BB5]'
                        : 'border-black/15 bg-white text-[#515154]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                <label htmlFor="writing-topic-filter" className="sr-only">
                  Lọc theo chủ đề
                </label>
                <select
                  id="writing-topic-filter"
                  value={topicFilter}
                  onChange={(e) => {
                    const nextTopic = e.target.value as 'all' | WritingTopic;
                    setTopicFilter(nextTopic);
                    const first = WRITING_PROMPTS.find(
                      (p) =>
                        (selectedLevel === 'all' ||
                          p.level === selectedLevel) &&
                        (lengthFilter === 'all' ||
                          p.lengthKind === lengthFilter) &&
                        (nextTopic === 'all' || p.topic === nextTopic),
                    );
                    if (first) setSelectedPromptId(first.id);
                  }}
                  className="min-h-[44px] w-full rounded-full border border-black/20 bg-white px-3.5 text-sm font-semibold text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none sm:w-auto sm:text-xs"
                >
                  <option value="all">Tất cả chủ đề</option>
                  {WRITING_TOPICS.map((topic) => (
                    <option key={topic} value={topic}>
                      Chủ đề: {topic}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handlePickRandomPrompt}
                  disabled={filteredPrompts.length === 0}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-[#0071E3] bg-white px-3.5 text-xs font-semibold text-[#005BB5] transition-colors hover:bg-[#EDF5FF] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Đề ngẫu nhiên</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-[1280px] space-y-5 px-4 py-6 md:px-8">
        {/* Thông báo & Cảnh báo */}
        {storageWarning && (
          <div
            role="alert"
            className="flex items-start gap-2 border border-[#D9531E]/40 bg-[#FDF1EB] px-4 py-3 text-xs text-[#A63608]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{storageWarning}</span>
          </div>
        )}

        {importError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 border border-[#C93B2B]/40 bg-[#FDF1F0] px-4 py-3 text-xs font-medium text-[#C93B2B]"
          >
            <span>{importError}</span>
            <button
              type="button"
              onClick={() => setImportError(null)}
              aria-label="Đóng thông báo lỗi"
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full hover:bg-black/5"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-[#0071E3] bg-[#EDF5FF] px-4 py-3 text-xs text-[#1D1D1F] sm:text-sm"
          >
            <span className="min-w-0 flex-1">{notice}</span>
            <div className="flex shrink-0 items-center gap-2">
              {undoReplaceKey && (
                <button
                  type="button"
                  onClick={handleUndoReplace}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 text-xs font-semibold text-white hover:bg-black"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hoàn tác</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setNotice(null);
                  setUndoReplaceKey(null);
                }}
                aria-label="Đóng thông báo"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full hover:bg-black/5"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Danh sách đề trong bộ lọc đang chọn */}
        <section aria-label="Danh sách đề viết">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#6E6E73]">
              {selectedLevel === 'all'
                ? 'Tất cả cấp độ'
                : WRITING_LEVEL_LABELS_VI[selectedLevel]}{' '}
              · {filteredPrompts.length} đề
              {topicFilter !== 'all' ? ` · ${topicFilter}` : ''}
            </h2>
            <span className="text-xs text-[#6E6E73]">
              {loaded ? saveStatus : 'Đang đồng bộ...'}
            </span>
          </div>

          {filteredPrompts.length === 0 ? (
            <div className="border border-dashed border-black/20 bg-[#FBFBFD] p-5 text-center text-sm text-[#515154]">
              <p>Không có đề nào khớp với bộ lọc hiện tại.</p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-3 inline-flex min-h-[44px] items-center rounded-full bg-[#1D1D1F] px-4 text-xs font-semibold text-white hover:bg-black"
              >
                Xem tất cả đề
              </button>
            </div>
          ) : (
            <div className="grid max-h-[340px] grid-cols-1 gap-2.5 overflow-y-auto pr-0.5 md:max-h-none md:grid-cols-2 lg:grid-cols-3">
              {filteredPrompts.map((p) => {
                const isSelected = p.id === activePrompt.id;
                const sub = submissionsByPromptId.get(p.id);
                const draftWords = sub ? countWords(sub.content) : 0;
                const score = sub?.tutorReview.score ?? null;

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPromptId(p.id)}
                    aria-pressed={isSelected}
                    className={`flex min-h-[84px] w-full flex-col items-start justify-between border p-3.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[#0071E3] bg-[#EDF5FF]/60'
                        : 'border-black/15 bg-white hover:border-black/35'
                    }`}
                  >
                    <div className="flex w-full flex-wrap items-center justify-between gap-1.5 text-[11px]">
                      <span className="font-bold text-[#0071E3]">
                        {p.level} ·{' '}
                        {p.lengthKind === 'short' ? 'Đề ngắn' : 'Đề dài'}
                      </span>
                      <span className="rounded-full border border-black/10 bg-[#F5F5F7] px-2 py-0.5 font-medium text-[#515154]">
                        {p.topic}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-bold leading-snug text-[#1D1D1F]">
                      {p.titleVi}
                    </p>
                    <div className="mt-2 flex w-full flex-wrap items-center justify-between gap-1.5 text-xs">
                      <span className="text-[#6E6E73]">
                        {p.minWords}–{p.maxWords} từ
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {draftWords > 0 && (
                          <span className="rounded-full bg-[#EAF6EE] px-2 py-0.5 text-[11px] font-semibold text-[#1B7A43]">
                            {draftWords} từ
                          </span>
                        )}
                        {score !== null && (
                          <span className="rounded-full bg-[#1D1D1F] px-2 py-0.5 text-[11px] font-semibold text-white">
                            {score}/{sub?.tutorReview.maxScore ?? 10}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Không gian viết bài + Tự kiểm + Kiểm tra cơ bản + Gia sư chấm */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Cột trái: Đề bài, Câu mẫu & Ô soạn thảo */}
          <section className="space-y-4 lg:col-span-7">
            {/* Thẻ mô tả đề bài */}
            <div className="border border-black/12 bg-[#F5F5F7] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.06em] text-[#0071E3]">
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {activePrompt.level} ·{' '}
                      {activePrompt.lengthKind === 'short'
                        ? '1 đoạn ngắn'
                        : 'Bài đầy đủ'}
                    </span>
                  </span>
                  <span className="rounded-full border border-black/15 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#515154]">
                    {activePrompt.topic}
                  </span>
                </div>
                <span className="text-xs font-semibold text-[#1D1D1F]">
                  Mục tiêu: {activePrompt.minWords}–{activePrompt.maxWords} từ
                </span>
              </div>

              <h2 className="mt-2 text-lg font-bold text-[#1D1D1F] sm:text-xl">
                {activePrompt.titleVi}
              </h2>
              <p className="text-xs font-medium text-[#6E6E73]">
                {activePrompt.titleEn}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#1D1D1F]">
                {activePrompt.instructionVi}
              </p>
              <p className="mt-1 text-sm italic leading-relaxed text-[#515154]">
                {activePrompt.instructionEn}
              </p>

              {/* Dàn ý gợi ý */}
              <div className="mt-3 border-t border-black/10 pt-3">
                <p className="text-xs font-bold text-[#515154]">Dàn ý gợi ý:</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-[#515154]">
                  {activePrompt.outlineVi.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>

              {/* Từ gợi ý của đề */}
              <div className="mt-3 border-t border-black/10 pt-3">
                <p className="text-xs font-bold text-[#515154]">
                  Từ gợi ý (nên dùng ít nhất {activePrompt.minKeywordsToUse} từ —{' '}
                  đã dùng {gradeResult.matchedKeywords.length}/
                  {activePrompt.suggestedKeywords.length}):
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {activePrompt.suggestedKeywords.map((kw) => {
                    const used = gradeResult.matchedKeywords.includes(kw);
                    return (
                      <span
                        key={kw}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                          used
                            ? 'border-[#1B7A43]/40 bg-[#EAF6EE] text-[#1B7A43]'
                            : 'border-black/15 bg-white text-[#515154]'
                        }`}
                      >
                        {used && <Check className="h-3 w-3" aria-hidden="true" />}
                        <span>{kw}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Câu mẫu gợi ý để bấm chèn (cấp thấp Beginner / A2 / B1 ngắn) */}
            {activePrompt.starterSentences &&
              activePrompt.starterSentences.length > 0 && (
                <div className="border border-[#0071E3]/25 bg-[#EDF5FF]/60 p-4">
                  <p className="text-xs font-bold text-[#005BB5]">
                    Câu mẫu gợi ý — bấm để chèn vào bài:
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {activePrompt.starterSentences.map((sentence, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleInsertStarter(sentence)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 border border-[#0071E3]/30 bg-white px-3 py-1.5 text-left text-xs font-medium text-[#1D1D1F] hover:border-[#0071E3] hover:bg-[#EDF5FF]"
                      >
                        <Plus
                          className="h-3.5 w-3.5 shrink-0 text-[#0071E3]"
                          aria-hidden="true"
                        />
                        <span>{sentence}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

            {/* Ô soạn thảo + Đếm từ thời gian thực */}
            <div className="border border-black/15 bg-white p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="writing-editor-textarea"
                  className="flex items-center gap-1.5 text-sm font-bold text-[#1D1D1F]"
                >
                  <FileText className="h-4 w-4 text-[#0071E3]" aria-hidden="true" />
                  <span>Bài viết tiếng Anh của em</span>
                </label>

                <div className="flex items-center gap-2 text-xs">
                  <span
                    className={`font-bold tabular-nums ${
                      gradeResult.wordCount >= activePrompt.minWords
                        ? 'text-[#1B7A43]'
                        : 'text-[#1D1D1F]'
                    }`}
                  >
                    {gradeResult.wordCount} từ
                  </span>
                  <span className="text-[#6E6E73]">
                    / mục tiêu {activePrompt.minWords}–{activePrompt.maxWords}
                  </span>
                </div>
              </div>

              <div
                className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-black/10"
                role="progressbar"
                aria-label="Tiến độ số từ so với mục tiêu tối thiểu"
                aria-valuenow={Math.min(
                  gradeResult.wordCount,
                  activePrompt.minWords,
                )}
                aria-valuemin={0}
                aria-valuemax={activePrompt.minWords}
              >
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    gradeResult.wordCount >= activePrompt.minWords
                      ? 'bg-[#1B7A43]'
                      : 'bg-[#0071E3]'
                  }`}
                  style={{ width: `${wordCountPct}%` }}
                />
              </div>

              <textarea
                id="writing-editor-textarea"
                rows={10}
                value={activeSubmission.content}
                onFocus={(e) =>
                  e.currentTarget.scrollIntoView({
                    block: 'center',
                    behavior: 'smooth',
                  })
                }
                onChange={(e) =>
                  persistSubmission((prev) => ({
                    ...prev,
                    content: e.target.value,
                  }))
                }
                placeholder="Bắt đầu viết bài tiếng Anh tại đây... Bản nháp tự động lưu vào trình duyệt."
                className="w-full border border-black/20 bg-white p-3.5 text-base leading-relaxed text-[#1D1D1F] placeholder:text-[#8E8E93] focus:border-[#0071E3] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/20"
              />

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-[#6E6E73]">
                  {gradeResult.sentenceCount} câu · {saveStatus}
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleToggleSubmitStatus}
                    disabled={gradeResult.wordCount === 0}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:bg-[#D2D2D7] disabled:text-[#6E6E73] ${
                      activeSubmission.status === 'submitted'
                        ? 'border border-[#1B7A43] bg-[#EAF6EE] text-[#1B7A43]'
                        : 'bg-[#0071E3] text-white hover:bg-[#0076DF]'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {activeSubmission.status === 'submitted'
                        ? 'Đã nộp bài (bấm để sửa tiếp)'
                        : 'Đánh dấu hoàn thành'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Khu nhận xét & điểm của gia sư (Học viên xem lại / Gia sư chấm tay) */}
            <div className="border border-black/15 bg-[#FBFBFD] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/10 pb-3">
                <div className="flex items-center gap-2">
                  <GraduationCap
                    className="h-5 w-5 text-[#0071E3]"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="text-sm font-bold text-[#1D1D1F]">
                      Điểm &amp; nhận xét của gia sư (chấm tay)
                    </h3>
                    <p className="text-xs text-[#6E6E73]">
                      Lưu cục bộ trên máy và đi kèm khi xuất/nhập tệp JSON.
                    </p>
                  </div>
                </div>

                <div
                  className="inline-flex rounded-full border border-black/15 bg-white p-0.5"
                  role="group"
                  aria-label="Chuyển góc nhìn học viên hoặc gia sư"
                >
                  <button
                    type="button"
                    aria-pressed={viewRole === 'student'}
                    onClick={() => setViewRole('student')}
                    className={`min-h-[44px] rounded-full px-3 text-xs font-semibold ${
                      viewRole === 'student'
                        ? 'bg-[#1D1D1F] text-white'
                        : 'text-[#515154]'
                    }`}
                  >
                    Học viên xem
                  </button>
                  <button
                    type="button"
                    aria-pressed={viewRole === 'tutor'}
                    onClick={() => setViewRole('tutor')}
                    className={`min-h-[44px] rounded-full px-3 text-xs font-semibold ${
                      viewRole === 'tutor'
                        ? 'bg-[#1D1D1F] text-white'
                        : 'text-[#515154]'
                    }`}
                  >
                    Gia sư chấm
                  </button>
                </div>
              </div>

              {viewRole === 'student' ? (
                <div className="mt-3">
                  {hasTutorReview ? (
                    <div className="space-y-2 border border-[#1B7A43]/30 bg-[#EAF6EE]/60 p-3.5 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#1B7A43]">
                          <Award className="h-4 w-4" aria-hidden="true" />
                          <span>
                            Điểm gia sư:{' '}
                            {activeSubmission.tutorReview.score !== null
                              ? `${activeSubmission.tutorReview.score}/${activeSubmission.tutorReview.maxScore}`
                              : 'Chưa chấm điểm số'}
                          </span>
                        </span>
                        {activeSubmission.tutorReview.tutorName && (
                          <span className="text-xs text-[#515154]">
                            Gia sư: {activeSubmission.tutorReview.tutorName}
                          </span>
                        )}
                      </div>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#1D1D1F]">
                        {activeSubmission.tutorReview.comment ||
                          'Gia sư chưa để lại ghi chú bằng chữ.'}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs leading-relaxed text-[#515154]">
                      Chưa có điểm hoặc nhận xét của gia sư cho bài này. Sau khi
                      viết xong, em có thể bấm <strong>Xuất JSON</strong> gửi
                      gia sư, hoặc chuyển sang tab <strong>Gia sư chấm</strong>{' '}
                      để nhập nhận xét trực tiếp.
                    </p>
                  )}
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="tutor-name-input"
                        className="mb-1 block text-xs font-semibold text-[#1D1D1F]"
                      >
                        Tên gia sư
                      </label>
                      <input
                        id="tutor-name-input"
                        type="text"
                        value={activeSubmission.tutorReview.tutorName}
                        onChange={(e) =>
                          handleUpdateTutorField({ tutorName: e.target.value })
                        }
                        placeholder="Ví dụ: Cô Minh Anh"
                        className="min-h-[44px] w-full border border-black/20 bg-white px-3 text-base text-[#1D1D1F] sm:text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="tutor-score-input"
                        className="mb-1 block text-xs font-semibold text-[#1D1D1F]"
                      >
                        Điểm số (thang 0 – 10)
                      </label>
                      <input
                        id="tutor-score-input"
                        type="number"
                        min={0}
                        max={10}
                        step={0.5}
                        value={activeSubmission.tutorReview.score ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          if (!raw) {
                            handleUpdateTutorField({ score: null });
                            return;
                          }
                          const num = Number(raw);
                          if (Number.isFinite(num)) {
                            handleUpdateTutorField({
                              score: Math.max(0, Math.min(10, num)),
                            });
                          }
                        }}
                        placeholder="Ví dụ: 8.5"
                        className="min-h-[44px] w-full border border-black/20 bg-white px-3 text-base text-[#1D1D1F] sm:text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="tutor-comment-input"
                      className="mb-1 block text-xs font-semibold text-[#1D1D1F]"
                    >
                      Nhận xét chi tiết của gia sư
                    </label>
                    <textarea
                      id="tutor-comment-input"
                      rows={4}
                      value={activeSubmission.tutorReview.comment}
                      onChange={(e) =>
                        handleUpdateTutorField({ comment: e.target.value })
                      }
                      placeholder="Ghi nhận điểm mạnh, lỗi ngữ pháp/từ vựng cần sửa và gợi ý nâng cấp câu..."
                      className="w-full border border-black/20 bg-white p-3 text-base text-[#1D1D1F] sm:text-sm"
                    />
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Cột phải: Kiểm tra cơ bản tự động + Bảng tự kiểm 4 tiêu chí */}
          <aside className="space-y-4 lg:col-span-5">
            {/* Kiểm tra cơ bản bằng code thuần (không AI) */}
            <section
              aria-label="Kiểm tra cơ bản tự động"
              className="border border-black/15 bg-white p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#1D1D1F]">
                    Gợi ý kiểm tra cơ bản (trên máy)
                  </h2>
                  <p className="mt-0.5 text-[11px] font-medium text-[#6E6E73]">
                    Bộ chấm: {gradeResult.graderNameVi}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-semibold text-[#515154]">
                  Không AI
                </span>
              </div>

              <div className="mt-2.5 flex items-start gap-2 border border-black/10 bg-[#F5F5F7] px-3 py-2 text-xs text-[#515154]">
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#0071E3]"
                  aria-hidden="true"
                />
                <span>{gradeResult.disclaimerVi}</span>
              </div>

              <div className="mt-3 space-y-2">
                {gradeResult.suggestions.length === 0 ? (
                  <div className="flex items-start gap-2 border border-[#1B7A43]/30 bg-[#EAF6EE] px-3 py-2.5 text-xs font-medium text-[#1B7A43]">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      Các kiểm tra cơ bản (độ dài, câu, lặp từ, viết hoa/dấu
                      câu, từ gợi ý) đều ổn! Hãy tự đọc lại ngữ pháp &amp; ý tứ
                      bằng bảng tự kiểm bên dưới.
                    </span>
                  </div>
                ) : (
                  gradeResult.suggestions.map((sug) => (
                    <div
                      key={sug.id}
                      className={`border px-3 py-2.5 text-xs ${
                        sug.severity === 'warn'
                          ? 'border-[#D97706]/35 bg-[#FEF7E6] text-[#92400E]'
                          : 'border-black/10 bg-[#FBFBFD] text-[#515154]'
                      }`}
                    >
                      <p className="font-bold text-[#1D1D1F]">{sug.titleVi}</p>
                      <p className="mt-0.5 leading-snug">{sug.detailVi}</p>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Bảng tự kiểm 4 tiêu chí */}
            <section
              aria-label="Bảng tự kiểm 4 tiêu chí"
              className="border border-black/15 bg-white p-4"
            >
              <div className="flex items-center justify-between gap-2 border-b border-black/10 pb-3">
                <div>
                  <h2 className="text-sm font-bold text-[#1D1D1F]">
                    Bảng tự kiểm 4 tiêu chí
                  </h2>
                  <p className="text-xs text-[#6E6E73]">
                    Đánh dấu từng mục sau khi em tự đọc lại bài.
                  </p>
                </div>
                <div className="text-right">
                  <span className="block text-xl font-bold tabular-nums text-[#0071E3]">
                    {gradeResult.overallChecklistPercent}%
                  </span>
                  <span className="text-[11px] text-[#6E6E73]">Tổng hợp</span>
                </div>
              </div>

              {/* Thanh tổng hợp 4 tiêu chí */}
              <div className="mt-3 grid grid-cols-2 gap-2">
                {gradeResult.criteria.map((c) => (
                  <div
                    key={c.id}
                    className="border border-black/10 bg-[#F5F5F7] px-2.5 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate font-semibold text-[#1D1D1F]">
                        {c.labelVi}
                      </span>
                      <span
                        className={`shrink-0 font-bold tabular-nums ${
                          c.status === 'good'
                            ? 'text-[#1B7A43]'
                            : c.status === 'fair'
                              ? 'text-[#0071E3]'
                              : 'text-[#6E6E73]'
                        }`}
                      >
                        {c.checkedCount}/{c.totalCount}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Chi tiết checklist */}
              <div className="mt-4 space-y-4">
                {SELF_CHECK_CRITERIA.map((group) => {
                  const summary = gradeResult.criteria.find(
                    (c) => c.id === group.id,
                  );
                  return (
                    <div
                      key={group.id}
                      className="border-t border-black/10 pt-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold uppercase tracking-[0.05em] text-[#1D1D1F]">
                          {group.labelVi}
                        </h3>
                        <span className="text-xs font-semibold text-[#6E6E73]">
                          {summary?.percent ?? 0}%
                        </span>
                      </div>
                      <div className="mt-2 space-y-1.5">
                        {group.items.map((item) => {
                          const checked =
                            activeSubmission.checkedItemIds.includes(item.id);
                          return (
                            <label
                              key={item.id}
                              className={`flex min-h-[44px] cursor-pointer items-start gap-2.5 border px-2.5 py-2 text-xs leading-snug transition-colors ${
                                checked
                                  ? 'border-[#1B7A43]/30 bg-[#EAF6EE]/50 text-[#1D1D1F]'
                                  : 'border-black/10 bg-white text-[#515154] hover:bg-[#F5F5F7]'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  handleToggleChecklistItem(item.id)
                                }
                                className="mt-0.5 h-4 w-4 shrink-0 accent-[#0071E3]"
                              />
                              <span>{item.labelVi}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
