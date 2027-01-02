import type { KitTheme } from '../kit/fight/kitMusic';

// Kéo co (owner, 11/12/2026, G09): its own tune, notes in the code (no file, no licence), played by the
// game kit's synthesizer on the music bus (the "Nhạc" switch, the volume and the tutor's "mute the
// class" apply). A village-festival march in D major, pentatonic like a folk tune: the bass thumps
// on each beat like the festival drum ("dô… ta!"), the lead calls and answers, cheerful and steady.
export const TUG_THEME: KitTheme = {
  bpm: 120,
  lead: [
    74, null, 76, 78, 81, null, 78, 76,
    74, null, 71, 74, 76, null, null, null,
    78, null, 81, 83, 81, 78, 76, null,
    74, 76, 78, 76, 74, null, null, null,
  ],
  bass: [50, null, 57, null, 50, null, 57, null, 47, null, 54, null, 45, null, 52, null],
  leadWave: 'triangle',
  bassWave: 'square',
  level: 0.3,
};
