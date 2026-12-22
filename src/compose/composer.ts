import { bass, chordTones, pad, type Chord, type Quality } from "../music/arrange";
import { noteName } from "../music/theory";
import type { Annotation, Note, Part, Score, TempoPoint } from "../music/types";
import { CHARACTER, LEAD_LABEL, keyName, type Brief, type Lead, type Texture } from "./brief";

/**
 * The composer: Brief → Score.
 *
 * It writes the way a student of common-practice harmony is taught to:
 *
 *  - Form: introduction · A (theme) · A′ (theme in a new colour, with a
 *    counter-melody) · B (contrasting episode in a related key) ·
 *    retransition on the dominant · A″ (tutti) · coda.
 *  - Each theme is an 8-slot period: an antecedent phrase ending on a half
 *    cadence, then a consequent that restates its opening and closes with a
 *    perfect authentic cadence. Progressions come from idiomatic templates.
 *  - Melodies are chosen note by note under voice-leading rules: chord tones
 *    on strong beats, non-chord tones only as stepwise passing or neighbour
 *    notes, leaps recovered by contrary step, no tritones or augmented
 *    seconds, an arch contour with a single climax, sequences of the motif.
 *  - Accompaniment is voiced with nearest-tone voice leading (../music/arrange)
 *    in textures chosen by character: chorale, arpeggios, waltz, march, etc.
 *
 * All choices come from a seeded random stream, so the same brief always
 * yields the same piece.
 */

type Rng = () => number;
function mulberry32(seed: number): Rng {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const choose = <T,>(rng: Rng, xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)];
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

// --- Harmony ------------------------------------------------------------------

type Mode = "major" | "minor";
const NUMERALS: Record<Mode, Record<string, [number, Quality]>> = {
  major: { I: [0, "maj"], ii: [2, "min"], iii: [4, "min"], IV: [5, "maj"], V: [7, "maj"], V7: [7, "7"], vi: [9, "min"], "V/V": [2, "7"] },
  minor: { i: [0, "min"], I: [0, "maj"], III: [3, "maj"], iv: [5, "min"], V: [7, "maj"], V7: [7, "7"], VI: [8, "maj"], VII: [10, "maj"] },
};

/** Antecedent phrases: four slots, ending on the dominant (or relative major in minor). */
const ANTECEDENT: Record<Mode, string[][]> = {
  major: [
    ["I", "IV", "V/V", "V"],
    ["I", "vi", "IV", "V"],
    ["I", "IV", "I", "V"],
    ["I", "iii", "IV", "V"],
    ["I", "vi", "ii", "V"],
  ],
  minor: [
    ["i", "iv", "i", "V"],
    ["i", "VI", "iv", "V"],
    ["i", "VII", "III", "V"],
    ["i", "VII", "VI", "V"],
  ],
};
/** Consequent endings (after restating the antecedent's first two slots). */
const CADENCE: Record<Mode, string[][]> = {
  major: [
    ["IV V7", "I"],
    ["ii V7", "I"],
    ["V/V V7", "I"],
  ],
  minor: [
    ["iv V7", "i"],
    ["VI V7", "i"],
    ["iv V", "i"],
  ],
};

interface Key {
  tonic: number;
  mode: Mode;
}

/** Lay numerals out as chords, one slot each; a slot "IV V7" splits in two. */
function realise(slots: string[], key: Key, start: number, slotBeats: number, B: number): Chord[] {
  const out: Chord[] = [];
  slots.forEach((slot, i) => {
    const names = slot.split(" ");
    const s0 = start + i * slotBeats;
    // Two chords in a slot: split at the bar line (or mid-bar for one-bar slots).
    const split = names.length === 1 ? [slotBeats] : slotBeats > B ? [slotBeats - B, B] : B === 3 ? [2, 1] : [slotBeats / 2, slotBeats / 2];
    let b = s0;
    names.forEach((n, j) => {
      const [deg, quality] = NUMERALS[key.mode][n] ?? NUMERALS.major[n];
      out.push({ start: b, dur: split[j], root: (key.tonic + deg) % 12, quality });
      b += split[j];
    });
  });
  return out;
}

const chordAt = (chords: Chord[], beat: number) => chords.find((c) => beat >= c.start - 1e-6 && beat < c.start + c.dur - 1e-6) ?? chords[chords.length - 1];

// --- Melody -------------------------------------------------------------------

type Style = "lyrical" | "chorale" | "dance" | "march" | "heroic";
const STYLE: Record<string, Style> = {
  hymn: "chorale",
  nocturne: "lyrical",
  pastoral: "dance",
  waltz: "dance",
  march: "march",
  heroic: "heroic",
  elegy: "lyrical",
  scherzo: "dance",
  lullaby: "lyrical",
  romance: "lyrical",
  sea: "lyrical",
  tempest: "heroic",
};

