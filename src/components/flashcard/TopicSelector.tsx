'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, Check, Plus, Search, Tag, X } from 'lucide-react';
import {
  ALL_TOPIC_GROUPS,
  createCustomTopic,
  getAllTopics,
  MAX_DECK_TAGS,
  MAX_TAG_LENGTH,
  MAX_TOPIC_NAME_LENGTH,
  normalizeTopicSearch,
  OFFICIAL_TOPIC_GROUPS,
  resolveTopicById,
  searchTopics,
  SUGGESTED_TAGS,
  suggestExistingTopics,
  type Topic,
  type TopicGroupId,
} from './topics';

export type CustomTopicCreateHandler = (input: {
  name: string;
  groupId: TopicGroupId;
}) => Promise<
  | { ok: true; topic: Topic; customTopics?: Topic[] }
  | { ok: false; error: string; existing?: Topic; canRetry?: boolean }
>;

export interface TopicSelectorProps {
  /** Mã chủ đề đang chọn (rỗng = chưa chọn) */
  topicId: string;
  onChangeTopicId: (nextTopicId: string) => void;
  /** Danh sách thẻ phụ (tối đa 3) — ẩn mục thẻ phụ nếu không truyền */
  tags?: string[];
  onChangeTags?: (nextTags: string[]) => void;
  /** Danh sách chủ đề riêng hiện có */
  customTopics: readonly Topic[];
  onCustomTopicsChange?: (nextCustomTopics: Topic[]) => void;
  /** Tùy chọn ghi đè hàm tạo chủ đề riêng (vd: gọi POST /api/topics ở chế độ ?source=api) */
  onCreateCustomTopic?: CustomTopicCreateHandler;
  /** Bắt buộc chọn chủ đề trước khi lưu (mặc định true) */
  required?: boolean;
  /** Chế độ gọn cho modal hoặc bảng gán nhanh */
  compact?: boolean;
  idPrefix?: string;
}

