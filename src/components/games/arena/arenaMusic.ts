import type { KitTheme } from '../kit/fight/kitMusic';

// Võ Đài Từ Vựng's tune (Q10): a fast festival loop, made in code by the kit's synth (no sound
// file): a soft "flute" (sine) on the Vietnamese pentatonic scale (C D F G A) over a low "drum"
// (short triangle beats on the first and third eighth of each half bar). TutorCraft's own.
export const ARENA_THEME: KitTheme = {
  bpm: 132,
  lead: [72, null, 74, 77, 79, null, 77, 74, 72, null, 69, 72, 74, null, null, null, 77, null, 79, 81, 84, null, 81, 79, 77, 79, 77, 74, 72, null, null, null],
  bass: [36, null, 36, 43, null, null, 36, null, 41, null, 41, 36, null, null, 43, null],
  leadWave: 'sine',
  bassWave: 'triangle',
  level: 0.42,
};
