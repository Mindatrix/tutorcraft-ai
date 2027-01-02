import type { KitTheme } from '../kit/fight/kitMusic';
import type { Sfx } from '../../../client/sfx';

// Cắm Cờ Đồng Làng's sound, all made in code by Web Audio (no sound file), played by the kit's synth.
// The bamboo flute (sáo trúc): a soft sine lead on the Vietnamese pentatonic scale (C D F G A), high
// and airy. The wooden bell (mõ): short high triangle knocks on the beat, in place of a bass line.
// In the last 60 s (the deciding round) a second tune: a little faster, and a low "drum" pulse
// joins the knocks. TutorCraft's own tunes. The corner buttons turn the music and the sounds off.
export const FIELD_THEME: KitTheme = {
  bpm: 96,
  lead: [84, null, 86, 89, 91, null, 89, null, 86, null, 84, null, 81, 84, null, null, 89, null, 91, 93, 91, null, 89, 86, 84, null, 86, null, 84, null, null, null],
  bass: [77, null, null, null, 72, null, null, null, 77, null, null, null, 72, null, 72, null],
  leadWave: 'sine',
  bassWave: 'triangle',
  level: 0.28,
};

/** The deciding round: the same flute, faster, the knocks and a low drum pulse together. */
export const FIELD_DECIDER_THEME: KitTheme = {
  bpm: 124,
  lead: [84, 86, 89, null, 91, 89, 86, null, 84, 86, 89, 91, 93, null, 91, null],
  bass: [36, 77, 36, 72, 36, 77, 36, 72],
  leadWave: 'sine',
  bassWave: 'triangle',
  level: 0.34,
};

/** The cues, on the app's own code-made sounds. */
export const FIELD_SFX: Record<'took' | 'hit' | 'fort' | 'miss' | 'tick' | 'go' | 'decider' | 'won' | 'over', Sfx> = {
  took: 'correct',
  hit: 'hit',
  fort: 'critical',
  miss: 'wrong',
  tick: 'tick',
  go: 'go',
  decider: 'heavy',
  won: 'victory',
  over: 'skill',
};
