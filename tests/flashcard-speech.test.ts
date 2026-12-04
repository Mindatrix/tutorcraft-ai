import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getMissingAccentMessage,
  getVoicesForAccent,
  matchesAccentStrictly,
  resolveVoiceForAccent,
  type SpeechVoiceLike,
} from '../src/components/flashcard/speech';

const MOCK_VOICES: SpeechVoiceLike[] = [
  { name: 'Albert', lang: 'en-US', voiceURI: 'com.apple.speech.synthesis.voice.Albert', localService: true },
  { name: 'Fred', lang: 'en-US', voiceURI: 'com.apple.speech.synthesis.voice.Fred', localService: true },
  { name: 'Samantha', lang: 'en-US', voiceURI: 'com.apple.voice.compact.en-US.Samantha', localService: true },
  { name: 'Ava (Enhanced)', lang: 'en-US', voiceURI: 'com.apple.voice.enhanced.en-US.Ava', localService: true },
  { name: 'Google US English', lang: 'en-US', voiceURI: 'Google US English', localService: false },
  { name: 'Daniel', lang: 'en-GB', voiceURI: 'com.apple.voice.compact.en-GB.Daniel', localService: true },
  { name: 'Serena (Premium)', lang: 'en_GB', voiceURI: 'com.apple.voice.premium.en-GB.Serena', localService: true },
  { name: 'Karen', lang: 'en-AU', voiceURI: 'com.apple.voice.compact.en-AU.Karen', localService: true },
  { name: 'Linh', lang: 'vi-VN', voiceURI: 'com.apple.voice.compact.vi-VN.Linh', localService: true },
];

test('matchesAccentStrictly: lọc đúng en-US / en-GB, hỗ trợ dấu gạch dưới và subtag', () => {
  assert.equal(matchesAccentStrictly(MOCK_VOICES[2], 'en-US'), true);
  assert.equal(matchesAccentStrictly(MOCK_VOICES[2], 'en-GB'), false);
  assert.equal(matchesAccentStrictly(MOCK_VOICES[6], 'en-GB'), true);
  assert.equal(matchesAccentStrictly(MOCK_VOICES[7], 'en-US'), false);
  assert.equal(matchesAccentStrictly(MOCK_VOICES[7], 'en-GB'), false);
  assert.equal(
    matchesAccentStrictly(
      { name: 'Chrome US', lang: 'en-US-x-sfg', voiceURI: 'chrome-us', localService: false },
      'en-US',
    ),
    true,
  );
});

test('getVoicesForAccent & resolveVoiceForAccent: ưu tiên giọng tự nhiên, đẩy giọng novelty xuống cuối', () => {
  const usList = getVoicesForAccent('en-US', MOCK_VOICES);
  assert.equal(usList.length, 5);
  assert.equal(usList[0].name, 'Ava (Enhanced)');
  assert.equal(usList[1].name, 'Samantha');
  assert.ok(
    ['Albert', 'Fred'].includes(usList[usList.length - 1].name),
    'giọng novelty phải đứng cuối',
  );

  const gbList = getVoicesForAccent('en-GB', MOCK_VOICES);
  assert.equal(gbList.length, 2);
  assert.equal(gbList[0].name, 'Serena (Premium)');
  assert.equal(gbList[1].name, 'Daniel');

  const resolvedUs = resolveVoiceForAccent('en-US', undefined, MOCK_VOICES);
  assert.equal(resolvedUs?.name, 'Ava (Enhanced)');

  const resolvedGb = resolveVoiceForAccent('en-GB', undefined, MOCK_VOICES);
  assert.equal(resolvedGb?.name, 'Serena (Premium)');
});

test('resolveVoiceForAccent: tôn trọng giọng người dùng đã chọn và từ chối giọng sai vùng', () => {
  const chosenUs = resolveVoiceForAccent(
    'en-US',
    'com.apple.voice.compact.en-US.Samantha',
    MOCK_VOICES,
  );
  assert.equal(chosenUs?.name, 'Samantha');

  // Truyền voiceId của en-GB khi yêu cầu en-US -> không dùng giọng en-GB, quay về giọng tốt nhất của en-US
  const wrongRegionPref = resolveVoiceForAccent(
    'en-US',
    'com.apple.voice.compact.en-GB.Daniel',
    MOCK_VOICES,
  );
  assert.equal(wrongRegionPref?.name, 'Ava (Enhanced)');
});

test('resolveVoiceForAccent: không có giọng đúng vùng thì trả về null, KHÔNG lấy giọng khác', () => {
  const onlyAuAndVi = MOCK_VOICES.filter(
    (v) => v.lang === 'en-AU' || v.lang === 'vi-VN',
  );
  assert.equal(resolveVoiceForAccent('en-US', undefined, onlyAuAndVi), null);
  assert.equal(resolveVoiceForAccent('en-GB', undefined, onlyAuAndVi), null);

  const onlyUs = MOCK_VOICES.filter((v) => v.lang === 'en-US');
  assert.equal(resolveVoiceForAccent('en-GB', undefined, onlyUs), null);

  assert.match(getMissingAccentMessage('en-GB'), /en-GB/);
  assert.match(getMissingAccentMessage('en-US'), /en-US/);
});

test('getVoicesForAccent: lọc trùng giọng cùng mã trên Safari cho cả US và UK, giữ nguyên thứ tự ưu tiên', () => {
  const safariLikeDuplicates: SpeechVoiceLike[] = [
    ...MOCK_VOICES,
    // Safari Mac có thể trả về trùng voiceURI cho cả US và UK
    {
      name: 'Samantha',
      lang: 'en-US',
      voiceURI: 'com.apple.voice.compact.en-US.Samantha',
      localService: true,
    },
    {
      name: 'Ava (Enhanced)',
      lang: 'en-US',
      voiceURI: 'com.apple.voice.enhanced.en-US.Ava',
      localService: false,
    },
    {
      name: 'Daniel',
      lang: 'en-GB',
      voiceURI: 'com.apple.voice.compact.en-GB.Daniel',
      localService: true,
    },
    {
      name: 'Serena (Premium)',
      lang: 'en-GB',
      voiceURI: 'com.apple.voice.premium.en-GB.Serena',
      localService: false,
    },
  ];

  const usList = getVoicesForAccent('en-US', safariLikeDuplicates);
  const usIds = usList.map((v) => v.id);
  assert.equal(usList.length, 5);
  assert.equal(new Set(usIds).size, usIds.length);
  assert.deepEqual(
    usList.slice(0, 2).map((v) => v.name),
    ['Ava (Enhanced)', 'Samantha'],
  );

  const gbList = getVoicesForAccent('en-GB', safariLikeDuplicates);
  const gbIds = gbList.map((v) => v.id);
  assert.equal(gbList.length, 2);
  assert.equal(new Set(gbIds).size, gbIds.length);
  assert.deepEqual(
    gbList.map((v) => v.name),
    ['Serena (Premium)', 'Daniel'],
  );
});
