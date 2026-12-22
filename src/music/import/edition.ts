import { chordTones, pad, type Chord, type Quality } from "../arrange";
import { noteName } from "../theory";
import type { Annotation, MeterPoint, Note, Part, Score, TempoPoint } from "../types";
import type { MidiFile, MidiTrack } from "./midi";

/**
 * Editions: imported scores stored as compact JSON (written by
 * scripts/import-scores.mjs) and the tools that build them.
 */

export interface EditionPart {
  id: string;
  name: string;
  instrument: Part["instrument"];
  technique?: Part["technique"];
  /** Flattened [midi, start, dur, vel×100, slur] per note (slur 0 = none). */
  notes: number[];
}

export interface Edition {
  id: string;
  /** Where the notes came from, and the licence of this data. */
  source: string;
  licence: string;
  meter: MeterPoint[];
  tempo: TempoPoint[];
  lengthBeats: number;
  parts: EditionPart[];
  annotations: Annotation[];
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;

export function packNotes(notes: Note[]): number[] {
  return notes.flatMap((n) => [n.midi, r3(n.start), r3(n.dur), Math.round(n.vel * 100), n.slur ?? 0]);
}

export function unpackNotes(a: number[]): Note[] {
  const out: Note[] = [];
  for (let i = 0; i < a.length; i += 5) {
    const n: Note = { midi: a[i], start: a[i + 1], dur: a[i + 2], vel: a[i + 3] / 100 };
    if (a[i + 4]) n.slur = a[i + 4];
    out.push(n);
  }
  return out;
}

/** A playable Score from an edition and its catalogue details. */
export function editionScore(ed: Edition, meta: Omit<Score, "id" | "meter" | "tempo" | "parts" | "annotations" | "lengthBeats">): Score {
  return {
    ...meta,
    id: ed.id,
    meter: ed.meter,
    tempo: ed.tempo,
    lengthBeats: ed.lengthBeats,
    annotations: ed.annotations,
    parts: ed.parts.map((p) => ({ id: p.id, name: p.name, instrument: p.instrument, ...(p.technique ? { technique: p.technique } : {}), notes: unpackNotes(p.notes) })),
  };
}

// --- Building editions --------------------------------------------------------

/**
 * Notes of a MIDI track in quarter-note beats, snapped to a grid. Some
 * engravers' MIDI output offsets a whole track by a few ticks; that offset
 * is detected and removed first.
 */
export function trackNotes(midi: MidiFile, track: MidiTrack, gridPerBeat = 24): Note[] {
  const g = midi.ppq / gridPerBeat;
  // Most notes start on an eighth-note boundary; a consistent remainder of up
  // to a 32nd is a performance offset, not rhythm.
  const unit = midi.ppq / 2;
  const votes = new Map<number, number>();
  for (const n of track.notes) {
    const r = n.tick % unit;
    votes.set(r, (votes.get(r) ?? 0) + 1);
  }
  const mode = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  const offset = mode <= midi.ppq / 8 ? mode : mode >= unit - midi.ppq / 8 ? mode - unit : 0;
  return track.notes.map((n) => {
    const start = Math.round((n.tick - offset) / g) / gridPerBeat;
    const end = Math.round((n.tick + n.durTicks - offset) / g) / gridPerBeat;
    const dur = Math.max(1 / gridPerBeat, end - start);
    return { midi: n.midi, start, dur, vel: n.vel / 127 };
  });
}

/** The time signatures of a MIDI file, in beats (compound metres get a dotted-quarter pulse). */
export function midiMeter(midi: MidiFile): MeterPoint[] {
  const sigs = midi.timeSigs.length ? midi.timeSigs : [{ tick: 0, num: 4, den: 4 }];
  return sigs.map((s) => {
    const beatsPerBar = (s.num * 4) / s.den;
    const compound = s.den === 8 && s.num % 3 === 0 && s.num > 3;
    return { beat: s.tick / midi.ppq, beatsPerBar, ...(compound ? { pulse: 1.5 } : {}) };
  });
}

/** Tempo changes as tempo points (steps, not ramps). */
export function midiTempo(midi: MidiFile, scale = 1): TempoPoint[] {
  const out: TempoPoint[] = [];
  const tempos = midi.tempos.length ? midi.tempos : [{ tick: 0, usPerQuarter: 500000 }];
  for (const t of tempos) {
    const beat = t.tick / midi.ppq;
    const bpm = (60e6 / t.usPerQuarter) * scale;
    const prev = out[out.length - 1];
    if (prev && beat > prev.beat) out.push({ beat: beat - 0.01, bpm: prev.bpm }); // hold, then step
    if (prev && Math.abs(prev.beat - beat) < 1e-6) prev.bpm = bpm;
    else out.push({ beat, bpm });
  }
  return out;
}

/** Copy notes an octave (or more) away, folding any outside `range` back in. */
export function double(notes: Note[], semitones: number, range: [number, number]): Note[] {
  return notes.map((n) => {
    let m = n.midi + semitones;
    while (m < range[0]) m += 12;
    while (m > range[1]) m -= 12;
    return { ...n, midi: m };
  });
}

/** Scale velocities so the loudest note of the set reaches `peak`. */
export function normalise(notes: Note[], peak = 0.85): Note[] {
  const max = Math.max(...notes.map((n) => n.vel));
  return notes.map((n) => ({ ...n, vel: Math.min(1, (n.vel / max) * peak) }));
}

/** Slur stepwise runs of short notes, beat by beat, as string players usually would. */
export function inferSlurs(notes: Note[], maxBeat = 1): Note[] {
  let id = 0;
  const out = notes.map((n) => ({ ...n }));
  let group: Note[] = [];
  const flush = () => {
    if (group.length >= 2) {
      id++;
      for (const n of group) n.slur = id;
    }
    group = [];
  };
  for (const n of out) {
    const prev = group[group.length - 1];
    const sameBeat = prev && Math.floor(prev.start / maxBeat + 1e-6) === Math.floor(n.start / maxBeat + 1e-6);
    const step = prev && Math.abs(prev.midi - n.midi) <= 2 && prev.midi !== n.midi;
    const joined = prev && Math.abs(prev.start + prev.dur - n.start) < 0.02;
    if (!(sameBeat && step && joined) || n.dur >= 1) flush();
    if (n.dur < 1) group.push(n);
  }
  flush();
  return out;
}

// --- Continuo ------------------------------------------------------------------

const TEMPLATES: [Quality, number[]][] = [
  ["maj", [0, 4, 7]],
  ["min", [0, 3, 7]],
  ["7", [0, 4, 7, 10]],
  ["dim", [0, 3, 6]],
];

/**
 * Harmonic analysis: the best-fitting triad (or dominant seventh) in each
 * window, weighted by how long each pitch class sounds, favouring chords
 * whose root or third is in the bass.
 */
export function analyseHarmony(parts: Note[][], bass: Note[], lengthBeats: number, window: number): Chord[] {
  const chords: Chord[] = [];
  // Key context: how much each pitch class sounds in the surrounding bars, so a
  // window with little evidence (a bare bass note) still gets a chord in the key.
  const all = parts.flat();
  const context = (b: number) => {
    const w = new Array(12).fill(0);
    const span = Math.max(8, window * 8);
    for (const n of all) {
      const o = Math.min(b + span, n.start + n.dur) - Math.max(b - span, n.start);
      if (o > 0) w[n.midi % 12] += o;
    }
    const max = Math.max(...w, 1e-9);
    return w.map((x) => x / max);
  };
  for (let b = 0; b < lengthBeats - 1e-6; b += window) {
    const e = Math.min(lengthBeats, b + window);
    const weight = new Array(12).fill(0);
    let total = 0;
    for (const notes of parts)
      for (const n of notes) {
        const o = Math.min(e, n.start + n.dur) - Math.max(b, n.start);
        if (o <= 0) continue;
        // Notes struck at the start of the window count more than passing ones.
        const w = o * (Math.abs(n.start - b) < 1e-6 ? 1.5 : 1);
        weight[n.midi % 12] += w;
        total += w;
      }
    if (total === 0) continue; // everyone rests: no chord
    const sounding = bass.filter((n) => n.start < e && n.start + n.dur > b).sort((x, y) => x.start - y.start || x.midi - y.midi);
    const bassPc = sounding[0] ? sounding[0].midi % 12 : -1;
    const key = context(b);
    let best: Chord | null = null;
    let bestScore = -Infinity;
    for (let root = 0; root < 12; root++)
      for (const [quality, ints] of TEMPLATES) {
        const pcs = ints.map((i) => (root + i) % 12);
        let score = 0;
        for (let pc = 0; pc < 12; pc++) score += pcs.includes(pc) ? weight[pc] : -0.7 * weight[pc];
        // Chord tones foreign to the passage's key are unlikely.
        for (const pc of pcs) score -= total * 0.25 * (1 - key[pc]);
        if (bassPc === root) score += total * 0.35;
        else if (bassPc >= 0 && pcs.includes(bassPc)) score += total * 0.12;
        else if (bassPc >= 0) score -= total * 0.2;
        // Prefer plain triads unless the seventh is really there; diminished only when clear.
        if (quality === "7") score -= total * 0.08;
        if (quality === "dim") score -= total * 0.12;
        if (score > bestScore) {
          bestScore = score;
          best = { start: b, dur: e - b, root, quality };
        }
      }
    const prev = chords[chords.length - 1];
    if (best && prev && prev.root === best.root && prev.quality === best.quality && Math.abs(prev.start + prev.dur - b) < 1e-6) prev.dur += best.dur;
    else if (best) chords.push(best);
  }
  return chords;
}

/**
 * Realise a continuo part for harpsichord: the bass line in the left hand,
 * three-voice chords in the right, voice-led from chord to chord.
 */
export function realiseContinuo(chords: Chord[], bass: Note[], opts: { range?: [number, number]; rhythm?: number | "hold"; vel?: number; bassRange?: [number, number] } = {}): Note[] {
  const [lo, hi] = opts.range ?? [57, 76];
  const right = pad(chords, 3, { range: [noteName(lo), noteName(hi)], rhythm: opts.rhythm ?? "hold", vel: opts.vel ?? 0.45, legato: 0.92 });
  const left = double(bass, 0, opts.bassRange ?? [29, 60]).map((n) => ({ ...n, vel: Math.min(1, n.vel * 0.9) }));
  return [...left, ...right].sort((a, b) => a.start - b.start || a.midi - b.midi);
}

/** Pitch classes of a chord, exported for checks. */
export const chordPcs = chordTones;
