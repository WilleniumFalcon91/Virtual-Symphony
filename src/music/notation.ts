import type { InstrumentKind, Note, Part, Score } from "./types";

/**
 * Writes a Score as MusicXML (score-partwise) for engraving: one staff per
 * part (a grand staff for the harpsichord), written at concert pitch (double
 * bass an octave up, as it reads).
 * Spells pitches from the key, splits notes across barlines with ties,
 * separates overlapping lines into voices, beams by the beat and writes the
 * accidentals a reader needs. Every note gets an id ("<part>-<index>",
 * the index into that part's notes sorted by start then pitch) so the
 * engraving can be matched back to the performance.
 */

const DIV = 48; // divisions per quarter note: semiquaver = 12, triplet quaver = 16

interface Clef {
  sign: "G" | "F" | "C";
  line: number;
  /** Written = sounding + this. */
  octave?: number;
}

const CLEF: Record<InstrumentKind, Clef> = {
  violin: { sign: "G", line: 2 },
  viola: { sign: "C", line: 3 },
  cello: { sign: "F", line: 4 },
  contrabass: { sign: "F", line: 4, octave: 12 },
  harpsichord: { sign: "G", line: 2 },
  flute: { sign: "G", line: 2 },
  oboe: { sign: "G", line: 2 },
  clarinet: { sign: "G", line: 2 },
  bassoon: { sign: "F", line: 4 },
  horn: { sign: "G", line: 2 },
  trumpet: { sign: "G", line: 2 },
  trombone: { sign: "F", line: 4 },
  tuba: { sign: "F", line: 4 },
  timpani: { sign: "F", line: 4 },
} as Record<InstrumentKind, Clef>;

/** Keyboard parts are written on a grand staff: right hand (treble) above, left hand (bass) below. */
export const staffCount = (part: Part) => (part.instrument === "harpsichord" ? 2 : 1);

/**
 * Where a keyboard player's hands divide, for notes starting together (low to
 * high): a chord spread wider than an octave splits at its widest gap (the
 * bass in the left hand, the chord above in the right, as in continuo
 * playing); otherwise at middle C. Returns the lowest right-hand pitch.
 */
export function handSplit(notes: number[]): number {
  if (notes.length > 1 && notes[notes.length - 1] - notes[0] > 12) {
    let at = 1;
    for (let i = 1; i < notes.length; i++) if (notes[i] - notes[i - 1] > notes[at] - notes[at - 1]) at = i;
    return notes[at];
  }
  return 60;
}

const STEPS = ["C", "D", "E", "F", "G", "A", "B"];
const NATURAL_PC = [0, 2, 4, 5, 7, 9, 11];
const SHARP_ORDER = ["F", "C", "G", "D", "A", "E", "B"];
const MAJOR_FIFTHS: Record<string, number> = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, "F#": 6, "C#": 7, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7 };

