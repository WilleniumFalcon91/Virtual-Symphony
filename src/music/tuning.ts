import { hashString } from "./humanize";
import type { InstrumentKind, Note, Part, Score } from "./types";

/**
 * Tuning before the concert. The oboe (or, without one, the harpsichord, or
 * the leader of the first violins) sounds an A; the orchestra joins on its
 * own A, then the strings check their open fifths and a few winds warm up.
 * Quiet, unhurried, overlapping, as in a real hall.
 */

const A: Record<InstrumentKind, number> = {
  violin: 69,
  viola: 69,
  cello: 57,
  contrabass: 45,
  flute: 81,
  oboe: 69,
  clarinet: 69,
  bassoon: 57,
  horn: 57,
  trumpet: 69,
  trombone: 57,
  tuba: 45,
  timpani: 45,
  harpsichord: 69,
};

/** Adjacent open strings, as played in fifths while tuning. */
const FIFTHS: Partial<Record<InstrumentKind, [number, number][]>> = {
  violin: [[69, 76], [62, 69], [55, 62]],
  viola: [[62, 69], [55, 62], [48, 55]],
  cello: [[50, 57], [43, 50], [36, 43]],
  contrabass: [[38, 43], [33, 38]],
};

const WARMUP: Partial<Record<InstrumentKind, number[]>> = {
  flute: [81, 83, 85, 86, 88, 86, 85],
  clarinet: [57, 61, 64, 69, 64, 61],
  horn: [53, 57, 60, 57],
  trumpet: [64, 69, 73, 76],
};

export function tuningScore(score: Score): Score {
  let seed = hashString(score.id + ":tuning");
  const rand = () => ((seed = (Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296);
  const leaderId = score.parts.find((p) => p.instrument === "oboe")?.id ?? score.parts.find((p) => p.instrument === "harpsichord")?.id ?? score.parts.find((p) => p.instrument === "violin")?.id;

  const parts: Part[] = score.parts.map((p) => {
    const notes: Note[] = [];
    const k = p.instrument;
    if (p.id === leaderId) {
      if (k === "harpsichord") for (let b = 0; b < 4; b += 1) notes.push({ midi: A[k], start: b, dur: 0.9, vel: 0.42 });
      else notes.push({ midi: A[k], start: 0, dur: 4.2, vel: 0.42 });
    }
    if (k === "harpsichord" || p.id === leaderId) return { ...p, technique: undefined, notes };
    const enter = 2.6 + rand() * 1.4;
    if (k === "timpani") {
      // A couple of quiet taps, checking the pitch.
      notes.push({ midi: A[k], start: enter + 1, dur: 0.5, vel: 0.12 }, { midi: A[k], start: enter + 2.2, dur: 0.5, vel: 0.1 });
      return { ...p, notes };
    }
    notes.push({ midi: A[k], start: enter, dur: 3 + rand(), vel: 0.26 + rand() * 0.1 });
    let at = enter + 4.3 + rand() * 0.8;
    const fifths = FIFTHS[k];
    if (fifths) {
      for (const [lo, hi] of fifths.slice(0, 2 + Math.floor(rand() * 2))) {
        const dur = 1.4 + rand() * 0.8;
        notes.push({ midi: lo, start: at, dur, vel: 0.24, slur: 0 }, { midi: hi, start: at, dur, vel: 0.24 });
        at += dur + 0.25 + rand() * 0.4;
      }
    } else if (WARMUP[k] && rand() < 0.8) {
      const run = WARMUP[k]!;
      run.forEach((m, i) => notes.push({ midi: m, start: at + i * 0.22, dur: 0.24, vel: 0.2 }));
    }
    return { ...p, technique: undefined, notes: notes.map(({ slur, ...n }) => (slur ? { ...n, slur } : n)) };
  });

  const end = Math.max(6, ...parts.flatMap((p) => p.notes.map((n) => n.start + n.dur)));
  return {
    ...score,
    id: `${score.id}:tuning`,
    tempo: [{ beat: 0, bpm: 60 }],
    meter: [{ beat: 0, beatsPerBar: 4 }],
    annotations: [],
    lengthBeats: end,
    parts,
  };
}