export default function TopicSelector({
  topicId,
  onChangeTopicId,
  tags,
  onChangeTags,
  customTopics,
  onCustomTopicsChange,
  onCreateCustomTopic,
  required = true,
  compact = false,
  idPrefix = 'deck-topic',
}: TopicSelectorProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState<TopicGroupId | 'all'>('all');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTopicName, setNewTopicName] = useState('');
  const [newTopicGroup, setNewTopicGroup] =
    useState<TopicGroupId>('doi-song');
  const [creatingTopic, setCreatingTopic] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createCanRetry, setCreateCanRetry] = useState(false);
  const [conflictTopic, setConflictTopic] = useState<Topic | null>(null);

  const [tagInput, setTagInput] = useState('');
  const [tagNotice, setTagNotice] = useState<string | null>(null);

  const allTopics = useMemo(() => getAllTopics(customTopics), [customTopics]);
  const selectedResolved = useMemo(
    () => resolveTopicById(topicId, customTopics),
    [topicId, customTopics],
  );
  const hasValidTopic = !selectedResolved.isUnclassified;

  const filteredTopics = useMemo(
    () => searchTopics(searchQuery, allTopics, activeGroup),
    [searchQuery, allTopics, activeGroup],
  );

  const groupedTopics = useMemo(() => {
    return ALL_TOPIC_GROUPS.map((g) => ({
      group: g,
      items: filteredTopics.filter((t) => t.groupId === g.id),
    })).filter((entry) => entry.items.length > 0);
  }, [filteredTopics]);

  const suggestions = useMemo(
    () => suggestExistingTopics(newTopicName, allTopics),
    [newTopicName, allTopics],
  );

  const handleCreateCustomTopic = async () => {
    if (creatingTopic) return;
    setCreateError(null);
    setCreateCanRetry(false);
    setConflictTopic(null);

    if (onCreateCustomTopic) {
      setCreatingTopic(true);
      try {
        const res = await onCreateCustomTopic({
          name: newTopicName,
          groupId: newTopicGroup,
        });
        if (!res.ok) {
          setCreateError(res.error);
          setCreateCanRetry(Boolean(res.canRetry));
          setConflictTopic(res.existing ?? null);
          return;
        }
        const nextList =
          res.customTopics ??
          (customTopics.some((t) => t.id === res.topic.id)
            ? [...customTopics]
            : [...customTopics, res.topic]);
        onCustomTopicsChange?.(nextList);
        onChangeTopicId(res.topic.id);
        setNewTopicName('');
        setShowCreateForm(false);
        setSearchQuery('');
      } finally {
        setCreatingTopic(false);
      }
      return;
    }

    const res = createCustomTopic({
      name: newTopicName,
      groupId: newTopicGroup,
    });
    if (!res.ok) {
      setCreateError(res.error);
      return;
    }
    onCustomTopicsChange?.(res.customTopics);
    onChangeTopicId(res.topic.id);
    setNewTopicName('');
    setShowCreateForm(false);
    setSearchQuery('');
  };

  const handleAddTag = (rawValue: string) => {
    if (!onChangeTags || !tags) return;
    const clean = rawValue.trim().replace(/\s+/g, ' ').slice(0, MAX_TAG_LENGTH);
    if (!clean) return;
    const normNew = normalizeTopicSearch(clean);
    if (tags.some((t) => normalizeTopicSearch(t) === normNew)) {
      setTagNotice(`Thẻ phụ "${clean}" đã được gắn rồi.`);
      return;
    }
    if (tags.length >= MAX_DECK_TAGS) {
      setTagNotice(
        `Mỗi bộ thẻ chỉ được gắn tối đa ${MAX_DECK_TAGS} thẻ phụ. Hãy xóa bớt 1 thẻ nếu muốn đổi.`,
      );
      return;
    }
    onChangeTags([...tags, clean]);
    setTagInput('');
    setTagNotice(null);
  };

  const handleRemoveTag = (index: number) => {
    if (!onChangeTags || !tags) return;
    onChangeTags(tags.filter((_, idx) => idx !== index));
    setTagNotice(null);
  };

  return (
    <div data-tc-light-only className="space-y-3 border border-tc-line bg-tc-paper p-3.5 text-tc-ink sm:p-4">
      {/* Tiêu đề & trạng thái chủ đề đã chọn */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-search`}
            className="block text-xs font-bold uppercase tracking-wider text-tc-ink"
          >
            Chủ đề chính {required && <span className="text-tc-danger">(Bắt buộc)</span>}
          </label>
          <p className="mt-0.5 text-xs text-tc-ash">
            Mỗi bộ thẻ thuộc 1 chủ đề chính để tìm lại và lưu trữ gọn gàng.
          </p>
        </div>

        {hasValidTopic ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-tc-sea-line bg-tc-sea-surface px-3 py-1 text-xs font-bold text-tc-sea-text">
            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="break-words">{selectedResolved.name}</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-tc-danger bg-tc-danger-surface px-3 py-1 text-xs font-bold text-tc-danger">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Chưa chọn chủ đề</span>
          </span>
        )}
      </div>

      {/* Ô tìm chủ đề (không dấu) + lọc nhóm */}
      <div className="space-y-2">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tc-ash"
            aria-hidden="true"
          />
          <input
            id={`${idPrefix}-search`}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm chủ đề (gõ không dấu, vd: dong vat, ielts, bi dong)..."
            className="min-h-[44px] w-full border border-tc-line-strong bg-tc-card pl-9 pr-11 text-base text-tc-ink placeholder:text-tc-ash focus:border-tc-focus focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Xóa từ khóa tìm chủ đề"
              className="absolute right-0 top-1/2 inline-flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-full text-tc-ink hover:bg-tc-paper"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Bộ lọc nhóm 2 cấp */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setActiveGroup('all')}
            className={`min-h-[44px] rounded-full border px-3 text-xs font-semibold transition ${
              activeGroup === 'all'
                ? 'border-tc-ink bg-tc-ink text-tc-paper'
                : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
            }`}
          >
            Tất cả ({allTopics.length})
          </button>
          {OFFICIAL_TOPIC_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setActiveGroup(g.id)}
              className={`min-h-[44px] rounded-full border px-3 text-xs font-semibold transition ${
                activeGroup === g.id
                  ? 'border-tc-ink bg-tc-ink text-tc-paper'
                  : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
              }`}
            >
              {g.name}
            </button>
          ))}
        </div>
      </div>

      {/* Danh sách nhóm -> chủ đề */}
      <div
        className={`${compact ? 'max-h-44' : 'max-h-56'} space-y-3 overflow-y-auto border border-tc-line bg-tc-card p-2.5`}
      >
        {groupedTopics.length === 0 ? (
          <div className="py-3 text-center text-xs text-tc-ash">
            <p>Không tìm thấy chủ đề phù hợp với &ldquo;{searchQuery}&rdquo;.</p>
            <button
              type="button"
              onClick={() => {
                setShowCreateForm(true);
                setNewTopicName(searchQuery.trim());
                setCreateError(null);
              }}
              className="mt-2 inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-ink bg-tc-card px-4 text-xs font-bold text-tc-ink hover:bg-tc-paper"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Tạo chủ đề riêng &ldquo;{searchQuery.trim()}&rdquo;</span>
            </button>
          </div>
        ) : (
          groupedTopics.map(({ group, items }) => (
            <div key={group.id}>
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-tc-ash">
                {group.name}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {items.map((t) => {
                  const selected = topicId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onChangeTopicId(t.id)}
                      aria-pressed={selected}
                      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition ${
                        selected
                          ? 'border-tc-focus bg-tc-focus text-tc-paper'
                          : 'border-tc-line-strong bg-tc-paper text-tc-ink hover:bg-tc-paper'
                      }`}
                    >
                      {selected && (
                        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>{t.name}</span>
                      {t.isCustom && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            selected
                              ? 'bg-tc-paper/20 text-tc-paper'
                              : 'bg-tc-card text-tc-ash'
                          }`}
                        >
                          Riêng
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Nút & form tạo chủ đề riêng */}
      <div>
        {!showCreateForm ? (
          <button
            type="button"
            onClick={() => {
              setShowCreateForm(true);
              setCreateError(null);
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-ink bg-tc-card px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Tạo chủ đề riêng</span>
          </button>
        ) : (
          <div className="space-y-2.5 border border-tc-sea-line bg-tc-card p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-tc-ink">
                Tạo chủ đề riêng mới
              </p>
              <button
                type="button"
                onClick={() => {
                  setShowCreateForm(false);
                  setCreateError(null);
                }}
                aria-label="Đóng biểu mẫu tạo chủ đề riêng"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-tc-ink hover:bg-tc-paper"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={`${idPrefix}-new-group`}
                  className="mb-1 block text-xs font-semibold text-tc-ash"
                >
                  Thuộc nhóm
                </label>
                <select
                  id={`${idPrefix}-new-group`}
                  value={newTopicGroup}
                  onChange={(e) =>
                    setNewTopicGroup(e.target.value as TopicGroupId)
                  }
                  className="min-h-[44px] w-full border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink focus:border-tc-focus focus:outline-none"
                >
                  {OFFICIAL_TOPIC_GROUPS.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor={`${idPrefix}-new-name`}
                  className="mb-1 block text-xs font-semibold text-tc-ash"
                >
                  Tên chủ đề mới
                </label>
                <input
                  id={`${idPrefix}-new-name`}
                  type="text"
                  maxLength={MAX_TOPIC_NAME_LENGTH}
                  value={newTopicName}
                  onChange={(e) => {
                    setNewTopicName(e.target.value);
                    setCreateError(null);
                  }}
                  placeholder="Ví dụ: Động vật biển..."
                  className="min-h-[44px] w-full border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink placeholder:text-tc-ash focus:border-tc-focus focus:outline-none"
                />
              </div>
            </div>

            {/* Gợi ý chủ đề đã có để tránh tạo trùng */}
            {(suggestions.exactMatch || suggestions.similar.length > 0) && (
              <div className="space-y-1.5 border border-tc-danger bg-tc-danger-surface p-2.5 text-xs text-tc-ink">
                <p className="font-bold text-tc-danger">
                  {suggestions.exactMatch
                    ? `Chủ đề "${suggestions.exactMatch.name}" đã có sẵn:`
                    : 'Chủ đề tương tự đã có (bấm để chọn, tránh tạo trùng):'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {suggestions.exactMatch && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangeTopicId(suggestions.exactMatch!.id);
                        setShowCreateForm(false);
                        setNewTopicName('');
                        setCreateError(null);
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-tc-danger bg-tc-card px-3 text-xs font-bold text-tc-danger hover:bg-tc-danger-surface"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Chọn &ldquo;{suggestions.exactMatch.name}&rdquo;</span>
                    </button>
                  )}
                  {suggestions.similar.map((sim) => (
                    <button
                      key={sim.id}
                      type="button"
                      onClick={() => {
                        onChangeTopicId(sim.id);
                        setShowCreateForm(false);
                        setNewTopicName('');
                        setCreateError(null);
                      }}
                      className="inline-flex min-h-[44px] items-center rounded-full border border-tc-line-strong bg-tc-card px-3 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
                    >
                      {sim.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {createError && (
              <div
                role="alert"
                className="space-y-2 border border-tc-danger bg-tc-danger-surface px-3 py-2.5 text-xs font-semibold text-tc-danger"
              >
                <p>{createError}</p>
                <div className="flex flex-wrap gap-2">
                  {conflictTopic && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangeTopicId(conflictTopic.id);
                        setShowCreateForm(false);
                        setNewTopicName('');
                        setCreateError(null);
                        setConflictTopic(null);
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-tc-danger bg-tc-card px-3.5 text-xs font-bold text-tc-danger hover:bg-tc-danger-surface"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Chọn &ldquo;{conflictTopic.name}&rdquo;</span>
                    </button>
                  )}
                  {createCanRetry && (
                    <button
                      type="button"
                      disabled={creatingTopic}
                      onClick={() => void handleCreateCustomTopic()}
                      className="inline-flex min-h-[44px] items-center rounded-full bg-tc-ink px-4 text-xs font-bold text-tc-paper hover:opacity-95 disabled:cursor-not-allowed disabled:bg-tc-paper disabled:text-tc-ash"
                    >
                      {creatingTopic ? 'Đang thử lại...' : 'Thử lại'}
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={creatingTopic}
                onClick={() => {
                  setShowCreateForm(false);
                  setCreateError(null);
                  setCreateCanRetry(false);
                  setConflictTopic(null);
                }}
                className="min-h-[44px] rounded-full border border-tc-line-strong bg-tc-card px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper disabled:opacity-60"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={
                  creatingTopic ||
                  Boolean(suggestions.exactMatch) ||
                  !newTopicName.trim()
                }
                onClick={() => void handleCreateCustomTopic()}
                className="min-h-[44px] rounded-full bg-tc-ink px-4 text-xs font-bold text-tc-paper hover:opacity-95 disabled:cursor-not-allowed disabled:bg-tc-paper disabled:text-tc-ash"
              >
                {creatingTopic ? 'Đang lưu...' : 'Lưu chủ đề riêng'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Thẻ phụ tùy chọn (tối đa 3) */}
      {tags !== undefined && onChangeTags && (
        <div className="space-y-2 border-t border-tc-line pt-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <label
              htmlFor={`${idPrefix}-tag-input`}
              className="flex items-center gap-1.5 font-bold text-tc-ink"
            >
              <Tag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Thẻ phụ (tuỳ chọn: CEFR, kỳ thi, sách/bài)</span>
            </label>
            <span className="font-semibold text-tc-ash">
              {tags.length}/{MAX_DECK_TAGS}
            </span>
          </div>

          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((t, idx) => (
                <span
                  key={`${t}-${idx}`}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-tc-sea-line bg-tc-card pl-3 pr-1 text-xs font-semibold text-tc-ink"
                >
                  <span>{t}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(idx)}
                    aria-label={`Xóa thẻ phụ ${t}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-tc-ink hover:bg-tc-paper"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <input
              id={`${idPrefix}-tag-input`}
              type="text"
              maxLength={MAX_TAG_LENGTH}
              value={tagInput}
              onChange={(e) => {
                setTagInput(e.target.value);
                setTagNotice(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddTag(tagInput);
                }
              }}
              placeholder="Ví dụ: B1, IELTS, Global Success Unit 3..."
              className="min-h-[44px] min-w-0 flex-1 border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink placeholder:text-tc-ash focus:border-tc-focus focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleAddTag(tagInput)}
              className="min-h-[44px] shrink-0 rounded-full border border-tc-ink bg-tc-card px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
            >
              Thêm thẻ
            </button>
          </div>

          {/* Gợi ý thẻ phụ nhanh */}
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_TAGS.map((st) => {
              const alreadyAdded = tags.some(
                (t) => normalizeTopicSearch(t) === normalizeTopicSearch(st),
              );
              return (
                <button
                  key={st}
                  type="button"
                  disabled={alreadyAdded}
                  onClick={() => handleAddTag(st)}
                  className="min-h-[44px] rounded-full border border-tc-line bg-tc-card px-3 text-xs font-medium text-tc-ink hover:bg-tc-paper disabled:cursor-not-allowed disabled:bg-tc-paper disabled:text-tc-ash"
                >
                  + {st}
                </button>
              );
            })}
          </div>

          {tagNotice && (
            <p
              role="alert"
              className="border border-tc-danger bg-tc-danger-surface px-3 py-2 text-xs font-semibold text-tc-danger"
            >
              {tagNotice}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
