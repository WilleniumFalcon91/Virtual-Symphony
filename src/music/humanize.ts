import { barPosition } from "./meter";
import { TempoMap } from "./tempo";
import type { InstrumentKind, Note, Part, Score, TempoPoint } from "./types";

/**
 * Interpretation: how a real orchestra turns written notes into music.
 *
 * - Phrasing: each phrase swells toward its high point (a little past the
 *   middle) and relaxes at its close; the last note is placed gently.
 * - Metre: downbeats lean slightly, off-beat semiquavers lighten.
 * - Breath: the tempo eases a few percent into the end of each melodic
 *   phrase and recovers as the next begins (applied to everyone, so the
 *   ensemble breathes together and the conductor's beat follows).
 * - Ensemble: sections sit a few milliseconds apart (low strings speak a
 *   touch late, plucked and struck instruments a touch early), each note
 *   varies by a few milliseconds, and harpsichord chords are rolled.
 *
 * Everything is seeded from the score id, so a piece is played the same way
 * every time and sound and animation (which read the same timeline) agree.
 */

export interface Interpretation {
  tempo: TempoPoint[];
  parts: Part[];
  /** Beats where the melody's phrases begin (for camera cuts). */
  phraseStarts: number[];
}

/** mulberry32: a small seeded PRNG. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Split a part's notes into phrases: at rests, after long held notes, and at most every four bars. */
export function phrases(notes: Note[], meter: Score["meter"]): Note[][] {
  const sorted = [...notes].sort((a, b) => a.start - b.start || a.midi - b.midi);
  const out: Note[][] = [];
  let cur: Note[] = [];
  let phraseStart = 0;
  for (let i = 0; i < sorted.length; i++) {
    const n = sorted[i];
    const prev = cur[cur.length - 1];
    if (prev && n.start > prev.start + 1e-6) {
      const prevEnd = Math.max(...cur.filter((c) => Math.abs(c.start - prev.start) < 1e-6).map((c) => c.start + c.dur));
      const rest = n.start - prevEnd >= 0.45;
      const held = prev.dur >= 2 && n.start >= prevEnd - 0.01;
      const pos = barPosition(meter, n.start);
      const long = n.start - phraseStart >= 4 * pos.beatsPerBar && pos.beatInBar < 1e-6;
      if (rest || held || long) {
        out.push(cur);
        cur = [];
      }
    }
    if (!cur.length) phraseStart = n.start;
    cur.push(n);
  }
  if (cur.length) out.push(cur);
  return out;
}

/** The part carrying the tune: a soloist, the first violins, or the highest-sounding part. */
export function melodyPart(score: Score): Part | undefined {
  const byId = (id: string) => score.parts.find((p) => p.id === id && p.notes.length);
  if (byId("solo")) return byId("solo");
  if (byId("vln1")) return byId("vln1");
  const tuned = score.parts.filter((p) => p.notes.length && p.instrument !== "timpani" && p.instrument !== "harpsichord");
  const mean = (p: Part) => p.notes.reduce((a, n) => a + n.midi, 0) / p.notes.length;
  return tuned.sort((a, b) => mean(b) - mean(a))[0];
}

/** Swell to ~62% of the phrase, then relax: 0 at the edges, 1 at the peak. */
function arch(x: number): number {
  const peak = 0.62;
  return x < peak ? Math.sin((Math.PI / 2) * (x / peak)) : Math.cos((Math.PI / 2) * ((x - peak) / (1 - peak)));
}

function shapeDynamics(part: Part, score: Score, rand: () => number): Part {
  const out: Note[] = [];
  for (const phrase of phrases(part.notes, score.meter)) {
    const p0 = phrase[0].start;
    const last = phrase[phrase.length - 1];
    const p1 = Math.max(...phrase.map((n) => n.start + n.dur));
    const shaped = phrase.length >= 3 && p1 - p0 >= 2;
    for (const n of phrase) {
      let g = 1;
      if (shaped) g *= 0.9 + 0.2 * arch((n.start - p0) / (p1 - p0));
      if (shaped && n.start === last.start) g *= 0.94;
      const pos = barPosition(score.meter, n.start);
      const pulse = pos.pulse;
      const inBeat = pos.beatInBar % pulse;
      if (pos.beatInBar < 1e-6) g *= 1.05;
      else if (inBeat < 1e-6) g *= 1.015;
      else if (Math.abs((inBeat * 4) % 1) < 1e-6 && n.dur <= 0.25 + 1e-6) g *= 0.97;
      g *= 1 + (rand() - 0.5) * 0.05;
      out.push({ ...n, vel: Math.max(0.04, Math.min(1, n.vel * g)) });
    }
  }
  return { ...part, notes: out };
}

