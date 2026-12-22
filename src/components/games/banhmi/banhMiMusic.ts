import type { KitTheme } from '../kit/fight/kitMusic';
import type { Sfx } from '../../../client/sfx';

// Quán Bánh Mì Từ Vựng's sound, all made in code by Web Audio (no sound file): a light morning loop
// played by the kit's synth (a plucked-string feel: a short triangle lead on the Vietnamese
// pentatonic scale C D F G A, over a soft walking bass), quieter than the fighting games so the
// shop stays calm. TutorCraft's own tune. The corner buttons turn the music and the sounds off.
export const BANH_MI_THEME: KitTheme = {
  bpm: 108,
  lead: [72, null, 77, null, 79, 77, 74, null, 72, null, 69, null, 72, 74, null, null, 77, null, 79, null, 81, 79, 77, null, 74, null, 72, 74, 72, null, null, null],
  bass: [41, null, 48, null, 43, null, 48, null, 41, null, 45, null, 43, null, 36, null],
  leadWave: 'triangle',
  bassWave: 'sine',
  level: 0.3,
};

/** The shop's cues, on the app's own code-made sounds: a "keng" for a right item, a soft "bụp" for a miss. */
export const BANH_MI_SFX: Record<'right' | 'miss' | 'served' | 'tick' | 'go' | 'won' | 'over', Sfx> = {
  right: 'correct',
  miss: 'wrong',
  served: 'loot',
  tick: 'tick',
  go: 'go',
  won: 'victory',
  over: 'skill',
};
