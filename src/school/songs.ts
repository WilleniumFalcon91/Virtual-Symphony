import { bass, cellsLength, chart, chordTones, hit, tune, type Cell, type Chord } from "../music/arrange";
import { midi } from "../music/theory";
import type { Note, Part, Score } from "../music/types";

/**
 * The Music School's songbook: traditional children's tunes, all in the
 * public domain, arranged in code for the meadow band of four animals:
 *
 *   vln   the bunny's violin: the tune
 *   fl    the duck's flute: a music-box arpeggio above it
 *   vc    the bear's cello: the bass
 *   timp  the frog's drums (timpani): the beat
 *
 * Each part makes sense on its own, so a child can hear any one animal
 * alone ("Who's playing?") or wake the band up one by one.
 */

export type BandPart = "vln" | "fl" | "vc" | "timp";
export const BAND_PARTS: BandPart[] = ["vln", "fl", "vc", "timp"];

export interface Song {
  id: string;
  title: string;
  /** A picture for the song buttons (toddlers can't read titles). */
  icon: string;
  score: Score;
}

/** Arpeggio through each chord's tones, one note every `step` beats, in range. */
function arpeggio(chords: Chord[], range: [string, string], step: number, vel: number): Note[] {
  const [lo, hi] = [midi(range[0]), midi(range[1])];
  const out: Note[] = [];
  for (const c of chords) {
    const pcs = chordTones(c).slice(0, 3);
    // Chord tones in range, low to high; then up and back down: 1 3 5 3 …
    const tones: number[] = [];
    for (let m = lo; m <= hi; m++) if (pcs.includes(m % 12)) tones.push(m);
    const shape = tones.slice(0, 3);
    if (shape.length < 3) shape.push(...tones.slice(0, 3 - shape.length));
    const cycle = [shape[0], shape[1], shape[2], shape[1]];
    let i = 0;
    for (let b = c.start; b < c.start + c.dur - 1e-6; b += step) {
      out.push({ midi: cycle[i++ % cycle.length], start: b, dur: step * 0.9, vel: vel + (i === 1 ? 0.06 : 0) });
    }
  }
  return out;
}

/** The drum on each pulse: the chord's root or fifth, whichever the timpani has; louder on the downbeat. */
function drums(chords: Chord[], length: number, barBeats: number, pulse: number): Note[] {
  const out: Note[] = [];
  for (let b = 0; b < length - 1e-6; b += pulse) {
    const c = chords.find((x) => b >= x.start && b < x.start + x.dur);
    if (!c) continue;
    // The drums are tuned to D and A: A on A-chords, D otherwise.
    const note = c.root === 9 ? "A1" : "D2";
    const downbeat = Math.abs(b % barBeats) < 1e-6;
    out.push(hit(note, b, downbeat ? 0.62 : 0.38, pulse));
  }
  return out;
}

const PROVENANCE = {
  status: "Public domain: a traditional tune, published well over a century ago.",
  edition: "Arranged for the meadow band for this project (src/school/songs.ts).",
  sound: "VSCO 2 Community Edition orchestral samples (CC0).",
};

function song(opts: {
  id: string;
  title: string;
  icon: string;
  melody: Cell[];
  /** Chords, `chordBeats` each ("." holds). */
  chords: string;
  chordBeats: number;
  barBeats: number;
  /** Quarter notes per felt beat: 1, or 1.5 in 6/8. */
  pulse: number;
  bpm: number;
  composer: string;
  composed: string;
  note: string;
}): Song {
  const length = cellsLength(opts.melody);
  const chords = chart(0, opts.chordBeats, opts.chords);
  const eighths = opts.pulse === 1.5;
  const parts: Part[] = [
    { id: "vln", name: "Violin", instrument: "violin", notes: tune(0, opts.melody, { vel: 0.66, legato: 0.92 }) },
    { id: "fl", name: "Flute", instrument: "flute", notes: arpeggio(chords, ["D5", "D6"], eighths ? 0.5 : 1, 0.42) },
    { id: "vc", name: "Cello", instrument: "cello", notes: bass(chords, { range: ["D2", "D3"], rhythm: eighths ? 1.5 : 2, vel: 0.55, legato: 0.9 }) },
    { id: "timp", name: "Drums", instrument: "timpani", notes: drums(chords, length, opts.barBeats, opts.pulse) },
  ];
  return {
    id: opts.id,
    title: opts.title,
    icon: opts.icon,
    score: {
      id: `school-${opts.id}`,
      title: opts.title,
      composer: "Traditional",
      composerDates: opts.composed,
      era: "Traditional",
      key: "D major",
      tags: ["school", "children"],
      programNote: opts.note,
      provenance: { composer: opts.composer, composed: opts.composed, ...PROVENANCE },
      meter: [{ beat: 0, beatsPerBar: opts.barBeats, pulse: opts.pulse }],
      tempo: [{ beat: 0, bpm: opts.bpm }],
      parts,
      annotations: [],
      lengthBeats: length,
    },
  };
}

