import type { InstrumentKind } from "./types";

/*
 * How a player finds a note: which string, finger and hand position on the
 * strings; which valves on the trumpet, horn and tuba; which slide position on
 * the trombone. Worked out from the pitch, so every piece gets fingerings with
 * no extra data. These are standard choices for a learner (first position and
 * open strings where they fit, the plainest valve combination); good players
 * often choose others.
 */

export interface StringFingering {
  kind: "string";
  /** Open strings, low to high (sounding MIDI). */
  strings: number[];
  /** Which string (index into `strings`). */
  string: number;
  /** 0 = open string, else 1–4. */
  finger: number;
  /** Semitones above the open string. */
  semitones: number;
  /** "1st position", "half position", "thumb position"… (empty for an open string). */
  position: string;
  /** "extended", "low", "high"… or empty. */
  note: string;
}

export interface ValveFingering {
  kind: "valves";
  /** How many valves the instrument has. */
  count: number;
  /** Valves held down (1-based); empty = open. */
  down: number[];
}

export interface SlideFingering {
  kind: "slide";
  /** 1 (slide in) to 7 (all the way out). */
  position: number;
}

export type Fingering = StringFingering | ValveFingering | SlideFingering | WoodwindFingering;

/* --- Strings ---------------------------------------------------------------- */

interface StringSpec {
  /** Open strings, low to high (sounding MIDI). */
  open: number[];
  /** Hand positions: where the first finger sits (semitones above the open string), and its name. */
  positions: [number, string][];
  /** Finger for a note `o` semitones above the first finger (null: out of the hand's reach). */
  finger: (o: number) => { finger: number; note: string } | null;
}

const ORD = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"];
const named = (bases: number[]) => bases.map((b, i): [number, string] => [b, `${ORD[i]} position`]);

// Violin and viola: tone, tone, semitone (or other patterns) between fingers; a hand spans a fourth.
const upper = (o: number) => {
  if (o === -1) return { finger: 1, note: "low" };
  if (o === 0) return { finger: 1, note: "" };
  if (o === 1) return { finger: 2, note: "low" };
  if (o === 2) return { finger: 2, note: "high" };
  if (o === 3) return { finger: 3, note: "" };
  if (o === 4) return { finger: 3, note: "high" };
  if (o === 5) return { finger: 4, note: "" };
  return null;
};
const UPPER_POSITIONS = named([2, 4, 5, 7, 9, 10, 12, 14]);

const SPECS: Partial<Record<InstrumentKind, StringSpec>> = {
  violin: { open: [55, 62, 69, 76], positions: UPPER_POSITIONS, finger: upper },
  viola: { open: [48, 55, 62, 69], positions: UPPER_POSITIONS, finger: upper },
  // Cello: a semitone between fingers; the hand spans a minor third, stretched for a major third.
  cello: {
    open: [36, 43, 50, 57],
    positions: [...named([2, 3, 5, 7, 9, 10, 12]), [14, "thumb position"], [16, "thumb position"], [19, "thumb position"]],
    finger: (o) => {
      if (o === -1) return { finger: 1, note: "extended back" };
      if (o >= 0 && o <= 3) return { finger: o + 1, note: "" };
      if (o === 4) return { finger: 4, note: "extended" };
      return null;
    },
  },
  // Double bass (sounding pitch): fingers 1, 2 and 4, a semitone apart; a hand spans a tone.
  contrabass: {
    open: [28, 33, 38, 43],
    positions: [
      [1, "half position"],
      [2, "1st position"],
      [3, "2nd position"],
      [4, "2½ position"],
      [5, "3rd position"],
      [6, "3½ position"],
      [7, "4th position"],
      [8, "5th position"],
      [9, "6th position"],
      [10, "7th position"],
      [12, "thumb position"],
      [14, "thumb position"],
      [17, "thumb position"],
    ],
    finger: (o) => (o === 0 ? { finger: 1, note: "" } : o === 1 ? { finger: 2, note: "" } : o === 2 ? { finger: 4, note: "" } : null),
  },
};

