import { Sampler, Versilian, type Smplr } from "smplr";
import SAMPLES from "./samples.json";
import { Performance } from "../music/performance";
import type { InstrumentKind } from "../music/types";
import { sectionCentre } from "../stage/seating";

interface Section {
  partId: string;
  instrument: Smplr;
  panner: PannerNode;
  kind: InstrumentKind;
  pizz: boolean;
  legato: number;
  cursor: number;
}

/**
 * Real orchestral recordings from VSCO 2 Community Edition (CC0): section
 * strings, solo winds and brass, timpani. Trimmed and encoded by
 * scripts/build-samples.mjs; the sampler pitch-shifts between recorded notes.
 */
const VOICES: Record<Exclude<InstrumentKind, "harpsichord">, { volume: number; release: number }> = {
  violin: { volume: 96, release: 0.45 },
  viola: { volume: 94, release: 0.45 },
  cello: { volume: 98, release: 0.45 },
  contrabass: { volume: 92, release: 0.4 },
  flute: { volume: 80, release: 0.3 },
  oboe: { volume: 78, release: 0.25 },
  clarinet: { volume: 80, release: 0.3 },
  bassoon: { volume: 86, release: 0.25 },
  horn: { volume: 88, release: 0.35 },
  trumpet: { volume: 78, release: 0.25 },
  trombone: { volume: 84, release: 0.3 },
  tuba: { volume: 90, release: 0.3 },
  timpani: { volume: 104, release: 1.5 },
};

/** Pizzicato sample sets, by instrument. */
const PIZZ_VOLUME: Partial<Record<InstrumentKind, number>> = { violin: 104, viola: 102, cello: 104, contrabass: 104 };

function makeInstrument(kind: InstrumentKind, ctx: AudioContext, destination: AudioNode, pizz = false): Smplr {
  if (kind === "harpsichord") return Versilian(ctx, { instrument: "Chordophones/Zithers/Harpsichord, Flemish - 8'", destination, volume: 78 });
  if (pizz && PIZZ_VOLUME[kind]) {
    const files = (SAMPLES as Record<string, Record<string, string>>)[`${kind}-pizz`];
    const buffers = Object.fromEntries(Object.entries(files).map(([note, url]) => [note, import.meta.env.BASE_URL + url]));
    return Sampler(ctx, { buffers, destination, volume: PIZZ_VOLUME[kind], decayTime: 0.3 });
  }
  const files = (SAMPLES as Record<string, Record<string, string>>)[kind];
  const base = import.meta.env.BASE_URL;
  const buffers = Object.fromEntries(Object.entries(files).map(([note, url]) => [note, base + url]));
  return Sampler(ctx, { buffers, destination, volume: VOICES[kind].volume, decayTime: VOICES[kind].release });
}

/** Expressive brightness: quieter notes are darker, as on real instruments. */
function brightness(kind: InstrumentKind, vel: number): number | undefined {
  if (kind === "harpsichord" || kind === "timpani") return undefined;
  return 1800 + vel * vel * 14000;
}

const LOOKAHEAD = 0.3; // seconds of audio scheduled ahead
const TICK_MS = 25;

/**
 * A small concert-hall mixing desk: one sampler per section, each placed in
 * 3D at its seat with an HRTF panner, so moving the camera moves your ears.
 * Everything feeds a generated convolution reverb sized like a shoebox hall.
 */
export class AudioEngine {
  readonly ctx: AudioContext;
  private master: GainNode;
  private bus: GainNode;
  private sections: Section[] = [];
  private perf: Performance | null = null;
  private timer: number | null = null;
  private ctxStart = 0;
  private offset = 0;
  private _playing = false;

  constructor() {
    this.ctx = new AudioContext({ latencyHint: "playback" });
    const ctx = this.ctx;

    this.bus = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 2.5;
    comp.attack.value = 0.02;
    comp.release.value = 0.3;

    // Warmth: a touch of low shelf, soften the top.
    const low = ctx.createBiquadFilter();
    low.type = "lowshelf";
    low.frequency.value = 220;
    low.gain.value = 2.5;
    const high = ctx.createBiquadFilter();
    high.type = "highshelf";
    high.frequency.value = 7500;
    high.gain.value = -3;

    const reverb = ctx.createConvolver();
    reverb.buffer = hallImpulse(ctx, 3.2);
    const wet = ctx.createGain();
    wet.gain.value = 0.42;
    const dry = ctx.createGain();
    dry.gain.value = 0.85;

    this.master = ctx.createGain();
    this.master.gain.value = 0.9;

    this.bus.connect(dry).connect(low);
    this.bus.connect(reverb).connect(wet).connect(low);
    low.connect(high).connect(comp).connect(this.master).connect(ctx.destination);
  }

  get playing() {
    return this._playing;
  }

  /** Current position in the piece, in seconds. */
  get time(): number {
    if (!this._playing) return this.offset;
    return Math.max(0, this.offset + (this.ctx.currentTime - this.ctxStart));
  }

