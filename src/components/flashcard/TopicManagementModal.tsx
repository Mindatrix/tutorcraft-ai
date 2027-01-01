'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  GitMerge,
  Layers,
  X,
} from 'lucide-react';
import type { FlashcardRepository } from './repository';
import {
  ALL_TOPIC_GROUPS,
  deleteCustomTopic,
  getAllTopics,
  isDeckUnclassified,
  resolveTopicById,
  type Topic,
} from './topics';
import type { DeckSummary } from './types';

export interface TopicManagementModalProps {
  repo: FlashcardRepository;
  allDecks: readonly DeckSummary[];
  customTopics: readonly Topic[];
  initialTab?: 'unclassified' | 'merge';
  onClose: () => void;
  onUpdated: (nextCustomTopics: Topic[], notice: string) => void;
}

export default function TopicManagementModal({
  repo,
  allDecks,
  customTopics,
  initialTab = 'unclassified',
  onClose,
  onUpdated,
}: TopicManagementModalProps) {
  const [tab, setTab] = useState<'unclassified' | 'merge'>(initialTab);
  const [selectedDeckIds, setSelectedDeckIds] = useState<string[]>([]);
  const [bulkTopicId, setBulkTopicId] = useState('');
  const [singleTopicByDeck, setSingleTopicByDeck] = useState<
    Record<string, string>
  >({});

  // State cho gộp 2 chủ đề riêng trùng nhau
  const [sourceTopicId, setSourceTopicId] = useState('');
  const [targetTopicId, setTargetTopicId] = useState('');
  const [confirmMerge, setConfirmMerge] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const allTopics = useMemo(() => getAllTopics(customTopics), [customTopics]);

  const unclassifiedDecks = useMemo(
    () => allDecks.filter((s) => isDeckUnclassified(s.deck)),
    [allDecks],
  );

  const deckCountByTopic = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of allDecks) {
      const tid = s.deck.topicId;
      if (tid) map.set(tid, (map.get(tid) ?? 0) + 1);
    }
    return map;
  }, [allDecks]);

  const toggleDeckSelect = (deckId: string) => {
    setSelectedDeckIds((prev) =>
      prev.includes(deckId)
        ? prev.filter((id) => id !== deckId)
        : [...prev, deckId],
    );
  };

  const handleSelectAll = () => {
    if (selectedDeckIds.length === unclassifiedDecks.length) {
      setSelectedDeckIds([]);
    } else {
      setSelectedDeckIds(unclassifiedDecks.map((s) => s.deck.id));
    }
  };

  const handleAssignSingle = (deckId: string) => {
    const tid = singleTopicByDeck[deckId];
    if (!tid) {
      setLocalError('Vui lòng chọn 1 chủ đề trước khi gán.');
      return;
    }
    const updated = repo.assignDeckTopic(deckId, tid);
    if (!updated) return;
    const resolved = resolveTopicById(tid, customTopics);
    setSelectedDeckIds((prev) => prev.filter((id) => id !== deckId));
    setLocalError(null);
    onUpdated(
      [...customTopics],
      `Đã gán chủ đề "${resolved.name}" cho bộ thẻ "${updated.title}".`,
    );
  };

  const handleBulkAssign = () => {
    if (selectedDeckIds.length === 0) {
      setLocalError('Hãy chọn ít nhất 1 bộ thẻ để gán hàng loạt.');
      return;
    }
    if (!bulkTopicId) {
      setLocalError('Vui lòng chọn chủ đề muốn gán cho các bộ thẻ đã chọn.');
      return;
    }
    const count = repo.bulkAssignDeckTopic(selectedDeckIds, bulkTopicId);
    const resolved = resolveTopicById(bulkTopicId, customTopics);
    setSelectedDeckIds([]);
    setBulkTopicId('');
    setLocalError(null);
    onUpdated(
      [...customTopics],
      `Đã gán chủ đề "${resolved.name}" cho ${count} bộ thẻ.`,
    );
  };

  const sourceTopic = customTopics.find((t) => t.id === sourceTopicId) ?? null;
  const targetTopic = allTopics.find((t) => t.id === targetTopicId) ?? null;
  const affectedMergeCount = sourceTopic
    ? (deckCountByTopic.get(sourceTopic.id) ?? 0)
    : 0;

  const handleConfirmMerge = () => {
    if (!sourceTopic || !targetTopic || sourceTopic.id === targetTopic.id) {
      setLocalError('Vui lòng chọn 2 chủ đề khác nhau để gộp.');
      setConfirmMerge(false);
      return;
    }
    const moved = repo.reassignTopicDecks(sourceTopic.id, targetTopic.id);
    const nextCustom = deleteCustomTopic(sourceTopic.id);
    setSourceTopicId('');
    setTargetTopicId('');
    setConfirmMerge(false);
    setLocalError(null);
    onUpdated(
      nextCustom,
      `Đã gộp chủ đề "${sourceTopic.name}" sang "${targetTopic.name}" (${moved} bộ thẻ được chuyển) và xóa chủ đề cũ.`,
    );
  };

  const renderTopicOptions = (excludeId?: string) =>
    ALL_TOPIC_GROUPS.map((g) => {
      const items = allTopics.filter(
        (t) => t.groupId === g.id && t.id !== excludeId,
      );
      if (items.length === 0) return null;
      return (
        <optgroup key={g.id} label={g.name}>
          {items.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
              {t.isCustom ? ' (Riêng)' : ''}
            </option>
          ))}
        </optgroup>
      );
    });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="topic-manage-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-tc-ink/50 sm:items-center sm:p-4"
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col border border-tc-line bg-tc-card text-tc-ink">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-tc-line bg-tc-paper px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h2
              id="topic-manage-title"
              className="truncate text-base font-bold text-tc-ink"
            >
              Quản lý chủ đề bộ thẻ
            </h2>
            <p className="text-xs text-tc-ash">
              Gán chủ đề cho dữ liệu cũ hoặc gộp chủ đề riêng bị trùng (không sửa nội dung thẻ)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp quản lý chủ đề"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-tc-ash hover:bg-tc-paper"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-tc-line bg-tc-card px-4 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={() => {
              setTab('unclassified');
              setLocalError(null);
            }}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 text-xs font-bold ${
              tab === 'unclassified'
                ? 'border-tc-line-strong bg-tc-accent text-tc-on-accent'
                : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
            }`}
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
            <span>Cần gán chủ đề ({unclassifiedDecks.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('merge');
              setLocalError(null);
              setConfirmMerge(false);
            }}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 text-xs font-bold ${
              tab === 'merge'
                ? 'border-tc-line-strong bg-tc-accent text-tc-on-accent'
                : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
            }`}
          >
            <GitMerge className="h-4 w-4" aria-hidden="true" />
            <span>Gộp chủ đề riêng ({customTopics.length})</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {localError && (
            <p
              role="alert"
              className="flex items-start gap-2 border border-tc-danger bg-tc-danger-surface px-3 py-2 text-xs font-semibold text-tc-danger"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{localError}</span>
            </p>
          )}

          {tab === 'unclassified' ? (
            unclassifiedDecks.length === 0 ? (
              <div className="border border-tc-success bg-tc-success-surface p-5 text-center text-sm font-semibold text-tc-success">
                <Check className="mx-auto mb-1.5 h-6 w-6" aria-hidden="true" />
                Tất cả bộ thẻ đều đã được gán chủ đề!
              </div>
            ) : (
              <div className="space-y-4">
                {/* Thanh gán hàng loạt */}
                <div className="space-y-2.5 border border-tc-line bg-tc-paper p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleSelectAll}
                      className="min-h-[44px] rounded-full border border-tc-line-strong bg-tc-card px-3.5 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
                    >
                      {selectedDeckIds.length === unclassifiedDecks.length
                        ? 'Bỏ chọn tất cả'
                        : `Chọn tất cả (${unclassifiedDecks.length})`}
                    </button>
                    <span className="text-xs font-semibold text-tc-ash">
                      Đã chọn: {selectedDeckIds.length} bộ
                    </span>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <select
                      aria-label="Chọn chủ đề gán hàng loạt"
                      value={bulkTopicId}
                      onChange={(e) => setBulkTopicId(e.target.value)}
                      className="min-h-[44px] flex-1 border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink focus:border-tc-focus focus:outline-none"
                    >
                      <option value="">-- Chọn chủ đề gán hàng loạt --</option>
                      {renderTopicOptions()}
                    </select>
                    <button
                      type="button"
                      disabled={selectedDeckIds.length === 0 || !bulkTopicId}
                      onClick={handleBulkAssign}
                      className="min-h-[44px] shrink-0 rounded-full bg-tc-accent px-4 text-xs font-bold text-tc-on-accent hover:opacity-95 disabled:cursor-not-allowed disabled:bg-tc-paper disabled:text-tc-ash"
                    >
                      Gán cho {selectedDeckIds.length || ''} bộ đã chọn
                    </button>
                  </div>
                </div>

                {/* Danh sách từng bộ chưa phân loại */}
                <ul className="space-y-2.5">
                  {unclassifiedDecks.map((s) => {
                    const checked = selectedDeckIds.includes(s.deck.id);
                    const picked = singleTopicByDeck[s.deck.id] ?? '';
                    return (
                      <li
                        key={s.deck.id}
                        className="space-y-2 border border-tc-line bg-tc-card p-3"
                      >
                        <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleDeckSelect(s.deck.id)}
                            className="h-5 w-5 shrink-0 accent-tc-focus"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="break-words text-sm font-bold text-tc-ink">
                              {s.deck.title}
                            </p>
                            <p className="text-xs text-tc-ash">
                              {s.wordCount} thẻ · Cấp {s.deck.level} · Chưa phân loại
                            </p>
                          </div>
                        </label>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <select
                            aria-label={`Chọn chủ đề cho ${s.deck.title}`}
                            value={picked}
                            onChange={(e) =>
                              setSingleTopicByDeck((prev) => ({
                                ...prev,
                                [s.deck.id]: e.target.value,
                              }))
                            }
                            className="min-h-[44px] flex-1 border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink focus:border-tc-focus focus:outline-none"
                          >
                            <option value="">-- Chọn chủ đề --</option>
                            {renderTopicOptions()}
                          </select>
                          <button
                            type="button"
                            disabled={!picked}
                            onClick={() => handleAssignSingle(s.deck.id)}
                            className="min-h-[44px] shrink-0 rounded-full border border-tc-line-strong bg-tc-card px-4 text-xs font-bold text-tc-ink hover:bg-tc-paper disabled:cursor-not-allowed disabled:border-tc-line disabled:bg-tc-paper disabled:text-tc-ash"
                          >
                            Gán bộ này
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )
          ) : customTopics.length === 0 ? (
            <div className="border border-dashed border-tc-line-strong bg-tc-paper p-5 text-center text-sm text-tc-ash">
              Chưa có chủ đề riêng nào do gia sư tạo. Bạn có thể tạo chủ đề riêng khi tạo hoặc sửa bộ thẻ.
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-tc-ash">
                Nếu có 2 chủ đề riêng bị trùng ý nghĩa, hãy chọn chủ đề nguồn cần xóa và chủ đề đích muốn giữ lại. Mọi bộ thẻ thuộc chủ đề nguồn sẽ được chuyển sang chủ đề đích.
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="merge-source-topic"
                    className="mb-1 block text-xs font-bold text-tc-ink"
                  >
                    Chủ đề riêng nguồn (sẽ xóa sau khi gộp)
                  </label>
                  <select
                    id="merge-source-topic"
                    value={sourceTopicId}
                    onChange={(e) => {
                      setSourceTopicId(e.target.value);
                      setConfirmMerge(false);
                      setLocalError(null);
                    }}
                    className="min-h-[44px] w-full border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink focus:border-tc-focus focus:outline-none"
                  >
                    <option value="">-- Chọn chủ đề nguồn --</option>
                    {customTopics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({deckCountByTopic.get(t.id) ?? 0} bộ)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="merge-target-topic"
                    className="mb-1 block text-xs font-bold text-tc-ink"
                  >
                    Chủ đề đích (giữ lại)
                  </label>
                  <select
                    id="merge-target-topic"
                    value={targetTopicId}
                    onChange={(e) => {
                      setTargetTopicId(e.target.value);
                      setConfirmMerge(false);
                      setLocalError(null);
                    }}
                    className="min-h-[44px] w-full border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink focus:border-tc-focus focus:outline-none"
                  >
                    <option value="">-- Chọn chủ đề đích --</option>
                    {renderTopicOptions(sourceTopicId)}
                  </select>
                </div>
              </div>

              {confirmMerge && sourceTopic && targetTopic ? (
                <div className="space-y-3 border border-tc-sea-line bg-tc-sea-surface p-4 text-xs text-tc-ink">
                  <p className="font-bold text-tc-sea-text">
                    Xác nhận gộp chủ đề
                  </p>
                  <p>
                    Chuyển <strong>{affectedMergeCount} bộ thẻ</strong> từ chủ đề{' '}
                    <strong>&ldquo;{sourceTopic.name}&rdquo;</strong> sang{' '}
                    <strong>&ldquo;{targetTopic.name}&rdquo;</strong> và xóa chủ đề{' '}
                    <strong>&ldquo;{sourceTopic.name}&rdquo;</strong>? Nội dung các thẻ không bị thay đổi.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmMerge(false)}
                      className="min-h-[44px] rounded-full border border-tc-line-strong bg-tc-card px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmMerge}
                      className="min-h-[44px] rounded-full bg-tc-danger-surface px-5 text-xs font-bold text-tc-danger hover:bg-tc-danger-surface"
                    >
                      Xác nhận gộp & xóa nguồn
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={
                    !sourceTopic ||
                    !targetTopic ||
                    sourceTopic.id === targetTopic.id
                  }
                  onClick={() => setConfirmMerge(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-5 text-xs font-bold text-tc-on-accent hover:opacity-95 disabled:cursor-not-allowed disabled:bg-tc-paper disabled:text-tc-ash"
                >
                  <GitMerge className="h-4 w-4" aria-hidden="true" />
                  <span>Gộp chủ đề</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-tc-line bg-tc-paper px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-full border border-tc-line-strong bg-tc-card px-5 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
          >
            Đóng (Esc)
          </button>
        </div>
      </div>
    </div>
  );
}
