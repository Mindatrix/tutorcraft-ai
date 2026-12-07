import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getAllEnglishVoices,
  getVoicesForAccent,
  resolveVoiceForAccent,
} from '../src/components/dictionary/speech';

function fakeVoice(
  name: string,
  lang: string,
  voiceURI = name,
  localService = true,
): SpeechSynthesisVoice {
  return {
    name,
    lang,
    voiceURI,
    localService,
    default: false,
  };
}

test('getVoicesForAccent deduplicates identical voice IDs (Safari duplicate Samantha) while preserving priority order', () => {
  const safariVoices: SpeechSynthesisVoice[] = [
    fakeVoice('Zarvox', 'en-US', 'com.apple.speech.synthesis.voice.Zarvox'),
    fakeVoice('Samantha', 'en-US', 'com.apple.voice.compact.en-US.Samantha', false),
    fakeVoice('Samantha', 'en-US', 'com.apple.voice.compact.en-US.Samantha', true),
    fakeVoice('Nicky', 'en-US', 'com.apple.voice.enhanced.en-US.Nicky', true),
    fakeVoice('Daniel', 'en-GB', 'com.apple.voice.compact.en-GB.Daniel', true),
    fakeVoice('Daniel', 'en-GB', 'com.apple.voice.compact.en-GB.Daniel', false),
    fakeVoice('Karen', 'en-AU', 'com.apple.voice.compact.en-AU.Karen', true),
  ];

  const us = getVoicesForAccent('en-US', safariVoices);
  const usIds = us.map((v) => v.id);

  assert.equal(us.length, 3);
  assert.equal(new Set(usIds).size, us.length, 'US voice IDs must be unique');
  // Thứ tự ưu tiên: giọng tự nhiên (Samantha, Nicky) đứng trước giọng robot (Zarvox)
  assert.equal(us[0].name, 'Samantha');
  assert.equal(us[0].localService, true, 'should keep higher-scored localService duplicate');
  assert.equal(us[1].name, 'Nicky');
  assert.equal(us[2].name, 'Zarvox');

  const gb = getVoicesForAccent('en-GB', safariVoices);
  assert.equal(gb.length, 1);
  assert.equal(gb[0].name, 'Daniel');
  assert.equal(gb[0].localService, true);

  const allEn = getAllEnglishVoices(safariVoices);
  const allIds = allEn.map((v) => v.id);
  assert.equal(new Set(allIds).size, allEn.length, 'all en-* voice IDs must be unique');
});

test('resolveVoiceForAccent never falls back to another accent when target accent is missing', () => {
  const usOnly = [fakeVoice('Samantha', 'en-US')];
  assert.equal(resolveVoiceForAccent('en-GB', undefined, usOnly), null);
  assert.equal(resolveVoiceForAccent('en-US', undefined, usOnly)?.name, 'Samantha');
});
