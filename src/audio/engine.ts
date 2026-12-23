import { Instrument, Sampler, type Smplr } from "smplr";
import HARPSICHORD from "./harpsichord.json";
import SAMPLES from "./samples.json";
import { Performance, type TimedNote } from "../music/performance";
import type { InstrumentKind } from "../music/types";
import { sectionCentre } from "../stage/seating";

/** What the scheduler plays notes on: a sampler, or the metronome's click. */
interface Voice {
  start(event: { note: number; velocity: number; time: number; duration: number; lpfCutoffHz?: number }): { stop(): void };
  stop(): void;
}

interface Section {
  partId: string;
  instrument: Voice;
  /** The part's own fader (solo, mute, wake and sleep). */
  fader: GainNode;
  /** Where it sits in the room (the metronome sits nowhere: its fader again). */
  panner: AudioNode;
  /** Its own notes instead of a part's (the metronome's clicks). */
  notes?: TimedNote[];
  kind: InstrumentKind;
  pizz: boolean;
  legato: number;
  cursor: number;
  /** Notes queued in the lookahead that haven't started yet (so a tempo change can requeue them). */
  queued: { when: number; stop: () => void }[];
  /** Looping: the next note of the following time round, queued ahead across the wrap. */
  ahead: number;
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

/**
 * Versilian's Flemish harpsichord (CC0), served from this site rather than
 * fetched from smpldsnds.github.io (which some networks block). The preset is
 * built by scripts/build-harpsichord.mjs from the instrument's SFZ.
 */
const Harpsichord = Instrument((_ctx, _options, smplr) => {
  // JSON can't say [number, number]; the shape is smplr's own (see the build script).
  const preset = structuredClone(HARPSICHORD) as unknown as Parameters<typeof smplr.loadInstrument>[0];
  preset.samples.baseUrl = import.meta.env.BASE_URL + HARPSICHORD.samples.baseUrl;
  return smplr.loadInstrument(preset);
});

function makeInstrument(kind: InstrumentKind, ctx: AudioContext, destination: AudioNode, pizz = false): Smplr {
  if (kind === "harpsichord") return Harpsichord(ctx, { destination, volume: 78 });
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

let sharedCtx: AudioContext | null = null;
/** One AudioContext for the whole app: the hall and the music school share it (iOS limits how many a page may open). */
export function audioContext(): AudioContext {
  sharedCtx ??= new AudioContext({ latencyHint: "playback" });
  return sharedCtx;
}

export interface EngineOptions {
  /** Where each part sits, for the spatial audio (default: its seat in the concert hall). */
  place?: (partId: string) => [number, number, number];
  /** Reverb length in seconds and its level (default: the concert hall, 3.2 s at 0.42). */
  reverb?: { seconds: number; wet: number };
  /** Start the piece again from the top when it ends, instead of finishing (default false). */
  loop?: boolean;
}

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
  /** While a prelude (tuning) plays, the piece waits here. */
  private main: Performance | null = null;
  private preludeDone: ((completed: boolean) => void) | null = null;
  private applauseBufs = new Map<ApplauseKind, Promise<AudioBuffer | null>>();
  private place: (partId: string) => [number, number, number];
  /** Playback speed: 1 is the score's own tempo. */
  private _rate = 1;
  /** Loudness the player asks for (0–1.3): it scales note velocities (timbre) and the level. */
  private _dynamics = 1;
  private dynGain: GainNode;
  /** Wrap to the top at the end of the piece. */
  loop: boolean;
  /** Called each time a looping piece goes back to the top. */
  onLoop?: () => void;
  /** Practice: repeat just these seconds of the piece (start, end). */
  private range: [number, number] | null = null;
  private click: Section | null = null;

  constructor(opts: EngineOptions = {}) {
    this.ctx = audioContext();
    const ctx = this.ctx;
    this.place = opts.place ?? sectionCentre;
    this.loop = opts.loop ?? false;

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
    reverb.buffer = hallImpulse(ctx, opts.reverb?.seconds ?? 3.2);
    const wet = ctx.createGain();
    wet.gain.value = opts.reverb?.wet ?? 0.42;
    const dry = ctx.createGain();
    dry.gain.value = 0.85;

    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.dynGain = ctx.createGain();

    this.bus.connect(dry).connect(low);
    this.bus.connect(reverb).connect(wet).connect(low);
    low.connect(high).connect(comp).connect(this.dynGain).connect(this.master).connect(ctx.destination);
  }

  /** Disconnect from the speakers (the engine can't be used afterwards). */
  dispose() {
    this.cancelPrelude();
    this.stop();
    this.master.disconnect();
    for (const s of this.sections) s.panner.disconnect();
    this.sections = [];
  }

  /**
   * Switch to another piece written for the same parts and instruments,
   * without reloading them (the school's songbook). Stops playback.
   */
  setPerformance(perf: Performance) {
    this.cancelPrelude();
    this.stop();
    this.perf = perf;
    this.offset = 0;
    this.range = null;
    if (this.click) this.click.notes = clickTrack(perf);
  }

  /** Playback speed (0.25–2): takes effect at once, without changing pitch. */
  get rate() {
    return this._rate;
  }
  set rate(r: number) {
    const rate = Math.max(0.25, Math.min(2, r));
    if (rate === this._rate) return;
    if (this._playing) {
      // Re-anchor the clock where we are, so time stays continuous.
      const now = this.time;
      this.offset = now;
      this.ctxStart = this.ctx.currentTime;
      // Notes queued at the old speed are cancelled (those already sounding ring on) and requeued.
      const t = this.ctx.currentTime;
      for (const s of this.sections) {
        for (const q of s.queued) if (q.when > t + 0.005) q.stop();
        s.queued = [];
      }
      this.resetCursors(now, false);
    }
    this._rate = rate;
  }

  /**
   * Practice: loop between two times (seconds), or null to play through.
   * Jumps into the loop if playback is outside it.
   */
  setLoopRange(range: [number, number] | null) {
    this.range = range && range[1] - range[0] > 0.2 ? range : null;
    if (!this.range) {
      if (this._playing) this.resetCursors(this.time, false);
      return;
    }
    const now = this.time;
    if (now < this.range[0] - 0.01 || now >= this.range[1]) {
      if (this._playing) void this.play(this.range[0]);
      else this.offset = this.range[0];
    } else if (this._playing) {
      // Requeue: notes past the new end must not play.
      const t = this.ctx.currentTime;
      for (const s of this.sections) {
        for (const q of s.queued) if (q.when > t + 0.005) q.stop();
        s.queued = [];
      }
      this.resetCursors(now, false);
    }
  }

  /** A metronome: a click on every beat (a brighter one on the downbeat), in time with the piece and its tempo changes. */
  get metronome() {
    return this.click !== null;
  }
  set metronome(on: boolean) {
    if (on === this.metronome) return;
    if (!on) {
      const c = this.click!;
      c.instrument.stop();
      c.fader.disconnect();
      this.sections = this.sections.filter((s) => s !== c);
      this.click = null;
      return;
    }
    const fader = this.ctx.createGain();
    fader.connect(this.master);
    this.click = {
      partId: "__click",
      instrument: clickVoice(this.ctx, fader),
      fader,
      panner: fader,
      notes: this.perf ? clickTrack(this.perf) : [],
      kind: "harpsichord",
      pizz: false,
      legato: 1,
      cursor: 0,
      queued: [],
      ahead: 0,
    };
    this.sections.push(this.click);
    if (this._playing) this.resetCursors(this.time, false, [this.click]);
  }

  /** The notes a section plays. */
  private notesOf(s: Section): TimedNote[] {
    return s.notes ?? this.perf!.parts.get(s.partId)!.notes;
  }

  /** Point every section's next note at `t` (exclusive of notes already started, unless `inclusive`). */
  private resetCursors(t: number, inclusive: boolean, which = this.sections) {
    const [start] = this.window() ?? [0];
    for (const s of which) {
      const notes = this.notesOf(s);
      s.cursor = Performance.lastStarted(notes, inclusive ? t - 1e-6 : t) + 1;
      s.ahead = Performance.lastStarted(notes, start - 1e-6) + 1;
    }
  }

  /** How loudly the orchestra plays (0.1–1.3; 1 is as written). Changes both level and tone. */
  get dynamics() {
    return this._dynamics;
  }
  set dynamics(d: number) {
    this._dynamics = Math.max(0.1, Math.min(1.3, d));
    // Level follows at once; the tone (velocity) follows from the next notes scheduled.
    const level = 0.25 + 0.75 * Math.min(1, this._dynamics);
    this.dynGain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.08);
  }

