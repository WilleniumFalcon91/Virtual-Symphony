import { create } from "zustand";
import { AudioEngine } from "../audio/engine";
import { Performance } from "../music/performance";
import { PROGRAMMES } from "../music/library";
import { pachelbelCanon } from "../music/library/baroque";
import type { Score } from "../music/types";

export type CameraPreset = "grand-tier" | "stalls" | "box" | "podium" | "cellos" | "brass" | "follow";
export type Quality = "high" | "balanced";

export const CAMERA_PRESETS: { id: CameraPreset; label: string }[] = [
  { id: "grand-tier", label: "Grand Tier" },
  { id: "stalls", label: "Front Stalls" },
  { id: "box", label: "Royal Box" },
  { id: "podium", label: "Conductor\u2019s Podium" },
  { id: "cellos", label: "Among the Cellos" },
  { id: "brass", label: "Behind the Brass" },
  { id: "follow", label: "Follow the Music" },
];

interface State {
  status: "lobby" | "loading" | "ready";
  progress: number;
  /** Loading a different piece's instruments while in the hall. */
  switching: boolean;
  error: string | null;
  playing: boolean;
  score: Score;
  performance: Performance;
  camera: CameraPreset;
  quality: Quality;
  volume: number;
  enter: () => Promise<void>;
  toggle: () => void;
  selectScore: (score: Score) => Promise<void>;
  seek: (t: number) => void;
  setCamera: (c: CameraPreset) => void;
  setQuality: (q: Quality) => void;
  setVolume: (v: number) => void;
}

let engine: AudioEngine | null = null;

/** The engine exists after the visitor's first click (browsers require a gesture for audio). */
export const getEngine = () => engine;

/**
 * Dev preview: `?peek&t=40&cam=stalls` opens the curtain without audio and
 * freezes the orchestra at a moment in the piece (useful for screenshots).
 */
const params = new URLSearchParams(window.location.search);
export const PEEK = params.has("peek") ? { t: Number(params.get("t") ?? 30), fx: !params.has("nofx") } : null;

/**
 * Playback position in seconds, readable every frame without re-rendering
 * React. Before audio starts, it stays at zero.
 */
export const clock = {
  get time() {
    return engine?.time ?? PEEK?.t ?? 0;
  },
};

const ALL_SCORES = PROGRAMMES.flatMap((p) => p.entries.flatMap((e) => (e.score ? [e.score] : [])));
const initialScore = ALL_SCORES.find((s) => s.id === params.get("piece")) ?? pachelbelCanon;

export const useSymphony = create<State>((set, get) => ({
  status: "lobby",
  progress: 0,
  switching: false,
  error: null,
  playing: false,
  score: initialScore,
  performance: new Performance(initialScore),
  camera: (params.get("cam") as CameraPreset | null) ?? "grand-tier",
  quality: "high",
  volume: 0.9,

  enter: async () => {
    if (get().status !== "lobby") return;
    set({ status: "loading", progress: 0, error: null });
    try {
      engine ??= new AudioEngine();
      engine.onEnded = () => set({ playing: false });
      await engine.ctx.resume();
      await engine.load(get().performance, (p) => set({ progress: p }));
      set({ status: "ready", progress: 1 });
    } catch (err) {
      console.error(err);
      set({ status: "lobby", error: "The orchestra couldn\u2019t tune up: the instrument samples failed to load. Check your connection and try again." });
    }
  },

  toggle: () => {
    if (!engine || get().status !== "ready" || get().switching) return;
    if (engine.playing) {
      engine.pause();
      set({ playing: false });
    } else {
      const from = engine.time >= get().performance.duration - 0.05 ? 0 : engine.time;
      void engine.play(from);
      set({ playing: true });
    }
  },

  selectScore: async (score) => {
    if (score.id === get().score.id || get().switching) return;
    const performance = new Performance(score);
    engine?.pause();
    set({ score, performance, playing: false });
    if (!engine || get().status !== "ready") return;
    set({ switching: true, progress: 0 });
    try {
      await engine.load(performance, (p) => set({ progress: p }));
    } catch (err) {
      console.error(err);
      set({ error: "Some instruments failed to load. Check your connection." });
    } finally {
      set({ switching: false });
    }
  },

  seek: (t) => engine?.seek(t),
  setCamera: (camera) => set({ camera }),
  setQuality: (quality) => set({ quality }),
  setVolume: (volume) => {
    if (engine) engine.volume = volume;
    set({ volume });
  },
}));