  set volume(v: number) {
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  async load(perf: Performance, onProgress: (fraction: number) => void): Promise<void> {
    this.stop();
    for (const s of this.sections) s.panner.disconnect();
    this.sections = [];
    this.perf = perf;
    this.offset = 0;

    const progress = new Map<string, number>();
    const report = () => onProgress([...progress.values()].reduce((a, b) => a + b, 0) / Math.max(1, progress.size));

    const loads = perf.score.parts.map(async (part) => {
      const panner = new PannerNode(this.ctx, {
        panningModel: "HRTF",
        distanceModel: "inverse",
        refDistance: 5,
        rolloffFactor: 0.7,
        maxDistance: 80,
      });
      const [x, y, z] = sectionCentre(part.id);
      panner.positionX.value = x;
      panner.positionY.value = y;
      panner.positionZ.value = z;
      panner.connect(this.bus);

      progress.set(part.id, 0);
      const pizz = part.technique === "pizz";
      const instrument = makeInstrument(part.instrument, this.ctx, panner, pizz);
      const poll = window.setInterval(() => {
        const p = instrument.loadProgress;
        if (p.total) progress.set(part.id, p.loaded / p.total);
        report();
      }, 120);
      try {
        await instrument.ready;
      } finally {
        window.clearInterval(poll);
      }
      progress.set(part.id, 1);
      report();

      this.sections.push({
        partId: part.id,
        instrument,
        panner,
        kind: part.instrument,
        pizz,
        legato: part.instrument === "harpsichord" || part.instrument === "timpani" ? 1 : 1.06,
        cursor: 0,
      });
    });
    await Promise.all(loads);
  }

  async play(from = this.offset): Promise<void> {
    if (!this.perf) return;
    await this.ctx.resume();
    this.stopVoices();
    this.offset = Math.min(from, this.perf.duration);
    this.ctxStart = this.ctx.currentTime + 0.06;
    for (const s of this.sections) {
      const tl = this.perf.parts.get(s.partId)!;
      // Resume from the first note that hasn't started yet.
      s.cursor = Performance.lastStarted(tl.notes, this.offset - 1e-6) + 1;
    }
    this._playing = true;
    this.schedule();
    this.timer = window.setInterval(() => this.schedule(), TICK_MS);
  }

  pause(): void {
    if (!this._playing) return;
    this.offset = this.time;
    this.stop();
  }

  seek(t: number): void {
    const wasPlaying = this._playing;
    this.stop();
    this.offset = Math.max(0, Math.min(t, this.perf?.duration ?? 0));
    if (wasPlaying) void this.play(this.offset);
  }

  /** Point the listener's ears along the camera. */
  setListener(p: { x: number; y: number; z: number }, fwd: { x: number; y: number; z: number }, up: { x: number; y: number; z: number }) {
    const l = this.ctx.listener;
    const t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(p.x, t, 0.05);
      l.positionY.setTargetAtTime(p.y, t, 0.05);
      l.positionZ.setTargetAtTime(p.z, t, 0.05);
      l.forwardX.setTargetAtTime(fwd.x, t, 0.05);
      l.forwardY.setTargetAtTime(fwd.y, t, 0.05);
      l.forwardZ.setTargetAtTime(fwd.z, t, 0.05);
      l.upX.setTargetAtTime(up.x, t, 0.05);
      l.upY.setTargetAtTime(up.y, t, 0.05);
      l.upZ.setTargetAtTime(up.z, t, 0.05);
    } else {
      // Firefox
      l.setPosition(p.x, p.y, p.z);
      l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z);
    }
  }

  private schedule() {
    if (!this.perf || !this._playing) return;
    const now = this.time;
    if (now >= this.perf.duration) {
      this.offset = this.perf.duration;
      this.stop();
      this.onEnded?.();
      return;
    }
    const horizon = now + LOOKAHEAD;
    for (const s of this.sections) {
      const notes = this.perf.parts.get(s.partId)!.notes;
      while (s.cursor < notes.length && notes[s.cursor].t0 < horizon) {
        const n = notes[s.cursor++];
        const when = this.ctxStart + (n.t0 - this.offset);
        if (when < this.ctx.currentTime - 0.05) continue;
        // Plucked and struck notes ring on by themselves.
        const duration = s.kind === "timpani" ? 3 : s.pizz ? 1.6 : (n.t1 - n.t0) * s.legato;
        s.instrument.start({
          note: n.midi,
          velocity: Math.round(30 + n.vel * 92),
          time: when,
          duration,
          lpfCutoffHz: s.pizz ? undefined : brightness(s.kind, n.vel),
        });
      }
    }
  }

  onEnded?: () => void;

  private stopVoices() {
    for (const s of this.sections) s.instrument.stop();
  }

  private stop() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this._playing = false;
    this.stopVoices();
  }
}

/**
 * A synthetic concert-hall impulse response: sparse early reflections, then
 * a dense, exponentially decaying tail whose high frequencies die faster.
 */
function hallImpulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, len, rate);
  const predelay = Math.floor(0.022 * rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = predelay; i < len; i++) {
      const t = (i - predelay) / rate;
      const env = Math.exp(-t * (6.9 / seconds));
      // One-pole low-pass that darkens over time, like air absorption.
      const k = 0.55 - 0.45 * Math.min(1, t / seconds);
      lp += k * (Math.random() * 2 - 1 - lp);
      d[i] = lp * env;
    }
    // Early reflections off the side walls and stage shell.
    for (const [ms, g] of [
      [11, 0.5],
      [19, 0.36],
      [27, 0.3],
      [38, 0.24],
      [52, 0.18],
    ] as const) {
      const i = predelay + Math.floor(((ms + (ch ? 3 : 0)) / 1000) * rate);
      if (i < len) d[i] += g * (ch ? -1 : 1);
    }
  }
  return buf;
}