  /** A part's own fader, 0 (silent) to 1. Ramps over `seconds`. */
  setPartGain(partId: string, gain: number, seconds = 0.25) {
    const s = this.sections.find((x) => x.partId === partId);
    if (!s) return;
    const t = this.ctx.currentTime;
    s.fader.gain.cancelScheduledValues(t);
    s.fader.gain.setTargetAtTime(gain, t, Math.max(0.005, seconds / 3));
  }

  get playing() {
    return this._playing;
  }

  /** True while a prelude (tuning) is sounding instead of the piece. */
  get inPrelude() {
    return this.preludeDone !== null;
  }

  /**
   * Play another performance on the loaded instruments (the tuning), then
   * return to the piece at its start. Resolves true when it finishes, false
   * when cancelled. Its part ids must match the loaded piece's.
   */
  prelude(perf: Performance): Promise<boolean> {
    this.cancelPrelude();
    this.stop();
    this.main = this.perf;
    this.perf = perf;
    return new Promise((resolve) => {
      this.preludeDone = (completed) => {
        this.preludeDone = null;
        this.perf = this.main;
        this.main = null;
        this.offset = 0;
        resolve(completed);
      };
      void this.play(0);
    });
  }

  cancelPrelude() {
    if (!this.preludeDone) return;
    this.stop();
    this.preludeDone(false);
  }

