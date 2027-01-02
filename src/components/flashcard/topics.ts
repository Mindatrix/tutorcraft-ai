import {
  OFFICIAL_SUGGESTED_TAGS,
  OFFICIAL_TOPICS,
  OFFICIAL_TOPIC_GROUPS,
  type TopicGroup,
  type TopicGroupId,
} from './topic-catalog';
import type { CefrLevel, Deck } from './types';

export {
  CEFR_TAGS,
  EXAM_TAGS,
  getExamTagLabel,
  getGrammarTopicGroupName,
  GRAMMAR_TOPIC_GROUPS,
  isOfficialExamOrCefrTag,
  isOfficialTopicId,
  LEGACY_TOPIC_GROUPS,
  LISTENING_TOPIC_VI_REVIEW_KEYS,
  LISTENING_TOPIC_VI_TO_ID,
  OFFICIAL_SUGGESTED_TAGS,
  OFFICIAL_TOPICS,
  OFFICIAL_TOPIC_GROUPS,
  resolveListeningTopicId,
  resolveWritingPromptTopicId,
  WRITING_OLD_LABEL_TO_TOPIC_ID,
  WRITING_PROMPT_ID_OVERRIDES,
  type CefrTagId,
  type ExamTagId,
  type GrammarTopicGroupId,
  type LegacyTopicGroupId,
  type OfficialTopicGroupId,
  type OfficialTopicId,
  type TopicGroup,
  type TopicGroupId,
} from './topic-catalog';

export const UNCLASSIFIED_TOPIC_ID = 'chua-phan-loai' as const;
export const UNCLASSIFIED_TOPIC_NAME = 'Chưa phân loại' as const;

/** Khóa localStorage riêng cho chủ đề gia sư tự tạo (không dùng chung khóa cũ). */
export const CUSTOM_TOPICS_STORAGE_KEY =
  'tutorcraft_flashcard_topics_custom_v1' as const;

export const MAX_DECK_TAGS = 3;
export const MAX_TOPIC_NAME_LENGTH = 60;
export const MAX_TAG_LENGTH = 32;

export interface Topic {
  id: string;
  name: string;
  groupId: TopicGroupId;
  isCustom?: boolean;
}

export interface ResolvedTopic {
  id: string;
  name: string;
  groupId: TopicGroupId | null;
  groupName: string | null;
  isCustom: boolean;
  isUnclassified: boolean;
}

export interface TopicStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * Danh sách 3 nhóm cũ — giữ nguyên để không phá vỡ hợp đồng hiện tại của
 * `src/server/lessonRoutes.ts` và `src/server/topicsServer.ts` (không đổi server ở bước này).
 * Giao diện bộ chọn chủ đề dùng `OFFICIAL_TOPIC_GROUPS` (6 nhóm) và `OFFICIAL_TOPICS` (42 chủ đề).
 */
export const TOPIC_GROUPS: readonly TopicGroup[] = [
  { id: 'tu-vung-doi-song', name: 'Từ vựng đời sống' },
  { id: 'on-thi', name: 'Ôn thi' },
  { id: 'ngu-phap', name: 'Ngữ pháp' },
] as const;

/** Toàn bộ nhóm hợp lệ gồm 6 nhóm chính thức + 3 nhóm cũ để đọc lại chủ đề riêng cũ */
export const ALL_TOPIC_GROUPS: readonly TopicGroup[] = [
  ...OFFICIAL_TOPIC_GROUPS,
  ...TOPIC_GROUPS,
] as const;

