/**
 * Bảng chủ đề chính thức + bảng ánh xạ dùng chung cho:
 * - Bộ thẻ Flashcard & Giao bài
 * - Bài nghe (public/data/listening/lessons.json)
 * - Đề viết (src/components/writing/prompts.ts)
 * - Ngữ pháp (content/grammar/)
 * - Thẻ kỳ thi & cấp CEFR (thẻ phụ, tối đa 3 thẻ)
 *
 * Gom dữ liệu vào MỘT file duy nhất để gia sư chỉnh sửa một chỗ.
 */

// =========================================================================
// 1. CHỦ ĐỀ TỪ VỰNG CHÍNH THỨC (42 CHỦ ĐỀ, 6 NHÓM)
// =========================================================================

export type OfficialTopicGroupId =
  | 'doi-song'
  | 'hoc-tap'
  | 'xa-hoi'
  | 'cong-viec'
  | 'tu-duy'
  | 'the-loai-viet';

/** Nhóm cũ giữ tương thích cho dữ liệu chủ đề riêng đã lưu trước đợt chuẩn hóa */
export type LegacyTopicGroupId = 'tu-vung-doi-song' | 'on-thi' | 'ngu-phap';

export type TopicGroupId = OfficialTopicGroupId | LegacyTopicGroupId;

export interface TopicGroup {
  id: TopicGroupId;
  name: string;
}

export interface OfficialTopicItem {
  readonly id: OfficialTopicId;
  readonly name: string;
  readonly groupId: OfficialTopicGroupId;
}

export const OFFICIAL_TOPIC_GROUPS: readonly {
  readonly id: OfficialTopicGroupId;
  readonly name: string;
}[] = [
  { id: 'doi-song', name: 'Đời sống' },
  { id: 'hoc-tap', name: 'Học tập' },
  { id: 'xa-hoi', name: 'Xã hội' },
  { id: 'cong-viec', name: 'Công việc' },
  { id: 'tu-duy', name: 'Tư duy' },
  { id: 'the-loai-viet', name: 'Thể loại viết' },
] as const;

export const LEGACY_TOPIC_GROUPS: readonly {
  readonly id: LegacyTopicGroupId;
  readonly name: string;
}[] = [
  { id: 'tu-vung-doi-song', name: 'Từ vựng đời sống (cũ)' },
  { id: 'on-thi', name: 'Ôn thi (cũ)' },
  { id: 'ngu-phap', name: 'Ngữ pháp (cũ)' },
] as const;

