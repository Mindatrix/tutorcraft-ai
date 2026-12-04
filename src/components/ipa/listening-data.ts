import type {
  DictationItem,
  FillBlankItem,
  FillBlankVariant,
  ListeningMode,
  ListeningQuestion,
  ListeningWordItem,
  MinimalPairItem,
  WordChoiceItem,
} from './listening-types';

const DRAFT_SOURCE = 'TutorCraft Mẫu (tự soạn · giọng máy tạm)';
const DRAFT_LICENSE = 'Nội bộ dự án — nháp thử nghiệm';

/**
 * Danh sách các âm vị đa ký tự trong phiên âm IPA US/UK (sắp dài → ngắn để tách chính xác).
 */
const MULTI_CHAR_PHONEMES = [
  'tʃ',
  'dʒ',
  'iː',
  'uː',
  'ɜː',
  'ɝː',
  'ɔː',
  'ɑː',
  'ɪə',
  'eɪ',
  'ʊə',
  'ɔɪ',
  'əʊ',
  'oʊ',
  'eə',
  'aɪ',
  'aʊ',
];

/**
 * Tách một chuỗi IPA (ví dụ `/ʃiːp/`, `/ˈhæp.i/`) thành mảng từng âm vị riêng lẻ.
 * Bỏ dấu gạch chéo `/`, dấu trọng âm `ˈ` `ˌ` và dấu ngăn âm tiết `.`.
 */
export function tokenizeIpaPhonemes(ipa: string): string[] {
  const cleaned = ipa.replace(/[/[\]ˈˌ.\s]/g, '');
  const tokens: string[] = [];
  let i = 0;

  while (i < cleaned.length) {
    let matched: string | null = null;
    for (const multi of MULTI_CHAR_PHONEMES) {
      if (cleaned.startsWith(multi, i)) {
        matched = multi;
        break;
      }
    }
    if (matched) {
      tokens.push(matched);
      i += matched.length;
    } else {
      tokens.push(cleaned[i]);
      i += 1;
    }
  }

  return tokens;
}

/**
 * Tính khoảng cách âm vị (Levenshtein trên mảng âm vị đã tách).
 * Một cặp âm tối thiểu (minimal pair) chuẩn phải có khoảng cách = 1.
 */
export function countPhonemeDifferences(ipaA: string, ipaB: string): number {
  const a = tokenizeIpaPhonemes(ipaA);
  const b = tokenizeIpaPhonemes(ipaB);
  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array<number>(n + 1).fill(0),
  );

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
    }
  }

  return dp[m][n];
}

function w(
  word: string,
  ipaUs: string,
  ipaUk: string,
  vietnamese: string,
): ListeningWordItem {
  return {
    word,
    ipaUs,
    ipaUk,
    vietnamese,
    audioUrlUs: null,
    audioUrlUk: null,
  };
}

/**
 * 18 cặp âm gần giống (Minimal Pairs) — mỗi cặp chỉ khác nhau ĐÚNG 1 âm vị ở cả US và UK.
 */
