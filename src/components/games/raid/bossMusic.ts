import type { KitTheme } from '../kit/fight/kitMusic';

// Đại chiến Boss (owner, 11/12/2026, G09): its own tune, notes in the code (no file, no licence),
// played by the game kit's synthesizer on the music bus (the "Nhạc" switch, the volume and the tutor's
// "mute the class" apply). A brisk storm march in A minor: a bouncing bass on the beat, a lead that
// climbs and answers itself, a little lighter than scary (Bông Sấm is a friendly Boss).
export const BOSS_THEME: KitTheme = {
  bpm: 132,
  lead: [
    69, null, 72, 76, 74, 72, 71, null,
    69, null, 72, 76, 79, 77, 76, null,
    77, null, 76, 74, 72, null, 74, 76,
    72, 71, 69, null, 64, null, null, null,
  ],
  bass: [45, null, 52, null, 45, null, 52, null, 41, null, 48, null, 43, null, 50, null],
  leadWave: 'square',
  bassWave: 'triangle',
  level: 0.32,
};