export const OFFICIAL_TOPICS = [
  // Nhóm 1: Đời sống (17 chủ đề)
  { id: 'gia-dinh', name: 'Gia đình', groupId: 'doi-song' },
  { id: 'chao-hoi', name: 'Chào hỏi & giao tiếp', groupId: 'doi-song' },
  { id: 'sinh-hoat', name: 'Sinh hoạt hằng ngày', groupId: 'doi-song' },
  { id: 'nha-cua', name: 'Nhà cửa & đồ vật', groupId: 'doi-song' },
  { id: 'an-uong', name: 'Ăn uống & đồ uống', groupId: 'doi-song' },
  { id: 'so-dem-mau-sac', name: 'Số đếm & màu sắc', groupId: 'doi-song' },
  { id: 'mua-sam', name: 'Mua sắm', groupId: 'doi-song' },
  { id: 'suc-khoe', name: 'Sức khỏe & chăm sóc bản thân', groupId: 'doi-song' },
  { id: 'so-thich', name: 'Sở thích & giải trí', groupId: 'doi-song' },
  { id: 'the-thao', name: 'Thể thao & hoạt động ngoài trời', groupId: 'doi-song' },
  { id: 'cuoi-tuan', name: 'Cuối tuần & ngày nghỉ', groupId: 'doi-song' },
  { id: 'thoi-tiet', name: 'Thời tiết', groupId: 'doi-song' },
  { id: 'dong-vat', name: 'Động vật & thú cưng', groupId: 'doi-song' },
  { id: 'thien-nhien', name: 'Thiên nhiên', groupId: 'doi-song' },
  { id: 'di-lai', name: 'Đi lại, giao thông & chỉ đường', groupId: 'doi-song' },
  { id: 'du-lich', name: 'Du lịch & kỳ nghỉ', groupId: 'doi-song' },
  { id: 'thue-nha', name: 'Thuê nhà & chỗ ở', groupId: 'doi-song' },

  // Nhóm 2: Học tập (4 chủ đề)
  { id: 'truong-hoc', name: 'Trường học & đồ dùng học tập', groupId: 'hoc-tap' },
  { id: 'hoc-ngoai-khoa', name: 'Học tập & ngoại khóa', groupId: 'hoc-tap' },
  { id: 'hoc-ngoai-ngu', name: 'Học ngoại ngữ', groupId: 'hoc-tap' },
  { id: 'giao-duc-so', name: 'Giáo dục & công nghệ học tập', groupId: 'hoc-tap' },

  // Nhóm 3: Xã hội (9 chủ đề)
  { id: 'cong-nghe', name: 'Công nghệ & đời sống số', groupId: 'xa-hoi' },
  { id: 'truyen-thong', name: 'Truyền thông & thông tin', groupId: 'xa-hoi' },
  { id: 'van-hoa-nghe-thuat', name: 'Văn hóa & thẩm mỹ', groupId: 'xa-hoi' },
  { id: 'di-san-do-thi', name: 'Di sản & không gian đô thị', groupId: 'xa-hoi' },
  {
    id: 'cong-dong',
    name: 'Hoạt động cộng đồng & tri thức chung',
    groupId: 'xa-hoi',
  },
  { id: 'moi-truong', name: 'Môi trường & sống xanh', groupId: 'xa-hoi' },
  { id: 'kinh-te', name: 'Kinh tế & tiêu dùng', groupId: 'xa-hoi' },
  { id: 'khoa-hoc', name: 'Khoa học & nghiên cứu', groupId: 'xa-hoi' },
  { id: 'ngon-ngu-dich-thuat', name: 'Ngôn ngữ & dịch thuật', groupId: 'xa-hoi' },

  // Nhóm 4: Công việc (5 chủ đề)
  { id: 'cong-viec', name: 'Công việc & nghề nghiệp', groupId: 'cong-viec' },
  {
    id: 'phat-trien-su-nghiep',
    name: 'Phát triển sự nghiệp',
    groupId: 'cong-viec',
  },
  { id: 'lam-viec-nhom', name: 'Làm việc nhóm', groupId: 'cong-viec' },
  { id: 'xu-huong-viec-lam', name: 'Xu hướng việc làm', groupId: 'cong-viec' },
  {
    id: 'dao-duc-nghe-nghiep',
    name: 'Đạo đức & tâm lý nghề nghiệp',
    groupId: 'cong-viec',
  },

  // Nhóm 5: Tư duy (4 chủ đề)
  { id: 'ky-nang-song', name: 'Kỹ năng sống', groupId: 'tu-duy' },
  { id: 'tam-ly-nhan-thuc', name: 'Tâm lý & nhận thức', groupId: 'tu-duy' },
  { id: 'triet-ly-song', name: 'Triết lý & giá trị sống', groupId: 'tu-duy' },
  { id: 'suc-khoe-tinh-than', name: 'Sức khỏe tinh thần', groupId: 'tu-duy' },

  // Nhóm 6: Thể loại viết (3 chủ đề)
  { id: 'thu-email', name: 'Thư & email', groupId: 'the-loai-viet' },
  { id: 'ke-chuyen', name: 'Kể chuyện', groupId: 'the-loai-viet' },
  {
    id: 'y-kien-tranh-luan',
    name: 'Ý kiến & tranh luận',
    groupId: 'the-loai-viet',
  },
] as const;

export type OfficialTopicId = (typeof OFFICIAL_TOPICS)[number]['id'];

const OFFICIAL_TOPIC_ID_SET = new Set<string>(OFFICIAL_TOPICS.map((t) => t.id));

export function isOfficialTopicId(id: string): id is OfficialTopicId {
  return OFFICIAL_TOPIC_ID_SET.has(id);
}

