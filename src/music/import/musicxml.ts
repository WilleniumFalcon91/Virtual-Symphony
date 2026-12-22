import type { MeterPoint, Note, TempoPoint } from "../types";

/**
 * A MusicXML (score-partwise) reader: enough of the format for engraved
 * editions exported from Finale, Sibelius, MuseScore or Dorico.
 *
 * Reads pitches at *sounding* pitch (transposing instruments are corrected
 * with <transpose>), ties, chords, multiple voices (<backup>/<forward>),
 * slurs, dynamics (marks and <sound dynamics>), tempo (<sound tempo>), time
 * signatures, and plays repeats with first/second endings. Grace notes are
 * skipped. Times are in quarter-note beats from the start of the music.
 */

// --- A small XML parser --------------------------------------------------------

export interface XmlNode {
  name: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENTITIES[e] ?? m),
  );

export function parseXml(src: string): XmlNode {
  const root: XmlNode = { name: "#root", attrs: {}, children: [], text: "" };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<![^>]*>|<\?[\s\S]*?\?>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) top.text += m[1];
    else if (m[2]) {
      if (stack.length > 1) stack.pop();
    } else if (m[3]) {
      const attrs: Record<string, string> = {};
      for (const a of m[4].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = decode(a[2] ?? a[3]);
      const node: XmlNode = { name: m[3], attrs, children: [], text: "" };
      top.children.push(node);
      if (!m[5]) stack.push(node);
    } else if (m[6] !== undefined) top.text += decode(m[6]);
  }
  return root;
}

const kid = (n: XmlNode | undefined, name: string) => n?.children.find((c) => c.name === name);
const kids = (n: XmlNode | undefined, name: string) => n?.children.filter((c) => c.name === name) ?? [];
const txt = (n: XmlNode | undefined, name: string) => kid(n, name)?.text.trim();
const num = (n: XmlNode | undefined, name: string, d = 0) => {
  const t = txt(n, name);
  return t === undefined || t === "" ? d : Number(t);
};

// --- MusicXML ------------------------------------------------------------------

export interface XmlPart {
  id: string;
  name: string;
  notes: Note[];
}

export interface XmlScore {
  title: string;
  parts: XmlPart[];
  meter: MeterPoint[];
  tempo: TempoPoint[];
  /** Text directions (e.g. "Tempo di marcia viva"), placed in performed time. */
  words: { beat: number; text: string }[];
  /** Each performed measure: its index in the source (0-based), its number, start beat and length. */
  measures: { index: number; number: string; start: number; beats: number }[];
  lengthBeats: number;
}

export interface XmlOptions {
  /**
   * Performance order as source measure indices (0-based), overriding the
   * repeat marks, e.g. for "D.C. al Fine" written as text.
   */
  order?: number[];
  /** Only these source measures (0-based, inclusive range), before repeats. */
  measures?: [number, number];
}

const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const DYNAMIC: Record<string, number> = { pppp: 0.15, ppp: 0.2, pp: 0.3, p: 0.42, mp: 0.52, mf: 0.62, f: 0.74, ff: 0.86, fff: 0.95, ffff: 1, sf: 0.82, sfz: 0.84, sffz: 0.88, fz: 0.82, rfz: 0.78, fp: 0.42, sfp: 0.45 };

/** The performed order of measures, from repeat barlines and endings. */
function playOrder(measures: XmlNode[]): number[] {
  const order: number[] = [];
  let start = 0; // where the current repeat section begins
  const passes = new Map<number, number>(); // backward-repeat measure → times taken
  let pass = 1; // which time through the current section
  let i = 0;
  let guard = 0;
  while (i < measures.length && guard++ < 10000) {
    const m = measures[i];
    const bars = kids(m, "barline");
    // Ending brackets: skip this measure (and the rest of its ending) when it isn't for this pass.
    const ending = bars.map((b) => kid(b, "ending")).find((e) => e && e.attrs.type === "start");
    if (ending) {
      const nums = (ending.attrs.number ?? "1").split(/[,\s]+/).map(Number).filter(Boolean);
      if (!nums.includes(pass)) {
        // Jump past the end of this ending bracket.
        let j = i;
        while (j < measures.length && !kids(measures[j], "barline").some((b) => kid(b, "ending") && /stop|discontinue/.test(kid(b, "ending")!.attrs.type))) j++;
        i = j + 1;
        continue;
      }
    }
    if (bars.some((b) => kid(b, "repeat")?.attrs.direction === "forward")) {
      if (start !== i) pass = 1;
      start = i;
    }
    order.push(i);
    const back = bars.map((b) => kid(b, "repeat")).find((r) => r?.attrs.direction === "backward");
    if (back) {
      const times = Number(back.attrs.times ?? 2);
      const taken = (passes.get(i) ?? 1) + 1;
      if (taken <= times) {
        passes.set(i, taken);
        pass = taken;
        i = start;
        continue;
      }
      pass = 1;
      start = i + 1;
    }
    i++;
  }
  return order;
}

