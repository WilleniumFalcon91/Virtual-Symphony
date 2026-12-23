import { create } from "zustand";
import { AudioEngine } from "../audio/engine";
import { Performance } from "../music/performance";
import { PROGRAMMES } from "../music/library";
import { pachelbelCanon } from "../music/library/baroque";
import { tuningScore } from "../music/tuning";
import type { Score } from "../music/types";
import { APPLAUSE_HOLD, CEREMONY, setPhase, type Phase } from "../stage/stageState";
import { preferPlaybackAudio } from "../ui/device";

export type CameraPreset = "grand-tier" | "stalls" | "box" | "podium" | "cellos" | "brass" | "follow";
/** Rendering quality. Always "high" now; kept so the stage can still scale down if it ever needs to. */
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
  /** True from pressing play until pause or the end (including the ceremony before the downbeat). */
  playing: boolean;
  /** Where we are in the concert ritual (see stage/stageState.ts). */
  phase: Phase;
  /** The tuning performance, while the orchestra tunes. */
  tuning: Performance | null;
  score: Score;
  performance: Performance;
  camera: CameraPreset;
  /** The concert hall, or the score lit up as it plays (src/score). */
  view: "hall" | "score";
  /** In the hall, a strip of the lit score along the bottom of the screen. */
  banner: boolean;
  /** Kids mode: the orchestra as storybook animals. */
  kids: boolean;
  quality: Quality;
  volume: number;
  enter: () => Promise<void>;
  toggle: () => void;
  /** Stop: pauses the music, or quietly ends the ritual before it. */
  pause: () => void;
  selectScore: (score: Score) => Promise<void>;
  seek: (t: number) => void;
  setCamera: (c: CameraPreset) => void;
  setView: (v: "hall" | "score") => void;
  setBanner: (on: boolean) => void;
  setKids: (on: boolean) => void;
  /** Move to the next or previous piece in the programme; keeps playing if it was. */
  skip: (dir: 1 | -1) => Promise<void>;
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
export const PEEK = params.has("peek") ? { t: Number(params.get("t") ?? 30), fx: !params.has("nofx"), run: params.has("run") } : null;
const peekStart = performance.now();
/** Peek time: frozen, or (with `&run`) running silently from `t`. */
const KIDS_KEY = "vs.kids";
function readKids() {
  try {
    return localStorage.getItem(KIDS_KEY) === "1";
  } catch {
    return false;
  }
}
const BANNER_KEY = "vs.scoreBanner";
function readBanner() {
  try {
    // On unless this visitor has turned it off: new visitors should find it.
    return localStorage.getItem(BANNER_KEY) !== "0";
  } catch {
    return true;
  }
}

const peekTime = () => (PEEK ? PEEK.t + (PEEK.run ? (performance.now() - peekStart) / 1000 : 0) : 0);

/**
 * Playback position in seconds, readable every frame without re-rendering
 * React. Before audio starts, it stays at zero.
 */
export const clock = {
  /** Position in the piece (zero during the tuning). */
  get time() {
    return engine?.inPrelude ? 0 : (engine?.time ?? peekTime());
  },
  /** Position in whatever the orchestra is playing, the tuning included (drives the musicians). */
  get stageTime() {
    return engine?.time ?? peekTime();
  },
};

/* --- The concert ritual ----------------------------------------------------
 * Press play at the top of a piece: the house lights dim, the orchestra tunes
 * (first piece of the evening only), applause greets the conductor, who bows,
 * turns and raises the baton; a held breath; the downbeat. After the final
 * chord: applause, bows, house lights up. Pressing play again skips ahead.
 */
let ceremony = 0;
let tuned = false;
let stopApplause: (() => void) | null = null;
const wait = (seconds: number) => new Promise((r) => window.setTimeout(r, seconds * 1000));

function cancelCeremony() {
  ceremony++;
  engine?.cancelPrelude();
  stopApplause?.();
  stopApplause = null;
}

/** Every playable piece, in programme order: the running order of the concert. */
const ALL_SCORES = PROGRAMMES.flatMap((p) => p.entries.flatMap((e) => (e.score ? [e.score] : [])));
/** Silence between one piece's ovation and the next piece's entrance, in seconds. */
const INTERVAL = 1.5;

/** The piece before or after this one in the programme (a piece from elsewhere starts at the top). */
export function neighbour(score: Score, dir: 1 | -1): Score | null {
  const i = ALL_SCORES.findIndex((s) => s.id === score.id);
  if (i < 0) return dir === 1 ? (ALL_SCORES[0] ?? null) : null;
  return ALL_SCORES[i + dir] ?? null;
}

/** Bring a piece in and play it from the top, with the conductor's entrance. */
async function perform(score: Score) {
  await useSymphony.getState().selectScore(score);
  const s = useSymphony.getState();
  if (s.score.id !== score.id || s.switching || !engine) return;
  await beginConcert();
}
const initialScore = ALL_SCORES.find((s) => s.id === params.get("piece")) ?? pachelbelCanon;