/** Danh sách chủ đề cũ giữ tương thích cho server hiện tại; giao diện dùng OFFICIAL_TOPICS (42 chủ đề) */
export const BUILT_IN_TOPICS: readonly Topic[] = [
  { id: 'gia-dinh', name: 'Gia đình', groupId: 'tu-vung-doi-song' },
  {
    id: 'ban-be-va-cac-moi-quan-he',
    name: 'Bạn bè và các mối quan hệ',
    groupId: 'tu-vung-doi-song',
  },
  { id: 'co-the-nguoi', name: 'Cơ thể người', groupId: 'tu-vung-doi-song' },
  { id: 'suc-khoe', name: 'Sức khỏe', groupId: 'tu-vung-doi-song' },
  { id: 'thuc-an', name: 'Thức ăn', groupId: 'tu-vung-doi-song' },
  { id: 'do-uong', name: 'Đồ uống', groupId: 'tu-vung-doi-song' },
  {
    id: 'nau-an-va-nha-bep',
    name: 'Nấu ăn và nhà bếp',
    groupId: 'tu-vung-doi-song',
  },
  { id: 'nha-cua', name: 'Nhà cửa', groupId: 'tu-vung-doi-song' },
  {
    id: 'do-vat-trong-nha',
    name: 'Đồ vật trong nhà',
    groupId: 'tu-vung-doi-song',
  },
  { id: 'quan-ao', name: 'Quần áo', groupId: 'tu-vung-doi-song' },
  { id: 'mau-sac', name: 'Màu sắc', groupId: 'tu-vung-doi-song' },
  {
    id: 'so-dem-va-thoi-gian',
    name: 'Số đếm và thời gian',
    groupId: 'tu-vung-doi-song',
  },
  {
    id: 'ngay-thang-va-mua',
    name: 'Ngày tháng và mùa',
    groupId: 'tu-vung-doi-song',
  },
  { id: 'thoi-tiet', name: 'Thời tiết', groupId: 'tu-vung-doi-song' },
  { id: 'dong-vat', name: 'Động vật', groupId: 'tu-vung-doi-song' },
  {
    id: 'thuc-vat-va-thien-nhien',
    name: 'Thực vật và thiên nhiên',
    groupId: 'tu-vung-doi-song',
  },
  { id: 'truong-hoc', name: 'Trường học', groupId: 'tu-vung-doi-song' },
  {
    id: 'lop-hoc-va-do-dung-hoc-tap',
    name: 'Lớp học và đồ dùng học tập',
    groupId: 'tu-vung-doi-song',
  },
  { id: 'mon-hoc', name: 'Môn học', groupId: 'tu-vung-doi-song' },
  { id: 'nghe-nghiep', name: 'Nghề nghiệp', groupId: 'tu-vung-doi-song' },
  { id: 'noi-lam-viec', name: 'Nơi làm việc', groupId: 'tu-vung-doi-song' },
  { id: 'mua-sam', name: 'Mua sắm', groupId: 'tu-vung-doi-song' },
  {
    id: 'tien-va-ngan-hang',
    name: 'Tiền và ngân hàng',
    groupId: 'tu-vung-doi-song',
  },
  { id: 'giao-thong', name: 'Giao thông', groupId: 'tu-vung-doi-song' },
  { id: 'du-lich', name: 'Du lịch', groupId: 'tu-vung-doi-song' },
  {
    id: 'khach-san-va-san-bay',
    name: 'Khách sạn và sân bay',
    groupId: 'tu-vung-doi-song',
  },
  {
    id: 'thanh-pho-va-dia-diem',
    name: 'Thành phố và địa điểm',
    groupId: 'tu-vung-doi-song',
  },
  { id: 'the-thao', name: 'Thể thao', groupId: 'tu-vung-doi-song' },
  {
    id: 'giai-tri-va-so-thich',
    name: 'Giải trí và sở thích',
    groupId: 'tu-vung-doi-song',
  },
  { id: 'am-nhac', name: 'Âm nhạc', groupId: 'tu-vung-doi-song' },
  { id: 'phim-anh', name: 'Phim ảnh', groupId: 'tu-vung-doi-song' },
  { id: 'cong-nghe', name: 'Công nghệ', groupId: 'tu-vung-doi-song' },
  {
    id: 'internet-va-mang-xa-hoi',
    name: 'Internet và mạng xã hội',
    groupId: 'tu-vung-doi-song',
  },
  { id: 'cam-xuc', name: 'Cảm xúc', groupId: 'tu-vung-doi-song' },
  { id: 'tinh-cach', name: 'Tính cách', groupId: 'tu-vung-doi-song' },
  { id: 'ngoai-hinh', name: 'Ngoại hình', groupId: 'tu-vung-doi-song' },
  {
    id: 'hanh-dong-hang-ngay',
    name: 'Hành động hàng ngày',
    groupId: 'tu-vung-doi-song',
  },
  {
    id: 'le-hoi-va-van-hoa',
    name: 'Lễ hội và văn hóa',
    groupId: 'tu-vung-doi-song',
  },
  { id: 'moi-truong', name: 'Môi trường', groupId: 'tu-vung-doi-song' },
  { id: 'xa-hoi', name: 'Xã hội', groupId: 'tu-vung-doi-song' },
  {
    id: 'truyen-thong-va-tin-tuc',
    name: 'Truyền thông và tin tức',
    groupId: 'tu-vung-doi-song',
  },
  { id: 'on-thi-thpt', name: 'Ôn thi THPT', groupId: 'on-thi' },
  { id: 'on-thi-vao-lop-10', name: 'Ôn thi vào lớp 10', groupId: 'on-thi' },
  { id: 'on-ielts', name: 'Ôn IELTS', groupId: 'on-thi' },
  { id: 'on-toeic', name: 'Ôn TOEIC', groupId: 'on-thi' },
  { id: 'on-vstep', name: 'Ôn VSTEP', groupId: 'on-thi' },
  { id: 'thi-dong-tu', name: 'Thì động từ', groupId: 'ngu-phap' },
  { id: 'dieu-kien', name: 'Điều kiện', groupId: 'ngu-phap' },
  { id: 'bi-dong', name: 'Bị động', groupId: 'ngu-phap' },
  { id: 'menh-de-quan-he', name: 'Mệnh đề quan hệ', groupId: 'ngu-phap' },
  { id: 'cau-tuong-thuat', name: 'Câu tường thuật', groupId: 'ngu-phap' },
  {
    id: 'dong-tu-khuyet-thieu',
    name: 'Động từ khuyết thiếu',
    groupId: 'ngu-phap',
  },
  { id: 'gioi-tu', name: 'Giới từ', groupId: 'ngu-phap' },
  { id: 'khac', name: 'Khác', groupId: 'ngu-phap' },
] as const;