export const MINIMAL_PAIR_ITEMS: MinimalPairItem[] = [
  {
    id: 'mp-sheep-ship',
    level: 'Beginner',
    ipaIds: ['ipa-i-long', 'ipa-i-short'],
    contrastLabel: '/iː/ ↔ /ɪ/',
    wordA: w('sheep', '/ʃiːp/', '/ʃiːp/', 'con cừu'),
    wordB: w('ship', '/ʃɪp/', '/ʃɪp/', 'con tàu'),
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'mp-seat-sit',
    level: 'Beginner',
    ipaIds: ['ipa-i-long', 'ipa-i-short'],
    contrastLabel: '/iː/ ↔ /ɪ/',
    wordA: w('seat', '/siːt/', '/siːt/', 'chỗ ngồi'),
    wordB: w('sit', '/sɪt/', '/sɪt/', 'ngồi'),
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'mp-pool-pull',
    level: 'A1',
    ipaIds: ['ipa-u-long', 'ipa-u-short'],
    contrastLabel: '/uː/ ↔ /ʊ/',
    wordA: w('pool', '/puːl/', '/puːl/', 'hồ bơi'),
    wordB: w('pull', '/pʊl/', '/pʊl/', 'kéo'),
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'mp-bad-bed',
    level: 'Beginner',
    ipaIds: ['ipa-ae', 'ipa-e'],
    contrastLabel: '/æ/ ↔ /e/',
    wordA: w('bad', '/bæd/', '/bæd/', 'xấu, tệ'),
    wordB: w('bed', '/bed/', '/bed/', 'cái giường'),
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'mp-man-men',
    level: 'A1',
    ipaIds: ['ipa-ae', 'ipa-e'],
    contrastLabel: '/æ/ ↔ /e/',
    wordA: w('man', '/mæn/', '/mæn/', 'người đàn ông'),
    wordB: w('men', '/men/', '/men/', 'những người đàn ông'),
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'mp-cap-cup',
    level: 'A1',
    ipaIds: ['ipa-ae', 'ipa-wedge'],
    contrastLabel: '/æ/ ↔ /ʌ/',
    wordA: w('cap', '/kæp/', '/kæp/', 'mũ lưỡi trai'),
    wordB: w('cup', '/kʌp/', '/kʌp/', 'cái cốc'),
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'mp-hot-hat',
    level: 'A1',
    ipaIds: ['ipa-o-short', 'ipa-ae'],
    contrastLabel: '/ɒ/ (US /ɑː/) ↔ /æ/',
    wordA: w('hot', '/hɑːt/', '/hɒt/', 'nóng'),
    wordB: w('hat', '/hæt/', '/hæt/', 'chiếc mũ'),
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'mp-gate-get',
    level: 'A2',
    ipaIds: ['ipa-ei', 'ipa-e'],
    contrastLabel: '/eɪ/ ↔ /e/',
    wordA: w('gate', '/ɡeɪt/', '/ɡeɪt/', 'cánh cổng'),
    wordB: w('get', '/ɡet/', '/ɡet/', 'nhận được'),
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'mp-bite-bit',
    level: 'A2',
    ipaIds: ['ipa-ai', 'ipa-i-short'],
    contrastLabel: '/aɪ/ ↔ /ɪ/',
    wordA: w('bite', '/baɪt/', '/baɪt/', 'cắn'),
    wordB: w('bit', '/bɪt/', '/bɪt/', 'một chút'),
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'mp-pack-back',
    level: 'Beginner',
    ipaIds: ['ipa-p', 'ipa-b'],
    contrastLabel: '/p/ ↔ /b/',
    wordA: w('pack', '/pæk/', '/pæk/', 'đóng gói'),
    wordB: w('back', '/bæk/', '/bæk/', 'phía sau; trở lại'),
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'mp-coat-code',
    level: 'A2',
    ipaIds: ['ipa-t', 'ipa-d'],
    contrastLabel: '/t/ ↔ /d/',
    wordA: w('coat', '/koʊt/', '/kəʊt/', 'áo khoác'),
    wordB: w('code', '/koʊd/', '/kəʊd/', 'mã số'),
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'mp-coat-goat',
    level: 'A1',
    ipaIds: ['ipa-k', 'ipa-g'],
    contrastLabel: '/k/ ↔ /ɡ/',
    wordA: w('coat', '/koʊt/', '/kəʊt/', 'áo khoác'),
    wordB: w('goat', '/ɡoʊt/', '/ɡəʊt/', 'con dê'),
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'mp-think-sink',
    level: 'A2',
    ipaIds: ['ipa-theta', 'ipa-s'],
    contrastLabel: '/θ/ ↔ /s/',
    wordA: w('think', '/θɪŋk/', '/θɪŋk/', 'suy nghĩ'),
    wordB: w('sink', '/sɪŋk/', '/sɪŋk/', 'bồn rửa; chìm'),
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'mp-they-day',
    level: 'A2',
    ipaIds: ['ipa-eth', 'ipa-d'],
    contrastLabel: '/ð/ ↔ /d/',
    wordA: w('they', '/ðeɪ/', '/ðeɪ/', 'họ'),
    wordB: w('day', '/deɪ/', '/deɪ/', 'ban ngày'),
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'mp-ship-sip',
    level: 'A2',
    ipaIds: ['ipa-sh', 'ipa-s'],
    contrastLabel: '/ʃ/ ↔ /s/',
    wordA: w('ship', '/ʃɪp/', '/ʃɪp/', 'con tàu'),
    wordB: w('sip', '/sɪp/', '/sɪp/', 'nhấp một ngụm'),
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'mp-light-right',
    level: 'A2',
    ipaIds: ['ipa-l', 'ipa-r'],
    contrastLabel: '/l/ ↔ /r/',
    wordA: w('light', '/laɪt/', '/laɪt/', 'ánh sáng'),
    wordB: w('right', '/raɪt/', '/raɪt/', 'đúng; bên phải'),
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'mp-chair-share',
    level: 'B1',
    ipaIds: ['ipa-ch', 'ipa-sh'],
    contrastLabel: '/tʃ/ ↔ /ʃ/',
    wordA: w('chair', '/tʃer/', '/tʃeə/', 'cái ghế'),
    wordB: w('share', '/ʃer/', '/ʃeə/', 'chia sẻ'),
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'mp-fan-van',
    level: 'A1',
    ipaIds: ['ipa-f', 'ipa-v'],
    contrastLabel: '/f/ ↔ /v/',
    wordA: w('fan', '/fæn/', '/fæn/', 'cái quạt'),
    wordB: w('van', '/væn/', '/væn/', 'xe tải nhỏ'),
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
];

/**
 * 12 câu Nghe chọn từ (4 lựa chọn) dành cho Beginner – A2, tái sử dụng từ quen trong bảng IPA.
 */
export const WORD_CHOICE_ITEMS: WordChoiceItem[] = [
  {
    id: 'wc-apple',
    level: 'Beginner',
    ipaIds: ['ipa-ae', 'ipa-p'],
    target: w('apple', '/ˈæp.əl/', '/ˈæp.əl/', 'quả táo'),
    distractors: [
      w('table', '/ˈteɪ.bəl/', '/ˈteɪ.bəl/', 'cái bàn'),
      w('paper', '/ˈpeɪ.pɚ/', '/ˈpeɪ.pə/', 'tờ giấy'),
      w('happy', '/ˈhæp.i/', '/ˈhæp.i/', 'vui vẻ'),
    ],
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'wc-book',
    level: 'Beginner',
    ipaIds: ['ipa-u-short', 'ipa-b'],
    target: w('book', '/bʊk/', '/bʊk/', 'quyển sách'),
    distractors: [
      w('bag', '/bæɡ/', '/bæɡ/', 'cái túi'),
      w('bike', '/baɪk/', '/baɪk/', 'xe đạp'),
      w('box', '/bɑːks/', '/bɒks/', 'cái hộp'),
    ],
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'wc-green',
    level: 'Beginner',
    ipaIds: ['ipa-i-long', 'ipa-g'],
    target: w('green', '/ɡriːn/', '/ɡriːn/', 'màu xanh lá'),
    distractors: [
      w('clean', '/kliːn/', '/kliːn/', 'sạch sẽ'),
      w('cream', '/kriːm/', '/kriːm/', 'kem'),
      w('train', '/treɪn/', '/treɪn/', 'tàu hỏa'),
    ],
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'wc-milk',
    level: 'Beginner',
    ipaIds: ['ipa-i-short', 'ipa-m'],
    target: w('milk', '/mɪlk/', '/mɪlk/', 'sữa'),
    distractors: [
      w('moon', '/muːn/', '/muːn/', 'mặt trăng'),
      w('meal', '/miːl/', '/miːl/', 'bữa ăn'),
      w('mint', '/mɪnt/', '/mɪnt/', 'bạc hà'),
    ],
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'wc-bird',
    level: 'A1',
    ipaIds: ['ipa-er-long', 'ipa-b'],
    target: w('bird', '/bɝːd/', '/bɜːd/', 'con chim'),
    distractors: [
      w('bed', '/bed/', '/bed/', 'cái giường'),
      w('boat', '/boʊt/', '/bəʊt/', 'con thuyền'),
      w('bread', '/bred/', '/bred/', 'bánh mì'),
    ],
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'wc-rain',
    level: 'A1',
    ipaIds: ['ipa-ei', 'ipa-r'],
    target: w('rain', '/reɪn/', '/reɪn/', 'cơn mưa'),
    distractors: [
      w('red', '/red/', '/red/', 'màu đỏ'),
      w('ring', '/rɪŋ/', '/rɪŋ/', 'chiếc nhẫn'),
      w('room', '/ruːm/', '/ruːm/', 'căn phòng'),
    ],
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'wc-house',
    level: 'A1',
    ipaIds: ['ipa-au', 'ipa-h'],
    target: w('house', '/haʊs/', '/haʊs/', 'ngôi nhà'),
    distractors: [
      w('horse', '/hɔːrs/', '/hɔːs/', 'con ngựa'),
      w('hat', '/hæt/', '/hæt/', 'chiếc mũ'),
      w('hand', '/hænd/', '/hænd/', 'bàn tay'),
    ],
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'wc-fish',
    level: 'A1',
    ipaIds: ['ipa-sh', 'ipa-f'],
    target: w('fish', '/fɪʃ/', '/fɪʃ/', 'con cá'),
    distractors: [
      w('five', '/faɪv/', '/faɪv/', 'số năm'),
      w('foot', '/fʊt/', '/fʊt/', 'bàn chân'),
      w('food', '/fuːd/', '/fuːd/', 'thức ăn'),
    ],
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'wc-water',
    level: 'A1',
    ipaIds: ['ipa-o-long', 'ipa-w'],
    target: w('water', '/ˈwɔː.tɚ/', '/ˈwɔː.tə/', 'nước'),
    distractors: [
      w('weather', '/ˈweð.ɚ/', '/ˈweð.ə/', 'thời tiết'),
      w('window', '/ˈwɪn.doʊ/', '/ˈwɪn.dəʊ/', 'cửa sổ'),
      w('winter', '/ˈwɪn.tɚ/', '/ˈwɪn.tə/', 'mùa đông'),
    ],
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'wc-morning',
    level: 'A2',
    ipaIds: ['ipa-ng', 'ipa-o-long'],
    target: w('morning', '/ˈmɔːr.nɪŋ/', '/ˈmɔː.nɪŋ/', 'buổi sáng'),
    distractors: [
      w('money', '/ˈmʌn.i/', '/ˈmʌn.i/', 'tiền bạc'),
      w('monkey', '/ˈmʌŋ.ki/', '/ˈmʌŋ.ki/', 'con khỉ'),
      w('mountain', '/ˈmaʊn.tən/', '/ˈmaʊn.tɪn/', 'ngọn núi'),
    ],
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'wc-weather',
    level: 'A2',
    ipaIds: ['ipa-eth', 'ipa-w'],
    target: w('weather', '/ˈweð.ɚ/', '/ˈweð.ə/', 'thời tiết'),
    distractors: [
      w('water', '/ˈwɔː.tɚ/', '/ˈwɔː.tə/', 'nước'),
      w('welcome', '/ˈwel.kəm/', '/ˈwel.kəm/', 'chào mừng'),
      w('mother', '/ˈmʌð.ɚ/', '/ˈmʌð.ə/', 'mẹ'),
    ],
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'wc-music',
    level: 'A2',
    ipaIds: ['ipa-z', 'ipa-j'],
    target: w('music', '/ˈmjuː.zɪk/', '/ˈmjuː.zɪk/', 'âm nhạc'),
    distractors: [
      w('movie', '/ˈmuː.vi/', '/ˈmuː.vi/', 'bộ phim'),
      w('magic', '/ˈmædʒ.ɪk/', '/ˈmædʒ.ɪk/', 'phép màu'),
      w('museum', '/mjuːˈziː.əm/', '/mjuːˈziː.əm/', 'bảo tàng'),
    ],
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
];

/**
 * 12 câu Nghe điền từ vào câu ngắn (6 câu A2 chọn từ + 6 câu B1 gõ từ).
 * Câu ngắn, tự soạn, gần gũi với học sinh, gắn trạng thái `draft` ("chưa duyệt").
 */
export const FILL_BLANK_ITEMS: FillBlankItem[] = [
  // ---------- A2: Chọn từ (4 phương án) ----------
  {
    id: 'fb-a2-milk',
    level: 'A2',
    variant: 'a2_choice',
    ipaIds: ['ipa-i-short', 'ipa-m'],
    sentenceBefore: 'She drinks warm',
    sentenceAfter: 'before school.',
    fullSentence: 'She drinks warm milk before school.',
    vietnamese: 'Bạn ấy uống sữa ấm trước khi đi học.',
    answer: w('milk', '/mɪlk/', '/mɪlk/', 'sữa'),
    distractors: [
      w('meal', '/miːl/', '/miːl/', 'bữa ăn'),
      w('mint', '/mɪnt/', '/mɪnt/', 'bạc hà'),
      w('moon', '/muːn/', '/muːn/', 'mặt trăng'),
    ],
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'fb-a2-rain',
    level: 'A2',
    variant: 'a2_choice',
    ipaIds: ['ipa-ei', 'ipa-r'],
    sentenceBefore: 'Take an umbrella in the',
    sentenceAfter: 'today.',
    fullSentence: 'Take an umbrella in the rain today.',
    vietnamese: 'Hôm nay hãy mang ô khi trời mưa nhé.',
    answer: w('rain', '/reɪn/', '/reɪn/', 'cơn mưa'),
    distractors: [
      w('ring', '/rɪŋ/', '/rɪŋ/', 'chiếc nhẫn'),
      w('room', '/ruːm/', '/ruːm/', 'căn phòng'),
      w('red', '/red/', '/red/', 'màu đỏ'),
    ],
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'fb-a2-chair',
    level: 'A2',
    variant: 'a2_choice',
    ipaIds: ['ipa-ch', 'ipa-ea'],
    sentenceBefore: 'Put your bag on the',
    sentenceAfter: 'please.',
    fullSentence: 'Put your bag on the chair please.',
    vietnamese: 'Hãy đặt cặp của em lên ghế nhé.',
    answer: w('chair', '/tʃer/', '/tʃeə/', 'cái ghế'),
    distractors: [
      w('share', '/ʃer/', '/ʃeə/', 'chia sẻ'),
      w('hair', '/her/', '/heə/', 'mái tóc'),
      w('pear', '/per/', '/peə/', 'quả lê'),
    ],
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'fb-a2-sheep',
    level: 'A2',
    variant: 'a2_choice',
    ipaIds: ['ipa-i-long', 'ipa-sh'],
    sentenceBefore: 'We saw five white',
    sentenceAfter: 'on the hill.',
    fullSentence: 'We saw five white sheep on the hill.',
    vietnamese: 'Chúng em thấy năm chú cừu trắng trên đồi.',
    answer: w('sheep', '/ʃiːp/', '/ʃiːp/', 'con cừu'),
    distractors: [
      w('ship', '/ʃɪp/', '/ʃɪp/', 'con tàu'),
      w('shop', '/ʃɑːp/', '/ʃɒp/', 'cửa hàng'),
      w('shoe', '/ʃuː/', '/ʃuː/', 'chiếc giày'),
    ],
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'fb-a2-water',
    level: 'A2',
    variant: 'a2_choice',
    ipaIds: ['ipa-o-long', 'ipa-w'],
    sentenceBefore: 'Please bring a bottle of',
    sentenceAfter: 'to class.',
    fullSentence: 'Please bring a bottle of water to class.',
    vietnamese: 'Hãy mang theo một chai nước đến lớp nhé.',
    answer: w('water', '/ˈwɔː.tɚ/', '/ˈwɔː.tə/', 'nước'),
    distractors: [
      w('weather', '/ˈweð.ɚ/', '/ˈweð.ə/', 'thời tiết'),
      w('window', '/ˈwɪn.doʊ/', '/ˈwɪn.dəʊ/', 'cửa sổ'),
      w('winter', '/ˈwɪn.tɚ/', '/ˈwɪn.tə/', 'mùa đông'),
    ],
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'fb-a2-pool',
    level: 'A2',
    variant: 'a2_choice',
    ipaIds: ['ipa-u-long', 'ipa-p'],
    sentenceBefore: 'The kids swim in the',
    sentenceAfter: 'every Sunday.',
    fullSentence: 'The kids swim in the pool every Sunday.',
    vietnamese: 'Các bạn nhỏ bơi ở hồ bơi mỗi Chủ nhật.',
    answer: w('pool', '/puːl/', '/puːl/', 'hồ bơi'),
    distractors: [
      w('pull', '/pʊl/', '/pʊl/', 'kéo'),
      w('park', '/pɑːrk/', '/pɑːk/', 'công viên'),
      w('pen', '/pen/', '/pen/', 'cây bút'),
    ],
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },

  // ---------- B1: Gõ từ bị khuyết ----------
  {
    id: 'fb-b1-think',
    level: 'B1',
    variant: 'b1_typing',
    ipaIds: ['ipa-theta', 'ipa-ng'],
    sentenceBefore: 'Take a moment to',
    sentenceAfter: 'before you answer.',
    fullSentence: 'Take a moment to think before you answer.',
    vietnamese: 'Hãy dành chút thời gian suy nghĩ trước khi trả lời.',
    answer: w('think', '/θɪŋk/', '/θɪŋk/', 'suy nghĩ'),
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'fb-b1-weather',
    level: 'B1',
    variant: 'b1_typing',
    ipaIds: ['ipa-eth', 'ipa-w'],
    sentenceBefore: 'The cool',
    sentenceAfter: 'makes our morning walk fun.',
    fullSentence: 'The cool weather makes our morning walk fun.',
    vietnamese: 'Thời tiết mát mẻ làm buổi đi bộ sáng thêm vui.',
    answer: w('weather', '/ˈweð.ɚ/', '/ˈweð.ə/', 'thời tiết'),
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'fb-b1-light',
    level: 'B1',
    variant: 'b1_typing',
    ipaIds: ['ipa-l', 'ipa-ai'],
    sentenceBefore: 'Turn on the desk',
    sentenceAfter: 'when you read.',
    fullSentence: 'Turn on the desk light when you read.',
    vietnamese: 'Hãy bật đèn bàn khi em đọc sách.',
    answer: w('light', '/laɪt/', '/laɪt/', 'đèn, ánh sáng'),
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'fb-b1-morning',
    level: 'B1',
    variant: 'b1_typing',
    ipaIds: ['ipa-ng', 'ipa-o-long'],
    sentenceBefore: 'Birds sing outside every',
    sentenceAfter: 'at six.',
    fullSentence: 'Birds sing outside every morning at six.',
    vietnamese: 'Chim hót bên ngoài mỗi buổi sáng lúc sáu giờ.',
    answer: w('morning', '/ˈmɔːr.nɪŋ/', '/ˈmɔː.nɪŋ/', 'buổi sáng'),
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'fb-b1-teacher',
    level: 'B1',
    variant: 'b1_typing',
    ipaIds: ['ipa-i-long', 'ipa-ch'],
    sentenceBefore: 'Our English',
    sentenceAfter: 'reads stories very clearly.',
    fullSentence: 'Our English teacher reads stories very clearly.',
    vietnamese: 'Cô giáo tiếng Anh của chúng em đọc truyện rất rõ ràng.',
    answer: w('teacher', '/ˈtiː.tʃɚ/', '/ˈtiː.tʃə/', 'giáo viên'),
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'fb-b1-bridge',
    level: 'B1',
    variant: 'b1_typing',
    ipaIds: ['ipa-dj', 'ipa-i-short'],
    sentenceBefore: 'We walked across the wooden',
    sentenceAfter: 'together.',
    fullSentence: 'We walked across the wooden bridge together.',
    vietnamese: 'Chúng em cùng nhau đi qua cây cầu gỗ.',
    answer: w('bridge', '/brɪdʒ/', '/brɪdʒ/', 'cây cầu'),
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
];

/**
 * 10 câu Nghe chép chính tả ngắn (A2–B2), hợp trẻ em, tự soạn, gắn "chưa duyệt".
 */
export const DICTATION_ITEMS: DictationItem[] = [
  {
    id: 'dt-a2-1',
    level: 'A2',
    ipaIds: ['ipa-i-long', 'ipa-p'],
    sentence: 'The green apple is sweet.',
    vietnamese: 'Quả táo xanh rất ngọt.',
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'dt-a2-2',
    level: 'A2',
    ipaIds: ['ipa-u-short', 'ipa-b'],
    sentence: 'My blue book is on the desk.',
    vietnamese: 'Quyển sách màu xanh của em ở trên bàn.',
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'dt-a2-3',
    level: 'A2',
    ipaIds: ['ipa-wedge', 'ipa-s'],
    sentence: "It's sunny and warm today.",
    vietnamese: 'Hôm nay trời nắng và ấm áp.',
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'dt-a2-4',
    level: 'A2',
    ipaIds: ['ipa-sh', 'ipa-i-short'],
    sentence: 'The little ship sails near the shore.',
    vietnamese: 'Con tàu nhỏ đi gần bờ biển.',
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'dt-b1-1',
    level: 'B1',
    ipaIds: ['ipa-theta', 'ipa-eth'],
    sentence: "We're learning three new words today.",
    vietnamese: 'Hôm nay chúng em đang học ba từ mới.',
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'dt-b1-2',
    level: 'B1',
    ipaIds: ['ipa-ai', 'ipa-l'],
    sentence: "Don't forget to turn off the light.",
    vietnamese: 'Đừng quên tắt đèn nhé.',
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'dt-b1-3',
    level: 'B1',
    ipaIds: ['ipa-au', 'ipa-r'],
    sentence: 'White clouds float slowly across the sky.',
    vietnamese: 'Những đám mây trắng trôi chậm trên bầu trời.',
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'dt-b1-4',
    level: 'B1',
    ipaIds: ['ipa-ng', 'ipa-z'],
    sentence: 'Soft music helps me focus while reading.',
    vietnamese: 'Nhạc nhẹ giúp em tập trung khi đọc sách.',
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'dt-b2-1',
    level: 'B2',
    ipaIds: ['ipa-er-long', 'ipa-ch'],
    sentence: 'Practicing ten minutes every morning builds strong habits.',
    vietnamese: 'Luyện mười phút mỗi sáng tạo nên thói quen vững chắc.',
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
  {
    id: 'dt-b2-2',
    level: 'B2',
    ipaIds: ['ipa-zh', 'ipa-ea'],
    sentence: 'She carefully measured the paper before folding it.',
    vietnamese: 'Bạn ấy đo tờ giấy cẩn thận trước khi gấp.',
    audioUrlUs: null,
    audioUrlUk: null,
    reviewStatus: 'draft',
    source: DRAFT_SOURCE,
    license: DRAFT_LICENSE,
  },
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface BuildSessionOptions {
  count?: number;
  fillBlankVariant?: FillBlankVariant;
}

/**
 * Tạo danh sách câu hỏi cho 1 phiên luyện nghe (mặc định 8 câu).
 */
export function buildListeningSession(
  mode: ListeningMode,
  countOrOptions: number | BuildSessionOptions = 8,
): ListeningQuestion[] {
  const opts: BuildSessionOptions =
    typeof countOrOptions === 'number'
      ? { count: countOrOptions }
      : countOrOptions;
  const count = opts.count ?? 8;

  if (mode === 'minimal_pair') {
    const picked = shuffle(MINIMAL_PAIR_ITEMS).slice(
      0,
      Math.min(count, MINIMAL_PAIR_ITEMS.length),
    );
    return picked.map((item, idx) => {
      const targetIsA = Math.random() < 0.5;
      const target = targetIsA ? item.wordA : item.wordB;
      const options =
        Math.random() < 0.5
          ? [item.wordA, item.wordB]
          : [item.wordB, item.wordA];
      return {
        questionId: `q-mp-${item.id}-${idx}`,
        itemId: item.id,
        mode: 'minimal_pair',
        level: item.level,
        ipaIds: [...item.ipaIds],
        contrastLabel: item.contrastLabel,
        speakText: target.word,
        expectedAnswer: target.word,
        vietnamese: target.vietnamese,
        options,
        inputKind: 'choice',
        reviewStatus: item.reviewStatus,
      };
    });
  }

  if (mode === 'word_choice') {
    const picked = shuffle(WORD_CHOICE_ITEMS).slice(
      0,
      Math.min(count, WORD_CHOICE_ITEMS.length),
    );
    return picked.map((item, idx) => ({
      questionId: `q-wc-${item.id}-${idx}`,
      itemId: item.id,
      mode: 'word_choice',
      level: item.level,
      ipaIds: [...item.ipaIds],
      speakText: item.target.word,
      expectedAnswer: item.target.word,
      vietnamese: item.target.vietnamese,
      options: shuffle([item.target, ...item.distractors]),
      inputKind: 'choice',
      reviewStatus: item.reviewStatus,
    }));
  }

  if (mode === 'fill_blank') {
    const variant = opts.fillBlankVariant ?? 'a2_choice';
    const pool = FILL_BLANK_ITEMS.filter((it) => it.variant === variant);
    const picked = shuffle(pool).slice(0, Math.min(count, pool.length));
    return picked.map((item, idx) => ({
      questionId: `q-fb-${item.id}-${idx}`,
      itemId: item.id,
      mode: 'fill_blank',
      level: item.level,
      ipaIds: [...item.ipaIds],
      speakText: item.fullSentence,
      expectedAnswer: item.answer.word,
      vietnamese: item.vietnamese,
      sentenceBefore: item.sentenceBefore,
      sentenceAfter: item.sentenceAfter,
      options:
        item.variant === 'a2_choice' && item.distractors
          ? shuffle([item.answer, ...item.distractors])
          : undefined,
      inputKind: item.variant === 'a2_choice' ? 'choice' : 'typing',
      reviewStatus: item.reviewStatus,
    }));
  }

  // dictation (A2–B2)
  const picked = shuffle(DICTATION_ITEMS).slice(
    0,
    Math.min(count, DICTATION_ITEMS.length),
  );
  return picked.map((item, idx) => ({
    questionId: `q-dt-${item.id}-${idx}`,
    itemId: item.id,
    mode: 'dictation',
    level: item.level,
    ipaIds: [...item.ipaIds],
    speakText: item.sentence,
    expectedAnswer: item.sentence,
    vietnamese: item.vietnamese,
    inputKind: 'typing',
    reviewStatus: item.reviewStatus,
  }));
}