function stringFingering(spec: StringSpec, midi: number): StringFingering | null {
  // The highest string at or below the note: the lower strings then need only
  // first position (strings are a fifth or a fourth apart), and higher notes
  // climb the top string.
  let s = -1;
  for (let i = spec.open.length - 1; i >= 0; i--) {
    if (midi >= spec.open[i]) {
      s = i;
      break;
    }
  }
  if (s < 0) return null;
  const d = midi - spec.open[s];
  const base = { kind: "string" as const, strings: spec.open, string: s, semitones: d };
  if (d === 0) return { ...base, finger: 0, position: "", note: "" };
  // Stretches only where no plain hand position reaches the note.
  for (const stretch of [false, true]) {
    for (const [b, name] of spec.positions) {
      const f = spec.finger(d - b);
      if (f && (stretch || !f.note.startsWith("extended"))) return { ...base, finger: f.finger, position: name, note: f.note };
    }
  }
  return null;
}

/* --- Brass ------------------------------------------------------------------ */

/*
 * A brass instrument plays the notes of its harmonic series with no valves;
 * each valve (or slide position) lowers the whole series. For a note, take the
 * nearest open note at or above it and lower it the least. (The flat 7th and
 * 11th harmonics are left out, as players do.)
 */
interface BrassSpec {
  /** Open notes (written MIDI for trumpet and horn; sounding for tuba and trombone). */
  open: number[];
  /** How far each combination lowers, in semitones → the valves down. */
  combos: Record<number, number[]>;
  count: number;
}

const THREE: Record<number, number[]> = { 0: [], 1: [2], 2: [1], 3: [1, 2], 4: [2, 3], 5: [1, 3], 6: [1, 2, 3] };

const BRASS: Partial<Record<InstrumentKind, BrassSpec>> = {
  // B♭ trumpet, written pitch: C4 G4 C5 E5 G5 C6 D6 E6.
  trumpet: { open: [48, 60, 67, 72, 76, 79, 84, 86, 88], combos: THREE, count: 3 },
  // F horn (the F side of a double horn), written pitch.
  horn: { open: [48, 55, 60, 64, 67, 72, 74, 76, 79, 84], combos: THREE, count: 3 },
  // CC tuba, four valves (the 4th lowers a fourth), sounding pitch.
  tuba: {
    open: [24, 36, 43, 48, 52, 55, 60, 62, 64],
    combos: { ...THREE, 5: [4], 6: [2, 4], 7: [1, 4], 8: [1, 2, 4] },
    count: 4,
  },
};

// Tenor trombone, sounding pitch: B♭ partials.
const TROMBONE_OPEN = [34, 46, 53, 58, 62, 65, 70, 72, 74, 77];

function lowerFrom(open: number[], midi: number, max: number): number | null {
  let best: number | null = null;
  for (const o of open) {
    const d = o - midi;
    if (d >= 0 && d <= max && (best === null || d < best)) best = d;
  }
  return best;
}

/* --- What the panel asks for ----------------------------------------------- */

/** Does this instrument have fingerings here? */
export function hasFingering(kind: InstrumentKind): boolean {
  return kind in SPECS || kind in BRASS || kind in WOODWIND || kind === "trombone" || kind === "harpsichord" || kind === "timpani";
}

/**
 * The fingering for a note. `sounding` is concert pitch; `written` is what the
 * player reads (for trumpet and horn, the valves follow the written note).
 */
