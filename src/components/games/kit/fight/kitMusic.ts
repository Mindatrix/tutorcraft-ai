'use client';

import { useEffect } from 'react';
import { audioContext, bus } from '../../../../client/sfx';
import { useSoundSwitches } from '../../../../client/audio';

// Game kit, a game's own background music (10/12/2026, G09). Each game passes its tune (`KitTheme`):
// a short loop of eighth notes, played by the synthesizer on the music bus of src/client/audio.ts, so
// the student's "Nhạc" switch, the volume and the tutor's "mute the class" apply as everywhere. No
// file to download or license: the tune is notes in the game's code. It starts after a tap (browsers
// start sound only then) and stops when the music is off or the game is left.

export interface KitTheme {
  bpm: number;
  /** MIDI notes, one per eighth note; null = rest. */
  lead: (number | null)[];
  /** Same length or shorter (repeats). */
  bass: (number | null)[];
  leadWave?: OscillatorType;
  bassWave?: OscillatorType;
  /** 0..1 (default 0.5). */
  level?: number;
}

export const midiHz = (n: number) => 440 * 2 ** ((n - 69) / 12);

function note(ctx: AudioContext, out: AudioNode, hz: number, t: number, len: number, wave: OscillatorType, gain: number) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = wave;
  o.frequency.value = hz;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + len + 0.02);
}

/** Plays the tune on a loop; returns its stop. Null when there is no sound yet (before a tap). */
export function startKitMusic(theme: KitTheme): (() => void) | null {
  const ctx = audioContext();
  const out = bus('music');
  if (!ctx || !out) return null;
  const master = ctx.createGain();
  master.gain.value = theme.level ?? 0.5;
  master.connect(out);
  const step = 60 / theme.bpm / 2;
  let i = 0;
  let at = ctx.currentTime + 0.1;
  const tick = () => {
    if (ctx.state === 'suspended') void ctx.resume();
    while (at < ctx.currentTime + 0.25) {
      const l = theme.lead[i % theme.lead.length];
      const b = theme.bass[i % theme.bass.length];
      if (l != null) note(ctx, master, midiHz(l), at, step * 0.9, theme.leadWave ?? 'triangle', 0.16);
      if (b != null) note(ctx, master, midiHz(b), at, step * 1.8, theme.bassWave ?? 'sine', 0.22);
      i++;
      at += step;
    }
  };
  tick();
  const id = setInterval(tick, 60);
  return () => {
    clearInterval(id);
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    setTimeout(() => master.disconnect(), 400);
  };
}

/** The game's music while `playing` and the "Nhạc" switch is on. */
export function useKitMusic(theme: KitTheme | null, playing: boolean) {
  const { music, classMuted } = useSoundSwitches();
  useEffect(() => {
    if (!theme || !playing || !music || classMuted) return;
    return startKitMusic(theme) ?? undefined;
  }, [theme, playing, music, classMuted]);
}