/** One-bar rhythm patterns (in beats) by style and meter. */
const RHYTHMS: Record<Style, Record<number, number[][]>> = {
  lyrical: {
    4: [[2, 1, 1], [1, 1, 2], [1.5, 0.5, 1, 1], [1, 1, 1, 1], [3, 1], [1, 0.5, 0.5, 2], [2, 2]],
    3: [[2, 1], [1, 1, 1], [1.5, 0.5, 1], [1, 2]],
    2: [[1, 1], [1.5, 0.5], [0.5, 0.5, 1], [2]],
  },
  chorale: {
    4: [[1, 1, 1, 1], [2, 1, 1], [2, 2], [1, 1, 2]],
    3: [[2, 1], [1, 1, 1], [3]],
    2: [[1, 1], [2]],
  },
  dance: {
    4: [[1, 1, 1, 1], [0.5, 0.5, 1, 1, 1], [1, 1, 2]],
    3: [[1, 1, 1], [2, 1], [0.5, 0.5, 1, 1], [1, 0.5, 0.5, 1], [1.5, 0.5, 1]],
    2: [[0.5, 0.5, 1], [1, 1], [0.5, 0.5, 0.5, 0.5]],
  },
  march: {
    4: [[1, 1, 1, 1], [1.5, 0.5, 1, 1], [0.75, 0.25, 0.75, 0.25, 2], [1, 0.5, 0.5, 2]],
    3: [[1, 1, 1], [2, 1], [1.5, 0.5, 1]],
    2: [[1, 1], [0.75, 0.25, 1], [0.5, 0.5, 1], [1.5, 0.5]],
  },
  heroic: {
    4: [[1.5, 0.5, 2], [1, 1, 1.5, 0.5], [0.75, 0.25, 1, 2], [2, 1, 1], [3, 1]],
    3: [[2, 1], [1.5, 0.5, 1], [3]],
    2: [[1, 1], [0.75, 0.25, 1], [1.5, 0.5]],
  },
};
/** Bar patterns that end with a held note, for a half cadence. */
const HALF_CADENCE: Record<number, number[][]> = { 4: [[1, 1, 2], [2, 2]], 3: [[1, 2], [3]], 2: [[2]] };

type SlotKind = "open" | "half" | "final";
function slotRhythm(rng: Rng, style: Style, B: number, unit: number, kind: SlotKind): number[] {
  if (kind === "final") return [B * unit];
  const out: number[] = [];
  for (let bar = 0; bar < unit; bar++) {
    const last = bar === unit - 1;
    out.push(...choose(rng, kind === "half" && last ? HALF_CADENCE[B] : RHYTHMS[style][B]));
  }
  return out;
}

interface ThemeCtx {
  rng: Rng;
  key: Key;
  chords: Chord[]; // relative to beat 0, 8 slots
  B: number;
  unit: number;
  slotBeats: number;
  style: Style;
  lo: number;
  hi: number;
}

const SCALE: Record<Mode, number[]> = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };

/** Pitch classes a melody may use over a chord: the scale, adjusted for chromatic chord tones. */
function allowedPcs(key: Key, chord: Chord): Set<number> {
  const scale = SCALE[key.mode].map((d) => (key.tonic + d) % 12);
  const tones = chordTones(chord);
  const chromatic = tones.filter((t) => !scale.includes(t));
  // Drop scale degrees a semitone from a chromatic chord tone (B♭ against B♮ in a minor V).
  const out = new Set(scale.filter((p) => !chromatic.some((c) => (p - c + 12) % 12 === 1 || (c - p + 12) % 12 === 1)));
  for (const t of tones) out.add(t);
  return out;
}

function isStrong(beat: number, B: number): boolean {
  const pos = ((beat % B) + B) % B;
  return pos < 1e-6 || (B === 4 && Math.abs(pos - 2) < 1e-6);
}

interface MelodyState {
  prev: number;
  prevNct: boolean;
  leapDir: number;
}

/** Choose one pitch under the voice-leading rules. */
function choosePitch(ctx: ThemeCtx, st: MelodyState, beat: number, dur: number, target: number, end?: "half" | "final"): number {
  const chord = chordAt(ctx.chords, beat);
  const tones = chordTones(chord);
  const allowed = allowedPcs(ctx.key, chord);
  const raised = (ctx.key.tonic + 11) % 12;
  const flat6 = (ctx.key.tonic + 8) % 12;
  const strong = isStrong(beat, ctx.B) || dur >= 1.5;
  let best = st.prev;
  let bestCost = Infinity;
  for (let m = ctx.lo; m <= ctx.hi; m++) {
    const pc = m % 12;
    if (!allowed.has(pc)) continue;
    const iv = m - st.prev;
    const a = Math.abs(iv);
    const ct = tones.includes(pc);
    let cost = 0;
    // Intervals: steps are free, thirds cheap, larger leaps costly, tritone/7ths banned.
    if (a === 0) cost += ctx.style === "march" || ctx.style === "chorale" ? 0.6 : 1.6;
    else if (a <= 2) cost += 0;
    else if (a <= 4) cost += 0.8;
    else if (a === 5 || a === 7) cost += 2.2;
    else if (a === 8 || a === 9) cost += 4;
    else if (a === 12) cost += 5;
    else cost += 99;
    // Augmented second (♭6 ↔ raised 7 in minor).
    if (a === 3 && ((pc === raised && st.prev % 12 === flat6) || (pc === flat6 && st.prev % 12 === raised))) cost += 20;
    // Non-chord tones: only weak, short and stepwise.
    if (!ct) {
      cost += strong ? 9 : a > 2 ? 7 : dur > 1 ? 3 : 1.2;
      // On a beat the accompaniment also strikes, avoid a semitone rub with the chord.
      const onBeat = Math.abs(beat - Math.round(beat)) < 1e-6;
      if (onBeat && tones.some((t) => (pc - t + 12) % 12 === 1 || (t - pc + 12) % 12 === 1)) cost += 5;
    }
    // A non-chord tone must resolve by step.
    if (st.prevNct && (a === 0 || a > 2)) cost += 12;
    // After a leap, turn back by step.
    if (st.leapDir !== 0 && Math.sign(iv) === st.leapDir) cost += 3;
    if (st.leapDir !== 0 && a > 2) cost += 1.5;
    // Contour.
    cost += Math.abs(m - target) * 0.28;
    if (end === "final" && pc !== ctx.key.tonic) cost += 60;
    if (end === "half") cost += ct ? (pc === chord.root ? 0.8 : 0) : 30;
    cost += ctx.rng() * 1.4;
    if (cost < bestCost) {
      bestCost = cost;
      best = m;
    }
  }
  const iv = best - st.prev;
  st.prevNct = !tones.includes(best % 12);
  st.leapDir = Math.abs(iv) >= 5 ? Math.sign(iv) : 0;
  st.prev = best;
  return best;
}