export function fingeringFor(kind: InstrumentKind, sounding: number, written: number): Fingering | null {
  const spec = SPECS[kind];
  if (spec) return stringFingering(spec, sounding);
  const brass = BRASS[kind];
  if (brass) {
    const pitch = kind === "tuba" ? sounding : written;
    const max = Math.max(...Object.keys(brass.combos).map(Number));
    const d = lowerFrom(brass.open, pitch, max);
    return d === null ? null : { kind: "valves", count: brass.count, down: brass.combos[d] };
  }
  const ww = WOODWIND[kind];
  if (ww) return ww.get(kind === "clarinet" ? written : sounding) ?? null;
  if (kind === "trombone") {
    const d = lowerFrom(TROMBONE_OPEN, sounding, 6);
    return d === null ? null : { kind: "slide", position: d + 1 };
  }
  return null;
}

/** Plain words for a fingering: "A string, 2nd finger (high), 1st position". */
export function describe(f: Fingering, stringNames: string[]): string {
  if (f.kind === "string") {
    const str = `${stringNames[f.string]} string`;
    if (f.finger === 0) return `${str}, open`;
    return `${str}, ${ORD[f.finger - 1]} finger${f.note ? ` (${f.note})` : ""}, ${f.position}`;
  }
  if (f.kind === "valves") return f.down.length ? `Valve${f.down.length > 1 ? "s" : ""} ${f.down.join(" + ")}` : "Open: no valves";
  if (f.kind === "woodwind") {
    const closed = (from: number) => f.holes.slice(from, from + 3).map((h, i) => (h === "O" ? "" : `${i + 1}${h === "H" ? "½" : h === "q" ? "¼" : h === "t" ? "¾" : ""}`)).filter(Boolean);
    const l = closed(0);
    const r = closed(3);
    const hands = [l.length ? `left ${l.join(" ")}` : "", r.length ? `right ${r.join(" ")}` : ""].filter(Boolean).join(", ");
    const thumb = f.thumb === "X" ? "thumb, " : f.thumb === "b" ? "B♭ thumb, " : "";
    return hands || thumb ? `Cover: ${thumb}${hands || "no holes"}`.replace(/, $/, "") : "All holes open";
  }
  return `${ORD[f.position - 1]} position`;
}

/* --- Woodwinds -------------------------------------------------------------- */

/*
 * Standard (first-choice) fingerings from the Woodwind Fingering Guide's basic
 * charts (wfg.woodwind.org), one per note. Each entry: thumb | left hand 1-2-3
 * | right hand 1-2-3 | extra keys. Holes: X closed, O open, H half,
 * q a quarter covered, t three-quarters. Thumb: X closed, O open, b the flute's
 * B♭ thumb, - none (oboe and bassoon thumbs work keys, listed with the keys).
 * Flute, oboe and bassoon by sounding pitch; clarinet by written pitch.
 */

export interface WoodwindFingering {
  kind: "woodwind";
  /** The thumb hole or key: closed, open, the flute's B♭ thumb, or none to show. */
  thumb: "X" | "O" | "b" | null;
  /** Left 1-2-3 then right 1-2-3: X closed, O open, H half, q quarter, t three-quarters. */
  holes: string[];
  /** Other keys pressed, in words ("E♭ key · R pinky"). */
  keys: string[];
}

const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midiOf(name: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name)!;
  return LETTER_PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) + 1) * 12;
}
function chart(rows: Record<string, string>): Map<number, WoodwindFingering> {
  const out = new Map<number, WoodwindFingering>();
  for (const [name, row] of Object.entries(rows)) {
    const [t, l, r, keys = ""] = row.split("|");
    out.set(midiOf(name), {
      kind: "woodwind",
      thumb: t === "-" ? null : (t as "X" | "O" | "b"),
      holes: [...l, ...r],
      keys: keys ? keys.split(",").map((k) => k.trim()) : [],
    });
  }
  return out;
}

