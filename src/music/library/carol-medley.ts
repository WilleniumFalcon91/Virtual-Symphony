import { bass, cellsLength, chart, hit, pad, roll, slice, tune, type Cell, type Chord } from "../arrange";
import type { Annotation, Note, Part, Score } from "../types";

/**
 * "A Winter Celebration": a festive medley for full orchestra.
 *
 *   I.   Fanfare: brass and timpani on the last phrase of Joy to the World
 *   II.  Joy to the World (tune "Antioch", arr. Lowell Mason, 1839)
 *   III. Silent Night (Franz Xaver Gruber, 1818): woodwind solos over strings
 *   IV.  Bridge: timpani roll and swelling brass
 *   V.   Joy to the World reprise, tutti, with a final timpani roll
 *
 * Both melodies are in the public domain. This arrangement was written for
 * this project: melodies transcribed in code, and the accompaniment voiced
 * by the arranging toolkit in ../arrange.ts from the chord charts below.
 */

// --- Melodies (quarter-note beats) -------------------------------------------

/** Joy to the World, in D, 2/4: 17 bars. */
const JOY: Cell[][] = [
  [["D5", 1], ["C#5", 0.75], ["B4", 0.25]],
  [["A4", 1.5], ["G4", 0.5]],
  [["F#4", 1], ["E4", 1]],
  [["D4", 1.5], ["A4", 0.5]],
  [["B4", 1.5], ["B4", 0.5]],
  [["C#5", 1.5], ["C#5", 0.5]],
  [["D5", 1.5], ["D5", 0.5]],
  [["D5", 0.5], ["C#5", 0.5], ["B4", 0.5], ["A4", 0.5]],
  [["A4", 0.75], ["G4", 0.25], ["F#4", 1]],
  [["F#4", 0.5], ["F#4", 0.5], ["F#4", 0.5], ["F#4", 0.25], ["G4", 0.25]],
  [["A4", 1.5], ["G4", 0.25], ["F#4", 0.25]],
  [["E4", 0.5], ["E4", 0.5], ["E4", 0.5], ["E4", 0.25], ["F#4", 0.25]],
  [["G4", 1.5], ["F#4", 0.25], ["E4", 0.25]],
  [["D4", 0.5], ["D5", 1], ["B4", 0.5]],
  [["A4", 0.75], ["G4", 0.25], ["F#4", 0.5], ["G4", 0.5]],
  [["F#4", 1], ["E4", 1]],
  [["D4", 2]],
];
/** One chord per beat (or held with "."), matching JOY bar for bar. */
const JOY_CHORDS = "D A D A7 D A D . G . A . D . D . D . D . D . A . A7 . D G D . D A7 D .";

/** Silent Night, in D, 3/4: 24 bars. */
const SILENT: Cell[][] = [
  [["A4", 1.5], ["B4", 0.5], ["A4", 1]],
  [["F#4", 3]],
  [["A4", 1.5], ["B4", 0.5], ["A4", 1]],
  [["F#4", 3]],
  [["E5", 2], ["E5", 1]],
  [["C#5", 3]],
  [["D5", 2], ["D5", 1]],
  [["A4", 3]],
  [["B4", 2], ["B4", 1]],
  [["D5", 1.5], ["C#5", 0.5], ["B4", 1]],
  [["A4", 1.5], ["B4", 0.5], ["A4", 1]],
  [["F#4", 3]],
  [["B4", 2], ["B4", 1]],
  [["D5", 1.5], ["C#5", 0.5], ["B4", 1]],
  [["A4", 1.5], ["B4", 0.5], ["A4", 1]],
  [["F#4", 3]],
  [["E5", 2], ["E5", 1]],
  [["G5", 1.5], ["E5", 0.5], ["C#5", 1]],
  [["D5", 3]],
  [["F#5", 3]],
  [["D5", 1], ["A4", 1], ["F#4", 1]],
  [["A4", 1.5], ["G4", 0.5], ["E4", 1]],
  [["D4", 3]],
  [["D4", 3]],
];
const SILENT_CHORDS = "D . . . A7 . D . G . D . G . D . A7 . D . D A7 D .";

const bars = (src: Cell[][], from: number, to: number): Cell[] => src.slice(from, to).flat();

// --- Form ----------------------------------------------------------------------

const INTRO = 0; // fanfare: Joy bars 14–17
const VERSE = 8;
const HOLD = VERSE + cellsLength(JOY.flat()); // 42
const SILENT_AT = HOLD + 2; // 44
const BRIDGE = SILENT_AT + cellsLength(SILENT.flat()); // 116
const REPRISE = BRIDGE + 4; // 120
const FINAL = REPRISE + cellsLength(JOY.flat()); // 154
const END = FINAL + 4; // 158

