import type { TempoPoint } from "./types";

interface Segment {
  beat0: number;
  sec0: number;
  bpm0: number;
  /** d(bpm)/d(beat) */
  k: number;
}

/**
 * Converts between musical time (beats) and clock time (seconds) for a
 * piecewise-linear tempo curve, analytically (no accumulation drift).
 */
export class TempoMap {
  private segs: Segment[] = [];

  constructor(points: TempoPoint[]) {
    const pts = [...points].sort((a, b) => a.beat - b.beat);
    let sec = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const next = pts[i + 1];
      const k = next ? (next.bpm - p.bpm) / (next.beat - p.beat) : 0;
      this.segs.push({ beat0: p.beat, sec0: sec, bpm0: p.bpm, k });
      if (next) sec += segSeconds(p.bpm, k, next.beat - p.beat);
    }
  }

  private segForBeat(beat: number): Segment {
    let s = this.segs[0];
    for (const seg of this.segs) if (seg.beat0 <= beat) s = seg;
    return s;
  }

  private segForSec(sec: number): Segment {
    let s = this.segs[0];
    for (const seg of this.segs) if (seg.sec0 <= sec) s = seg;
    return s;
  }

  beatToSec(beat: number): number {
    const s = this.segForBeat(beat);
    return s.sec0 + segSeconds(s.bpm0, s.k, beat - s.beat0);
  }

  secToBeat(sec: number): number {
    const s = this.segForSec(sec);
    const t = sec - s.sec0;
    if (Math.abs(s.k) < 1e-9) return s.beat0 + (t * s.bpm0) / 60;
    return s.beat0 + (s.bpm0 * (Math.exp((s.k * t) / 60) - 1)) / s.k;
  }

  bpmAt(beat: number): number {
    const s = this.segForBeat(beat);
    return s.bpm0 + s.k * (beat - s.beat0);
  }
}

/** ∫ 60 / (bpm0 + k·x) dx from 0 to beats. */
function segSeconds(bpm0: number, k: number, beats: number): number {
  if (Math.abs(k) < 1e-9) return (beats * 60) / bpm0;
  return (60 / k) * Math.log((bpm0 + k * beats) / bpm0);
}