const EB = "E♭ key · R pinky";
const GS = "G♯ key · L pinky";
const fluteLow: Record<string, string> = {
  E: "X|XXX|XXO|" + EB,
  F: "X|XXX|XOO|" + EB,
  "F#": "X|XXX|OOX|" + EB,
  G: "X|XXX|OOO|" + EB,
  "G#": `X|XXX|OOO|${GS},${EB}`,
  A: "X|XXO|OOO|" + EB,
  "A#": "b|XOO|OOO|" + EB,
  B: "X|XOO|OOO|" + EB,
  C: "O|XOO|OOO|" + EB,
  "C#": "O|OOO|OOO|" + EB,
};
// The second octave (E5–C♯6) is fingered as the first, overblown.
const octaves = (rows: Record<string, string>, lowOct: number) =>
  Object.fromEntries(
    Object.entries(rows).flatMap(([n, f]) => {
      const up = n.startsWith("C") ? 1 : 0;
      return [
        [`${n}${lowOct + up}`, f],
        [`${n}${lowOct + 1 + up}`, f],
      ];
    }),
  );

const WOODWIND: Partial<Record<InstrumentKind, Map<number, WoodwindFingering>>> = {
  flute: chart({
    C4: "X|XXX|XXX|Low C key · R pinky",
    "C#4": "X|XXX|XXX|Low C♯ key · R pinky",
    D4: "X|XXX|XXX|",
    "D#4": "X|XXX|XXX|" + EB,
    ...octaves(fluteLow, 4),
    D5: "X|OXX|XXX|",
    "D#5": "X|OXX|XXX|" + EB,
    D6: "X|OXX|OOO|" + EB,
    "D#6": `X|XXX|XXX|${GS},${EB}`,
    E6: "X|XXO|XXO|" + EB,
    F6: "X|XOX|XOO|" + EB,
    "F#6": "X|XOX|OOX|" + EB,
    G6: "O|XXX|OOO|" + EB,
    "G#6": `O|OXX|OOO|${GS},${EB}`,
    A6: "X|OXO|XOO|" + EB,
    "A#6": "X|OOO|XOO|D trill key · R hand",
    B6: "X|XOX|OOO|D♯ trill key · R hand",
    C7: "O|XXX|XOO|" + GS,
  }),
  oboe: chart({
    "A#3": "-|XXX|XXX|Low B♭ key · L pinky,Low C key · R pinky",
    B3: "-|XXX|XXX|Low B key · L pinky,Low C key · R pinky",
    C4: "-|XXX|XXX|Low C key · R pinky",
    "C#4": "-|XXX|XXX|Low C♯ key · R pinky",
    D4: "-|XXX|XXX|",
    "D#4": "-|XXX|XXX|E♭ key · R pinky",
    E4: "-|XXX|XXO|",
    F4: "-|XXX|XXO|F key · R hand",
    "F#4": "-|XXX|XOO|",
    G4: "-|XXX|OOO|",
    "G#4": "-|XXX|OOO|G♯ key · L hand",
    A4: "-|XXO|OOO|",
    "A#4": "-|XXO|XOO|",
    B4: "-|XOO|OOO|",
    C5: "-|XOO|XOO|",
    "C#5": "-|HXX|XXX|Low C♯ key · R pinky",
    D5: "-|HXX|XXX|",
    "D#5": "-|HXX|XXX|E♭ key · R pinky",
    E5: "-|XXX|XXO|Octave key · L thumb",
    F5: "-|XXX|XXO|Octave key · L thumb,F key · R hand",
    "F#5": "-|XXX|XOO|Octave key · L thumb",
    G5: "-|XXX|OOO|Octave key · L thumb",
    "G#5": "-|XXX|OOO|Octave key · L thumb,G♯ key · L hand",
    A5: "-|XXO|OOO|Side octave key · L hand",
    "A#5": "-|XXO|XOO|Side octave key · L hand",
    B5: "-|XOO|OOO|Side octave key · L hand",
    C6: "-|XOO|XOO|Side octave key · L hand",
    "C#6": "-|OXX|XOO|Low C key · R pinky",
    D6: "-|HXX|OOO|Low C key · R pinky",
  }),
  clarinet: chart({
    E3: "X|XXX|XXX|E key · L pinky",
    F3: "X|XXX|XXX|F key · R pinky",
    "F#3": "X|XXX|XXX|F♯ key · L pinky",
    G3: "X|XXX|XXX|",
    "G#3": "X|XXX|XXX|G♯ key · R pinky",
    A3: "X|XXX|XXO|",
    "A#3": "X|XXX|XOO|",
    B3: "X|XXX|OXO|",
    C4: "X|XXX|OOO|",
    "C#4": "X|XXX|OOO|C♯ key · L pinky",
    D4: "X|XXO|OOO|",
    "D#4": "X|XXO|OOO|E♭/B♭ side key · R hand",
    E4: "X|XOO|OOO|",
    F4: "X|OOO|OOO|",
    "F#4": "O|XOO|OOO|",
    G4: "O|OOO|OOO|",
    "G#4": "O|OOO|OOO|G♯ key · L hand",
    A4: "O|OOO|OOO|A key · L hand",
    "A#4": "O|OOO|OOO|A key · L hand,Register key · L thumb",
    B4: "X|XXX|XXX|Register key · L thumb,E key · L pinky",
    C5: "X|XXX|XXX|Register key · L thumb,F key · R pinky",
    "C#5": "X|XXX|XXX|Register key · L thumb,F♯ key · L pinky",
    D5: "X|XXX|XXX|Register key · L thumb",
    "D#5": "X|XXX|XXX|Register key · L thumb,G♯ key · R pinky",
    E5: "X|XXX|XXO|Register key · L thumb",
    F5: "X|XXX|XOO|Register key · L thumb",
    "F#5": "X|XXX|OXO|Register key · L thumb",
    G5: "X|XXX|OOO|Register key · L thumb",
    "G#5": "X|XXX|OOO|Register key · L thumb,C♯ key · L pinky",
    A5: "X|XXO|OOO|Register key · L thumb",
    "A#5": "X|XXO|OOO|Register key · L thumb,E♭/B♭ side key · R hand",
    B5: "X|XOO|OOO|Register key · L thumb",
    C6: "X|OOO|OOO|Register key · L thumb",
    "C#6": "X|OXX|XXO|Register key · L thumb",
    D6: "X|OXX|XOO|Register key · L thumb,G♯ key · R pinky",
    "D#6": "X|OXX|XOO|Register key · L thumb,B/F♯ sliver key · R hand,G♯ key · R pinky",
    E6: "X|OXX|OOO|Register key · L thumb,G♯ key · R pinky",
    F6: "X|OXX|OOO|Register key · L thumb,C♯ key · L pinky,G♯ key · R pinky",
    "F#6": "X|OXO|OOO|Register key · L thumb,G♯ key · R pinky",
  }),
  bassoon: chart({
    "A#1": "-|XXX|XXX|L thumb: B♭ B C D,R thumb: E,F key · R pinky",
    B1: "-|XXX|XXX|L thumb: B C D,R thumb: E,F key · R pinky",
    C2: "-|XXX|XXX|L thumb: C D,R thumb: E,F key · R pinky",
    "C#2": "-|XXX|XXX|L thumb: C D,R thumb: E,C♯ key · L pinky,F key · R pinky",
    D2: "-|XXX|XXX|L thumb: D,R thumb: E,F key · R pinky",
    "D#2": "-|XXX|XXX|L thumb: D,R thumb: E,E♭ key · L pinky,F key · R pinky",
    E2: "-|XXX|XXX|Whisper key · L thumb,R thumb: E,F key · R pinky",
    F2: "-|XXX|XXX|Whisper key · L thumb,F key · R pinky",
    "F#2": "-|XXX|XXX|Whisper key · L thumb,R thumb: F♯,F key · R pinky",
    G2: "-|XXX|XXX|Whisper key · L thumb",
    "G#2": "-|XXX|XXX|Whisper key · L thumb,G♯ key · R pinky",
    A2: "-|XXX|XXO|Whisper key · L thumb",
    "A#2": "-|XXX|XXO|Whisper key · L thumb,R thumb: B♭",
    B2: "-|XXX|XOO|Whisper key · L thumb",
    C3: "-|XXX|OOO|Whisper key · L thumb",
    "C#3": "-|XXX|OOO|L thumb: D C♯ + whisper",
    D3: "-|XXO|OOO|Whisper key · L thumb",
    "D#3": "-|XOX|OOO|Whisper key · L thumb",
    E3: "-|XOO|OOO|Whisper key · L thumb",
    F3: "-|OOO|OOO|Whisper key · L thumb",
    "F#3": "-|qXX|XXX|Whisper key · L thumb,R thumb: F♯,F key · R pinky",
    G3: "-|HXX|XXX|Whisper key · L thumb,E♭ key · L pinky",
    "G#3": "-|tXX|XXX|Whisper key · L thumb,G♯ key · R pinky",
    A3: "-|XXX|XXO|",
    "A#3": "-|XXX|XXO|R thumb: B♭",
    B3: "-|XXX|XOO|",
    C4: "-|XXX|OOO|",
    "C#4": "-|XXX|OOO|L thumb: D C♯",
    D4: "-|XXO|OOO|",
    "D#4": "-|XXO|XXX|",
    E4: "-|XOX|XXX|E♭ key · L pinky",
    F4: "-|XOX|XXO|E♭ key · L pinky",
    "F#4": "-|OXX|XXO|R thumb: B♭,E♭ key · L pinky",
    G4: "-|HXX|XOO|Whisper key · L thumb,E♭ key · L pinky,F key · R pinky",
    "G#4": "-|tXX|OOX|Whisper key · L thumb,E♭ key · L pinky",
    A4: "-|XXX|OOX|L thumb: A flick + C♯,E♭ key · L pinky",
    "A#4": "-|XXX|XXO|L thumb: A flick + C♯,E♭ key · L pinky,F key · R pinky",
    B4: "-|XXO|XXO|L thumb: B flick,R thumb: B♭,E♭ key · L pinky,F key · R pinky",
    C5: "-|XOO|XXO|L thumb: B flick,R thumb: B♭,E♭ key · L pinky,F key · R pinky",
  }),
};

