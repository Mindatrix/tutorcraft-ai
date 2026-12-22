import type {
  SelfCheckCriterionGroup,
  WritingLevel,
  WritingPrompt,
  WritingTopic,
} from './types';

export const WRITING_LEVELS: readonly WritingLevel[] = [
  'Beginner',
  'A2',
  'B1',
  'B2',
  'C1',
] as const;

export const WRITING_LEVEL_LABELS_VI: Record<WritingLevel, string> = {
  Beginner: 'Cơ bản (Beginner)',
  A2: 'Sơ trung cấp (A2)',
  B1: 'Trung cấp (B1)',
  B2: 'Trung cao cấp (B2)',
  C1: 'Cao cấp (C1)',
};

export const WRITING_TOPICS: readonly WritingTopic[] = [
  'Đời sống',
  'Trường học',
  'Du lịch',
  'Công việc',
  'Công nghệ',
  'Sức khỏe',
  'Môi trường',
  'Ý kiến & Tranh luận',
  'Kể chuyện',
  'Thư & Email',
] as const;

/**
 * Ngân hàng 32 đề viết tĩnh theo 5 cấp độ:
 * Beginner (6), A2 (6), B1 (7), B2 (7), C1 (6).
 * Giữ nguyên 8 ID và nội dung đề gốc để tương thích ngược hoàn toàn với dữ liệu đã lưu.
 */