export const SUGGESTED_TAGS: readonly string[] = OFFICIAL_SUGGESTED_TAGS;

export const CEFR_FILTER_OPTIONS: readonly CefrLevel[] = [
  'A1',
  'A2',
  'B1',
  'B2',
  'C1',
  'C2',
  'Beginner',
] as const;

const VALID_GROUP_IDS = new Set<TopicGroupId>(
  ALL_TOPIC_GROUPS.map((g) => g.id),
);

/**
 * Chuẩn hóa chuỗi tiếng Việt không dấu, chữ thường, gộp khoảng trắng.
 * Ví dụ: "Động vật" -> "dong vat".
 */
export function normalizeTopicSearch(text: string): string {
  return text
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Tạo mã kebab-case không dấu từ tên chủ đề.
 */
export function toTopicSlug(name: string): string {
  return normalizeTopicSearch(name)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function resolveTopicStorage(
  storage?: TopicStorageLike | null,
): TopicStorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function getTopicGroupName(groupId: TopicGroupId | null): string | null {
  if (!groupId) return null;
  return ALL_TOPIC_GROUPS.find((g) => g.id === groupId)?.name ?? null;
}

/**
 * Đọc danh sách chủ đề riêng của gia sư từ khóa localStorage mới.
 */
export function loadCustomTopics(storage?: TopicStorageLike | null): Topic[] {
  const store = resolveTopicStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(CUSTOM_TOPICS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const result: Topic[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const id = typeof obj.id === 'string' ? obj.id.trim() : '';
      const name = typeof obj.name === 'string' ? obj.name.trim() : '';
      const groupId = obj.groupId as TopicGroupId;
      if (!id || !name || !VALID_GROUP_IDS.has(groupId) || seen.has(id)) {
        continue;
      }
      seen.add(id);
      result.push({
        id,
        name: name.slice(0, MAX_TOPIC_NAME_LENGTH),
        groupId,
        isCustom: true,
      });
    }
    return result;
  } catch {
    return [];
  }
}

export function saveCustomTopics(
  topics: readonly Topic[],
  storage?: TopicStorageLike | null,
): boolean {
  const store = resolveTopicStorage(storage);
  if (!store) return false;
  try {
    const clean = topics.map((t) => ({
      id: t.id,
      name: t.name,
      groupId: t.groupId,
      isCustom: true,
    }));
    store.setItem(CUSTOM_TOPICS_STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

export function getAllTopics(customTopics: readonly Topic[] = []): Topic[] {
  const map = new Map<string, Topic>();
  for (const t of OFFICIAL_TOPICS) {
    map.set(t.id, t);
  }
  for (const t of customTopics) {
    if (!map.has(t.id)) {
      map.set(t.id, { ...t, isCustom: true });
    }
  }
  return Array.from(map.values());
}

export function isDeckUnclassified(deck: Pick<Deck, 'topicId'>): boolean {
  const tid = deck.topicId?.trim();
  return !tid || tid === UNCLASSIFIED_TOPIC_ID;
}

export function resolveTopicById(
  topicId: string | null | undefined,
  customTopics: readonly Topic[] = [],
): ResolvedTopic {
  const tid = topicId?.trim();
  if (!tid || tid === UNCLASSIFIED_TOPIC_ID) {
    return {
      id: UNCLASSIFIED_TOPIC_ID,
      name: UNCLASSIFIED_TOPIC_NAME,
      groupId: null,
      groupName: null,
      isCustom: false,
      isUnclassified: true,
    };
  }
  const all = getAllTopics(customTopics);
  const found =
    all.find((t) => t.id === tid) ??
    BUILT_IN_TOPICS.find((t) => t.id === tid);
  if (!found) {
    return {
      id: UNCLASSIFIED_TOPIC_ID,
      name: UNCLASSIFIED_TOPIC_NAME,
      groupId: null,
      groupName: null,
      isCustom: false,
      isUnclassified: true,
    };
  }
  return {
    id: found.id,
    name: found.name,
    groupId: found.groupId,
    groupName: getTopicGroupName(found.groupId),
    isCustom: Boolean(found.isCustom),
    isUnclassified: false,
  };
}

/**
 * Tìm chủ đề không dấu theo tên chủ đề, tên nhóm hoặc mã chủ đề.
 */
export function searchTopics(
  query: string,
  allTopics: readonly Topic[],
  groupId: TopicGroupId | 'all' = 'all',
): Topic[] {
  const needle = normalizeTopicSearch(query);
  return allTopics.filter((t) => {
    if (groupId !== 'all' && t.groupId !== groupId) return false;
    if (!needle) return true;
    const gName = getTopicGroupName(t.groupId) ?? '';
    const hay = normalizeTopicSearch(`${t.name} ${gName} ${t.id}`);
    return hay.includes(needle);
  });
}

/**
 * Khi gia sư gõ tên chủ đề mới: gợi ý chủ đề đã có (so khớp không dấu, không phân biệt hoa thường)
 * để tránh tạo trùng.
 */
export function suggestExistingTopics(
  inputName: string,
  allTopics: readonly Topic[],
): { exactMatch: Topic | null; similar: Topic[] } {
  const needle = normalizeTopicSearch(inputName);
  if (!needle) return { exactMatch: null, similar: [] };

  let exactMatch: Topic | null = null;
  const similar: Topic[] = [];
  const tokens = needle.split(' ').filter((tok) => tok.length >= 2);

  for (const t of allTopics) {
    const normName = normalizeTopicSearch(t.name);
    if (normName === needle) {
      exactMatch = t;
      continue;
    }
    const includesEither = normName.includes(needle) || needle.includes(normName);
    const tokenMatch =
      tokens.length > 0 && tokens.some((tok) => normName.includes(tok));
    if (includesEither || tokenMatch) {
      similar.push(t);
    }
  }

  return { exactMatch, similar: similar.slice(0, 6) };
}

export type CreateCustomTopicResult =
  | { ok: true; topic: Topic; customTopics: Topic[] }
  | { ok: false; error: string; duplicate?: Topic };

/**
 * Tạo chủ đề riêng thuộc một nhóm và lưu vào khóa localStorage riêng.
 */
export function createCustomTopic(
  input: { name: string; groupId: TopicGroupId },
  storage?: TopicStorageLike | null,
): CreateCustomTopicResult {
  const cleanName = input.name.trim().replace(/\s+/g, ' ');
  if (!cleanName) {
    return { ok: false, error: 'Vui lòng nhập tên chủ đề trước khi tạo.' };
  }
  if (cleanName.length > MAX_TOPIC_NAME_LENGTH) {
    return {
      ok: false,
      error: `Tên chủ đề tối đa ${MAX_TOPIC_NAME_LENGTH} ký tự.`,
    };
  }
  if (!VALID_GROUP_IDS.has(input.groupId)) {
    return { ok: false, error: 'Nhóm chủ đề không hợp lệ.' };
  }

  const existingCustom = loadCustomTopics(storage);
  const all = getAllTopics(existingCustom);
  const { exactMatch } = suggestExistingTopics(cleanName, all);
  if (exactMatch) {
    return {
      ok: false,
      error: `Chủ đề "${exactMatch.name}" đã có sẵn — hãy chọn chủ đề này để tránh trùng.`,
      duplicate: exactMatch,
    };
  }

  const baseSlug = toTopicSlug(cleanName) || 'chu-de-rieng';
  let candidateId = `rieng-${baseSlug}`;
  const usedIds = new Set(all.map((t) => t.id));
  let suffix = 2;
  while (usedIds.has(candidateId)) {
    candidateId = `rieng-${baseSlug}-${suffix}`;
    suffix += 1;
  }

  const newTopic: Topic = {
    id: candidateId,
    name: cleanName,
    groupId: input.groupId,
    isCustom: true,
  };
  const nextCustom = [...existingCustom, newTopic];
  saveCustomTopics(nextCustom, storage);
  return { ok: true, topic: newTopic, customTopics: nextCustom };
}

export function deleteCustomTopic(
  topicId: string,
  storage?: TopicStorageLike | null,
): Topic[] {
  const existing = loadCustomTopics(storage);
  const next = existing.filter((t) => t.id !== topicId);
  saveCustomTopics(next, storage);
  return next;
}

/**
 * Chuẩn hóa danh sách thẻ phụ: cắt khoảng trắng, bỏ trùng không dấu/hoa thường, giới hạn tối đa 3 thẻ.
 */
export function normalizeDeckTags(rawTags: readonly string[] | undefined): {
  tags: string[];
  exceeded: boolean;
} {
  if (!Array.isArray(rawTags)) return { tags: [], exceeded: false };
  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const raw of rawTags) {
    if (typeof raw !== 'string') continue;
    const clean = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_TAG_LENGTH);
    if (!clean) continue;
    const key = normalizeTopicSearch(clean);
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(clean);
  }
  return {
    tags: deduped.slice(0, MAX_DECK_TAGS),
    exceeded: deduped.length > MAX_DECK_TAGS,
  };
}

export function validateDeckTopicAndTags(input: {
  topicId?: string | null;
  tags?: readonly string[];
}): { ok: true; topicId: string; tags: string[] } | { ok: false; error: string } {
  const tid = input.topicId?.trim();
  if (!tid || tid === UNCLASSIFIED_TOPIC_ID) {
    return {
      ok: false,
      error: 'Vui lòng chọn 1 chủ đề chính trước khi lưu bộ thẻ.',
    };
  }
  const { tags, exceeded } = normalizeDeckTags(input.tags);
  if (exceeded) {
    return {
      ok: false,
      error: `Chỉ được gắn tối đa ${MAX_DECK_TAGS} thẻ phụ cho mỗi bộ thẻ.`,
    };
  }
  return { ok: true, topicId: tid, tags };
}