const sn = (bar: number) => SILENT_AT + (bar - 1) * 3; // beat of Silent Night bar n (1-based)
const joyBar = (start: number, bar: number) => start + (bar - 1) * 2;

const C = {
  intro: chart(INTRO, 1, "D G D . D A7 D ."),
  verse: chart(VERSE, 1, JOY_CHORDS),
  hold: chart(HOLD, 1, "D ."),
  silent: chart(SILENT_AT, 3, SILENT_CHORDS),
  bridge: chart(BRIDGE, 1, "A7 . . ."),
  reprise: chart(REPRISE, 1, JOY_CHORDS),
  final: chart(FINAL, 1, "D . . ."),
};

const chordAt = (list: Chord[], beat: number) => list.find((c) => beat >= c.start && beat < c.start + c.dur);

// --- Parts ---------------------------------------------------------------------

function build(): Score {
  const fanfare = bars(JOY, 13, 17);
  const verseHalf = joyBar(VERSE, 10); // "And heaven and nature sing"
  const repriseHalf = joyBar(REPRISE, 10);

  const vln1: Note[] = [
    ...tune(VERSE, bars(JOY, 0, 17), { vel: 0.6 }),
    ...pad(C.hold, 1, { range: ["D5", "F#5"], vel: 0.4 }),
    ...tune(sn(17), bars(SILENT, 16, 24), { vel: 0.5 }),
    ...pad(C.bridge, 1, { range: ["C#5", "G5"], rhythm: 0.25, ramp: [0.45, 0.85] }),
    ...tune(REPRISE, bars(JOY, 0, 17), { vel: 0.85 }),
    ...pad(C.final, 2, { range: ["D5", "A5"], vel: 0.9 }),
  ];

  const vln2: Note[] = [
    ...pad(C.verse, 2, { range: ["F#4", "E5"], rhythm: 0.5, vel: 0.42, legato: 0.8 }),
    ...pad(C.hold, 2, { range: ["F#4", "D5"], vel: 0.36 }),
    ...pad(C.silent, 2, { range: ["D4", "B4"], vel: 0.3 }),
    ...pad(C.bridge, 2, { range: ["E4", "C#5"], rhythm: 0.25, ramp: [0.4, 0.82] }),
    ...pad(C.reprise, 2, { range: ["F#4", "E5"], rhythm: 0.5, vel: 0.7, legato: 0.8 }),
    ...pad(C.final, 2, { range: ["F#4", "D5"], vel: 0.88 }),
  ];

  const vla: Note[] = [
    ...pad(C.verse, 1, { range: ["D4", "A4"], rhythm: 1, vel: 0.42 }),
    ...pad(C.hold, 1, { range: ["D4", "A4"], vel: 0.34 }),
    ...pad(C.silent, 1, { range: ["A3", "F#4"], vel: 0.3 }),
    ...pad(C.bridge, 1, { range: ["A3", "G4"], rhythm: 0.25, ramp: [0.4, 0.82] }),
    ...pad(C.reprise, 1, { range: ["D4", "A4"], rhythm: 0.5, vel: 0.66, legato: 0.8 }),
    ...pad(C.final, 1, { range: ["D4", "A4"], vel: 0.85 }),
  ];

  const vc: Note[] = [
    ...bass(C.verse, { range: ["A2", "A3"], rhythm: 1, vel: 0.52 }),
    ...bass(C.hold, { range: ["D3", "D3"], vel: 0.4 }),
    ...bass(C.silent, { range: ["D2", "D3"], vel: 0.36 }),
    ...bass(C.bridge, { range: ["A2", "A2"], rhythm: 0.25, ramp: [0.45, 0.85] }),
    ...bass(C.reprise, { range: ["A2", "A3"], rhythm: 1, vel: 0.75 }),
    ...bass(C.final, { range: ["D3", "D3"], vel: 0.9 }),
  ];

  const cb: Note[] = [
    ...bass(C.verse, { range: ["E1", "D2"], vel: 0.5 }),
    ...bass(C.hold, { range: ["D2", "D2"], vel: 0.4 }),
    ...bass(C.silent, { range: ["E1", "D2"], vel: 0.34 }),
    ...bass(C.bridge, { range: ["A1", "A1"], vel: 0.7 }),
    ...bass(C.reprise, { range: ["E1", "D2"], rhythm: 1, vel: 0.72 }),
    ...bass(C.final, { range: ["D2", "D2"], vel: 0.9 }),
  ];

  const fl: Note[] = [
    ...tune(VERSE, bars(JOY, 0, 17), { transpose: 12, vel: 0.42 }),
    ...tune(sn(17), bars(SILENT, 16, 24), { transpose: 12, vel: 0.42 }),
    ...tune(REPRISE, bars(JOY, 0, 17), { transpose: 12, vel: 0.72 }),
    ...pad(C.final, 1, { range: ["D6", "D6"], vel: 0.8 }),
  ];

  const ob: Note[] = [
    ...tune(joyBar(VERSE, 8), bars(JOY, 7, 17), { vel: 0.48 }),
    ...tune(sn(9), bars(SILENT, 8, 16), { vel: 0.5 }),
    ...tune(REPRISE, bars(JOY, 0, 17), { vel: 0.72 }),
    ...pad(C.final, 1, { range: ["A5", "A5"], vel: 0.8 }),
  ];

  const cl: Note[] = [
    ...pad(C.verse, 2, { range: ["F#4", "D5"], vel: 0.38 }),
    ...tune(sn(1), bars(SILENT, 0, 8), { vel: 0.52 }),
    ...pad(slice(C.silent, sn(9), BRIDGE), 1, { range: ["A4", "E5"], vel: 0.28 }),
    ...pad(C.reprise, 2, { range: ["F#4", "D5"], rhythm: 1, vel: 0.6 }),
    ...pad(C.final, 2, { range: ["F#4", "D5"], vel: 0.8 }),
  ];

  const bn: Note[] = [
    ...bass(C.verse, { range: ["D2", "D3"], rhythm: 1, vel: 0.48 }),
    ...bass(slice(C.silent, SILENT_AT, sn(17)), { range: ["D2", "D3"], vel: 0.32 }),
    ...bass(C.reprise, { range: ["D2", "D3"], rhythm: 1, vel: 0.7 }),
    ...bass(C.final, { range: ["D2", "D2"], vel: 0.85 }),
  ];

  const hn: Note[] = [
    ...pad(C.intro, 2, { range: ["A3", "A4"], vel: 0.72 }),
    ...pad(C.verse, 2, { range: ["A3", "A4"], vel: 0.4 }),
    ...pad(slice(C.silent, sn(9), BRIDGE), 2, { range: ["A3", "F#4"], vel: 0.28 }),
    ...pad(C.bridge, 2, { range: ["A3", "A4"], rhythm: 1, ramp: [0.45, 0.85] }),
    ...pad(C.reprise, 2, { range: ["A3", "A4"], rhythm: 2, vel: 0.72 }),
    ...pad(C.final, 2, { range: ["A3", "A4"], vel: 0.9 }),
  ];

  const tpt: Note[] = [
    ...tune(INTRO, fanfare, { vel: 0.8 }),
    ...tune(verseHalf, bars(JOY, 9, 17), { vel: 0.55 }),
    ...pad(C.bridge, 1, { range: ["A4", "C#5"], rhythm: 0.5, ramp: [0.45, 0.85], legato: 0.7 }),
    ...tune(REPRISE, bars(JOY, 0, 17), { vel: 0.85 }),
    ...pad(C.final, 2, { range: ["A4", "D5"], vel: 0.95 }),
  ];

  const tbn: Note[] = [
    ...pad(C.intro, 2, { range: ["D3", "D4"], vel: 0.7 }),
    ...pad(slice(C.verse, verseHalf, HOLD), 2, { range: ["D3", "D4"], vel: 0.45 }),
    ...pad(C.bridge, 2, { range: ["E3", "C#4"], rhythm: 1, ramp: [0.45, 0.85] }),
    ...pad(C.reprise, 2, { range: ["D3", "D4"], rhythm: 1, vel: 0.74 }),
    ...pad(C.final, 2, { range: ["D3", "A3"], vel: 0.92 }),
  ];

  const tba: Note[] = [
    ...bass(C.intro, { range: ["A1", "A2"], vel: 0.72 }),
    ...bass(slice(C.verse, verseHalf, HOLD), { range: ["A1", "A2"], vel: 0.5 }),
    ...bass(C.bridge, { range: ["A1", "A1"], vel: 0.75 }),
    ...bass(slice(C.reprise, REPRISE, repriseHalf), { range: ["A1", "A2"], vel: 0.7 }),
    ...bass(slice(C.reprise, repriseHalf, FINAL), { range: ["A1", "A2"], rhythm: 1, vel: 0.76 }),
    ...bass(C.final, { range: ["D2", "D2"], vel: 0.92 }),
  ];

  // Timpani: three kettles tuned D, G and A.
  const drum = (c?: Chord) => (c ? (c.root === 2 ? "D2" : c.root === 9 ? "A2" : c.root === 7 ? "G2" : null) : null);
  const timp: Note[] = [
    hit("D2", INTRO, 0.8),
    hit("A2", INTRO + 5, 0.72, 0.5),
    hit("D2", INTRO + 6, 0.9, 2),
    hit("D2", joyBar(VERSE, 7), 0.55),
    hit("A2", joyBar(VERSE, 13), 0.55),
    hit("D2", joyBar(VERSE, 14), 0.62),
    hit("A2", joyBar(VERSE, 16) + 1, 0.6, 0.5),
    hit("D2", joyBar(VERSE, 17), 0.7, 2),
    ...roll("A2", BRIDGE, 4, 0.3, 0.92),
  ];
  for (let b = REPRISE; b < FINAL; b += 2) {
    const n = drum(chordAt(C.reprise, b));
    if (n) timp.push(hit(n, b, b === REPRISE ? 0.95 : 0.78, 0.5));
  }
  timp.push(...roll("D2", FINAL, 3.75, 0.6, 1.0));
  timp.push(hit("D2", FINAL + 3.75, 1.0, 1));

  const parts: Part[] = [
    { id: "vln1", name: "First Violins", instrument: "violin", notes: vln1 },
    { id: "vln2", name: "Second Violins", instrument: "violin", notes: vln2 },
    { id: "vla", name: "Violas", instrument: "viola", notes: vla },
    { id: "vc", name: "Cellos", instrument: "cello", notes: vc },
    { id: "cb", name: "Double Bass", instrument: "contrabass", notes: cb },
    { id: "fl", name: "Flutes", instrument: "flute", notes: fl },
    { id: "ob", name: "Oboes", instrument: "oboe", notes: ob },
    { id: "cl", name: "Clarinets", instrument: "clarinet", notes: cl },
    { id: "bn", name: "Bassoons", instrument: "bassoon", notes: bn },
    { id: "hn", name: "Horns", instrument: "horn", notes: hn },
    { id: "tpt", name: "Trumpets", instrument: "trumpet", notes: tpt },
    { id: "tbn", name: "Trombones", instrument: "trombone", notes: tbn },
    { id: "tba", name: "Tuba", instrument: "tuba", notes: tba },
    { id: "timp", name: "Timpani", instrument: "timpani", notes: timp },
  ];

  const annotations: Annotation[] = [
    { beat: INTRO, text: "Brass and timpani open the celebration with a fanfare." },
    { beat: VERSE, text: "Joy to the World: violins and flutes take the tune, the whole orchestra beneath them." },
    { beat: verseHalf, text: "Trumpets and trombones join for \u201CAnd heaven and nature sing.\u201D" },
    { beat: SILENT_AT, text: "Silent Night (Gruber, 1818): a solo clarinet sings over hushed strings." },
    { beat: sn(9), text: "The oboe takes the next phrase; the horns add a warm glow." },
    { beat: sn(17), text: "Flute and first violins soar on \u201CSleep in heavenly peace.\u201D" },
    { beat: BRIDGE, text: "A timpani roll and swelling brass lead us home\u2026" },
    { beat: REPRISE, text: "Joy to the World returns: full orchestra, fortissimo." },
    { beat: FINAL, text: "The final chord, crowned by a timpani roll." },
  ];

  return {
    id: "winter-celebration",
    title: "A Winter Celebration",
    subtitle: "Joy to the World · Silent Night",
    composer: "Mason & Gruber",
    composerDates: "arr. for full orchestra",
    era: "Traditional",
    key: "D major",
    tags: ["festive", "christmas", "holiday", "winter", "joyful", "full orchestra"],
    programNote:
      "The full orchestra takes the stage. A brass fanfare launches Joy to the World, the hymn tune " +
      "Lowell Mason published in 1839 to Isaac Watts\u2019s words. The music then hushes for Franz Xaver Gruber\u2019s " +
      "Silent Night, first sung in Oberndorf on Christmas Eve 1818, passed from clarinet to oboe to flute. " +
      "A timpani roll brings everyone back for a blazing final chorus.",
    provenance: {
      composer: "Lowell Mason (d. 1872), arr. of \u201CAntioch\u201D; Franz Xaver Gruber (d. 1863)",
      composed: "1839; 1818",
      status: "Public domain worldwide: both composers died more than 150 years ago.",
      edition: "Original orchestral arrangement for this project (src/music/library/carol-medley.ts).",
      sound: "VSCO 2 Community Edition orchestral samples (CC0).",
    },
    meter: [
      { beat: 0, beatsPerBar: 2 },
      { beat: SILENT_AT, beatsPerBar: 3 },
      { beat: BRIDGE, beatsPerBar: 2 },
    ],
    tempo: [
      { beat: 0, bpm: 108 },
      { beat: HOLD - 2, bpm: 108 },
      { beat: HOLD, bpm: 84 },
      { beat: SILENT_AT, bpm: 66 },
      { beat: BRIDGE - 6, bpm: 66 },
      { beat: BRIDGE, bpm: 58 },
      { beat: BRIDGE + 1, bpm: 96 },
      { beat: REPRISE, bpm: 116 },
      { beat: FINAL - 4, bpm: 116 },
      { beat: FINAL, bpm: 88 },
      { beat: END, bpm: 60 },
    ],
    parts,
    annotations,
    lengthBeats: END,
  };
}

export const carolMedley: Score = build();
