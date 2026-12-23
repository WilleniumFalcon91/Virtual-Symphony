import { create } from "zustand";
import { AudioEngine } from "../audio/engine";
import { Performance } from "../music/performance";
import { preferPlaybackAudio } from "../ui/device";
import { BAND_POSITIONS } from "./band";
import { BAND_PARTS, SONGS, type BandPart, type Song } from "./songs";

/**
 * The Music School's state: which activity is open, which song the meadow
 * band is playing, and what each animal is doing (awake or asleep, hidden
 * behind a bush or not). The band's audio engine lives here too: its own
 * mixer (short outdoor reverb, the animals placed around the bandstand) on
 * the same AudioContext as the concert hall.
 */

export type ActivityId = "meet" | "loud" | "who";

export interface Activity {
  id: ActivityId;
  title: string;
  /** A picture for the map: toddlers can't read titles. */
  icon: string;
  /** The idea it teaches, for grown-ups. */
  idea: string;
  /** The sticker it earns. */
  sticker: string;
  /** The song it starts with. */
  song: string;
}

export const ACTIVITIES: Activity[] = [
  { id: "meet", title: "Meet the Band", icon: "\uD83D\uDC30", idea: "Every instrument has its own voice.", sticker: "\uD83C\uDFBB", song: "twinkle" },
  { id: "loud", title: "Loud & Quiet", icon: "\uD83D\uDD0A", idea: "Music can be loud or quiet.", sticker: "\uD83E\uDD41", song: "row" },
  { id: "who", title: "Who\u2019s Playing?", icon: "\uD83C\uDF33", idea: "Telling instruments apart by ear.", sticker: "\uD83C\uDF1F", song: "mary" },
];

type Flags = Record<BandPart, boolean>;
const all = (v: boolean): Flags => ({ vln: v, fl: v, vc: v, timp: v });

interface SchoolState {
  status: "loading" | "ready" | "error";
  progress: number;
  activity: ActivityId | null;
  song: Song;
  performance: Performance;
  playing: boolean;
  /** Audible and playing (otherwise resting, instrument down). */
  awake: Flags;
  /** Hidden behind a bush. */
  hidden: Flags;
  /** Asleep (Zzz): resting because the activity says so, not just between notes. */
  asleep: Flags;
  /** A bush that wiggles, as a gentle hint. */
  hint: BandPart | null;
  /** The animal that just did something worth a cheer, and when (performance.now ms). */
  cheer: { part: BandPart; at: number } | null;
  /** An animal's name bubble ("Bunny · Violin"). */
  label: { part: BandPart; at: number } | null;
  /** How loudly the band plays (0–1; 0.55 is as written). */
  dynamics: number;
  /** Stickers earned, by activity, kept on this device. */
  stickers: ActivityId[];
  /** A sticker just earned, shown big until dismissed. */
  earned: ActivityId | null;

  load: () => Promise<void>;
  open: (activity: ActivityId | null) => void;
  setSong: (id: string) => void;
  play: () => void;
  stop: () => void;
  setAwake: (part: BandPart, on: boolean, seconds?: number) => void;
  setAllAwake: (on: boolean) => void;
  setHidden: (part: BandPart | "all", on: boolean) => void;
  setAsleep: (part: BandPart | "all", on: boolean) => void;
  setHint: (part: BandPart | null) => void;
  cheerFor: (part: BandPart) => void;
  showLabel: (part: BandPart) => void;
  setDynamics: (v: number) => void;
  earn: (activity: ActivityId) => void;
  dismissSticker: () => void;
  /** Leave the school: silence the band and let go of its mixer. */
  close: () => void;
}

const STICKERS_KEY = "vs.school.stickers";
function readStickers(): ActivityId[] {
  try {
    const v = JSON.parse(localStorage.getItem(STICKERS_KEY) ?? "[]") as string[];
    return ACTIVITIES.map((a) => a.id).filter((id) => v.includes(id));
  } catch {
    return [];
  }
}

let engine: AudioEngine | null = null;
export const getSchoolEngine = () => engine;

/** The band's position in the song (seconds), read every frame. */
export const schoolClock = {
  get time() {
    return engine?.time ?? 0;
  },
};