  /** Fetch and decode the applause recordings (call early; they're small). */
  preloadApplause() {
    for (const kind of Object.keys(APPLAUSE) as ApplauseKind[]) this.applauseBuffer(kind);
  }

  private applauseBuffer(kind: ApplauseKind): Promise<AudioBuffer | null> {
    let p = this.applauseBufs.get(kind);
    if (!p) {
      p = fetch(APPLAUSE[kind].url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`))))
        .then((b) => this.ctx.decodeAudioData(b))
        .catch((err) => {
          console.warn("Applause unavailable:", err);
          this.applauseBufs.delete(kind);
          return null;
        });
      this.applauseBufs.set(kind, p);
    }
    return p;
  }

  /**
   * Applause from the hall: the recording's own swell, held for `hold`
   * seconds, then a crossfade into the recording's own natural dying-away.
   * Returns a function that fades it out early.
   */
  applause(kind: ApplauseKind, hold: number): () => void {
    const ctx = this.ctx;
    const clip = APPLAUSE[kind];
    const out = ctx.createGain();
    out.gain.value = clip.gain;
    out.connect(this.bus);
    const sources: AudioBufferSourceNode[] = [];
    let cancelled = false;

    void this.applauseBuffer(kind).then((buf) => {
      if (!buf || cancelled) return;
      // The recordings are mono: a short inter-channel delay (the precedence
      // effect) spreads the crowd across the hall; the reverb adds depth.
      const merger = ctx.createChannelMerger(2);
      const delay = ctx.createDelay(0.05);
      delay.delayTime.value = 0.017;
      const wide = ctx.createGain();
      wide.gain.value = 0.92;
      merger.connect(out);

      const t = ctx.currentTime + 0.02;
      const h = Math.max(0.3, Math.min(hold, clip.tailAt - 0.5));
      const xf = 0.9;
      const voice = (offset: number, at: number) => {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const g = ctx.createGain();
        src.connect(g);
        g.connect(merger, 0, 0);
        g.connect(delay).connect(wide).connect(merger, 0, 1);
        src.start(at, offset);
        sources.push(src);
        return g.gain;
      };
      const head = voice(0, t);
      head.setValueAtTime(1, t + h);
      head.linearRampToValueAtTime(0, t + h + xf);
      const tail = voice(clip.tailAt, t + h);
      tail.setValueAtTime(0, t + h);
      tail.linearRampToValueAtTime(1, t + h + xf);
      sources[0].stop(t + h + xf + 0.05);
    });

    return () => {
      cancelled = true;
      const n = ctx.currentTime;
      out.gain.cancelScheduledValues(n);
      out.gain.setTargetAtTime(0, n, 0.25);
      for (const src of sources) {
        try {
          src.stop(n + 1.5);
        } catch {
          /* already stopped */
        }
      }
      window.setTimeout(() => out.disconnect(), 2000);
    };
  }

  /** Current position in the piece, in seconds. */
  get time(): number {
    if (!this._playing) return this.offset;
    return Math.max(0, this.offset + (this.ctx.currentTime - this.ctxStart) * this._rate);
  }

  set volume(v: number) {
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  async load(perf: Performance, onProgress: (fraction: number) => void): Promise<void> {
    this.stop();
    this.metronome = false;
    for (const s of this.sections) s.panner.disconnect();
    this.sections = [];
    this.perf = perf;
    this.offset = 0;
    this.range = null;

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
      const [x, y, z] = this.place(part.id);
      panner.positionX.value = x;
      panner.positionY.value = y;
      panner.positionZ.value = z;
      panner.connect(this.bus);
      const fader = this.ctx.createGain();
      fader.connect(panner);

      progress.set(part.id, 0);
      const pizz = part.technique === "pizz";
      const instrument = makeInstrument(part.instrument, this.ctx, fader, pizz);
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
        fader,
        panner,
        kind: part.instrument,
        pizz,
        legato: part.instrument === "harpsichord" || part.instrument === "timpani" ? 1 : 1.06,
        cursor: 0,
        queued: [],
        ahead: 0,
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
    // Resume from the first note that hasn't started yet.
    this.resetCursors(this.offset, true);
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

  /**
   * What repeats, if anything: a practice loop, or (looping) the whole piece
   * to its written end, without the hall's ring.
   */
  private window(): [number, number] | null {
    if (!this.perf || this.preludeDone) return null;
    if (this.range) return this.range;
    return this.loop ? [0, this.perf.tempo.beatToSec(this.perf.score.lengthBeats)] : null;
  }

  private schedule() {
    if (!this.perf || !this._playing) return;
    let now = this.time;
    const win = this.window();
    const looping = win !== null;
    const [start, end] = win ?? [0, Infinity];
    if (looping && now >= end) {
      // Back to the start, the clock continuous: the wrap happened `over` seconds ago.
      // The first notes of this time round were already queued (see below).
      const over = now - end;
      this.ctxStart = this.ctx.currentTime - over / this._rate;
      this.offset = start;
      for (const s of this.sections) {
        s.cursor = s.ahead;
        s.ahead = Performance.lastStarted(this.notesOf(s), start - 1e-6) + 1;
      }
      now = this.time;
      this.onLoop?.();
    }
    if (now >= this.perf.duration) {
      if (this.preludeDone) {
        // Let the last tuning notes ring; the piece starts from the top.
        if (this.timer !== null) window.clearInterval(this.timer);
        this.timer = null;
        this._playing = false;
        this.preludeDone(true);
        return;
      }
      this.offset = this.perf.duration;
      this.stop();
      this.onEnded?.();
      return;
    }
    const horizon = now + LOOKAHEAD * this._rate;
    const ctxNow = this.ctx.currentTime;
    for (const s of this.sections) {
      if (s.queued.length) s.queued = s.queued.filter((q) => q.when > ctxNow);
      const notes = this.notesOf(s);
      while (s.cursor < notes.length && notes[s.cursor].t0 < horizon && notes[s.cursor].t0 < end) {
        this.queue(s, notes[s.cursor++], 0);
      }
      // Looping: the start of the next time round, queued before the wrap so it lands on time.
      if (looping && horizon > end) {
        const shift = end - start;
        while (s.ahead < notes.length && notes[s.ahead].t0 < end && notes[s.ahead].t0 + shift < horizon) this.queue(s, notes[s.ahead++], shift);
      }
    }
  }

  /** Queue one note, `shift` seconds later than written (for the next time round of a loop). */
  private queue(s: Section, n: TimedNote, shift: number) {
    const when = this.ctxStart + (n.t0 + shift - this.offset) / this._rate;
    if (when < this.ctx.currentTime - 0.05) return;
    // Plucked and struck notes ring on by themselves.
    const duration = s.kind === "timpani" ? 3 : s.pizz ? 1.6 : ((n.t1 - n.t0) / this._rate) * s.legato;
    const vel = Math.min(1, n.vel * this._dynamics);
    const handle = s.instrument.start({
      note: n.midi,
      velocity: Math.round(30 + vel * 92),
      time: when,
      duration,
      lpfCutoffHz: s.pizz ? undefined : brightness(s.kind, vel),
    });
    s.queued.push({ when, stop: () => handle.stop() });
  }

  onEnded?: () => void;

  private stopVoices() {
    for (const s of this.sections) {
      s.instrument.stop();
      s.queued = [];
    }
  }

  private stop() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this._playing = false;
    this.stopVoices();
  }
}

/** The metronome's beats: one click per conducted pulse; midi 1 marks a downbeat. */
function clickTrack(perf: Performance): TimedNote[] {
  const score = perf.score;
  const meter = [...score.meter].sort((a, b) => a.beat - b.beat);
  const out: TimedNote[] = [];
  let bar = 0;
  let guard = 0;
  while (bar < score.lengthBeats - 1e-6 && guard++ < 20000) {
    const m = meter.filter((x) => x.beat <= bar + 1e-6).pop() ?? { beat: 0, beatsPerBar: 4 };
    const pulse = m.pulse ?? 1;
    for (let b = bar; b < bar + m.beatsPerBar - 1e-6; b += pulse) {
      const t0 = perf.tempo.beatToSec(b);
      const down = b === bar;
      out.push({ midi: down ? 1 : 0, vel: down ? 1 : 0.7, t0, t1: t0 + 0.05 });
    }
    bar += m.beatsPerBar;
  }
  return out;
}

/** A short woodblock-like tick, synthesised: higher and louder on the downbeat. */
function clickVoice(ctx: AudioContext, out: AudioNode): Voice {
  const live = new Set<OscillatorNode>();
  return {
    start({ note, velocity, time }) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = note === 1 ? 1760 : 1320;
      const peak = (velocity / 127) * 0.55;
      g.gain.setValueAtTime(0, time);
      g.gain.linearRampToValueAtTime(peak, time + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0008, time + 0.07);
      osc.connect(g).connect(out);
      osc.start(time);
      osc.stop(time + 0.09);
      live.add(osc);
      osc.onended = () => live.delete(osc);
      return {
        stop() {
          try {
            osc.stop();
          } catch {
            /* already stopped */
          }
        },
      };
    },
    stop() {
      for (const osc of live) {
        try {
          osc.stop();
        } catch {
          /* already stopped */
        }
      }
      live.clear();
    },
  };
}

export type ApplauseKind = "entrance" | "ovation";

/**
 * Recorded applause (CC0, BigSoundBank, Joseph Sardin; see scores/SOURCES.md).
 * `tailAt`: where the recording's applause begins to die away.
 */
const APPLAUSE: Record<ApplauseKind, { url: string; tailAt: number; gain: number }> = {
  // "Applause: 150 people" (s0020): a warm welcome for the conductor.
  entrance: { url: "/audio/applause-entrance.m4a", tailAt: 22, gain: 0.8 },
  // "Applause: 600 People" (s0021): the full hall at the end.
  ovation: { url: "/audio/applause-ovation.m4a", tailAt: 20.8, gain: 0.95 },
};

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
