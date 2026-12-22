import type { KitTheme } from '../kit/fight/kitMusic';

// Câu cá (owner, 13/12/2026, G09): its own tune, notes in the code (no file, no licence), played by
// the game kit's synthesizer on the music bus (the "Nhạc" switch, the volume and the tutor's "mute the
// class" apply). An evening song by the lotus pond in G major, pentatonic like a lullaby: slow, the
// lead drifts and waits (the float on the water), the bass rocks gently between two notes like small
// waves against the dock. Calmer than the other games' tunes: fishing is waiting, then a quick pull.
export const FISH_THEME: KitTheme = {
  bpm: 92,
  lead: [
    67, null, 71, null, 74, null, 76, 74,
    71, null, null, null, 69, 71, 67, null,
    74, null, 76, null, 79, null, 76, 74,
    71, null, 69, null, 67, null, null, null,
  ],
  bass: [43, null, 50, null, 47, null, 50, null, 40, null, 47, null, 38, null, 45, null],
  leadWave: 'sine',
  bassWave: 'triangle',
  level: 0.28,
};