/** Contour target height (0–1) across the 8-slot period: two arches, the second higher. */
function contour(x: number): number {
  if (x < 4) return 0.4 + 0.3 * Math.sin((Math.PI * x) / 4);
  if (x < 6) return 0.4 + 0.3 * Math.sin((Math.PI * (x - 4)) / 4);
  if (x < 7) return 0.72 + 0.24 * Math.sin(Math.PI * (x - 6));
  return 0.2;
}

function diatonicShift(m: number, steps: number, key: Key): number | null {
  const scale = SCALE[key.mode].map((d) => (key.tonic + d) % 12);
  if (!scale.includes(m % 12)) return null;
  let x = m;
  let n = Math.abs(steps);
  const dir = Math.sign(steps);
  while (n > 0) {
    x += dir;
    if (scale.includes(((x % 12) + 12) % 12)) n--;
  }
  return x;
}

/**
 * Write an 8-slot period. Returns notes relative to beat 0.
 * Slots 4–5 restate slots 0–1 (the hallmark of a classical period).
 */
function writeTheme(ctx: ThemeCtx): Note[] {
  const { rng, slotBeats, B, unit, style } = ctx;
  const r0 = slotRhythm(rng, style, B, unit, "open");
  const r1 = slotRhythm(rng, style, B, unit, "open");
  const r2 = rng() < 0.55 ? r0 : slotRhythm(rng, style, B, unit, "open");
  const r3 = slotRhythm(rng, style, B, unit, "half");
  const r6 = slotRhythm(rng, style, B, unit, "open");
  const r7 = slotRhythm(rng, style, B, unit, "final");

  const span = ctx.hi - ctx.lo;
  const target = (x: number) => ctx.lo + span * contour(x);
  const notes: Note[] = [];
  // Open on the third or fifth of the tonic chord, mid-register.
  const first = chordTones(ctx.chords[0]);
  let start = ctx.lo;
  let bestD = Infinity;
  for (let m = ctx.lo; m <= ctx.hi; m++) {
    if (!first.includes(m % 12) || m % 12 === ctx.chords[0].root) continue;
    const d = Math.abs(m - target(0)) + rng() * 2;
    if (d < bestD) {
      bestD = d;
      start = m;
    }
  }
  const st: MelodyState = { prev: start, prevNct: false, leapDir: 0 };

  const writeSlot = (slot: number, rhythm: number[], end?: "half" | "final") => {
    let b = slot * slotBeats;
    rhythm.forEach((d, i) => {
      const isLast = i === rhythm.length - 1;
      const m = slot === 0 && i === 0 ? start : choosePitch(ctx, st, b, d, target(b / slotBeats), isLast ? end : undefined);
      notes.push({ midi: m, start: b, dur: d, vel: 0 });
      b += d;
    });
  };

  writeSlot(0, r0);
  writeSlot(1, r1);
  // Slot 2: try a sequence of slot 0 (same rhythm, shifted a step or two).
  let sequenced = false;
  if (r2 === r0) {
    const motif = notes.filter((n) => n.start < slotBeats);
    for (const k of rng() < 0.5 ? [-1, 1, -2, 2] : [1, -1, 2, -2]) {
      const moved = motif.map((n) => ({ ...n, start: n.start + 2 * slotBeats, midi: diatonicShift(n.midi, k, ctx.key) ?? -1 }));
      const ok = moved.every((n, i) => {
        if (n.midi < ctx.lo || n.midi > ctx.hi) return false;
        const c = chordAt(ctx.chords, n.start);
        if (!allowedPcs(ctx.key, c).has(n.midi % 12)) return false;
        if ((isStrong(n.start, B) || n.dur >= 1.5) && !chordTones(c).includes(n.midi % 12)) return false;
        const p = i === 0 ? st.prev : moved[i - 1].midi;
        const a = Math.abs(n.midi - p);
        return a !== 6 && a <= 7;
      });
      if (ok) {
        notes.push(...moved);
        st.prev = moved[moved.length - 1].midi;
        st.prevNct = !chordTones(chordAt(ctx.chords, moved[moved.length - 1].start)).includes(st.prev % 12);
        st.leapDir = 0;
        sequenced = true;
        break;
      }
    }
  }
  if (!sequenced) writeSlot(2, r2);
  writeSlot(3, r3, "half");
  // Consequent: restate the opening, then climb to the climax and cadence.
  for (const n of notes.filter((n) => n.start < 2 * slotBeats)) notes.push({ ...n, start: n.start + 4 * slotBeats });
  const restated = notes[notes.length - 1];
  st.prev = restated.midi;
  st.prevNct = !chordTones(chordAt(ctx.chords, restated.start)).includes(st.prev % 12);
  st.leapDir = 0;
  writeSlot(6, r6);
  writeSlot(7, r7, "final");

  // Dynamics: shape each phrase toward its peak; accent downbeats.
  const peak = Math.max(...notes.map((n) => n.midi));
  for (const n of notes) n.vel = 0.06 * ((n.midi - ctx.lo) / Math.max(1, peak - ctx.lo)) + (isStrong(n.start, B) ? 0.03 : 0);
  return notes.sort((a, b) => a.start - b.start);
}