const perfFor = (song: Song) => new Performance(song.score, { humanize: false, tail: 1 });
/** Dynamics slider (0–1, 0.55 as written) → the engine's velocity scale (0.18–1.3). */
const dynScale = (v: number) => (v <= 0.55 ? 0.18 + (v / 0.55) * 0.82 : 1 + ((v - 0.55) / 0.45) * 0.3);

export const useSchool = create<SchoolState>((set, get) => ({
  status: "loading",
  progress: 0,
  activity: null,
  song: SONGS[0],
  performance: perfFor(SONGS[0]),
  playing: false,
  awake: all(true),
  hidden: all(false),
  asleep: all(false),
  hint: null,
  cheer: null,
  label: null,
  dynamics: 0.55,
  stickers: readStickers(),
  earned: null,

  load: async () => {
    if (engine) return;
    set({ status: "loading", progress: 0 });
    try {
      preferPlaybackAudio();
      engine = new AudioEngine({
        loop: true,
        reverb: { seconds: 1.4, wet: 0.22 },
        place: (id) => BAND_POSITIONS[id as BandPart]?.audio ?? [0, 1, 0],
      });
      engine.setListener({ x: 0, y: 1.6, z: 7 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 1, z: 0 });
      engine.dynamics = dynScale(get().dynamics);
      await engine.ctx.resume();
      await engine.load(get().performance, (p) => set({ progress: p }));
      set({ status: "ready", progress: 1 });
    } catch (err) {
      console.error(err);
      engine?.dispose();
      engine = null;
      set({ status: "error" });
    }
  },

  open: (activity) => {
    get().stop();
    const a = ACTIVITIES.find((x) => x.id === activity);
    set({ activity, hint: null, cheer: null, label: null, hidden: all(false), asleep: all(false) });
    get().setAllAwake(true);
    get().setDynamics(0.55);
    if (a) get().setSong(a.song);
  },

  setSong: (id) => {
    const song = SONGS.find((s) => s.id === id) ?? SONGS[0];
    const wasPlaying = get().playing;
    if (song.id !== get().song.id) {
      const performance = perfFor(song);
      engine?.setPerformance(performance);
      set({ song, performance });
    }
    if (wasPlaying) get().play();
  },

  play: () => {
    if (!engine || get().status !== "ready") return;
    void engine.play(0);
    set({ playing: true });
  },

  stop: () => {
    engine?.pause();
    set({ playing: false });
  },

  setAwake: (part, on, seconds = 0.35) => {
    engine?.setPartGain(part, on ? 1 : 0, seconds);
    set({ awake: { ...get().awake, [part]: on } });
  },

  setAllAwake: (on) => {
    for (const p of BAND_PARTS) engine?.setPartGain(p, on ? 1 : 0, 0.3);
    set({ awake: all(on) });
  },

  setHidden: (part, on) => set({ hidden: part === "all" ? all(on) : { ...get().hidden, [part]: on } }),
  setAsleep: (part, on) => set({ asleep: part === "all" ? all(on) : { ...get().asleep, [part]: on } }),
  setHint: (hint) => set({ hint }),
  cheerFor: (part) => set({ cheer: { part, at: performance.now() } }),
  showLabel: (part) => set({ label: { part, at: performance.now() } }),

  setDynamics: (v) => {
    const dynamics = Math.max(0, Math.min(1, v));
    if (engine) engine.dynamics = dynScale(dynamics);
    set({ dynamics });
  },

  earn: (activity) => {
    const stickers = get().stickers.includes(activity) ? get().stickers : [...get().stickers, activity];
    try {
      localStorage.setItem(STICKERS_KEY, JSON.stringify(stickers));
    } catch {
      // No storage: the sticker lasts this visit.
    }
    set({ stickers, earned: activity });
  },
  dismissSticker: () => set({ earned: null }),

  close: () => {
    get().stop();
    engine?.dispose();
    engine = null;
    set({ status: "loading", progress: 0, activity: null, playing: false });
  },
}));

/** Which activity's tap handler receives taps on the animals (set by the open activity). */
let tapHandler: ((part: BandPart) => void) | null = null;
export function onAnimalTap(fn: ((part: BandPart) => void) | null) {
  tapHandler = fn;
}
export function tapAnimal(part: BandPart) {
  tapHandler?.(part);
}

// Dev only: lets test scripts drive the school (window.__school.getState()).
if (import.meta.env.DEV) (window as unknown as { __school: typeof useSchool }).__school = useSchool;