/** Chuẩn hóa không dấu phục vụ tra cứu bảng ánh xạ */
function normalizeLookupKey(text: string): string {
  return text
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// =========================================================================
// 2. ÁNH XẠ topicVi CỦA BÀI NGHE (68 GIÁ TRỊ THẬT) -> ID CHỦ ĐỀ CHÍNH THỨC
// =========================================================================

/**
 * 8 giá trị topicVi gia sư có thể cân nhắc duyệt/đổi lại sau (để chung một bảng dưới đây):
 * - "Số đếm & thiên nhiên", "Trái cây & màu sắc", "Kỹ năng tiếp nhận thông tin",
 * - "Kinh tế chú ý", "Xã hội học công việc", "Tri thức cộng đồng",
 * - "Ẩm thực & gia đình" (an-uong hay gia-dinh), "Tình huống hằng ngày".
 */
export const LISTENING_TOPIC_VI_REVIEW_KEYS: readonly string[] = [
  'Số đếm & thiên nhiên',
  'Trái cây & màu sắc',
  'Kỹ năng tiếp nhận thông tin',
  'Kinh tế chú ý',
  'Xã hội học công việc',
  'Tri thức cộng đồng',
  'Ẩm thực & gia đình',
  'Tình huống hằng ngày',
] as const;

export const LISTENING_TOPIC_VI_TO_ID: Readonly<Record<string, OfficialTopicId>> =
  {
    'Bảo vệ môi trường': 'moi-truong',
    'Chuẩn mực tư vấn nghề nghiệp': 'dao-duc-nghe-nghiep',
    'Chào hỏi': 'chao-hoi',
    'Chăm sóc sức khỏe': 'suc-khoe',
    'Chỉ đường': 'di-lai',
    'Con vật': 'dong-vat',
    'Cuối tuần': 'cuoi-tuan',
    'Công nghệ & thói quen số': 'cong-nghe',
    'Công việc từ xa': 'xu-huong-viec-lam',
    'Di sản & không gian xã hội': 'di-san-do-thi',
    'Du lịch & kỳ nghỉ': 'du-lich',
    'Du lịch hàng không': 'du-lich',
    'Gia đình': 'gia-dinh',
    'Giao thông bền vững': 'moi-truong',
    'Giáo dục & dã ngoại': 'hoc-ngoai-khoa',
    'Giáo dục số': 'giao-duc-so',
    'Hoạt động cộng đồng': 'cong-dong',
    'Học ngoại ngữ': 'hoc-ngoai-ngu',
    'Học tập & ngoại khóa': 'hoc-ngoai-khoa',
    'Khoa học đại chúng': 'khoa-hoc',
    'Kinh tế chú ý': 'kinh-te',
    'Kinh tế tiêu dùng': 'kinh-te',
    'Kinh tế việc làm tự do': 'xu-huong-viec-lam',
    'Kiến trúc xanh': 'moi-truong',
    'Kỹ năng sống': 'ky-nang-song',
    'Kỹ năng tiếp nhận thông tin': 'truyen-thong',
    'Làm việc nhóm': 'lam-viec-nhom',
    'Mua sắm & bạn bè': 'mua-sam',
    'Mua sắm & đồ ăn': 'mua-sam',
    'Mua sắm công nghệ': 'mua-sam',
    'Nghiên cứu học thuật': 'khoa-hoc',
    'Ngôn ngữ & dịch thuật': 'ngon-ngu-dich-thuat',
    'Nhà cửa': 'nha-cua',
    'Nhịp sống & giá trị bền vững': 'triet-ly-song',
    'Phát triển sự nghiệp': 'phat-trien-su-nghiep',
    'Phương pháp khoa học': 'khoa-hoc',
    'Sinh hoạt hằng ngày': 'sinh-hoat',
    'Số đếm & thiên nhiên': 'so-dem-mau-sac',
    'Sở thích': 'so-thich',
    'Sức khỏe': 'suc-khoe',
    'Sức khỏe tinh thần': 'suc-khoe-tinh-than',
    'Thuê nhà & chỗ ở': 'thue-nha',
    'Thói quen buổi tối': 'sinh-hoat',
    'Thú cưng': 'dong-vat',
    'Thể thao ngoài trời': 'the-thao',
    'Thời tiết': 'thoi-tiet',
    'Thời tiết & ngoài trời': 'thoi-tiet',
    'Tiêu dùng xanh': 'moi-truong',
    'Tri thức cộng đồng': 'cong-dong',
    'Triết lý đời sống': 'triet-ly-song',
    'Truyền thông & báo chí': 'truyen-thong',
    'Trái cây & màu sắc': 'so-dem-mau-sac',
    'Trường học': 'truong-hoc',
    'Tâm lý nghề nghiệp': 'dao-duc-nghe-nghiep',
    'Tâm lý nhận thức': 'tam-ly-nhan-thuc',
    'Tâm lý ra quyết định': 'tam-ly-nhan-thuc',
    'Tình huống hằng ngày': 'sinh-hoat',
    'Văn hoá số & thẩm mỹ': 'van-hoa-nghe-thuat',
    'Văn hóa đô thị': 'di-san-do-thi',
    'Xu hướng công việc': 'xu-huong-viec-lam',
    'Xã hội học công việc': 'xu-huong-viec-lam',
    'Ăn uống': 'an-uong',
    'Đi lại & giao thông': 'di-lai',
    'Đạo đức nghề nghiệp': 'dao-duc-nghe-nghiep',
    'Đồ dùng học tập': 'truong-hoc',
    'Đồ uống': 'an-uong',
    'Đồ vật trong phòng': 'nha-cua',
    'Ẩm thực & gia đình': 'an-uong',
  };

const LISTENING_TOPIC_NORMALIZED_MAP: ReadonlyMap<string, OfficialTopicId> =
  new Map(
    Object.entries(LISTENING_TOPIC_VI_TO_ID).map(([k, v]) => [
      normalizeLookupKey(k),
      v,
    ]),
  );

/**
 * Tra cứu thuần `topicVi` bài nghe -> `id` chủ đề chính thức.
 * Hỗ trợ cả so khớp nguyên văn lẫn không phân biệt dấu/hoa thường (vd: "Văn hóa" / "Văn hoá").
 */
export function resolveListeningTopicId(
  topicVi: string | null | undefined,
): OfficialTopicId | null {
  if (!topicVi || typeof topicVi !== 'string') return null;
  const trimmed = topicVi.trim();
  if (!trimmed) return null;
  if (Object.hasOwn(LISTENING_TOPIC_VI_TO_ID, trimmed)) {
    return LISTENING_TOPIC_VI_TO_ID[trimmed];
  }
  return LISTENING_TOPIC_NORMALIZED_MAP.get(normalizeLookupKey(trimmed)) ?? null;
}

// =========================================================================
// 3. ÁNH XẠ 32 ĐỀ VIẾT (src/components/writing/prompts.ts) -> ID CHỦ ĐỀ
// =========================================================================

export const WRITING_OLD_LABEL_TO_TOPIC_ID: Readonly<
  Record<string, OfficialTopicId>
> = {
  'Đời sống': 'sinh-hoat',
  'Trường học': 'truong-hoc',
  'Sức khỏe': 'suc-khoe',
  'Thư & Email': 'thu-email',
  'Du lịch': 'du-lich',
  'Môi trường': 'moi-truong',
  'Công nghệ': 'cong-nghe',
  'Kể chuyện': 'ke-chuyen',
  'Công việc': 'cong-viec',
  'Ý kiến & Tranh luận': 'y-kien-tranh-luan',
};

const WRITING_OLD_LABEL_NORMALIZED_MAP: ReadonlyMap<string, OfficialTopicId> =
  new Map(
    Object.entries(WRITING_OLD_LABEL_TO_TOPIC_ID).map(([k, v]) => [
      normalizeLookupKey(k),
      v,
    ]),
  );

export const WRITING_PROMPT_ID_OVERRIDES: Readonly<
  Record<string, OfficialTopicId>
> = {
  'beg-short-self-intro': 'chao-hoi',
  'beg-short-favorite-food': 'an-uong',
  'beg-long-my-weekend': 'cuoi-tuan',
  'b1-short-online-learning': 'giao-duc-so',
  'b1-short-teamwork-school': 'lam-viec-nhom',
  'b2-short-ai-in-education': 'giao-duc-so',
  'b2-short-remote-work-culture': 'xu-huong-viec-lam',
  'c1-short-lifelong-learning': 'hoc-ngoai-khoa',
  'c1-short-minimalist-living': 'triet-ly-song',
  'c1-long-public-transport-investment': 'di-lai',
};

/**
 * Tra cứu thuần đề viết (`{ id, topic }`) -> `id` chủ đề chính thức.
 * Ưu tiên ngoại lệ theo `id` đề; còn lại ánh xạ theo nhãn cũ (`topic`).
 */
export function resolveWritingPromptTopicId(prompt: {
  id: string;
  topic?: string | null;
}): OfficialTopicId | null {
  const id = prompt.id?.trim();
  if (id && Object.hasOwn(WRITING_PROMPT_ID_OVERRIDES, id)) {
    return WRITING_PROMPT_ID_OVERRIDES[id];
  }
  const label = prompt.topic?.trim();
  if (!label) return null;
  if (Object.hasOwn(WRITING_OLD_LABEL_TO_TOPIC_ID, label)) {
    return WRITING_OLD_LABEL_TO_TOPIC_ID[label];
  }
  return WRITING_OLD_LABEL_NORMALIZED_MAP.get(normalizeLookupKey(label)) ?? null;
}

// =========================================================================
// 4. NHÓM NGỮ PHÁP (11 NHÓM TƯƠNG ỨNG content/grammar/)
// =========================================================================

export const GRAMMAR_TOPIC_GROUPS = [
  { id: 'tenses', name: 'Các thì' },
  { id: 'conditionals', name: 'Câu điều kiện & giả định' },
  { id: 'passive', name: 'Câu bị động' },
  { id: 'clauses', name: 'Mệnh đề' },
  { id: 'reported-speech', name: 'Câu tường thuật' },
  { id: 'modals', name: 'Động từ khuyết thiếu' },
  { id: 'adjectives', name: 'Tính từ, trạng từ & so sánh' },
  { id: 'nouns', name: 'Danh từ, mạo từ & lượng từ' },
  { id: 'verb-patterns', name: 'Mẫu động từ' },
  { id: 'sentences', name: 'Cấu trúc câu & liên từ' },
  { id: 'prepositions', name: 'Giới từ & cụm động từ' },
] as const;

export type GrammarTopicGroupId = (typeof GRAMMAR_TOPIC_GROUPS)[number]['id'];

const GRAMMAR_GROUP_NAME_MAP: ReadonlyMap<string, string> = new Map(
  GRAMMAR_TOPIC_GROUPS.map((g) => [g.id, g.name]),
);

/** Tra cứu thuần mã nhóm ngữ pháp -> tên hiển thị tiếng Việt có dấu */
export function getGrammarTopicGroupName(
  groupId: string | null | undefined,
): string | null {
  if (!groupId || typeof groupId !== 'string') return null;
  return GRAMMAR_GROUP_NAME_MAP.get(groupId.trim().toLowerCase()) ?? null;
}

// =========================================================================
// 5. THẺ KỲ THI & CẤP CEFR (THẺ PHỤ, TỐI ĐA 3 THẺ)
// =========================================================================

export const EXAM_TAGS = [
  { id: 'thpt', label: 'THPT' },
  { id: 'vao-10', label: 'Vào 10' },
  { id: 'ielts', label: 'IELTS' },
  { id: 'toefl', label: 'TOEFL' },
  { id: 'vstep', label: 'VSTEP' },
] as const;

export type ExamTagId = (typeof EXAM_TAGS)[number]['id'];

export const CEFR_TAGS = [
  { id: 'a1', label: 'A1' },
  { id: 'a2', label: 'A2' },
  { id: 'b1', label: 'B1' },
  { id: 'b2', label: 'B2' },
  { id: 'c1', label: 'C1' },
  { id: 'c2', label: 'C2' },
] as const;

export type CefrTagId = (typeof CEFR_TAGS)[number]['id'];

const EXAM_TAG_MAP: ReadonlyMap<string, string> = new Map(
  EXAM_TAGS.map((t) => [t.id, t.label]),
);
const CEFR_TAG_MAP: ReadonlyMap<string, string> = new Map(
  CEFR_TAGS.map((t) => [t.id, t.label]),
);

/** Danh sách thẻ phụ gợi ý hiển thị trong bộ chọn chủ đề */
export const OFFICIAL_SUGGESTED_TAGS: readonly string[] = [
  ...CEFR_TAGS.map((t) => t.label),
  ...EXAM_TAGS.map((t) => t.label),
] as const;

/** Tra cứu tên hiển thị thẻ kỳ thi từ mã slug (`thpt`, `vao-10`, `ielts`, `toefl`, `vstep`) */
export function getExamTagLabel(tagId: string | null | undefined): string | null {
  if (!tagId || typeof tagId !== 'string') return null;
  return EXAM_TAG_MAP.get(normalizeLookupKey(tagId)) ?? null;
}

/** Kiểm tra một thẻ phụ có thuộc danh sách kỳ thi hoặc cấp CEFR chuẩn hay không */
export function isOfficialExamOrCefrTag(
  tag: string | null | undefined,
): boolean {
  if (!tag || typeof tag !== 'string') return false;
  const key = normalizeLookupKey(tag).replace(/\s+/g, '-');
  return EXAM_TAG_MAP.has(key) || CEFR_TAG_MAP.has(key);
}
