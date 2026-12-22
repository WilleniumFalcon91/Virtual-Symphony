import { TempoMap } from "./tempo";
import type { Part, Score } from "./types";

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

  constructor(readonly score: Score) {
    this.tempo = new TempoMap(score.tempo);
    this.duration = this.tempo.beatToSec(score.lengthBeats) + 2.5; // let the hall ring
    for (const part of score.parts) this.parts.set(part.id, this.resolve(part));
  }

  private resolve(part: Part): PartTimeline {
    const sorted = [...part.notes].sort((a, b) => a.start - b.start);
    const notes: TimedNote[] = sorted.map((n) => ({
      midi: n.midi,
      vel: n.vel,
      t0: this.tempo.beatToSec(n.start),
      t1: this.tempo.beatToSec(n.start + n.dur),
    }));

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
