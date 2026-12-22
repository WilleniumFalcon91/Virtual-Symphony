import { interpret, onsetOffsets } from "./humanize";
import { TempoMap } from "./tempo";
import type { InstrumentKind, Part, Score } from "./types";

/** A note resolved to clock time. */
export interface TimedNote {
  midi: number;
  vel: number;
  t0: number;
  t1: number;
}

/** One bow stroke: possibly several slurred notes. */
export interface Stroke {
  t0: number;
  t1: number;
  /** +1 down-bow (frog → tip), −1 up-bow. */
  dir: 1 | -1;
  vel: number;
}

export interface PartTimeline {
  part: Part;
  /** Plucked (pizzicato) rather than bowed. */
  pizz: boolean;
  notes: TimedNote[];
  strokes: Stroke[];
  lowest: number;
  highest: number;
}

/**
 * The score resolved to seconds. The audio engine and every animated
 * musician read from this single source, so sound and motion can't drift.
 */
export class Performance {
  readonly tempo: TempoMap;
  readonly duration: number;
  readonly parts: Map<string, PartTimeline> = new Map();
  /** Seconds where the melody's phrases begin. */
  readonly phraseStarts: number[];
  private humanize: boolean;
  private envelope: Float32Array;

  /**
   * `humanize` (default on) plays the score as an orchestra would: shaped
   * phrases, breathing tempo, a living ensemble (see humanize.ts).
   */
  constructor(
    readonly score: Score,
    opts: { humanize?: boolean; tail?: number } = {},
  ) {
    this.humanize = opts.humanize ?? true;
    const played = this.humanize ? interpret(score) : { tempo: score.tempo, parts: score.parts, phraseStarts: [] };
    this.tempo = new TempoMap(played.tempo);
    this.duration = this.tempo.beatToSec(score.lengthBeats) + (opts.tail ?? 2.5); // let the hall ring
    for (const part of played.parts) this.parts.set(part.id, this.resolve(part));
    this.phraseStarts = played.phraseStarts.map((b) => this.tempo.beatToSec(b));
    this.envelope = this.buildEnvelope();
  }

  private resolve(part: Part): PartTimeline {
    const sorted = [...part.notes].sort((a, b) => a.start - b.start || a.midi - b.midi);
    const sec = (b: number) => this.tempo.beatToSec(b);
    const offsets = this.humanize ? onsetOffsets(part, sorted, sec) : sorted.map(() => 0);
    const pairs = sorted.map((n, i) => {
      const t0 = Math.max(0, sec(n.start) + offsets[i]);
      const t1 = Math.max(t0 + 0.03, sec(n.start + n.dur) + offsets[i]);
      return { n, tn: { midi: n.midi, vel: n.vel, t0, t1 } as TimedNote };
    });
    pairs.sort((a, b) => a.tn.t0 - b.tn.t0);
    sorted.splice(0, sorted.length, ...pairs.map((p) => p.n));
    const notes: TimedNote[] = pairs.map((p) => p.tn);

    // Bowing: slurred notes share a stroke; strokes alternate direction,
    // and the first stroke after a rest is always a down-bow.
    const strokes: Stroke[] = [];
    let dir: 1 | -1 = 1;
    for (let i = 0; i < sorted.length; i++) {
      const n = sorted[i];
      const tn = notes[i];
      const prev = strokes[strokes.length - 1];
      const prevNote = sorted[i - 1];
      if (prev && n.slur !== undefined && prevNote?.slur === n.slur) {
        prev.t1 = tn.t1;
        continue;
      }
      if (prev && tn.t0 - prev.t1 > 0.6) dir = 1;
      else if (prev) dir = prev.dir === 1 ? -1 : 1;
      strokes.push({ t0: tn.t0, t1: tn.t1, dir, vel: tn.vel });
    }

    const pitches = notes.map((n) => n.midi);
    return {
      part,
      pizz: part.technique === "pizz",
      notes,
      strokes,
      lowest: Math.min(...pitches),
      highest: Math.max(...pitches),
    };
  }

  /** Index of the last element whose t0 ≤ t, or −1. */
  static lastStarted<T extends { t0: number }>(items: T[], t: number): number {
    let lo = 0;
    let hi = items.length - 1;
    let ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (items[mid].t0 <= t) {
        ans = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return ans;
  }

  /** Loudness of the whole orchestra at time t, 0–1, smoothed like a listener's ear. */
  loudness(t: number): number {
    const i = Math.max(0, Math.min(this.envelope.length - 1, Math.floor(t * Performance.ENV_RATE)));
    return this.envelope[i] ?? 0;
  }

  private static ENV_RATE = 20;

  private buildEnvelope(): Float32Array {
    const rate = Performance.ENV_RATE;
    const n = Math.ceil(this.duration * rate) + 1;
    const raw = new Float32Array(n);
    const weight: Partial<Record<InstrumentKind, number>> = { violin: 1.3, viola: 1.2, cello: 1.2, contrabass: 1, harpsichord: 0.5, timpani: 0.9 };
    for (const tl of this.parts.values()) {
      const w = weight[tl.part.instrument] ?? 1;
      for (const note of tl.notes) {
        const a = Math.floor(note.t0 * rate);
        const b = Math.min(n - 1, Math.ceil(Math.min(note.t1, note.t0 + 3) * rate));
        for (let i = a; i <= b; i++) raw[i] += note.vel * w;
      }
    }
    const sorted = [...raw].sort((x, y) => x - y);
    const ref = (sorted[Math.floor(sorted.length * 0.99)] || 1) * 1.05;
    // Fast to rise, slow to fall.
    const out = new Float32Array(n);
    let level = 0;
    for (let i = 0; i < n; i++) {
      const target = Math.min(1, raw[i] / ref);
      level += (target - level) * (target > level ? 0.25 : 0.04);
      out[i] = level;
    }
    return out;
  }

  /** How busy a part is around time t (0–1). Drives the "follow the melody" camera. */
  activity(partId: string, t: number, window = 1.5): number {
    const tl = this.parts.get(partId);
    if (!tl) return 0;
    let i = Math.max(0, Performance.lastStarted(tl.notes, t - 0.1));
    let count = 0;
    let vel = 0;
    for (; i < tl.notes.length && tl.notes[i].t0 < t + window; i++) {
      if (tl.notes[i].t1 < t) continue;
      count++;
      vel += tl.notes[i].vel;
    }
    return count ? Math.min(1, (count / 8) * 0.6 + (vel / count) * 0.4) : 0;
  }
}