/** Phrases long enough to breathe after: at least two bars (short fragments join the next). */
function sentences(melody: Note[][], score: Score): Note[][] {
  const bar = score.meter[0]?.beatsPerBar ?? 4;
  const out: Note[][] = [];
  let acc: Note[] = [];
  for (const ph of melody) {
    acc = acc.concat(ph);
    const span = Math.max(...acc.map((n) => n.start + n.dur)) - acc[0].start;
    if (span >= 2 * bar) {
      out.push(acc);
      acc = [];
    }
  }
  if (acc.length) out.push(acc);
  return out;
}

/** A breath into each melodic phrase ending: tempo eases by `depth`, then recovers. */
function breathe(score: Score, melody: Note[][]): TempoPoint[] {
  const base = new TempoMap(score.tempo);
  const end = score.lengthBeats;
  const dips: number[] = [];
  for (const phrase of sentences(melody, score)) {
    const e = Math.max(...phrase.map((n) => n.start + n.dur));
    if (e < 2 || e > end - 8) continue;
    if (dips.length && e - dips[dips.length - 1] < 6) continue;
    dips.push(e);
  }
  if (!dips.length) return score.tempo;
  // Slow music breathes more freely than fast.
  const bpm = score.tempo[0]?.bpm ?? 90;
  const depth = 0.05 * Math.min(1, Math.max(0.45, 80 / bpm));
  const factor = (b: number) => {
    let f = 1;
    for (const e of dips) {
      if (b <= e - 1.5 || b >= e + 0.35) continue;
      const w = b < e - 0.25 ? (b - (e - 1.5)) / 1.25 : 1 - (b - (e - 0.25)) / 0.6;
      f *= 1 - depth * Math.max(0, Math.min(1, w));
    }
    return f;
  };
  const beats = new Set<number>(score.tempo.map((p) => p.beat));
  for (const e of dips) for (const b of [e - 1.5, e - 0.25, e + 0.35]) beats.add(Math.round(b * 1000) / 1000);
  // Keep original step changes exact: sample just before and at each original point.
  return [...beats]
    .filter((b) => b >= 0 && b <= end + 8)
    .sort((a, b) => a - b)
    .map((beat) => {
      const original = score.tempo.find((p) => Math.abs(p.beat - beat) < 1e-9);
      return { beat, bpm: (original ? original.bpm : base.bpmAt(beat)) * factor(beat) };
    });
}

export function interpret(score: Score): Interpretation {
  const rand = rng(hashString(score.id));
  const melody = melodyPart(score);
  const melodyPhrases = melody ? phrases(melody.notes, score.meter) : [];
  return {
    tempo: breathe(score, melodyPhrases),
    parts: score.parts.map((p) => (p.instrument === "timpani" ? p : shapeDynamics(p, score, rand))),
    phraseStarts: sentences(melodyPhrases, score).map((ph) => ph[0].start),
  };
}

/** Each section's typical placement against the beat, in seconds. */
const SECTION_LAG: Partial<Record<InstrumentKind, number>> = {
  violin: 0.004,
  viola: 0.006,
  cello: 0.008,
  contrabass: 0.012,
  harpsichord: -0.006,
  timpani: -0.004,
  horn: 0.006,
  tuba: 0.008,
};

/**
 * Onset offsets (seconds) for a part's notes, which must be sorted by start.
 * Notes struck together share an offset; harpsichord chords roll upward.
 */
export function onsetOffsets(part: Part, notes: Note[], secOf: (beat: number) => number): number[] {
  const rand = rng(hashString(part.id) ^ notes.length);
  const lag = SECTION_LAG[part.instrument] ?? 0;
  const out = new Array<number>(notes.length);
  let i = 0;
  while (i < notes.length) {
    let j = i;
    while (j + 1 < notes.length && Math.abs(notes[j + 1].start - notes[i].start) < 1e-6) j++;
    // Roughly normal, ±~6 ms; quick notes stay tighter so runs stay clean.
    const g = (rand() + rand() + rand() - 1.5) * 0.008;
    const quick = secOf(notes[i].start + notes[i].dur) - secOf(notes[i].start) < 0.16;
    const base = lag + (quick ? g * 0.4 : g);
    const roll = part.instrument === "harpsichord" && j - i >= 2 && notes[i].dur >= 0.5;
    const chord = notes.slice(i, j + 1).map((n, k) => ({ n, k })).sort((a, b) => a.n.midi - b.n.midi);
    chord.forEach(({ k }, rank) => (out[i + k] = base + (roll ? rank * 0.014 : 0)));
    i = j + 1;
  }
  return out;
}