export const useSymphony = create<State>((set, get) => ({
  status: "lobby",
  progress: 0,
  switching: false,
  error: null,
  playing: false,
  phase: PEEK ? "music" : "idle",
  tuning: null,
  score: initialScore,
  performance: new Performance(initialScore),
  camera: (params.get("cam") as CameraPreset | null) ?? "grand-tier",
  view: params.get("view") === "score" ? "score" : "hall",
  banner: params.get("view") === "banner" || (!PEEK && readBanner()),
  kids: params.has("kids") || (!PEEK && readKids()),
  // Always the full staging; the hall's performance monitor lowers resolution on slow devices.
  quality: "high",
  volume: 0.9,

  enter: async () => {
    if (get().status !== "lobby") return;
    set({ status: "loading", progress: 0, error: null });
    try {
      preferPlaybackAudio();
      engine ??= new AudioEngine();
      engine.onEnded = () => {
        set({ playing: false });
        enterPhase("ovation");
        // Applause swells, holds through the bows, then dies away naturally (~7 s).
        stopApplause = engine?.applause("ovation", APPLAUSE_HOLD.ovation) ?? null;
        const token = ++ceremony;
        void wait(CEREMONY.ovation).then(async () => {
          if (token !== ceremony) return;
          enterPhase("idle");
          // The concert goes on: a breath, then the next piece in the programme.
          const next = neighbour(get().score, 1);
          if (!next) return;
          await wait(INTERVAL);
          if (token !== ceremony) return;
          await perform(next);
        });
      };
      await engine.ctx.resume();
      await engine.load(get().performance, (p) => set({ progress: p }));
      engine.preloadApplause();
      set({ status: "ready", progress: 1 });
    } catch (err) {
      console.error(err);
      set({ status: "lobby", error: "The orchestra couldn\u2019t tune up: the instrument samples failed to load. Check your connection and try again." });
    }
  },

  toggle: () => {
    if (!engine || get().status !== "ready" || get().switching) return;
    const phase = get().phase;
    if (phase === "tuning" || phase === "entrance" || phase === "poised") {
      // Skip the ceremony: straight to the downbeat.
      cancelCeremony();
      tuned = true;
      set({ tuning: null });
      enterPhase("music");
      void engine.play(0);
      return;
    }
    if (engine.playing) {
      engine.pause();
      set({ playing: false });
      return;
    }
    const from = engine.time >= get().performance.duration - 0.05 ? 0 : engine.time;
    if (from < 0.05) {
      void beginConcert();
      return;
    }
    enterPhase("music");
    void engine.play(from);
    set({ playing: true });
  },

  pause: () => {
    const phase = get().phase;
    if (phase === "tuning" || phase === "entrance" || phase === "poised") {
      cancelCeremony();
      set({ tuning: null, playing: false });
      enterPhase("idle");
      return;
    }
    if (engine?.playing) {
      engine.pause();
      set({ playing: false });
    }
  },

  selectScore: async (score) => {
    if (score.id === get().score.id || get().switching) return;
    const performance = new Performance(score);
    cancelCeremony();
    if (!PEEK) enterPhase("idle");
    set({ tuning: null });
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

  seek: (t) => {
    if (!engine) return;
    const phase = get().phase;
    if (phase !== "music" && phase !== "idle") {
      cancelCeremony();
      set({ tuning: null, playing: false });
    }
    enterPhase("music");
    engine.seek(t);
  },
  setCamera: (camera) => set({ camera }),
  setView: (view) => set({ view }),
  setBanner: (banner) => {
    try {
      localStorage.setItem(BANNER_KEY, banner ? "1" : "0");
    } catch {
      // No storage: the choice lasts this visit.
    }
    set({ banner });
  },
  setKids: (kids) => {
    try {
      localStorage.setItem(KIDS_KEY, kids ? "1" : "0");
    } catch {
      // No storage: the choice lasts this visit.
    }
    set({ kids });
  },
  skip: async (dir) => {
    const target = neighbour(get().score, dir);
    if (!target || get().switching) return;
    const phase = get().phase;
    const keepGoing = get().playing || phase === "tuning" || phase === "entrance" || phase === "poised";
    if (keepGoing && engine && get().status === "ready") await perform(target);
    else await get().selectScore(target);
  },
  setVolume: (volume) => {
    if (engine) engine.volume = volume;
    set({ volume });
  },
}));

function enterPhase(phase: Phase) {
  setPhase(phase);
  useSymphony.setState({ phase });
}

async function beginConcert() {
  const { score } = useSymphony.getState();
  if (!engine) return;
  stopApplause?.();
  stopApplause = null;
  const token = ++ceremony;
  const alive = () => token === ceremony;
  useSymphony.setState({ playing: true });
  if (!tuned) {
    const tuning = new Performance(tuningScore(score), { humanize: false, tail: 1 });
    useSymphony.setState({ tuning });
    enterPhase("tuning");
    const completed = await engine.prelude(tuning);
    useSymphony.setState({ tuning: null });
    if (!completed || !alive()) return;
    tuned = true;
  }
  enterPhase("entrance");
  // Timed so the recording's own dying-away is finished by the downbeat.
  stopApplause = engine.applause("entrance", APPLAUSE_HOLD.entrance);
  await wait(CEREMONY.entrance);
  if (!alive()) return;
  enterPhase("poised");
  await wait(CEREMONY.poised);
  if (!alive()) return;
  stopApplause = null;
  enterPhase("music");
  void engine.play(0);
}

if (PEEK) setPhase("music");