export const WRITING_PROMPTS: readonly WritingPrompt[] = [
  // ===================== BEGINNER (6 đề: 3 ngắn, 3 dài) =====================
  {
    id: 'beg-short-self-intro',
    level: 'Beginner',
    lengthKind: 'short',
    topic: 'Đời sống',
    titleVi: 'Giới thiệu bản thân (1 đoạn ngắn)',
    titleEn: 'Introduce Yourself',
    instructionVi:
      'Viết 1 đoạn ngắn giới thiệu tên, tuổi, lớp/công việc và 1–2 sở thích của em bằng tiếng Anh.',
    instructionEn:
      'Write a short paragraph introducing your name, age, school or job, and one or two hobbies in English.',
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
    id: 'beg-short-my-classroom',
    level: 'Beginner',
    lengthKind: 'short',
    topic: 'Trường học',
    titleVi: 'Lớp học của em (1 đoạn ngắn)',
    titleEn: 'My Classroom',
    instructionVi:
      'Viết 1 đoạn ngắn mô tả phòng học của em: có những đồ vật gì, chỗ ngồi của em ở đâu và điều em thích nhất ở lớp.',
    instructionEn:
      'Write a short paragraph describing your classroom: what objects are inside, where you sit, and what you like most about it.',
    outlineVi: [
      'Giới thiệu lớp học lớn hay nhỏ, sáng hay ấm cúng.',
      'Kể 2–3 đồ vật quen thuộc (bàn, bảng, cửa sổ, tủ sách).',
      'Nêu điều em thích nhất ở lớp học.',
    ],
    minWords: 35,
    maxWords: 65,
    suggestedKeywords: ['classroom', 'desk', 'window', 'friends', 'clean'],
    minKeywordsToUse: 3,
    starterSentences: [
      'My classroom is bright and clean.',
      'There are many desks and a big board in the room.',
      'I sit near the window with my best friend.',
      'I like my classroom because everyone is friendly.',
    ],
  },
  {
    id: 'beg-short-favorite-food',
    level: 'Beginner',
    lengthKind: 'short',
    topic: 'Sức khỏe',
    titleVi: 'Món ăn sáng em thích (1 đoạn ngắn)',
    titleEn: 'My Favorite Breakfast',
    instructionVi:
      'Viết 1 đoạn ngắn kể về bữa sáng em thích nhất: gồm món gì, uống gì và ai thường chuẩn bị.',
    instructionEn:
      'Write a short paragraph about your favorite breakfast: what you eat and drink, and who usually prepares it.',
    outlineVi: [
      'Nêu tên món ăn sáng và đồ uống em thích.',
      'Cho biết em ăn vào lúc mấy giờ và ăn cùng ai.',
      'Nói ngắn vì sao bữa sáng này ngon và tốt cho ngày mới.',
    ],
    minWords: 35,
    maxWords: 65,
    suggestedKeywords: ['breakfast', 'eat', 'drink', 'healthy', 'delicious'],
    minKeywordsToUse: 3,
    starterSentences: [
      'My favorite breakfast is ... and a glass of milk.',
      'I usually eat breakfast at ... with my family.',
      'My mom makes it every morning.',
      'It is delicious and gives me energy for school.',
    ],
  },
  {
    id: 'beg-long-my-weekend',
    level: 'Beginner',
    lengthKind: 'long',
    topic: 'Đời sống',
    titleVi: 'Một ngày cuối tuần của em (Bài đầy đủ)',
    titleEn: 'My Typical Weekend',
    instructionVi:
      'Viết bài ngắn gồm 3 đoạn (sáng, chiều, tối) kể về những việc em thường làm vào ngày cuối tuần.',
    instructionEn:
      'Write a three-paragraph passage (morning, afternoon, evening) describing what you usually do on a typical weekend.',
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
  {
    id: 'beg-long-school-day',
    level: 'Beginner',
    lengthKind: 'long',
    topic: 'Trường học',
    titleVi: 'Một ngày đi học của em (Bài đầy đủ)',
    titleEn: 'My School Day',
    instructionVi:
      'Viết bài 3 đoạn kể về một ngày đi học bình thường: chuẩn bị đi học, các môn học ở trường và hoạt động sau giờ tan lớp.',
    instructionEn:
      'Write a three-paragraph composition about a regular school day: getting ready, your classes at school, and what you do after school.',
    outlineVi: [
      'Đoạn 1: Giờ thức dậy, ăn sáng và cách đi đến trường.',
      'Đoạn 2: Môn học yêu thích và giờ ra chơi với bạn.',
      'Đoạn 3: Về nhà làm bài tập, phụ việc nhà và đi ngủ.',
    ],
    minWords: 75,
    maxWords: 120,
    suggestedKeywords: [
      'school',
      'subject',
      'teacher',
      'homework',
      'break time',
      'home',
    ],
    minKeywordsToUse: 4,
    starterSentences: [
      'Every weekday, I wake up at ... and go to school by ...',
      'At school, my favorite subject is ...',
      'During break time, I talk and play with my classmates.',
      'After school, I go home and do my homework.',
    ],
  },
  {
    id: 'beg-long-short-note-friend',
    level: 'Beginner',
    lengthKind: 'long',
    topic: 'Thư & Email',
    titleVi: 'Viết thư ngắn mời bạn sang nhà chơi (Bài đầy đủ)',
    titleEn: 'A Short Letter Inviting a Friend',
    instructionVi:
      'Viết một bức thư ngắn rủ người bạn thân sang nhà chơi vào chiều Chủ nhật: nêu thời gian, trò chơi hoặc món ăn sẽ chuẩn bị.',
    instructionEn:
      'Write a short friendly letter inviting your close friend to visit your home on Sunday afternoon, mentioning the time, activities, and snacks.',
    outlineVi: [
      'Lời chào và hỏi thăm bạn.',
      'Mời bạn sang nhà, nêu rõ ngày giờ.',
      'Kể 2 hoạt động vui sẽ làm cùng nhau và lời nhắn chờ bạn trả lời.',
    ],
    minWords: 75,
    maxWords: 120,
    suggestedKeywords: [
      'Dear',
      'Sunday',
      'invite',
      'games',
      'snacks',
      'see you soon',
    ],
    minKeywordsToUse: 4,
    starterSentences: [
      'Dear ..., How are you this week?',
      'I would like to invite you to my house this Sunday afternoon.',
      'We can play board games and eat homemade snacks.',
      'Please tell me if you can come. See you soon!',
    ],
  },

  // ===================== A2 (6 đề: 3 ngắn, 3 dài) =====================
  {
    id: 'a2-short-favorite-place',
    level: 'A2',
    lengthKind: 'short',
    topic: 'Du lịch',
    titleVi: 'Địa điểm yêu thích trong thành phố (1 đoạn)',
    titleEn: 'My Favorite Place in Town',
    instructionVi:
      'Viết 1 đoạn mô tả một địa điểm em thích đến (công viên, thư viện, quán ăn...) và giải thích lý do.',
    instructionEn:
      'Write one paragraph describing a place in your town that you enjoy visiting (such as a park, library, or cafe) and explain why you like it.',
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
    id: 'a2-short-green-habit',
    level: 'A2',
    lengthKind: 'short',
    topic: 'Môi trường',
    titleVi: 'Một thói quen nhỏ bảo vệ môi trường (1 đoạn)',
    titleEn: 'A Simple Habit to Protect the Environment',
    instructionVi:
      'Viết 1 đoạn kể về 2 việc nhỏ em và gia đình đang làm hằng ngày để giảm rác thải nhựa hoặc tiết kiệm điện nước.',
    instructionEn:
      'Write a paragraph about two simple things you and your family do every day to reduce plastic waste or save electricity and water.',
    outlineVi: [
      'Nêu vì sao bảo vệ môi trường bắt đầu từ việc nhỏ.',
      'Kể 2 hành động cụ thể ở nhà hoặc ở trường.',
      'Nêu kết quả tích cực hoặc lời nhắn ngắn.',
    ],
    minWords: 60,
    maxWords: 100,
    suggestedKeywords: [
      'environment',
      'reusable',
      'plastic',
      'turn off',
      'save',
      'habit',
    ],
    minKeywordsToUse: 3,
    starterSentences: [
      'Protecting the environment starts with small daily habits.',
      'At home, my family always remembers to turn off lights when leaving a room.',
      'I also bring a reusable water bottle to school instead of buying plastic ones.',
      'These simple actions help keep our town cleaner.',
    ],
  },
  {
    id: 'a2-short-useful-app',
    level: 'A2',
    lengthKind: 'short',
    topic: 'Công nghệ',
    titleVi: 'Ứng dụng học tập em hay dùng (1 đoạn)',
    titleEn: 'A Useful Study App',
    instructionVi:
      'Viết 1 đoạn giới thiệu một ứng dụng hoặc trang web học tập em thấy hữu ích, em dùng nó như thế nào và kết quả ra sao.',
    instructionEn:
      'Write a paragraph about a study app or website you find useful, how often you use it, and how it helps your learning.',
    outlineVi: [
      'Giới thiệu loại ứng dụng (học từ vựng, nghe, ghi chú...).',
      'Nói em dùng mỗi ngày bao lâu và vào lúc nào.',
      'Nêu 1–2 lợi ích rõ rệt đối với việc học của em.',
    ],
    minWords: 60,
    maxWords: 100,
    suggestedKeywords: [
      'useful',
      'practice',
      'every day',
      'easy',
      'vocabulary',
      'improve',
    ],
    minKeywordsToUse: 3,
    starterSentences: [
      'One useful tool for my studies is a flashcard app on my phone.',
      'I spend about fifteen minutes practicing new words every evening.',
      'It is easy to use and helps me remember vocabulary faster.',
    ],
  },
  {
    id: 'a2-long-email-friend',
    level: 'A2',
    lengthKind: 'long',
    topic: 'Thư & Email',
    titleVi: 'Viết email kể về chuyến đi gần đây (Bài đầy đủ)',
    titleEn: 'An Email About a Recent Trip',
    instructionVi:
      'Viết một email thân mật cho người bạn kể về chuyến đi gần đây của em: đi đâu, với ai, làm gì và kỷ niệm đáng nhớ nhất.',
    instructionEn:
      'Write an informal email to a friend describing a recent trip: where you went, who you went with, what you did, and your favorite memory.',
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
  {
    id: 'a2-long-rainy-day-story',
    level: 'A2',
    lengthKind: 'long',
    topic: 'Kể chuyện',
    titleVi: 'Một buổi chiều mưa bất ngờ (Kể chuyện)',
    titleEn: 'An Unexpected Rainy Afternoon',
    instructionVi:
      'Viết bài kể chuyện ngắn (3 đoạn) về một lần em gặp cơn mưa bất ngờ khi đang đi ngoài đường và cách em vượt qua.',
    instructionEn:
      'Write a three-paragraph story about a time you got caught in sudden rain while outside and how the afternoon turned out.',
    outlineVi: [
      'Mở đầu: Em đang đi đâu và thời tiết ban đầu ra sao.',
      'Diễn biến: Cơn mưa ập tới, em trú mưa hoặc được ai đó giúp đỡ.',
      'Kết thúc: Em về nhà an toàn và bài học/kỷ niệm vui sau hôm đó.',
    ],
    minWords: 110,
    maxWords: 165,
    suggestedKeywords: [
      'suddenly',
      'umbrella',
      'heavy rain',
      'shelter',
      'kind',
      'laugh',
    ],
    minKeywordsToUse: 4,
    starterSentences: [
      'Last month, I was walking home from school on a sunny afternoon.',
      'Suddenly, dark clouds appeared and heavy rain started to fall.',
      'Because I forgot my umbrella, I ran to a small bookstore for shelter.',
      'In the end, it became a funny memory that I still remember.',
    ],
  },
  {
    id: 'a2-long-dream-job',
    level: 'A2',
    lengthKind: 'long',
    topic: 'Công việc',
    titleVi: 'Nghề nghiệp mơ ước trong tương lai (Bài đầy đủ)',
    titleEn: 'My Dream Job in the Future',
    instructionVi:
      'Viết bài 3 đoạn giới thiệu nghề nghiệp em muốn làm trong tương lai, lý do em thích nghề đó và em cần học gì từ bây giờ.',
    instructionEn:
      'Write a three-paragraph passage about the job you want to do in the future, why it interests you, and what skills you need to prepare now.',
    outlineVi: [
      'Đoạn 1: Nêu nghề nghiệp mơ ước và công việc chính của nghề đó.',
      'Đoạn 2: 2 lý do khiến em hứng thú với nghề này.',
      'Đoạn 3: Những kỹ năng và môn học em đang cố gắng rèn luyện.',
    ],
    minWords: 110,
    maxWords: 165,
    suggestedKeywords: [
      'future',
      'dream job',
      'help people',
      'skills',
      'hard-working',
      'hope',
    ],
    minKeywordsToUse: 4,
    starterSentences: [
      'In the future, I would like to become a ...',
      'I think this job is meaningful because ...',
      'To prepare for my dream job, I need to improve my English and communication skills.',
      'I hope my hard work today will help me reach this goal.',
    ],
  },

  // ===================== B1 (7 đề: 3 ngắn, 4 dài) =====================
  {
    id: 'b1-short-online-learning',
    level: 'B1',
    lengthKind: 'short',
    topic: 'Công nghệ',
    titleVi: 'Lợi ích của việc học trực tuyến (1 đoạn)',
    titleEn: 'Benefits of Online Learning',
    instructionVi:
      'Viết 1 đoạn trình bày ít nhất 2 lợi ích của việc học trực tuyến đối với học sinh, kèm ví dụ cụ thể.',
    instructionEn:
      'Write one paragraph explaining at least two benefits of online learning for students, supported by specific examples.',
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
    id: 'b1-short-teamwork-school',
    level: 'B1',
    lengthKind: 'short',
    topic: 'Trường học',
    titleVi: 'Học nhóm hay tự học hiệu quả hơn? (1 đoạn)',
    titleEn: 'Group Study vs. Studying Alone',
    instructionVi:
      'Viết 1 đoạn nêu lựa chọn của em giữa học nhóm và tự học, giải thích 2 lý do chính và nêu 1 tình huống ngoại lệ.',
    instructionEn:
      'Write one paragraph stating whether you prefer studying in a group or alone, giving two main reasons and one exception.',
    outlineVi: [
      'Nêu rõ lựa chọn của bản thân ngay ở câu chủ đề.',
      'Trình bày 2 lợi ích cụ thể của cách học đó.',
      'Thừa nhận 1 trường hợp cách học còn lại vẫn hữu ích.',
    ],
    minWords: 95,
    maxWords: 145,
    suggestedKeywords: [
      'prefer',
      'concentrate',
      'share ideas',
      'on the other hand',
      'effective',
      'prepare',
    ],
    minKeywordsToUse: 4,
  },
  {
    id: 'b1-short-travel-light',
    level: 'B1',
    lengthKind: 'short',
    topic: 'Du lịch',
    titleVi: 'Kinh nghiệm chuẩn bị cho chuyến du lịch tự túc (1 đoạn)',
    titleEn: 'Tips for Packing Light When Traveling',
    instructionVi:
      'Viết 1 đoạn chia sẻ 2–3 mẹo chuẩn bị hành lý gọn nhẹ cho chuyến đi 3 ngày để di chuyển thoải mái hơn.',
    instructionEn:
      'Write a paragraph sharing two or three practical tips for packing light on a three-day trip so traveling feels more comfortable.',
    outlineVi: [
      'Nêu lợi ích của việc mang hành lý gọn nhẹ.',
      'Đưa 2–3 mẹo cụ thể (lập danh sách, chọn quần áo dễ phối, kiểm tra thời tiết).',
      'Kết đoạn bằng lời khuyên ngắn.',
    ],
    minWords: 95,
    maxWords: 145,
    suggestedKeywords: [
      'checklist',
      'lightweight',
      'forecast',
      'comfortable',
      'avoid',
      'essential',
    ],
    minKeywordsToUse: 4,
  },
  {
    id: 'b1-long-healthy-habits',
    level: 'B1',
    lengthKind: 'long',
    topic: 'Sức khỏe',
    titleVi: 'Làm sao để giữ thói quen sống lành mạnh? (Bài luận)',
    titleEn: 'How to Maintain Healthy Habits',
    instructionVi:
      'Viết bài luận 4 đoạn phân tích những thói quen giúp học sinh giữ sức khỏe thể chất và tinh thần tốt trong năm học bận rộn.',
    instructionEn:
      'Write a four-paragraph essay discussing practical habits that help students maintain both physical and mental health during a busy school year.',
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
  {
    id: 'b1-long-part-time-experience',
    level: 'B1',
    lengthKind: 'long',
    topic: 'Công việc',
    titleVi: 'Sinh viên có nên đi làm thêm sớm? (Bài luận)',
    titleEn: 'Should Students Take Part-Time Jobs?',
    instructionVi:
      'Viết bài luận 4 đoạn bàn về lợi ích và khó khăn khi học sinh/sinh viên đi làm thêm bán thời gian, rồi nêu quan điểm cá nhân.',
    instructionEn:
      'Write a four-paragraph essay discussing both the benefits and challenges of taking a part-time job while studying, and share your own opinion.',
    outlineVi: [
      'Mở bài: Giới thiệu xu hướng đi làm thêm và nêu góc nhìn tổng quát.',
      'Thân bài 1: Lợi ích (kỹ năng giao tiếp, quản lý thời gian, tự lập tài chính).',
      'Thân bài 2: Khó khăn (mệt mỏi, giảm thời gian học nếu không sắp xếp tốt).',
      'Kết bài: Nêu quan điểm cá nhân và điều kiện để cân bằng.',
    ],
    minWords: 160,
    maxWords: 230,
    suggestedKeywords: [
      'part-time',
      'experience',
      'independence',
      'time management',
      'balance',
      'although',
    ],
    minKeywordsToUse: 4,
  },
  {
    id: 'b1-long-email-club-event',
    level: 'B1',
    lengthKind: 'long',
    topic: 'Thư & Email',
    titleVi: 'Email đề xuất tổ chức ngày hội đọc sách ở trường (Thư bán trang trọng)',
    titleEn: 'An Email Proposing a School Reading Day',
    instructionVi:
      'Viết email gửi giáo viên phụ trách câu lạc bộ đề xuất tổ chức Ngày hội Đọc sách: nêu mục đích, 2 hoạt động chính và đề nghị cuộc hẹn trao đổi.',
    instructionEn:
      'Write a semi-formal email to your club advisor proposing a School Reading Day: explain its purpose, suggest two activities, and request a brief meeting.',
    outlineVi: [
      'Lời chào lịch sự và nêu rõ lý do viết email.',
      'Đề xuất 2 hoạt động cụ thể (trao đổi sách cũ, góc giới thiệu sách hay).',
      'Nêu lợi ích cho học sinh và lịch trình dự kiến.',
      'Đề nghị gặp trao đổi và lời kết trang nhã.',
    ],
    minWords: 160,
    maxWords: 230,
    suggestedKeywords: [
      'propose',
      'exchange',
      'encourage',
      'schedule',
      'look forward to',
      'sincerely',
    ],
    minKeywordsToUse: 4,
  },
  {
    id: 'b1-long-memorable-mistake',
    level: 'B1',
    lengthKind: 'long',
    topic: 'Kể chuyện',
    titleVi: 'Một sai lầm nhỏ dạy em bài học lớn (Kể chuyện)',
    titleEn: 'A Small Mistake That Taught Me a Big Lesson',
    instructionVi:
      'Viết bài kể chuyện 4 đoạn về một lần em mắc lỗi nhỏ trong học tập hoặc sinh hoạt, cách em sửa sai và bài học rút ra.',
    instructionEn:
      'Write a four-paragraph narrative about a small mistake you made in school or daily life, how you fixed it, and what it taught you.',
    outlineVi: [
      'Bối cảnh câu chuyện và điều em đã chủ quan.',
      'Sự việc xảy ra khiến em nhận ra sai lầm.',
      'Cách em bình tĩnh khắc phục tình huống.',
      'Bài học ý nghĩa em áp dụng tới tận hôm nay.',
    ],
    minWords: 160,
    maxWords: 230,
    suggestedKeywords: [
      'realized',
      'careless',
      'responsibility',
      'apologize',
      'lesson',
      'since then',
    ],
    minKeywordsToUse: 4,
  },

  // ===================== B2 (7 đề: 3 ngắn, 4 dài) =====================
  {
    id: 'b2-short-ai-in-education',
    level: 'B2',
    lengthKind: 'short',
    topic: 'Công nghệ',
    titleVi: 'Tác động của công nghệ tới kỹ năng tự học (1 đoạn)',
    titleEn: 'Technology and Independent Learning',
    instructionVi:
      'Viết 1 đoạn lập luận ngắn phân tích cách công nghệ hỗ trợ hoặc cản trở khả năng tự học của người trẻ hiện nay.',
    instructionEn:
      'Write a focused argumentative paragraph analyzing how modern technology supports or hinders independent learning among young people.',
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
    id: 'b2-short-remote-work-culture',
    level: 'B2',
    lengthKind: 'short',
    topic: 'Công việc',
    titleVi: 'Làm việc từ xa và sự gắn kết đội nhóm (1 đoạn)',
    titleEn: 'Remote Work and Team Cohesion',
    instructionVi:
      'Viết 1 đoạn phân tích làm sao các nhóm làm việc từ xa vẫn giữ được tinh thần gắn kết và giao tiếp rõ ràng.',
    instructionEn:
      'Write one analytical paragraph explaining how remote teams can preserve collaboration and clear communication despite physical distance.',
    outlineVi: [
      'Nêu thách thức lớn nhất khi làm việc từ xa.',
      'Phân tích 2 giải pháp thực tế (quy tắc giao tiếp rõ, họp ngắn định kỳ).',
      'Kết đoạn khẳng định vai trò của niềm tin và tính chủ động.',
    ],
    minWords: 120,
    maxWords: 180,
    suggestedKeywords: [
      'collaboration',
      'transparent',
      'remote',
      'trust',
      'productivity',
      'moreover',
    ],
    minKeywordsToUse: 4,
  },
  {
    id: 'b2-short-short-form-videos',
    level: 'B2',
    lengthKind: 'short',
    topic: 'Ý kiến & Tranh luận',
    titleVi: 'Video ngắn có làm giảm khả năng tập trung? (1 đoạn)',
    titleEn: 'Do Short-Form Videos Reduce Attention Spans?',
    instructionVi:
      'Viết 1 đoạn tranh luận ngắn trình bày quan điểm về ảnh hưởng của thói quen xem video ngắn đối với khả năng đọc sâu và tập trung.',
    instructionEn:
      'Write a short opinion paragraph evaluating whether watching short-form videos weakens deep reading and sustained focus.',
    outlineVi: [
      'Nêu lập trường rõ ràng ngay câu mở đầu.',
      'Lập luận về cơ chế kích thích nhanh và tác động lên việc học.',
      'Đề xuất cách kiểm soát thời lượng sử dụng hợp lý.',
    ],
    minWords: 120,
    maxWords: 180,
    suggestedKeywords: [
      'attention span',
      'habitual',
      'deep reading',
      'moderate',
      'nevertheless',
      'focus',
    ],
    minKeywordsToUse: 4,
  },
  {
    id: 'b2-long-urban-green-spaces',
    level: 'B2',
    lengthKind: 'long',
    topic: 'Môi trường',
    titleVi: 'Không gian xanh trong đô thị hiện đại (Bài luận đầy đủ)',
    titleEn: 'The Importance of Urban Green Spaces',
    instructionVi:
      'Viết bài luận học thuật đầy đủ (4 đoạn) thảo luận vì sao các thành phố lớn nên đầu tư vào công viên và không gian xanh thay vì chỉ mở rộng hạ tầng bê tông.',
    instructionEn:
      'Write a full four-paragraph essay discussing why large cities should invest in parks and green spaces rather than focusing solely on concrete infrastructure.',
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
  {
    id: 'b2-long-sustainable-tourism',
    level: 'B2',
    lengthKind: 'long',
    topic: 'Du lịch',
    titleVi: 'Phát triển du lịch bền vững tại địa phương (Bài luận)',
    titleEn: 'Promoting Sustainable Local Tourism',
    instructionVi:
      'Viết bài luận 4 đoạn phân tích mặt tích cực và áp lực của du lịch đại trà lên cảnh quan thiên nhiên, đồng thời đề xuất 2 giải pháp du lịch bền vững.',
    instructionEn:
      'Write a four-paragraph essay examining both the economic benefits and environmental pressures of mass tourism, and propose two sustainable solutions.',
    outlineVi: [
      'Mở bài: Vai trò của du lịch và mâu thuẫn giữa tăng trưởng với bảo tồn.',
      'Thân bài 1: Tác động tiêu cực của du lịch quá tải (rác thải, tiếng ồn, quá tải hạ tầng).',
      'Thân bài 2: 2 giải pháp thực tế (giới hạn lượng khách, nâng cao ý thức và du lịch cộng đồng).',
      'Kết bài: Khẳng định lợi ích lâu dài của du lịch có trách nhiệm.',
    ],
    minWords: 220,
    maxWords: 300,
    suggestedKeywords: [
      'conservation',
      'overcrowding',
      'local economy',
      'responsible',
      'preserve',
      'in contrast',
      'long-term',
    ],
    minKeywordsToUse: 5,
  },
  {
    id: 'b2-long-sleep-and-performance',
    level: 'B2',
    lengthKind: 'long',
    topic: 'Sức khỏe',
    titleVi: 'Thức khuya học bài: lợi bất cập hại? (Bài luận)',
    titleEn: 'Late-Night Studying: Helpful or Harmful?',
    instructionVi:
      'Viết bài luận 4 đoạn đánh giá thói quen thức khuya ôn thi của học sinh, phân tích ảnh hưởng lên trí nhớ và gợi ý cách sắp xếp lịch học khoa học hơn.',
    instructionEn:
      'Write a four-paragraph essay evaluating the habit of staying up late to study, its impact on memory and mood, and healthier scheduling alternatives.',
    outlineVi: [
      'Mở bài: Thực trạng thức khuya trước kỳ thi và luận điểm chính.',
      'Thân bài 1: Vì sao học sinh hay thức khuya và tác hại lên trí nhớ, sự tỉnh táo.',
      'Thân bài 2: Cách ôn tập phân bổ đều theo tuần giúp đạt kết quả cao hơn mà vẫn đủ ngủ.',
      'Kết bài: Tổng kết thông điệp về nghỉ ngơi như một phần của việc học.',
    ],
    minWords: 220,
    maxWords: 300,
    suggestedKeywords: [
      'sleep deprivation',
      'retention',
      'cramming',
      'consistent',
      'alertness',
      'therefore',
      'priority',
    ],
    minKeywordsToUse: 5,
  },
  {
    id: 'b2-long-formal-feedback-letter',
    level: 'B2',
    lengthKind: 'long',
    topic: 'Thư & Email',
    titleVi: 'Thư góp ý cải thiện thư viện cộng đồng (Thư trang trọng)',
    titleEn: 'A Formal Letter Suggesting Library Improvements',
    instructionVi:
      'Viết thư trang trọng gửi ban quản lý thư viện địa phương: ghi nhận điểm tốt hiện tại, chỉ ra 2 hạn chế về không gian hoặc giờ mở cửa và đề xuất cải thiện cụ thể.',
    instructionEn:
      'Write a formal letter to the manager of your local library praising one strength, pointing out two limitations in space or opening hours, and suggesting practical improvements.',
    outlineVi: [
      'Mở thư: Xưng hô trang trọng, nêu mục đích viết thư và ghi nhận điểm tích cực.',
      'Thân thư 1: Nêu 2 bất cập cụ thể (thiếu khu tự học yên tĩnh, giờ đóng cửa sớm vào cuối tuần).',
      'Thân thư 2: Đề xuất giải pháp khả thi và lợi ích cho bạn đọc.',
      'Kết thư: Cảm ơn và ký tên trang trọng.',
    ],
    minWords: 220,
    maxWords: 300,
    suggestedKeywords: [
      'appreciate',
      'facility',
      'extend',
      'quiet zone',
      'constructive',
      'regard',
      'yours faithfully',
    ],
    minKeywordsToUse: 5,
  },

  // ===================== C1 (6 đề: 3 ngắn, 3 dài) =====================
  {
    id: 'c1-short-lifelong-learning',
    level: 'C1',
    lengthKind: 'short',
    topic: 'Công việc',
    titleVi: 'Học tập suốt đời trong thị trường lao động biến đổi (1 đoạn)',
    titleEn: 'Lifelong Learning in a Shifting Job Market',
    instructionVi:
      'Viết 1 đoạn học thuật súc tích lập luận vì sao khả năng tái học hỏi (re-skilling) quan trọng hơn bằng cấp ban đầu trong bối cảnh nghề nghiệp thay đổi nhanh.',
    instructionEn:
      'Write a concise academic paragraph arguing why continuous re-skilling matters more than an initial degree in a rapidly evolving job market.',
    outlineVi: [
      'Câu chủ đề sắc bén nêu mối liên hệ giữa biến động nghề nghiệp và năng lực tự cập nhật.',
      'Phân tích cơ chế lỗi thời kỹ năng và vai trò của tư duy linh hoạt.',
      'Kết đoạn nhấn mạnh sự kết hợp giữa nền tảng học thuật và học tập suốt đời.',
    ],
    minWords: 150,
    maxWords: 210,
    suggestedKeywords: [
      'adaptability',
      'obsolete',
      're-skilling',
      'credential',
      'nonetheless',
      'continuous',
    ],
    minKeywordsToUse: 4,
  },
  {
    id: 'c1-short-digital-privacy',
    level: 'C1',
    lengthKind: 'short',
    topic: 'Công nghệ',
    titleVi: 'Đánh đổi giữa tiện lợi số và quyền riêng tư cá nhân (1 đoạn)',
    titleEn: 'Convenience vs. Digital Privacy',
    instructionVi:
      'Viết 1 đoạn phân tích sâu về sự đánh đổi giữa trải nghiệm cá nhân hóa tiện lợi và rủi ro lộ dữ liệu cá nhân trên các nền tảng số.',
    instructionEn:
      'Write an analytical paragraph examining the trade-off between personalized digital convenience and personal data privacy on online platforms.',
    outlineVi: [
      'Đặt vấn đề về dữ liệu người dùng như một "đơn vị trao đổi" vô hình.',
      'So sánh lợi ích cá nhân hóa với nguy cơ lạm dụng thông tin.',
      'Đề xuất trách nhiệm minh bạch từ nền tảng và ý thức tự bảo vệ của người dùng.',
    ],
    minWords: 150,
    maxWords: 210,
    suggestedKeywords: [
      'trade-off',
      'personalization',
      'consent',
      'vulnerability',
      'transparency',
      'accountability',
    ],
    minKeywordsToUse: 4,
  },
  {
    id: 'c1-short-minimalist-living',
    level: 'C1',
    lengthKind: 'short',
    topic: 'Đời sống',
    titleVi: 'Lối sống tối giản: trào lưu hay lựa chọn bền vững? (1 đoạn)',
    titleEn: 'Minimalism: Passing Trend or Sustainable Choice?',
    instructionVi:
      'Viết 1 đoạn bình luận đánh giá liệu lối sống tối giản có thực sự giúp giảm áp lực tiêu dùng và bảo vệ môi trường hay chỉ là xu hướng thẩm mỹ nhất thời.',
    instructionEn:
      'Write a nuanced commentary paragraph evaluating whether minimalist living genuinely reduces consumer pressure and waste or merely functions as an aesthetic trend.',
    outlineVi: [
      'Nêu hai cách nhìn trái ngược về chủ nghĩa tối giản.',
      'Phân tích điều kiện để lối sống này mang lại giá trị thực chất.',
      'Chốt lại bằng nhận định cân bằng, có chiều sâu.',
    ],
    minWords: 150,
    maxWords: 210,
    suggestedKeywords: [
      'intentional',
      'overconsumption',
      'aesthetic',
      'mindful',
      'arguably',
      'sustainability',
    ],
    minKeywordsToUse: 4,
  },
  {
    id: 'c1-long-public-transport-investment',
    level: 'C1',
    lengthKind: 'long',
    topic: 'Môi trường',
    titleVi: 'Đầu tư giao thông công cộng thay cho xe cá nhân (Bài luận C1)',
    titleEn: 'Prioritizing Public Transit Over Private Vehicles',
    instructionVi:
      'Viết bài luận học thuật đầy đủ (4–5 đoạn) phân tích lý do các đô thị lớn nên ưu tiên giao thông công cộng, xem xét trở ngại về thói quen đi lại và đề xuất lộ trình chuyển đổi khả thi.',
    instructionEn:
      'Write a full academic essay (4–5 paragraphs) arguing why major cities should prioritize public transit over private vehicles, addressing behavioral barriers and proposing a realistic transition.',
    outlineVi: [
      'Mở bài: Bối cảnh ùn tắc, phát thải đô thị và luận điểm chính.',
      'Thân bài 1: Lợi ích về khí hậu, năng suất kinh tế và không gian công cộng.',
      'Thân bài 2: Phản biện về chi phí đầu tư ban đầu và thói quen chuộng xe cá nhân.',
      'Thân bài 3: Lộ trình kết hợp cải thiện độ tin cậy mạng lưới với khuyến khích đi lại xanh.',
      'Kết bài: Khẳng định tầm nhìn dài hạn cho đô thị đáng sống.',
    ],
    minWords: 260,
    maxWords: 350,
    suggestedKeywords: [
      'congestion',
      'emissions',
      'reliability',
      'incentive',
      'counterargument',
      'viable',
      'livable',
    ],
    minKeywordsToUse: 5,
  },
  {
    id: 'c1-long-critical-thinking-curriculum',
    level: 'C1',
    lengthKind: 'long',
    topic: 'Ý kiến & Tranh luận',
    titleVi: 'Tư duy phản biện so với học thuộc trong giáo dục hiện đại (Bài luận C1)',
    titleEn: 'Critical Thinking vs. Rote Memorization in Modern Education',
    instructionVi:
      'Viết bài luận 4–5 đoạn phân tích vai trò của tư duy phản biện so với ghi nhớ kiến thức nền tảng, tránh cực đoan hóa một phía và đề xuất cách dung hòa trong lớp học.',
    instructionEn:
      'Write a balanced four-to-five-paragraph essay evaluating critical thinking versus foundational memorization in modern classrooms, avoiding extremes and proposing an integrated approach.',
    outlineVi: [
      'Mở bài: Tranh luận phổ biến về đổi mới phương pháp dạy học và luận điểm cân bằng.',
      'Thân bài 1: Giới hạn của học thuộc máy móc trong kỷ nguyên tra cứu tức thì.',
      'Thân bài 2: Vì sao tư duy phản biện vẫn cần vốn kiến thức nền vững chắc.',
      'Thân bài 3: Phương pháp kết hợp (học nền tảng ngắn gọn đi kèm giải quyết vấn đề thực tế).',
      'Kết bài: Tóm lược quan điểm và ý nghĩa đối với người học.',
    ],
    minWords: 260,
    maxWords: 350,
    suggestedKeywords: [
      'foundational',
      'rote memorization',
      'analytical',
      'synthesis',
      'nuanced',
      'complement',
      'curriculum',
    ],
    minKeywordsToUse: 5,
  },
  {
    id: 'c1-long-reflective-turning-point',
    level: 'C1',
    lengthKind: 'long',
    topic: 'Kể chuyện',
    titleVi: 'Một quyết định khó giúp thay đổi góc nhìn (Bài viết chiêm nghiệm C1)',
    titleEn: 'A Difficult Decision That Changed My Perspective',
    instructionVi:
      'Viết bài chiêm nghiệm (4 đoạn) kể về một quyết định khó khăn trong học tập hoặc dự án cá nhân, những đắn đo lúc đó và cách trải nghiệm ấy định hình cách em đối diện thử thách.',
    instructionEn:
      'Write a four-paragraph reflective essay about a difficult choice you faced in your studies or a personal project, the competing priorities involved, and how it reshaped your approach to challenges.',
    outlineVi: [
      'Mở bài: Giới thiệu tình huống bước ngoặt và lý do quyết định không dễ dàng.',
      'Thân bài 1: Phân tích hai lựa chọn và nỗi lo ngại khi phải từ bỏ một hướng đi.',
      'Thân bài 2: Quá trình hành động sau quyết định và những kết quả bất ngờ.',
      'Kết bài: Đúc kết sự trưởng thành về tư duy và thái độ trước sự bất định.',
    ],
    minWords: 260,
    maxWords: 350,
    suggestedKeywords: [
      'crossroads',
      'uncertainty',
      'perspective',
      'resilience',
      'in hindsight',
      'deliberate',
      'growth',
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