/* --- Timpani ---------------------------------------------------------------- */

/** A standard set of four drums, largest (lowest) first, with the range each tunes to (MIDI). */
export const TIMPANI = [
  { size: 32, lo: 36, hi: 45 },
  { size: 29, lo: 40, hi: 48 },
  { size: 26, lo: 45, hi: 53 },
  { size: 23, lo: 50, hi: 57 },
];

/**
 * Which drum plays each pitch in a part: the pitches low to high, each on the
 * next free drum where it sounds best (nearest the middle of the drum's range).
 * A pitch with no free drum goes on the best drum for it (the player retunes).
 */
export function timpaniTuning(pitches: number[]): Map<number, number> {
  const out = new Map<number, number>();
  const used = new Set<number>();
  let from = 0;
  const best = (p: number, cands: number[]) =>
    cands.sort((a, b) => Math.abs(p - (TIMPANI[a].lo + TIMPANI[a].hi) / 2) - Math.abs(p - (TIMPANI[b].lo + TIMPANI[b].hi) / 2))[0];
  for (const p of [...new Set(pitches)].sort((a, b) => a - b)) {
    const fits = TIMPANI.map((_, i) => i).filter((i) => p >= TIMPANI[i].lo && p <= TIMPANI[i].hi);
    const free = fits.filter((i) => i >= from && !used.has(i));
    const d = free.length ? best(p, free) : fits.length ? best(p, fits) : p < TIMPANI[0].lo ? 0 : TIMPANI.length - 1;
    out.set(p, d);
    used.add(d);
    from = Math.max(from, d);
  }
  return out;
}