const q = (n: string): Cell => [n, 1];
const h = (n: string): Cell => [n, 2];
const e = (n: string): Cell => [n, 0.5];

/** Twinkle, Twinkle, Little Star (melody "Ah ! vous dirai-je, maman", 1761), in D. */
const twinkle = song({
  id: "twinkle",
  title: "Twinkle, Twinkle, Little Star",
  icon: "\u2B50",
  // prettier-ignore
  melody: [
    q("D4"), q("D4"), q("A4"), q("A4"), q("B4"), q("B4"), h("A4"),
    q("G4"), q("G4"), q("F#4"), q("F#4"), q("E4"), q("E4"), h("D4"),
    q("A4"), q("A4"), q("G4"), q("G4"), q("F#4"), q("F#4"), h("E4"),
    q("A4"), q("A4"), q("G4"), q("G4"), q("F#4"), q("F#4"), h("E4"),
    q("D4"), q("D4"), q("A4"), q("A4"), q("B4"), q("B4"), h("A4"),
    q("G4"), q("G4"), q("F#4"), q("F#4"), q("E4"), q("E4"), h("D4"),
  ],
  chords: "D . G D G D A7 D  D G D A D G D A  D . G D G D A7 D",
  chordBeats: 2,
  barBeats: 4,
  pulse: 1,
  bpm: 96,
  composer: "French folk melody; words by Jane Taylor (1806)",
  composed: "1761",
  note: "A French folk tune, Ah ! vous dirai-je, maman, sung to Jane Taylor's poem The Star.",
});

/** Mary Had a Little Lamb (words Sarah Josepha Hale, 1830), in D. */
const mary = song({
  id: "mary",
  title: "Mary Had a Little Lamb",
  icon: "\uD83D\uDC11",
  // prettier-ignore
  melody: [
    q("F#4"), q("E4"), q("D4"), q("E4"), q("F#4"), q("F#4"), h("F#4"),
    q("E4"), q("E4"), h("E4"), q("F#4"), q("A4"), h("A4"),
    q("F#4"), q("E4"), q("D4"), q("E4"), q("F#4"), q("F#4"), q("F#4"), q("F#4"),
    q("E4"), q("E4"), q("F#4"), q("E4"), ["D4", 4],
  ],
  chords: "D D A D D D A D",
  chordBeats: 4,
  barBeats: 4,
  pulse: 1,
  bpm: 104,
  composer: "Words by Sarah Josepha Hale (1830); traditional American melody",
  composed: "1830",
  note: "An American nursery rhyme, first published by Sarah Josepha Hale in 1830.",
});

/** Row, Row, Row Your Boat (published 1852), in D, 6/8. */
const row = song({
  id: "row",
  title: "Row, Row, Row Your Boat",
  icon: "\uD83D\uDEA3",
  // prettier-ignore
  melody: [
    ["D4", 1.5], ["D4", 1.5],
    ["D4", 1], e("E4"), ["F#4", 1.5],
    ["F#4", 1], e("E4"), ["F#4", 1], e("G4"),
    ["A4", 3],
    e("D5"), e("D5"), e("D5"), e("A4"), e("A4"), e("A4"),
    e("F#4"), e("F#4"), e("F#4"), e("D4"), e("D4"), e("D4"),
    ["A4", 1], e("G4"), ["F#4", 1], e("E4"),
    ["D4", 3],
  ],
  chords: "D D D D D D A7 D",
  chordBeats: 3,
  barBeats: 3,
  pulse: 1.5,
  bpm: 104,
  composer: "Traditional American round",
  composed: "1852",
  note: "A traditional round, first printed in 1852.",
});

export const SONGS: Song[] = [twinkle, mary, row];
