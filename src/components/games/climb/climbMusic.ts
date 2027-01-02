import type { KitTheme } from '../kit/fight/kitMusic';

// Leo núi (owner, 15/12/2026, G09): its own tune, notes in the code (no file, no licence), played by
// the game kit's synthesizer on the music bus (the "Nhạc" switch, the volume and the tutor's "mute
// the class" apply). A highland walking song in A minor pentatonic, like a flute on the mountain
// path: each phrase climbs a few notes, rests on a ledge, then climbs again; the bass keeps a steady
// walking pace (one step, one note), not a march.
export const CLIMB_THEME: KitTheme = {
  bpm: 104,
  lead: [
    69, 72, 74, 76, null, 79, 76, null,
    74, 76, 79, 81, null, 79, 76, 74,
    72, null, 74, 72, 69, null, 67, null,
    69, 72, 74, null, 69, null, null, null,
  ],
  bass: [45, null, 52, null, 50, null, 52, null, 43, null, 50, null, 48, null, 52, null],
  leadWave: 'triangle',
  bassWave: 'sine',
  level: 0.3,
};