// --- Orchestra ----------------------------------------------------------------

const PART_INFO: [id: string, name: string, instrument: Part["instrument"]][] = [
  ["vln1", "First Violins", "violin"],
  ["vln2", "Second Violins", "violin"],
  ["vla", "Violas", "viola"],
  ["vc", "Cellos", "cello"],
  ["cb", "Double Basses", "contrabass"],
  ["fl", "Flutes", "flute"],
  ["ob", "Oboes", "oboe"],
  ["cl", "Clarinets", "clarinet"],
  ["bn", "Bassoons", "bassoon"],
  ["hn", "Horns", "horn"],
  ["tpt", "Trumpets", "trumpet"],
  ["tbn", "Trombones", "trombone"],
  ["tba", "Tuba", "tuba"],
  ["timp", "Timpani", "timpani"],
];

/** Sounding ranges each part is written within. */
export const PART_RANGE: Record<string, [number, number]> = {
  vln1: [55, 100],
  vln2: [55, 93],
  vla: [48, 84],
  vc: [36, 76],
  cb: [28, 55],
  fl: [60, 96],
  ob: [58, 91],
  cl: [50, 91],
  bn: [34, 72],
  hn: [41, 77],
  tpt: [54, 82],
  tbn: [40, 72],
  tba: [28, 58],
  timp: [36, 57],
};

const LEAD_PART: Record<Lead, { part: string; window: [number, number] }> = {
  violins: { part: "vln1", window: [67, 93] },
  flute: { part: "fl", window: [72, 96] },
  oboe: { part: "ob", window: [62, 88] },
  clarinet: { part: "cl", window: [55, 86] },
  cello: { part: "vc", window: [48, 74] },
  horn: { part: "hn", window: [53, 77] },
  trumpet: { part: "tpt", window: [60, 82] },
  viola: { part: "vla", window: [55, 79] },
  bassoon: { part: "bn", window: [43, 69] },
};

const STRING_PARTS = new Set(["vln1", "vln2", "vla", "vc", "cb"]);

/** Move a melody by octaves to sit best in a window. */
function place(notes: Note[], window: [number, number]): number {
  const lo = Math.min(...notes.map((n) => n.midi));
  const hi = Math.max(...notes.map((n) => n.midi));
  const centre = (window[0] + window[1]) / 2;
  let best = 0;
  let bestCost = Infinity;
  for (const shift of [-36, -24, -12, 0, 12, 24, 36]) {
    const out = Math.max(0, window[0] - (lo + shift)) + Math.max(0, hi + shift - window[1]);
    const cost = out * 10 + Math.abs((lo + hi) / 2 + shift - centre);
    if (cost < bestCost) {
      bestCost = cost;
      best = shift;
    }
  }
  return best;
}

const name = (m: number) => noteName(m);
const range = (part: string, lo?: number, hi?: number): [string, string] => [name(Math.max(lo ?? -Infinity, PART_RANGE[part][0])), name(Math.min(hi ?? Infinity, PART_RANGE[part][1]))];

function arpeggio(chords: Chord[], lo: number, hi: number, B: number, vel: number, step = 0.5): Note[] {
  const pattern = B === 4 ? [0, 2, 3, 4, 5, 4, 3, 2] : B === 3 ? [0, 2, 3, 4, 3, 2] : [0, 2, 3, 2];
  const out: Note[] = [];
  for (const c of chords) {
    let root = lo;
    while (root % 12 !== c.root) root++;
    const tones = chordTones(c);
    const ladder: number[] = [];
    for (let m = root; m <= hi && ladder.length < 7; m++) if (tones.includes(m % 12)) ladder.push(m);
    for (let b = c.start; b < c.start + c.dur - 1e-6; b += step) {
      const k = Math.round((b - Math.floor(b / B + 1e-6) * B) / step);
      const m = ladder[Math.min(pattern[k % pattern.length], ladder.length - 1)];
      out.push({ midi: m, start: b, dur: step * 0.98, vel: vel * (k === 0 ? 1.08 : 0.92) });
    }
  }
  return out;
}

/** Group short adjacent notes under slurs, as a string player would phrase them. */
function slurs(notes: Note[], maxBeats: number, idStart: number): number {
  let id = idStart;
  let group: Note[] = [];
  const flush = () => {
    if (group.length >= 2) {
      id++;
      for (const n of group) n.slur = id;
    }
    group = [];
  };
  for (const n of notes) {
    const prev = group[group.length - 1];
    const span = group.length ? n.start + n.dur - group[0].start : n.dur;
    if (n.dur > 1 || (prev && Math.abs(prev.start + prev.dur - n.start) > 0.05) || span > maxBeats) flush();
    if (n.dur <= 1) group.push(n);
  }
  flush();
  return id;
}

interface Section {
  name: "intro" | "A1" | "A2" | "B" | "retrans" | "A3" | "coda";
  start: number;
  slots: number;
  chords: Chord[];
}

