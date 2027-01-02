import type { KitTheme } from '../kit/fight/kitMusic';

// Đua thuyền (owner, 12/12/2026, G09): its own tune, notes in the code (no file, no licence), played by
// the game kit's synthesizer on the music bus (the "Nhạc" switch, the volume and the tutor's "mute the
// class" apply). A rowing song in A minor, pentatonic like a boat chant: a quick, rolling lead (the
// water), the bass pulling on every other beat like the strokes (một, hai… một, hai), steady and brisk.
export const KAYAK_THEME: KitTheme = {
  bpm: 132,
  lead: [
    69, 72, 74, null, 76, 74, 72, null,
    69, null, 67, 69, 72, null, null, null,
    76, 79, 81, null, 79, 76, 74, null,
    72, 74, 72, 69, 67, null, 69, null,
  ],
  bass: [45, null, null, 52, 45, null, null, 52, 43, null, null, 50, 40, null, 47, null],
  leadWave: 'square',
  bassWave: 'triangle',
  level: 0.22,
};