export function parseMusicXml(src: string, opts: XmlOptions = {}): XmlScore {
  const doc = parseXml(src);
  const score = kid(doc, "score-partwise");
  if (!score) throw new Error("Not a score-partwise MusicXML document" + (kid(doc, "score-timewise") ? " (timewise is not supported)" : ""));
  const title = txt(kid(score, "work"), "work-title") ?? txt(score, "movement-title") ?? "";
  const names = new Map(kids(kid(score, "part-list"), "score-part").map((p) => [p.attrs.id, txt(p, "part-name") ?? p.attrs.id]));
  const partNodes = kids(score, "part");
  if (!partNodes.length) throw new Error("No parts");

  // Measure lengths and the performed order come from the first part.
  let source = kids(partNodes[0], "measure");
  const [lo, hi] = opts.measures ?? [0, source.length - 1];
  const inRange = (i: number) => i >= lo && i <= hi;
  const order = (opts.order ?? playOrder(source)).filter(inRange);

  // Time signature in force at each source measure, and each measure's length in beats.
  const sigAt: { beats: number; beatType: number }[] = [];
  let sig = { beats: 4, beatType: 4 };
  source.forEach((m, i) => {
    const t = kid(kid(m, "attributes"), "time");
    if (t) sig = { beats: num(t, "beats", 4), beatType: num(t, "beat-type", 4) };
    sigAt[i] = sig;
  });
  // Actual length: the furthest point any voice reaches (pickups and cut bars differ from the signature).
  const measureLen = (partMeasures: XmlNode[], i: number, divisions: number) => {
    let pos = 0;
    let max = 0;
    for (const c of partMeasures[i]?.children ?? []) {
      if (c.name === "note" && !kid(c, "chord") && !kid(c, "grace")) pos += num(c, "duration");
      else if (c.name === "backup") pos -= num(c, "duration");
      else if (c.name === "forward") pos += num(c, "duration");
      max = Math.max(max, pos);
    }
    return max / divisions;
  };
  let div0 = 1;
  const lengths = source.map((m, i) => {
    const d = num(kid(m, "attributes"), "divisions", 0);
    if (d) div0 = d;
    const nominal = (sigAt[i].beats * 4) / sigAt[i].beatType;
    const actual = measureLen(source, i, div0);
    return actual > 0 ? actual : nominal;
  });

  // Performed timeline.
  const measures: XmlScore["measures"] = [];
  let t = 0;
  for (const i of order) {
    measures.push({ index: i, number: source[i].attrs.number ?? String(i + 1), start: t, beats: lengths[i] });
    t += lengths[i];
  }
  const lengthBeats = t;
  const startsOf = new Map<number, number[]>();
  for (const m of measures) startsOf.set(m.index, [...(startsOf.get(m.index) ?? []), m.start]);

  // Meter and tempo from the first part, in performed time.
  const meter: MeterPoint[] = [];
  const tempo: TempoPoint[] = [];
  const words: XmlScore["words"] = [];
  for (const m of measures) {
    const s = sigAt[m.index];
    const last = meter[meter.length - 1];
    const bpb = (s.beats * 4) / s.beatType;
    if (!last || last.beatsPerBar !== bpb) meter.push({ beat: m.start, beatsPerBar: bpb, ...(s.beatType === 8 && s.beats % 3 === 0 ? { pulse: 1.5 } : {}) });
    let pos = 0;
    for (const c of source[m.index].children) {
      if (c.name === "note" && !kid(c, "chord") && !kid(c, "grace")) pos += num(c, "duration");
      else if (c.name === "backup") pos -= num(c, "duration");
      else if (c.name === "forward") pos += num(c, "duration");
      const sounds = c.name === "sound" ? [c] : c.name === "direction" ? kids(c, "sound") : [];
      for (const snd of sounds) if (snd.attrs.tempo) tempo.push({ beat: m.start + pos / div0, bpm: Number(snd.attrs.tempo) });
      if (c.name === "direction")
        for (const dt of kids(c, "direction-type")) for (const w of kids(dt, "words")) if (w.text.trim()) words.push({ beat: m.start + pos / div0, text: w.text.trim() });
    }
  }
  if (!tempo.length || tempo[0].beat > 0) tempo.unshift({ beat: 0, bpm: tempo[0]?.bpm ?? 100 });

  // Notes, part by part.
  const parts: XmlPart[] = partNodes.map((p) => {
    const pm = kids(p, "measure");
    const notes: Note[] = [];
    let divisions = 1;
    let transpose = 0;
    let dyn = 0.62;
    let slurId = 0;
    const openSlurs = new Map<string, number>(); // MusicXML slur number → our slur id
    // Notes tied forward, by sounding pitch and voice.
    const ties = new Map<string, Note>();
    // Divisions/transposition/dynamics persist in source order; walk all source measures once to know them at each index.
    const state: { divisions: number; transpose: number }[] = [];
    pm.forEach((m, i) => {
      const at = kid(m, "attributes");
      if (num(at, "divisions", 0)) divisions = num(at, "divisions");
      const tr = kid(at, "transpose");
      if (tr) transpose = num(tr, "chromatic") + 12 * num(tr, "octave-change");
      state[i] = { divisions, transpose };
    });

    for (const m of measures) {
      const node = pm[m.index];
      if (!node) continue;
      const { divisions: dv, transpose: tp } = state[m.index];
      let pos = 0;
      let lastStart = 0;
      for (const c of node.children) {
        if (c.name === "backup") pos -= num(c, "duration");
        else if (c.name === "forward") pos += num(c, "duration");
        else if (c.name === "direction" || c.name === "sound") {
          for (const dt of kids(c, "direction-type"))
            for (const d of kids(dt, "dynamics")) for (const mark of d.children) if (DYNAMIC[mark.name] !== undefined) dyn = DYNAMIC[mark.name];
          const snd = c.name === "sound" ? c : kid(c, "sound");
          if (snd?.attrs.dynamics) dyn = Math.max(0.1, Math.min(1, Number(snd.attrs.dynamics) / 100 / 1.12));
        } else if (c.name === "note") {
          if (kid(c, "grace")) continue;
          const chord = !!kid(c, "chord");
          const dur = num(c, "duration");
          const start = chord ? lastStart : pos;
          if (!chord) {
            lastStart = pos;
            pos += dur;
          }
          const pitch = kid(c, "pitch");
          if (!pitch || kid(c, "rest")) continue;
          const midi = 12 * (num(pitch, "octave") + 1) + STEP[txt(pitch, "step") ?? "C"] + num(pitch, "alter") + tp;
          const beat = m.start + start / dv;
          const beats = dur / dv;
          const voice = txt(c, "voice") ?? "1";
          const tieTypes = [...kids(c, "tie").map((x) => x.attrs.type), ...kids(kid(c, "notations"), "tied").map((x) => x.attrs.type)];
          const key = `${voice}:${midi}`;
          const held = ties.get(key);
          // Note-level dynamics (Finale writes them as an attribute).
          const vel = c.attrs.dynamics ? Math.max(0.1, Math.min(1, Number(c.attrs.dynamics) / 100 / 1.12)) : dyn;
          let note: Note;
          if (tieTypes.includes("stop") && held && Math.abs(held.start + held.dur - beat) < 1e-3) {
            held.dur += beats;
            note = held;
          } else {
            note = { midi: Math.round(midi), start: beat, dur: beats, vel };
            notes.push(note);
          }
          if (tieTypes.includes("start")) ties.set(key, note);
          else ties.delete(key);
          // Slurs.
          for (const s of kids(kid(c, "notations"), "slur")) {
            const n = s.attrs.number ?? "1";
            if (s.attrs.type === "start") {
              openSlurs.set(n, ++slurId);
              note.slur ??= slurId;
            } else if (s.attrs.type === "stop") {
              note.slur ??= openSlurs.get(n);
              openSlurs.delete(n);
            }
          }
          if (note.slur === undefined && openSlurs.size) note.slur = [...openSlurs.values()][0];
        }
      }
    }
    notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
    return { id: p.attrs.id, name: names.get(p.attrs.id) ?? p.attrs.id, notes };
  });

  return { title, parts, meter, tempo: dedupeTempo(tempo), words, measures, lengthBeats };
}

function dedupeTempo(t: TempoPoint[]): TempoPoint[] {
  const out: TempoPoint[] = [];
  for (const p of t.sort((a, b) => a.beat - b.beat)) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.beat - p.beat) < 1e-6) last.bpm = p.bpm;
    else if (!last || last.bpm !== p.bpm) out.push({ ...p });
  }
  return out;
}