export function compose(brief: Brief): Score {
  const rng = mulberry32(brief.seed);
  const spec = CHARACTER[brief.character];
  const B = brief.beatsPerBar;
  const barSec = (B * 60) / brief.bpm;
  const unit = barSec < 1.7 ? 2 : 1;
  const slotBeats = B * unit;
  const style = STYLE[brief.character];
  const texture: Texture = spec.texture;
  const home: Key = { tonic: brief.tonic, mode: brief.mode };
  const energy = brief.energy;
  const brassy = energy >= 0.55 || brief.character === "hymn";
  const drums = energy >= 0.45 || brief.character === "hymn";

  // Related key for the episode.
  const away: Key =
    home.mode === "major"
      ? rng() < 0.6
        ? { tonic: (home.tonic + 9) % 12, mode: "minor" }
        : { tonic: (home.tonic + 5) % 12, mode: "major" }
      : rng() < 0.7
        ? { tonic: (home.tonic + 3) % 12, mode: "major" }
        : { tonic: (home.tonic + 5) % 12, mode: "minor" };

  // Harmonic plans.
  const antA = choose(rng, ANTECEDENT[home.mode]);
  const cadA = choose(rng, CADENCE[home.mode]);
  const periodA = [...antA, antA[0], antA[1], ...cadA];
  const antB = choose(rng, ANTECEDENT[away.mode]);
  const cadB = choose(rng, CADENCE[away.mode]);
  const periodB = [...antB, antB[0], antB[1], ...cadB];
  const tonicN = home.mode === "major" ? "I" : "i";
  const picardy = home.mode === "minor" && (brief.character === "elegy" || brief.character === "nocturne" || brief.character === "sea") && rng() < 0.5;
  const introPlan = [tonicN, rng() < 0.5 ? "V" : home.mode === "major" ? "IV" : "iv"];
  const codaPlan =
    brief.character === "hymn" ? ["IV", "I", "I"] : home.mode === "major" ? ["IV", "V7", "I"] : ["iv", "V7", picardy ? "I" : "i"];

  const plan: Omit<Section, "chords" | "start">[] = [
    { name: "intro", slots: 2 },
    { name: "A1", slots: 8 },
    { name: "A2", slots: 8 },
    { name: "B", slots: 8 },
    { name: "retrans", slots: 1 },
    { name: "A3", slots: 8 },
    { name: "coda", slots: 3 },
  ];
  const sections: Section[] = [];
  let beat = 0;
  for (const p of plan) {
    const numerals = p.name === "intro" ? introPlan : p.name === "B" ? periodB : p.name === "retrans" ? ["V7"] : p.name === "coda" ? codaPlan : periodA;
    const key = p.name === "B" ? away : home;
    sections.push({ ...p, start: beat, chords: realise(numerals, key, beat, slotBeats, B) });
    beat += p.slots * slotBeats;
  }
  const fermata = B;
  const end = beat + fermata;
  const last = sections[sections.length - 1];
  last.chords[last.chords.length - 1].dur += fermata;

  // Themes, written once in a reference register and placed per instrument.
  const ref = 60 + home.tonic;
  const themeA = writeTheme({ rng, key: home, chords: realise(periodA, home, 0, slotBeats, B), B, unit, slotBeats, style, lo: ref - 5, hi: ref + 16 });
  const refB = 60 + away.tonic;
  const styleB: Style = style === "heroic" || style === "march" ? "lyrical" : style === "lyrical" ? "chorale" : style;
  const themeB = writeTheme({ rng, key: away, chords: realise(periodB, away, 0, slotBeats, B), B, unit, slotBeats, style: styleB, lo: refB - 5, hi: refB + 16 });

  const parts = new Map<string, Note[]>(PART_INFO.map(([id]) => [id, []]));
  const add = (id: string, notes: Note[]) => {
    const [lo, hi] = PART_RANGE[id];
    for (const n of notes) {
      let m = n.midi;
      while (m < lo) m += 12;
      while (m > hi) m -= 12;
      parts.get(id)!.push({ ...n, midi: m, vel: clamp(n.vel, 0.08, 1) });
    }
  };
  let slurId = 0;
  const melody = (id: string, theme: Note[], at: number, window: [number, number], vel: number, extraShift = 0) => {
    const shift = place(theme, window) + extraShift;
    const legato = style === "march" || brief.character === "scherzo" ? 0.7 : style === "chorale" ? 0.95 : 0.99;
    const notes = theme.map((n) => ({ midi: n.midi + shift, start: n.start + at, dur: n.dur * legato, vel: vel + n.vel }));
    if (STRING_PARTS.has(id)) slurId = slurs(notes, style === "lyrical" ? 2 : 1, slurId);
    add(id, notes);
  };

  const level = (base: number) => clamp(base * (0.7 + 0.45 * energy), 0.15, 0.95);

  /** Accompaniment for a passage in the piece's texture, skipping parts that carry tunes. */
  const accompany = (chords: Chord[], vel: number, busy: Set<string>, opts: { winds?: boolean; brass?: boolean; timp?: boolean; texture?: Texture }) => {
    const tex = opts.texture ?? texture;
    const free = (id: string) => !busy.has(id);
    const offBeats = (ns: Note[]) => ns.filter((n) => Math.abs(n.start % B) > 1e-6);
    // Bass line.
    const bassOpts =
      tex === "waltz" || tex === "staccato"
        ? { rhythm: B as number, legato: 1 / B }
        : tex === "march"
          ? { rhythm: B === 4 ? 2 : 1, legato: 0.5 }
          : tex === "pulse"
            ? { rhythm: 0.5, legato: 0.75 }
            : tex === "chorale"
              ? { rhythm: B === 4 ? 2 : B, legato: 0.95 }
              : { rhythm: "hold" as const, legato: 0.97 };
    // Pastoral drone: the basses hold a tonic pedal (yielding only to the dominant).
    const drone = tex === "drone" ? chords.map((c) => ({ ...c, root: c.root === (home.tonic + 7) % 12 ? c.root : home.tonic })) : chords;
    if (free("vc")) add("vc", bass(chords, { range: range("vc", 36, 57), ...bassOpts, vel }));
    add("cb", bass(drone, { range: range("cb"), ...bassOpts, rhythm: bassOpts.rhythm === 0.5 ? 1 : bassOpts.rhythm, vel: vel * 0.95 }));

    // Inner harmony.
    const inner = (voices: number, id: string, lo: number, hi: number, v: number) => {
      if (!free(id)) return;
      const r = { range: [name(lo), name(hi)] as [string, string], vel: v };
      switch (tex) {
        case "waltz":
        case "staccato":
          return add(id, offBeats(pad(chords, voices, { ...r, rhythm: 1, legato: tex === "waltz" ? 0.45 : 0.3 })));
        case "march":
          return add(id, B === 2 ? pad(chords, voices, { ...r, rhythm: 0.5, legato: 0.5 }).filter((n) => Math.abs((n.start % 1) - 0.5) < 1e-6) : offBeats(pad(chords, voices, { ...r, rhythm: 1, legato: 0.5 })).filter((n) => n.start % 2 > 0.5));
        case "pulse":
          return add(id, pad(chords, voices, { ...r, rhythm: 0.5, legato: 0.7 }));
        case "chorale":
          return add(id, pad(chords, voices, { ...r, rhythm: B === 4 ? 2 : B, legato: 0.95 }));
        default:
          return add(id, pad(chords, voices, { ...r, rhythm: "hold", legato: 0.97 }));
      }
    };
    if (tex === "arpeggio") {
      if (free("vla")) add("vla", arpeggio(chords, 50, 74, B, vel * 0.9, unit === 2 ? 1 : 0.5));
      inner(2, "vln2", 60, 79, vel * 0.7);
    } else {
      inner(2, "vln2", 57, 79, vel * 0.85);
      inner(1, "vla", 50, 69, vel * 0.85);
    }
    if (free("vln1") && (tex === "pad" || tex === "arpeggio" || tex === "drone" || tex === "chorale")) inner(1, "vln1", 72, 86, vel * 0.55);
    else if (free("vln1")) inner(2, "vln1", 67, 84, vel * 0.7);

    if (opts.winds) {
      if (free("cl")) add("cl", pad(chords, 2, { range: range("cl", 55, 77), vel: vel * 0.75, rhythm: "hold", legato: 0.97 }));
      if (free("bn")) add("bn", bass(chords, { range: range("bn", 38, 60), vel: vel * 0.8, rhythm: "hold", legato: 0.95 }));
      if (free("hn")) add("hn", pad(chords, 2, { range: range("hn", 53, 72), vel: vel * 0.8, rhythm: tex === "chorale" ? (B === 4 ? 2 : B) : "hold", legato: 0.95 }));
      if (free("fl") && tex === "chorale") add("fl", pad(chords, 1, { range: range("fl", 74, 86), vel: vel * 0.6, rhythm: "hold", legato: 0.97 }));
      if (free("ob") && (tex === "chorale" || tex === "drone")) add("ob", pad(chords, 1, { range: range("ob", 67, 79), vel: vel * 0.6, rhythm: "hold", legato: 0.97 }));
    }
    if (opts.brass) {
      if (free("tbn")) add("tbn", pad(chords, 2, { range: range("tbn", 45, 65), vel: vel * 0.8, rhythm: tex === "chorale" ? (B === 4 ? 2 : B) : "hold", legato: 0.95 }));
      if (free("tba")) add("tba", bass(chords, { range: range("tba", 29, 50), vel: vel * 0.85, rhythm: "hold", legato: 0.95 }));
      if (free("tpt") && energy >= 0.6) add("tpt", pad(chords, 1, { range: range("tpt", 62, 76), vel: vel * 0.7, rhythm: "hold", legato: 0.95 }));
    }
    if (opts.timp) {
      for (const c of chords) {
        if (c.root !== home.tonic && c.root !== (home.tonic + 7) % 12) continue;
        add("timp", [{ midi: timpPitch(c.root), start: c.start, dur: 1, vel: vel * 0.85 }]);
        if (tex === "march" || tex === "pulse") for (let b = c.start + B; b < c.start + c.dur - 1e-6; b += B) add("timp", [{ midi: timpPitch(c.root), start: b, dur: 1, vel: vel * 0.6 }]);
      }
    }
  };

  /** Tonic between D2 and C♯3; dominant a fourth below (or a fifth above). */
  const timpTonic = 38 + ((home.tonic - 2 + 12) % 12);
  const timpPitch = (pc: number) => {
    if (pc === home.tonic) return timpTonic;
    const below = timpTonic - 5;
    return below >= 33 ? below : timpTonic + 7;
  };
  const timpRoll = (pc: number, start: number, beats: number, from: number, to: number) => {
    const n = Math.round(beats / 0.25);
    const m = timpPitch(pc);
    add("timp", Array.from({ length: n }, (_, i) => ({ midi: m, start: start + i * 0.25, dur: 0.25, vel: from + ((to - from) * i) / Math.max(1, n - 1) })));
  };

  const annotations: Annotation[] = [];
  const [L1, L2, L3] = brief.leads;
  const lead1 = LEAD_PART[L1];
  const lead2 = LEAD_PART[L2];
  const lead3 = LEAD_PART[L3];

  for (const s of sections) {
    switch (s.name) {
      case "intro": {
        const v = level(0.42);
        if (brassy && (texture === "pulse" || texture === "march" || brief.character === "hymn")) {
          // A fanfare: brass chords over a timpani roll.
          add("hn", pad(s.chords, 2, { range: range("hn", 53, 72), vel: v + 0.1, rhythm: B === 4 ? 2 : B, legato: 0.9 }));
          add("tpt", pad(s.chords, 2, { range: range("tpt", 62, 77), vel: v + 0.05, rhythm: B === 4 ? 2 : B, legato: 0.7 }));
          add("tbn", pad(s.chords, 2, { range: range("tbn", 45, 65), vel: v + 0.05, rhythm: "hold", legato: 0.95 }));
          add("tba", bass(s.chords, { range: range("tba", 29, 50), vel: v, rhythm: "hold", legato: 0.95 }));
          if (drums) timpRoll(home.tonic, s.start, s.slots * slotBeats - 1, v * 0.5, v + 0.2);
          annotations.push({ beat: s.start, text: "Introduction: a fanfare in the brass, over a timpani roll." });
        } else {
          accompany(s.chords, v, new Set(), {});
          annotations.push({ beat: s.start, text: `Introduction: the strings set the scene for ${brief.imagery}.` });
        }
        break;
      }
      case "A1": {
        const v = level(0.5);
        melody(lead1.part, themeA, s.start, lead1.window, v + 0.14);
        accompany(s.chords, v, new Set([lead1.part]), {});
        annotations.push({ beat: s.start, text: `The theme, sung by the ${LEAD_LABEL[L1]}.` });
        break;
      }
      case "A2": {
        const v = level(0.58);
        melody(lead2.part, themeA, s.start, lead2.window, v + 0.14);
        // A counter-melody: a slow inner line that moves by the nearest chord tone.
        const counter = lead2.part === "vc" ? "hn" : L2 === "horn" ? "vc" : rng() < 0.5 ? "vc" : "hn";
        const window = counter === "vc" ? [55, 67] : [55, 70];
        add(counter, pad(s.chords, 1, { range: [name(window[0]), name(window[1])], rhythm: unit === 2 ? B : B === 4 ? 2 : B, vel: v + 0.04, legato: 0.98 }));
        accompany(s.chords, v * 0.92, new Set([lead2.part, counter]), { winds: true });
        annotations.push({ beat: s.start, text: `The ${LEAD_LABEL[L2]} take up the theme; the ${counter === "vc" ? "cellos" : "horns"} answer beneath.` });
        break;
      }
      case "B": {
        const v = level(texture === "pulse" ? 0.55 : 0.46);
        melody(lead3.part, themeB, s.start, lead3.window, v + 0.15);
        accompany(s.chords, v * 0.9, new Set([lead3.part]), { texture: texture === "pulse" || texture === "march" ? "pad" : texture });
        annotations.push({ beat: s.start, text: `An episode in ${keyName(away.tonic, away.mode)}, led by the ${LEAD_LABEL[L3]}.` });
        break;
      }
      case "retrans": {
        const v = level(0.55);
        const len = s.slots * slotBeats;
        const c = s.chords;
        add("vln1", pad(c, 2, { range: range("vln1", 67, 86), vel: v, rhythm: "hold", ramp: [v * 0.8, v * 1.2] }));
        add("vln2", pad(c, 2, { range: range("vln2", 60, 77), vel: v, rhythm: energy > 0.5 ? 0.5 : "hold", legato: 0.8, ramp: [v * 0.8, v * 1.2] }));
        add("vla", pad(c, 1, { range: range("vla", 52, 69), vel: v, rhythm: energy > 0.5 ? 0.5 : "hold", legato: 0.8, ramp: [v * 0.8, v * 1.2] }));
        add("vc", bass(c, { range: range("vc", 36, 55), vel: v }));
        add("cb", bass(c, { range: range("cb"), vel: v }));
        add("hn", pad(c, 2, { range: range("hn", 53, 72), vel: v, ramp: [v * 0.7, v * 1.2] }));
        if (drums) timpRoll((home.tonic + 7) % 12, s.start, len, v * 0.4, v + 0.2);
        annotations.push({ beat: s.start, text: "The music gathers itself on the dominant\u2026" });
        break;
      }
      case "A3": {
        const v = level(0.78);
        const busy = new Set(["vln1", "fl"]);
        melody("vln1", themeA, s.start, LEAD_PART.violins.window, v + 0.12);
        const flShift = place(themeA, [74, 96]) - place(themeA, LEAD_PART.violins.window);
        melody("fl", themeA, s.start, [74, 96], v + 0.05, flShift >= 0 ? 0 : 12);
        if (!busy.has(lead1.part) && lead1.part !== "vc") {
          busy.add(lead1.part);
          melody(lead1.part, themeA, s.start, lead1.window, v + 0.08);
        }
        if (brassy && (style === "heroic" || style === "march" || brief.character === "hymn") && !busy.has("tpt")) {
          busy.add("tpt");
          melody("tpt", themeA, s.start, LEAD_PART.trumpet.window, v);
        }
        if (energy >= 0.5 && !busy.has("ob")) {
          busy.add("ob");
          melody("ob", themeA, s.start, LEAD_PART.oboe.window, v - 0.05);
        }
        accompany(s.chords, v * 0.88, busy, { winds: true, brass: brassy, timp: drums });
        annotations.push({ beat: s.start, text: "The full orchestra returns with the theme." });
        break;
      }
      case "coda": {
        const v = level(0.66);
        const finalChord = s.chords[s.chords.length - 1];
        const body = s.chords.slice(0, -1);
        accompany(body, v, new Set(), { winds: true, brass: brassy, timp: false });
        // A closing phrase: the theme's cadence, in the first violins and lead.
        const tail = themeA.filter((n) => n.start >= 6 * slotBeats).map((n) => ({ ...n, start: n.start - 6 * slotBeats }));
        if (tail.length) {
          const shift = place(themeA, LEAD_PART.violins.window);
          add("vln1", tail.map((n) => ({ midi: n.midi + shift, start: s.start + slotBeats + n.start, dur: n.dur * 0.98, vel: v + 0.08 })).filter((n) => n.start < finalChord.start + finalChord.dur));
        }
        // Final chord: everyone holds.
        const hold = [finalChord];
        const fv = level(brief.character === "lullaby" || brief.character === "nocturne" || brief.character === "elegy" ? 0.45 : 0.82);
        for (const [id, voices, lo, hi] of [
          ["vln1", 2, 72, 88],
          ["vln2", 2, 64, 79],
          ["vla", 2, 55, 69],
          ["fl", 1, 74, 88],
          ["ob", 1, 67, 79],
          ["cl", 2, 60, 74],
          ["hn", 2, 53, 69],
        ] as const)
          add(id, pad(hold, voices, { range: [name(lo), name(hi)], vel: fv * (id === "vln1" ? 1 : 0.85), rhythm: "hold", legato: 1 }));
        add("vc", bass(hold, { range: range("vc", 36, 55), vel: fv, legato: 1 }));
        add("cb", bass(hold, { range: range("cb"), vel: fv, legato: 1 }));
        add("bn", bass(hold, { range: range("bn", 38, 55), vel: fv * 0.8, legato: 1 }));
        if (brassy) {
          add("tpt", pad(hold, 1, { range: range("tpt", 64, 76), vel: fv * 0.8, legato: 1 }));
          add("tbn", pad(hold, 2, { range: range("tbn", 45, 62), vel: fv * 0.8, legato: 1 }));
          add("tba", bass(hold, { range: range("tba", 29, 46), vel: fv * 0.8, legato: 1 }));
        }
        if (drums) timpRoll(home.tonic, finalChord.start, finalChord.dur - 0.5, fv * 0.5, fv);
        annotations.push({ beat: s.start, text: brief.character === "hymn" ? "Coda: a closing \u201CAmen\u201D." : picardy ? "Coda: the minor gives way to a major chord at the last." : "Coda." });
        break;
      }
    }
  }

  // Tempo: a breath before the return, a ritardando into the final chord.
  const retrans = sections.find((s) => s.name === "retrans")!;
  const a3 = sections.find((s) => s.name === "A3")!;
  const bpm = brief.bpm;
  const tempo: TempoPoint[] = [
    { beat: 0, bpm },
    { beat: retrans.start, bpm },
    { beat: a3.start, bpm: bpm * 0.88 },
    { beat: a3.start + 0.5, bpm },
    { beat: last.start + slotBeats, bpm },
    { beat: end, bpm: bpm * 0.7 },
  ];

  const partList: Part[] = PART_INFO.map(([id, partName, instrument]) => ({
    id,
    name: partName,
    instrument,
    notes: parts.get(id)!.sort((a, b) => a.start - b.start || a.midi - b.midi),
  }));

  const key = keyName(home.tonic, home.mode);
  const meterName = B === 3 ? "3/4" : B === 2 ? "2/4" : "4/4";
  const date = new Date();
  return {
    id: `commission-${brief.seed.toString(36)}`,
    title: brief.title,
    subtitle: `A ${spec.label} for orchestra`,
    composer: "The Virtual Symphony",
    composerDates: `composed ${date.getFullYear()}`,
    era: "A commission",
    key,
    tags: ["commission", brief.character],
    programNote:
      brief.note ??
      `Composed for you from the words \u201C${brief.prompt.trim()}\u201D. A ${spec.label} in ${key}, ${meterName}, at ${bpm} beats a minute: a theme for the ${LEAD_LABEL[L1]}, taken up by the ${LEAD_LABEL[L2]}, an episode in ${keyName(away.tonic, away.mode)} for the ${LEAD_LABEL[L3]}, and a return for full orchestra.`,
    provenance: {
      composer: "The Virtual Symphony composer engine",
      composed: date.toISOString().slice(0, 10),
      status: "An original composition, written for you. No third-party copyright.",
      edition: `Rule-based composer, seed ${brief.seed}${brief.source === "maestro" ? "; brief interpreted by Claude" : ""}.`,
      sound: "VSCO 2 Community Edition orchestral samples (CC0).",
    },
    meter: [{ beat: 0, beatsPerBar: B }],
    tempo,
    parts: partList,
    annotations,
    lengthBeats: end,
  };
}
