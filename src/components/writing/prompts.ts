import type {
  SelfCheckCriterionGroup,
  WritingLevel,
  WritingPrompt,
} from './types';

export const WRITING_LEVELS: readonly WritingLevel[] = [
  'Beginner',
  'A2',
  'B1',
  'B2',
] as const;

export const WRITING_LEVEL_LABELS_VI: Record<WritingLevel, string> = {
  Beginner: 'Cơ bản (Beginner)',
  A2: 'Sơ trung cấp (A2)',
  B1: 'Trung cấp (B1)',
  B2: 'Trung cao cấp (B2)',
};

/**
 * Ngân hàng đề viết tĩnh theo 4 cấp độ (Beginner, A2, B1, B2).
 * Mỗi cấp có 1 đề ngắn (1 đoạn) và 1 đề dài (bài đầy đủ).
 */
export const WRITING_PROMPTS: readonly WritingPrompt[] = [
  // ===================== BEGINNER =====================
  {
    id: 'beg-short-self-intro',
    level: 'Beginner',
    lengthKind: 'short',
    titleVi: 'Giới thiệu bản thân (1 đoạn ngắn)',
    titleEn: 'Introduce Yourself',
    instructionVi:
      'Viết 1 đoạn ngắn giới thiệu tên, tuổi, lớp/công việc và 1–2 sở thích của em bằng tiếng Anh.',
    outlineVi: [
      'Câu 1: Chào và giới thiệu tên, tuổi.',
      'Câu 2–3: Nói nơi ở hoặc trường/lớp hiện tại.',
      'Câu 4–5: Nêu 1–2 sở thích lúc rảnh rỗi.',
    ],
    minWords: 35,
    maxWords: 65,
    suggestedKeywords: ['name', 'years old', 'live', 'like', 'free time'],
    minKeywordsToUse: 3,
    starterSentences: [
      'Hello, my name is ... and I am ... years old.',
      'I live in ... with my family.',
      'I am a student at ...',
      'In my free time, I like ...',
      'My favorite hobby is ... because it is fun.',
    ],
  },
  {
    id: 'beg-long-my-weekend',
    level: 'Beginner',
    lengthKind: 'long',
    titleVi: 'Một ngày cuối tuần của em (Bài đầy đủ)',
    titleEn: 'My Typical Weekend',
    instructionVi:
      'Viết bài ngắn gồm 3 đoạn (sáng, chiều, tối) kể về những việc em thường làm vào ngày cuối tuần.',
    outlineVi: [
      'Đoạn 1 (Buổi sáng): Thức dậy lúc mấy giờ, ăn sáng món gì.',
      'Đoạn 2 (Buổi chiều): Gặp bạn bè, chơi thể thao hoặc đi chơi cùng gia đình.',
      'Đoạn 3 (Buổi tối): Ăn tối, xem phim hoặc đọc sách và cảm nhận chung.',
    ],
    minWords: 75,
    maxWords: 120,
    suggestedKeywords: [
      'weekend',
      'morning',
      'breakfast',
      'afternoon',
      'family',
      'evening',
    ],
    minKeywordsToUse: 4,
    starterSentences: [
      'On the weekend, I usually wake up at ...',
      'In the morning, I have ... for breakfast.',
      'In the afternoon, I often play ... with my friends.',
      'In the evening, I eat dinner with my family.',
      'I love my weekend because I can relax.',
    ],
  },

  // ===================== A2 =====================
  {
    id: 'a2-short-favorite-place',
    level: 'A2',
    lengthKind: 'short',
    titleVi: 'Địa điểm yêu thích trong thành phố (1 đoạn)',
    titleEn: 'My Favorite Place in Town',
    instructionVi:
      'Viết 1 đoạn mô tả một địa điểm em thích đến (công viên, thư viện, quán ăn...) và giải thích lý do.',
    outlineVi: [
      'Giới thiệu tên địa điểm và vị trí.',
      'Mô tả không gian và những việc em hay làm ở đó.',
      'Nêu 2 lý do khiến em thích nơi này.',
    ],
    minWords: 60,
    maxWords: 100,
    suggestedKeywords: [
      'favorite',
      'located',
      'peaceful',
      'visit',
      'because',
      'relax',
    ],
    minKeywordsToUse: 3,
    starterSentences: [
      'My favorite place in town is ...',
      'It is located near ... and it is very easy to get there.',
      'I usually visit this place on ... with ...',
      'I love it because the atmosphere is ...',
    ],
  },
  {
    id: 'a2-long-email-friend',
    level: 'A2',
    lengthKind: 'long',
    titleVi: 'Viết email kể về chuyến đi gần đây (Bài đầy đủ)',
    titleEn: 'An Email About a Recent Trip',
    instructionVi:
      'Viết một email thân mật cho người bạn kể về chuyến đi gần đây của em: đi đâu, với ai, làm gì và kỷ niệm đáng nhớ nhất.',
    outlineVi: [
      'Mở đầu: Lời chào thân mật và hỏi thăm bạn.',
      'Thân bài 1: Điểm đến, thời gian và người đi cùng.',
      'Thân bài 2: Hoạt động nổi bật, món ăn và kỷ niệm đáng nhớ.',
      'Kết bài: Hẹn gặp lại và ký tên.',
    ],
    minWords: 110,
    maxWords: 160,
    suggestedKeywords: [
      'trip',
      'weather',
      'delicious',
      'photos',
      'memorable',
      'write back',
    ],
    minKeywordsToUse: 4,
    starterSentences: [
      'Dear ..., How are you doing?',
      'Last weekend, I went on a trip to ... with ...',
      'The weather was ... and we visited ...',
      'The most memorable part of the trip was ...',
      'Please write back soon and tell me your news!',
    ],
  },

  // ===================== B1 =====================
  {
    id: 'b1-short-online-learning',
    level: 'B1',
    lengthKind: 'short',
    titleVi: 'Lợi ích của việc học trực tuyến (1 đoạn)',
    titleEn: 'Benefits of Online Learning',
    instructionVi:
      'Viết 1 đoạn trình bày ít nhất 2 lợi ích của việc học trực tuyến đối với học sinh, kèm ví dụ cụ thể.',
    outlineVi: [
      'Câu chủ đề nêu quan điểm chính về học trực tuyến.',
      'Ý 1 + ví dụ: Tiết kiệm thời gian di chuyển, linh hoạt lịch học.',
      'Ý 2 + ví dụ: Dễ xem lại bài giảng và tiếp cận tài liệu đa dạng.',
      'Câu kết tóm tắt lại ý chính.',
    ],
    minWords: 95,
    maxWords: 140,
    suggestedKeywords: [
      'flexible',
      'convenient',
      'resources',
      'for example',
      'however',
      'improve',
    ],
    minKeywordsToUse: 4,
    starterSentences: [
      'Online learning has become increasingly popular because ...',
      'First of all, it allows students to ...',
      'For example, learners can ...',
    ],
  },
  {
    id: 'b1-long-healthy-habits',
    level: 'B1',
    lengthKind: 'long',
    titleVi: 'Làm sao để giữ thói quen sống lành mạnh? (Bài luận)',
    titleEn: 'How to Maintain Healthy Habits',
    instructionVi:
      'Viết bài luận 4 đoạn phân tích những thói quen giúp học sinh giữ sức khỏe thể chất và tinh thần tốt trong năm học bận rộn.',
    outlineVi: [
      'Mở bài: Nêu thực trạng lịch học bận rộn và tầm quan trọng của thói quen lành mạnh.',
      'Thân bài 1: Chế độ ăn uống và giấc ngủ đều đặn.',
      'Thân bài 2: Vận động thể chất và cân bằng thời gian dùng màn hình.',
      'Kết bài: Tóm tắt thông điệp và lời khuyên ngắn.',
    ],
    minWords: 160,
    maxWords: 230,
    suggestedKeywords: [
      'balanced',
      'routine',
      'exercise',
      'sleep',
      'stress',
      'in addition',
      'conclusion',
    ],
    minKeywordsToUse: 4,
  },

  // ===================== B2 =====================
  {
    id: 'b2-short-ai-in-education',
    level: 'B2',
    lengthKind: 'short',
    titleVi: 'Tác động của công nghệ tới kỹ năng tự học (1 đoạn)',
    titleEn: 'Technology and Independent Learning',
    instructionVi:
      'Viết 1 đoạn lập luận ngắn phân tích cách công nghệ hỗ trợ hoặc cản trở khả năng tự học của người trẻ hiện nay.',
    outlineVi: [
      'Câu chủ đề nêu luận điểm rõ ràng.',
      'Phân tích lợi thế (truy cập tri thức, cá nhân hóa tốc độ học).',
      'Phản biện ngắn (nguy cơ xao nhãng hoặc phụ thuộc) và giải pháp cân bằng.',
    ],
    minWords: 120,
    maxWords: 175,
    suggestedKeywords: [
      'independent',
      'distraction',
      'discipline',
      'access',
      'whereas',
      'effective',
    ],
    minKeywordsToUse: 4,
  },
  {
    id: 'b2-long-urban-green-spaces',
    level: 'B2',
    lengthKind: 'long',
    titleVi: 'Không gian xanh trong đô thị hiện đại (Bài luận đầy đủ)',
    titleEn: 'The Importance of Urban Green Spaces',
    instructionVi:
      'Viết bài luận học thuật đầy đủ (4 đoạn) thảo luận vì sao các thành phố lớn nên đầu tư vào công viên và không gian xanh thay vì chỉ mở rộng hạ tầng bê tông.',
    outlineVi: [
      'Mở bài: Bối cảnh đô thị hóa nhanh và luận điểm chính (thesis statement).',
      'Thân bài 1: Lợi ích về môi trường (giảm nhiệt đô thị, cải thiện chất lượng không khí).',
      'Thân bài 2: Lợi ích cho sức khỏe cộng đồng và gắn kết xã hội, kèm phản biện ngắn về chi phí đất.',
      'Kết bài: Khẳng định lại quan điểm và đề xuất hướng phát triển bền vững.',
    ],
    minWords: 220,
    maxWords: 300,
    suggestedKeywords: [
      'urbanization',
      'sustainable',
      'well-being',
      'infrastructure',
      'furthermore',
      'consequently',
      'community',
    ],
    minKeywordsToUse: 5,
  },
];

