import { midi } from "./theory";
import type { Note } from "./types";

/**
 * A small arranging toolkit: chord symbols, melody transcription and
 * nearest-note voice leading. It is the seed of the composition engine:
 * given a harmonic plan, it writes idiomatic accompaniment parts that move
 * smoothly from chord to chord within each instrument's range.
 */

const PC: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };

export type Quality = "maj" | "min" | "7" | "dim";

export interface Chord {
  start: number;
  dur: number;
  root: number; // pitch class
  quality: Quality;
}

const INTERVALS: Record<Quality, number[]> = { maj: [0, 4, 7], min: [0, 3, 7], "7": [0, 4, 7, 10], dim: [0, 3, 6] };

export function chordTones(c: Chord): number[] {
  return INTERVALS[c.quality].map((i) => (c.root + i) % 12);
}

/**
 * Parse a compact chord chart. Each token is a chord lasting `beatsEach`
 * beats ("D", "Bm", "A7"); "." repeats the previous chord.
 */
export function chart(start: number, beatsEach: number, tokens: string): Chord[] {
  const out: Chord[] = [];
  let beat = start;
  for (const tok of tokens.trim().split(/\s+/)) {
    const prev = out[out.length - 1];
    if (tok === "." && prev) {
      prev.dur += beatsEach;
    } else {
      const m = /^([A-G](?:#|b)?)(m|7)?$/.exec(tok);
      if (!m) throw new Error(`Bad chord: ${tok}`);
      out.push({ start: beat, dur: beatsEach, root: PC[m[1]], quality: m[2] === "m" ? "min" : m[2] === "7" ? "7" : "maj" });
    }
    beat += beatsEach;
  }
  return out;
}

export type Cell = [name: string, beats: number];

/** Melody from [note, beats] cells ("r" = rest), with transposition and accents. */
export function tune(start: number, cells: Cell[], opts: { transpose?: number; vel?: number; legato?: number } = {}): Note[] {
  const { transpose = 0, vel = 0.7, legato = 0.98 } = opts;
  const out: Note[] = [];
  let beat = start;
  for (const [name, dur] of cells) {
    if (name !== "r") {
      const strong = Math.abs(beat - Math.round(beat)) < 1e-6 ? 0.05 : 0;
      out.push({ midi: midi(name) + transpose, start: beat, dur: dur * legato, vel: Math.min(1, vel + strong) });
    }
    beat += dur;
  }
  return out;
}

export function cellsLength(cells: Cell[]): number {
  return cells.reduce((a, [, d]) => a + d, 0);
}

interface VoiceOpts {
  /** Lowest and highest MIDI note. */
  range: [string, string];
  /** Notes per chord-beat: a number of beats per attack, or "hold" for one per chord. */
  rhythm?: number | "hold";
  vel?: number;
  /** Shorten each note to this fraction (detached playing). */
  legato?: number;
  /** Velocity ramp across the passage: [from, to]. */
  ramp?: [number, number];
}

function attacks(c: Chord, rhythm: number | "hold"): [number, number][] {
  if (rhythm === "hold") return [[c.start, c.dur]];
  const out: [number, number][] = [];
  for (let b = c.start; b < c.start + c.dur - 1e-6; b += rhythm) out.push([b, Math.min(rhythm, c.start + c.dur - b)]);
  return out;
}

function velAt(opts: VoiceOpts, beat: number, start: number, end: number) {
  const base = opts.vel ?? 0.6;
  if (!opts.ramp) return base;
  const f = Math.min(1, Math.max(0, (beat - start) / Math.max(1e-6, end - start)));
  return opts.ramp[0] + (opts.ramp[1] - opts.ramp[0]) * f;
}

/**
 * Upper-structure voices: `voices` simultaneous notes per attack, each moving
 * to the nearest chord tone (no two voices on the same note), preferring to
 * cover the third and fifth.
 */
export function pad(chords: Chord[], voices: number, opts: VoiceOpts): Note[] {
  const [lo, hi] = [midi(opts.range[0]), midi(opts.range[1])];
  const out: Note[] = [];
  let prev = Array.from({ length: voices }, (_, i) => lo + ((hi - lo) * (i + 1)) / (voices + 1));
  const start = chords[0]?.start ?? 0;
  const end = chords.length ? chords[chords.length - 1].start + chords[chords.length - 1].dur : 0;
  for (const c of chords) {
    const pcs = chordTones(c);
    const cands: number[] = [];
    for (let m = lo; m <= hi; m++) if (pcs.includes(m % 12)) cands.push(m);
    const chosen: number[] = [];
    // Voice from the top down so the upper voice leads.
    const order = prev.map((p, i) => [p, i] as const).sort((a, b) => b[0] - a[0]);
    const next = [...prev];
    for (const [p, i] of order) {
      const ranked = [...cands].sort((a, b) => {
        // Penalise doubling a pitch class already used when voices are few.
        const dup = (x: number) => (chosen.some((y) => y % 12 === x % 12) && voices <= pcs.length ? 3 : 0);
        return Math.abs(a - p) + dup(a) - (Math.abs(b - p) + dup(b));
      });
      const pick = ranked.find((m) => !chosen.includes(m)) ?? ranked[0];
      chosen.push(pick);
      next[i] = pick;
    }
    prev = next;
    for (const [b, d] of attacks(c, opts.rhythm ?? "hold")) {
      for (const m of chosen) out.push({ midi: m, start: b, dur: d * (opts.legato ?? 0.96), vel: velAt(opts, b, start, end) });
    }
  }
  return out;
}

/** Bass line on chord roots, choosing the octave nearest the previous note. */
export function bass(chords: Chord[], opts: VoiceOpts): Note[] {
  const [lo, hi] = [midi(opts.range[0]), midi(opts.range[1])];
  const out: Note[] = [];
  let prev = lo + 5;
  const start = chords[0]?.start ?? 0;
  const end = chords.length ? chords[chords.length - 1].start + chords[chords.length - 1].dur : 0;
  for (const c of chords) {
    const cands: number[] = [];
    for (let m = lo; m <= hi; m++) if (m % 12 === c.root) cands.push(m);
    const pick = cands.sort((a, b) => Math.abs(a - prev) - Math.abs(b - prev))[0] ?? prev;
    prev = pick;
    for (const [b, d] of attacks(c, opts.rhythm ?? "hold")) out.push({ midi: pick, start: b, dur: d * (opts.legato ?? 0.94), vel: velAt(opts, b, start, end) });
  }
  return out;
}

/** Chords restricted to a beat window (clipped). */
export function slice(chords: Chord[], from: number, to: number): Chord[] {
  return chords
    .filter((c) => c.start < to && c.start + c.dur > from)
    .map((c) => {
      const s = Math.max(c.start, from);
      return { ...c, start: s, dur: Math.min(c.start + c.dur, to) - s };
    });
}

/** Timpani roll: rapid alternating strokes with a dynamic swell. */
export function roll(note: string, start: number, beats: number, from: number, to: number, rate = 0.25): Note[] {
  const out: Note[] = [];
  const n = Math.round(beats / rate);
  for (let i = 0; i < n; i++) out.push({ midi: midi(note), start: start + i * rate, dur: rate, vel: from + ((to - from) * i) / Math.max(1, n - 1) });
  return out;
}

export function hit(note: string, beat: number, vel: number, dur = 1): Note {
  return { midi: midi(note), start: beat, dur, vel };
}