/** "G major", "E minor", "B♭ major" → fifths on the circle. */
export function keyFifths(key: string | undefined): number {
  const m = /^\s*([A-G])\s*([#♯b♭]?)\s*(major|minor)?/i.exec((key ?? "C major").replace(/\u266D/g, "b").replace(/\u266F/g, "#"));
  if (!m) return 0;
  const tonic = m[1].toUpperCase() + (m[2] === "♯" ? "#" : m[2] === "♭" ? "b" : m[2]);
  const minor = /minor/i.test(m[3] ?? "");
  const NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  const pc = (NAMES.indexOf(tonic) + 12 + (["Db", "Gb", "Cb"].includes(tonic) ? 0 : 0)) % 12;
  const flatNames: Record<string, number> = { Db: 1, Gb: 6, Cb: 11, "A#": 10, "D#": 3, "G#": 8 };
  const p = tonic in flatNames ? flatNames[tonic] : pc;
  const majorPc = minor ? (p + 3) % 12 : p;
  const name = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"][majorPc];
  return MAJOR_FIFTHS[name] ?? 0;
}

/** Spell a MIDI pitch in a key: diatonic notes natural to the key, others sharp in sharp keys, flat in flat keys. */
export function spell(midi: number, fifths: number): { step: string; alter: number; octave: number } {
  const keyAlter: Record<string, number> = {};
  for (let i = 0; i < Math.abs(fifths); i++) keyAlter[fifths > 0 ? SHARP_ORDER[i] : SHARP_ORDER[6 - i]] = fifths > 0 ? 1 : -1;
  const pc = ((midi % 12) + 12) % 12;
  // Prefer the step whose key-signature alteration produces this pitch class.
  for (let s = 0; s < 7; s++) {
    const a = keyAlter[STEPS[s]] ?? 0;
    if ((NATURAL_PC[s] + a + 12) % 12 === pc) return finish(s, a);
  }
  for (let s = 0; s < 7; s++) if (NATURAL_PC[s] === pc) return finish(s, 0);
  const alter = fifths < 0 ? -1 : 1;
  for (let s = 0; s < 7; s++) if ((NATURAL_PC[s] + alter + 12) % 12 === pc) return finish(s, alter);
  return finish(0, 0);
  function finish(s: number, a: number) {
    // Octave from the written step (B# belongs to the octave below, Cb to the one above).
    const octave = Math.floor((midi - NATURAL_PC[s] - a) / 12) - 1;
    return { step: STEPS[s], alter: a, octave };
  }
}

/** Note values a duration (in divisions) can be written as, longest first. */
const VALUES: { d: number; type: string; dots: number; tuplet?: boolean }[] = [
  { d: 192, type: "whole", dots: 0 },
  { d: 144, type: "half", dots: 1 },
  { d: 96, type: "half", dots: 0 },
  { d: 72, type: "quarter", dots: 1 },
  { d: 48, type: "quarter", dots: 0 },
  { d: 36, type: "eighth", dots: 1 },
  { d: 32, type: "quarter", dots: 0, tuplet: true },
  { d: 24, type: "eighth", dots: 0 },
  { d: 18, type: "16th", dots: 1 },
  { d: 16, type: "eighth", dots: 0, tuplet: true },
  { d: 12, type: "16th", dots: 0 },
  { d: 9, type: "32nd", dots: 1 },
  { d: 8, type: "16th", dots: 0, tuplet: true },
  { d: 6, type: "32nd", dots: 0 },
  { d: 4, type: "32nd", dots: 0, tuplet: true },
  { d: 3, type: "64th", dots: 0 },
];

/**
 * Split `len` divisions starting at `pos` (within a bar) into writable values,
 * not crossing beat-group boundaries unless a value starts on one.
 */
function pieces(pos: number, len: number, beatDiv: number): (typeof VALUES)[number][] {
  const out: (typeof VALUES)[number][] = [];
  let guard = 0;
  while (len > 0 && guard++ < 64) {
    const onBeat = pos % beatDiv === 0;
    const toBeat = onBeat ? Infinity : beatDiv - (pos % beatDiv);
    // Triplet values only while off the duple grid.
    const triplet = len % 3 !== 0 || pos % 3 !== 0;
    const v =
      VALUES.find((v) => v.d <= len && v.d <= toBeat && !!v.tuplet === triplet) ??
      VALUES.find((v) => v.d <= len && !!v.tuplet === triplet) ??
      VALUES.find((v) => v.d <= len) ??
      VALUES[VALUES.length - 1];
    out.push(v);
    pos += v.d;
    len -= v.d;
  }
  return out;
}

interface Event {
  pos: number; // divisions from bar start
  len: number;
  value: (typeof VALUES)[number];
  notes: { id: string; midi: number; tieStart: boolean; tieStop: boolean }[]; // empty = rest
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Bars of the score: start beat, length in beats, time signature. */
export function bars(score: Score): { start: number; beats: number; num: number; den: number }[] {
  const out: { start: number; beats: number; num: number; den: number }[] = [];
  const meter = [...score.meter].sort((a, b) => a.beat - b.beat);
  let b = 0;
  let guard = 0;
  while (b < score.lengthBeats - 1e-6 && guard++ < 10000) {
    const m = meter.filter((x) => x.beat <= b + 1e-6).pop() ?? meter[0] ?? { beat: 0, beatsPerBar: 4 };
    const beats = m.beatsPerBar;
    const compound = (m as { pulse?: number }).pulse === 1.5;
    const [num, den] = compound ? [Math.round((beats / 1.5) * 3), 8] : Number.isInteger(beats) ? [beats, 4] : [Math.round(beats * 2), 8];
    out.push({ start: b, beats, num, den });
    b += beats;
  }
  return out;
}

/**
 * Where a note's written value ends. Played notes are a little short of their
 * written value (a crotchet sounds for 0.96 of a beat); writing that literally
 * gives unreadable tied fragments. Round the end up to the next 32nd or
 * triplet 16th.
 */
export function writtenEnd(start: number, len: number): number {
  const raw = start + Math.max(3, len);
  const up = (g: number) => Math.ceil(raw / g) * g;
  return Math.min(up(6), up(8));
}

export function sortedNotes(part: Part): Note[] {
  return [...part.notes].sort((a, b) => a.start - b.start || a.midi - b.midi);
}

/**
 * Transposing instruments read their parts written higher than they sound:
 * B♭ clarinet and trumpet a tone, F horn a fifth. (Orchestral scores here
 * are at concert pitch; the Practice Room can show the written part.)
 */
export const TRANSPOSING: Partial<Record<InstrumentKind, { semitones: number; key: string }>> = {
  clarinet: { semitones: 2, key: "B\u266D" },
  trumpet: { semitones: 2, key: "B\u266D" },
  horn: { semitones: 7, key: "F" },
};

/** The key signature (in fifths) a part transposed up `semitones` is written in. */
export function transposedFifths(fifths: number, semitones: number): number {
  // Each semitone up moves 7 fifths round the circle.
  let f = fifths + ((((semitones * 7) % 12) + 12) % 12);
  if (f > 6) f -= 12;
  if (f < -6) f += 12;
  return f;
}

export function toMusicXml(score: Score, parts: Part[] = score.parts, opts: { transpose?: number; label?: string } = {}): string {
  const shift = opts.transpose ?? 0;
  const fifths = transposedFifths(keyFifths(score.key), shift);
  const barList = bars(score);
  const q = (beats: number) => Math.round(beats * DIV);

  const partXml = parts.map((part, pi) => {
    const clef = CLEF[part.instrument] ?? { sign: "G", line: 2 };
    const notes = sortedNotes(part).map((n, i) => {
      const s = q(n.start);
      return { ...n, id: `${part.id}-${i}`, s, e: writtenEnd(s, q(n.dur)), midi: n.midi + (clef.octave ?? 0) + shift };
    });

    // A keyboard part: each note to the right hand's staff (1) or the left's (2).
    const grand = staffCount(part) === 2;
    let staffNotes = [notes];
    if (grand) {
      const right: typeof notes = [];
      const left: typeof notes = [];
      const byStart = new Map<number, typeof notes>();
      for (const n of notes) byStart.set(n.s, [...(byStart.get(n.s) ?? []), n]);
      for (const group of byStart.values()) {
        const split = handSplit(group.map((n) => n.midi).sort((a, b) => a - b));
        for (const n of group) (n.midi >= split ? right : left).push(n);
      }
      staffNotes = [right, left];
    }
    const staves = staffNotes.map((ns) => voicesFor(ns));

    const measures = barList.map((bar, bi) => {
      const b0 = q(bar.start);
      const blen = q(bar.beats);
      const beatDiv = bar.den === 8 && bar.num % 3 === 0 ? 72 : bar.den === 8 ? 24 : 48;
      let body = "";
      if (bi === 0 || bar.num !== barList[bi - 1].num || bar.den !== barList[bi - 1].den) {
        body += "<attributes>";
        if (bi === 0) body += `<divisions>${DIV}</divisions><key><fifths>${fifths}</fifths></key>`;
        body += `<time><beats>${bar.num}</beats><beat-type>${bar.den}</beat-type></time>`;
        if (bi === 0 && grand) body += `<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>`;
        else if (bi === 0) body += `<clef><sign>${clef.sign}</sign><line>${clef.line}</line></clef>`;
        body += "</attributes>";
      }
      if (bi === 0 && pi === 0) {
        const bpm = Math.round(score.tempo[0]?.bpm ?? 100);
        body += `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome></direction-type><sound tempo="${bpm}"/></direction>`;
      }
      // Accidental state for this bar, per written step+octave (each staff its own).
      let shown = new Map<string, number>();
      // The staff being written (0-based) and its <staff> element (grand staff only).
      let si = 0;
      let st = "";
      const keyAlter = (step: string) => {
        const i = SHARP_ORDER.indexOf(step);
        if (fifths > 0 && i < fifths) return 1;
        if (fifths < 0 && 6 - i < -fifths) return -1;
        return 0;
      };
      const writeVoice = (voice: (typeof staves)[number][number], vi: number) => {
        // Voices 1–4 on the upper staff, 5–8 on the lower.
        const vn = si * 4 + vi + 1;
        const events: Event[] = [];
        let pos = 0;
        const pushRest = (len: number) => {
          for (const v of pieces(pos, len, beatDiv)) {
            events.push({ pos, len: v.d, value: v, notes: [] });
            pos += v.d;
          }
        };
        for (const g of voice.groups) {
          // A chord that starts a hair before the voice is free starts when it is.
          const s = Math.max(g[0].s - b0, 0, pos);
          const e = Math.min(g[0].e, b0 + blen) - b0;
          if (e <= 0 || s >= blen || e <= s) continue;
          if (s > pos) pushRest(s - pos);
          const ps = pieces(s, e - s, beatDiv);
          ps.forEach((v, k) => {
            const first = k === 0 && g[0].s >= b0;
            const last = k === ps.length - 1 && g[0].e <= b0 + blen;
            events.push({ pos, len: v.d, value: v, notes: g.map((n) => ({ id: n.id, midi: n.midi, tieStop: !first, tieStart: !last })) });
            pos += v.d;
          });
        }
        if (vi === 0) {
          if (pos === 0) {
            body += `<note><rest measure="yes"/><duration>${blen}</duration><voice>${vn}</voice>${st}</note>`;
            return blen;
          }
          if (pos < blen) pushRest(blen - pos);
        }
        // Beams: runs of quaver-or-shorter notes within one beat group.
        const short = (ev: Event) => ev.notes.length > 0 && ["eighth", "16th", "32nd", "64th"].includes(ev.value.type);
        const level = (ev: Event) => ({ eighth: 1, "16th": 2, "32nd": 3, "64th": 4 })[ev.value.type as "eighth"] ?? 0;
        const beams: string[][] = events.map(() => []);
        let i = 0;
        while (i < events.length) {
          if (!short(events[i])) {
            i++;
            continue;
          }
          const group = Math.floor(events[i].pos / beatDiv);
          let j = i;
          while (j + 1 < events.length && short(events[j + 1]) && Math.floor(events[j + 1].pos / beatDiv) === group) j++;
          if (j > i) {
            for (let k = i; k <= j; k++) {
              for (let l = 1; l <= level(events[k]); l++) {
                const prev = k > i && level(events[k - 1]) >= l;
                const next = k < j && level(events[k + 1]) >= l;
                const kind = prev && next ? "continue" : prev ? "end" : next ? "begin" : k === i ? "forward hook" : "backward hook";
                beams[k].push(`<beam number="${l}">${kind}</beam>`);
              }
            }
          }
          i = j + 1;
        }
        events.forEach((ev, k) => {
          const type = `<type>${ev.value.type}</type>${"<dot/>".repeat(ev.value.dots)}`;
          const tm = ev.value.tuplet ? "<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>" : "";
          if (!ev.notes.length) {
            body += vi === 0 ? `<note><rest/><duration>${ev.len}</duration><voice>${vn}</voice>${type}${tm}${st}</note>` : `<forward><duration>${ev.len}</duration><voice>${vn}</voice>${st}</forward>`;
            return;
          }
          [...ev.notes].sort((a, b) => a.midi - b.midi).forEach((n, c) => {
            const p = spell(n.midi, fifths);
            const key = p.step + p.octave;
            const cur = shown.has(key) ? shown.get(key)! : keyAlter(p.step);
            let acc = "";
            if (cur !== p.alter && !n.tieStop) {
              acc = `<accidental>${{ "-2": "flat-flat", "-1": "flat", "0": "natural", "1": "sharp", "2": "double-sharp" }[String(p.alter) as "0"]}</accidental>`;
              shown.set(key, p.alter);
            }
            const ties = (n.tieStop ? '<tie type="stop"/>' : "") + (n.tieStart ? '<tie type="start"/>' : "");
            const tied = (n.tieStop ? '<tied type="stop"/>' : "") + (n.tieStart ? '<tied type="start"/>' : "");
            const id = n.tieStop ? `${n.id}~${ev.pos + b0}` : n.id;
            body += `<note id="${id}">${c ? "<chord/>" : ""}<pitch><step>${p.step}</step>${p.alter ? `<alter>${p.alter}</alter>` : ""}<octave>${p.octave}</octave></pitch><duration>${ev.len}</duration>${ties}<voice>${vn}</voice>${type}${tm}${acc}${st}${c ? "" : beams[k].join("")}${tied ? `<notations>${tied}</notations>` : ""}</note>`;
          });
        });
        return pos;
      };
      staves.forEach((voices, s) => {
        si = s;
        st = grand ? `<staff>${s + 1}</staff>` : "";
        shown = new Map();
        voices.forEach((v, vi) => {
          const used = writeVoice(v, vi);
          const last = s === staves.length - 1 && vi === voices.length - 1;
          if (!last && used > 0) body += `<backup><duration>${used}</duration></backup>`;
        });
      });
      const final = bi === barList.length - 1 ? '<barline location="right"><bar-style>light-heavy</bar-style></barline>' : "";
      return `<measure number="${bi + 1}">${body}${final}</measure>`;
    });
    return `<part id="P${pi + 1}">${measures.join("")}</part>`;
  });

  const list = parts.map((p, i) => `<score-part id="P${i + 1}"><part-name>${esc(opts.label ?? p.name)}</part-name></score-part>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0"><work><work-title>${esc(score.title)}</work-title></work><part-list>${list}</part-list>${partXml.join("")}</score-partwise>`;
}

/** Chords (same start and end) assigned to voices that don't overlap (at most four). */
function voicesFor<N extends { s: number; e: number }>(notes: N[]): { end: number; groups: N[][] }[] {
  const groups: N[][] = [];
  for (const n of notes) {
    const g = groups.find((g) => g[0].s === n.s && g[0].e === n.e);
    if (g) g.push(n);
    else groups.push([n]);
  }
  groups.sort((a, b) => a[0].s - b[0].s);
  const voices: { end: number; groups: N[][] }[] = [];
  for (const g of groups) {
    let v = voices.find((v) => v.end <= g[0].s);
    if (!v) {
      if (voices.length >= 4) {
        // Too many simultaneous lines: shorten the earliest-ending voice's last chord.
        v = voices.reduce((a, b) => (a.end < b.end ? a : b));
        const last = v.groups[v.groups.length - 1];
        for (const n of last) n.e = Math.max(n.s + 3, g[0].s);
      } else {
        v = { end: 0, groups: [] };
        voices.push(v);
      }
    }
    v.groups.push(g);
    v.end = g[0].e;
  }
  if (!voices.length) voices.push({ end: 0, groups: [] });
  return voices;
}