export function getPromptById(promptId: string): WritingPrompt | undefined {
  return WRITING_PROMPTS.find((p) => p.id === promptId);
}

/**
 * Bảng tự kiểm 4 tiêu chí cố định (12 mục kiểm tra, mỗi tiêu chí 3 mục).
 */
export const SELF_CHECK_CRITERIA: readonly SelfCheckCriterionGroup[] = [
  {
    id: 'task',
    labelVi: 'Đúng yêu cầu đề',
    descriptionVi: 'Trả lời đủ ý chính, đúng trọng tâm và đạt độ dài mục tiêu.',
    items: [
      {
        id: 'task-1',
        criterionId: 'task',
        labelVi: 'Bài viết trả lời đủ các ý chính mà đề bài yêu cầu.',
      },
      {
        id: 'task-2',
        criterionId: 'task',
        labelVi: 'Số lượng từ nằm trong hoặc sát mức mục tiêu của đề.',
      },
      {
        id: 'task-3',
        criterionId: 'task',
        labelVi: 'Không lạc đề; có ví dụ hoặc chi tiết minh họa rõ ràng.',
      },
    ],
  },
  {
    id: 'organization',
    labelVi: 'Bố cục & mạch lạc',
    descriptionVi: 'Chia đoạn hợp lý, các ý nối với nhau tự nhiên.',
    items: [
      {
        id: 'org-1',
        criterionId: 'organization',
        labelVi: 'Có mở ý, phát triển ý và kết thúc rõ ràng theo dàn ý.',
      },
      {
        id: 'org-2',
        criterionId: 'organization',
        labelVi: 'Các đoạn/câu có dùng từ nối phù hợp (and, because, however...).',
      },
      {
        id: 'org-3',
        criterionId: 'organization',
        labelVi: 'Mỗi đoạn tập trung vào một ý chính, dễ theo dõi.',
      },
    ],
  },
  {
    id: 'vocabulary',
    labelVi: 'Từ vựng',
    descriptionVi: 'Dùng từ phù hợp chủ đề, hạn chế lặp từ không cần thiết.',
    items: [
      {
        id: 'voc-1',
        criterionId: 'vocabulary',
        labelVi: 'Đã lồng ghép tự nhiên các từ gợi ý của đề bài.',
      },
      {
        id: 'voc-2',
        criterionId: 'vocabulary',
        labelVi: 'Hạn chế lặp đi lặp lại cùng một từ khi có thể diễn đạt khác.',
      },
      {
        id: 'voc-3',
        criterionId: 'vocabulary',
        labelVi: 'Kiểm tra lại chính tả của các từ tiếng Anh quan trọng.',
      },
    ],
  },
  {
    id: 'grammar',
    labelVi: 'Ngữ pháp & câu',
    descriptionVi: 'Đúng thì, cấu trúc câu rõ ràng, viết hoa và dấu câu đầy đủ.',
    items: [
      {
        id: 'gra-1',
        criterionId: 'grammar',
        labelVi: 'Dùng đúng thì động từ và sự hòa hợp chủ ngữ – động từ.',
      },
      {
        id: 'gra-2',
        criterionId: 'grammar',
        labelVi: 'Mỗi câu đều viết hoa chữ cái đầu và có dấu kết thúc câu (. ! ?).',
      },
      {
        id: 'gra-3',
        criterionId: 'grammar',
        labelVi: 'Không có câu quá dài rối ý; đã đọc lại bài ít nhất 1 lần.',
      },
    ],
  },
];
