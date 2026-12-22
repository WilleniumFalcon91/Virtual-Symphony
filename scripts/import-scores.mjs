#!/usr/bin/env node
/**
 * Imports public-domain scores (MIDI or LilyPond) from scores/sources into
 * compact editions in src/music/library/editions/*.json.
 *
 *   node scripts/import-scores.mjs [id…]
 *
 * Each recipe maps the source's parts onto this orchestra's sections, adds
 * the doublings a period performance would use (double basses, harpsichord
 * continuo), sets tempo and dynamics, and writes captions. The music itself
 * comes from the source unchanged. See scores/SOURCES.md for licences.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createServer } from "vite";

const ROOT = resolve(new URL("..", import.meta.url).pathname);
const SRC = join(ROOT, "scores", "sources");
const OUT = join(ROOT, "src", "music", "library", "editions");

const vite = await createServer({ root: ROOT, server: { middlewareMode: true }, logLevel: "error", appType: "custom" });
const { parseMidi } = await vite.ssrLoadModule("/src/music/import/midi.ts");
const { parseLilyPond } = await vite.ssrLoadModule("/src/music/import/lilypond.ts");
const E = await vite.ssrLoadModule("/src/music/import/edition.ts");

const read = (...p) => readFileSync(join(SRC, ...p));
const track = (midi, name) => {
  const t = midi.tracks.find((t) => t.name.replace(/:$/, "") === name);
  if (!t) throw new Error(`No track "${name}" (have: ${midi.tracks.map((t) => t.name).join(", ")})`);
  return E.trackNotes(midi, t);
};
/** Extract a LilyPond variable's music: `name = <<\mVI { … }>>` → `{ … }`. */
function lilyVariable(src, name) {
  const at = src.search(new RegExp(`^${name}\\s*=`, "m"));
  if (at < 0) throw new Error(`No variable ${name}`);
  const open = src.indexOf("{", at);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) return src.slice(open, i + 1);
  }
  throw new Error(`Unbalanced braces in ${name}`);
}
const scaleVel = (notes, k, floor = 0.1) => notes.map((n) => ({ ...n, vel: Math.max(floor, Math.min(1, n.vel * k)) }));
const setVel = (notes, v) => notes.map((n) => ({ ...n, vel: v }));
/** A dynamic arc over the piece: soft start, fuller middle, gentle close. */
const swell = (notes, length, [from, peak, to], at = 0.62) =>
  notes.map((n) => {
    const x = n.start / length;
    const v = x < at ? from + (peak - from) * Math.sin((Math.PI / 2) * (x / at)) : peak + (to - peak) * ((x - at) / (1 - at)) ** 1.5;
    return { ...n, vel: Math.max(0.1, Math.min(1, n.vel * v)) };
  });
/** Hold the final chord: notes sounding at the end are extended by `extra` beats. */
function fermata(r, extra) {
  // A trailing rest in the source is dropped: the piece ends with its last sound.
  const end = Math.max(...r.parts.flatMap((p) => p.notes.map((n) => n.start + n.dur)));
  for (const p of r.parts) for (const n of p.notes) if (Math.abs(n.start + n.dur - end) < 1e-6 && end - n.start <= 3) n.dur += extra;
  r.lengthBeats = end + extra;
  r.tempo = r.tempo.filter((t) => t.beat < end - 1e-6);
  const last = r.tempo[r.tempo.length - 1];
  r.tempo.push({ beat: end, bpm: r.finalBpm ?? last.bpm }, { beat: r.lengthBeats, bpm: r.finalBpm ?? last.bpm });
  return r;
}
const part = (id, name, instrument, notes, technique) => ({ id, name, instrument, ...(technique ? { technique } : {}), notes });

/** Stretch a part's velocities to [lo, hi], keeping their order (MIDI dynamics are often compressed). */
const spread = (notes, lo, hi) => {
  const vs = notes.map((n) => n.vel);
  const min = Math.min(...vs);
  const max = Math.max(...vs);
  return notes.map((n) => ({ ...n, vel: max > min ? lo + ((n.vel - min) / (max - min)) * (hi - lo) : hi }));
};

/** Notes of every non-empty track, in order (for files whose tracks have no names). */
const tracksByIndex = (midi) => midi.tracks.filter((t) => t.notes.length).map((t) => E.trackNotes(midi, t));

/**
 * Mozart, Eine kleine Nachtmusik (Mutopia 2230, public domain): string
 * quartet with the bass doubled an octave down, as Mozart scored it for
 * strings with double bass. Dynamics come from the edition's MIDI.
 */
function nachtmusik(file, bpm, finalBpm, annotations) {
  const midi = parseMidi(read("mozart-nachtmusik", file));
  const [v1, v2, vla, vc] = tracksByIndex(midi).map((n) => E.inferSlurs(n));
  const length = Math.ceil(Math.max(...[v1, v2, vla, vc].flat().map((n) => n.start + n.dur)));
  return {
    meter: E.midiMeter(midi),
    tempo: [{ beat: 0, bpm }, { beat: length - 4, bpm }],
    finalBpm,
    lengthBeats: length,
    parts: [
      part("vln1", "First Violins", "violin", spread(v1, 0.42, 0.86)),
      part("vln2", "Second Violins", "violin", spread(v2, 0.36, 0.76)),
      part("vla", "Violas", "viola", spread(vla, 0.36, 0.76)),
      part("vc", "Cellos", "cello", spread(vc, 0.4, 0.8)),
      part("cb", "Double Bass", "contrabass", spread(E.double(vc, -12, [28, 55]), 0.32, 0.66)),
    ],
    annotations: annotations(length),
  };
}

const RECIPES = {
  /** Pachelbel: Canon per 3 Violini e Basso (Mutopia 2047, CC BY 4.0). */
  "pachelbel-canon": () => {
    const midi = parseMidi(read("pachelbel-canon", "canon_per_3_violini_e_basso.mid"));
    const v1 = E.inferSlurs(setVel(track(midi, "violinI"), 0.6));
    const v2 = E.inferSlurs(setVel(track(midi, "violinII"), 0.56));
    const v3 = E.inferSlurs(setVel(track(midi, "violinIII"), 0.54));
    const vc = setVel(track(midi, "violoncello"), 0.55);
    const length = Math.ceil(Math.max(...[v1, v2, v3, vc].flat().map((n) => n.start + n.dur)));
    // Each note of the ground carries its own chord.
    const chords = E.analyseHarmony([v1, v2, v3, vc], vc, length, 1);
    const bpm = 56;
    const arc = (n) => swell(n, length, [0.78, 1.18, 0.86]);
    return {
      meter: E.midiMeter(midi),
      tempo: [
        { beat: 0, bpm },
        { beat: length - 8, bpm },
      ],
      finalBpm: bpm * 0.62,
      lengthBeats: length,
      parts: [
        part("vln1", "First Violins", "violin", arc(v1)),
        part("vln2", "Second Violins", "violin", arc(v2)),
        part("vla", "Violas (Violino III)", "viola", arc(v3)),
        part("vc", "Cellos", "cello", arc(vc)),
        part("cb", "Double Bass", "contrabass", arc(E.double(vc, -12, [28, 55]).map((n) => ({ ...n, vel: 0.5 })))),
        part("hpsd", "Harpsichord", "harpsichord", arc(E.realiseContinuo(chords, vc, { rhythm: 1, vel: 0.42 }))),
      ],
      annotations: [
        { beat: 0, text: "The ground: eight bass notes, repeated beneath the whole piece." },
        { beat: 8, text: "The First Violins begin the canon." },
        { beat: 16, text: "The Second Violins follow with the same music, two bars behind." },
        { beat: 24, text: "The Violas (Pachelbel\u2019s third violin) complete the three-voice canon." },
        { beat: 40, text: "Running semiquavers pass from voice to voice." },
        { beat: 72, text: "Flourishes in demisemiquavers: the canon at its most brilliant." },
        { beat: 88, text: "A sudden calm: plain quavers over the ground." },
        { beat: 152, text: "Dotted, dancing rhythms." },
        { beat: 192, text: "The melody climbs to its highest D." },
        { beat: length - 8, text: "The ground, one last time, broadening to the close." },
      ],
    };
  },

  /** Vivaldi: "Winter", II. Largo (Mutopia 351, CC BY-SA 3.0). */
  "vivaldi-winter": () => {
    const midi = parseMidi(read("vivaldi-winter", "winter-score-1.mid"));
    const solo = E.inferSlurs(setVel(track(midi, "solo"), 0.7), 1);
    const v1 = setVel(track(midi, "violinone"), 0.55);
    const v2 = setVel(track(midi, "violintwo"), 0.5);
    const vla = setVel(track(midi, "viola"), 0.32); // "sempre pianissimo"
    const vc = setVel(track(midi, "cello"), 0.46);
    const length = Math.ceil(Math.max(...[solo, v1, v2, vla, vc].flat().map((n) => n.start + n.dur)));
    const chords = E.analyseHarmony([v1, v2, vla, vc], vc, length, 1);
    const bpm = 50;
    return {
      meter: E.midiMeter(midi),
      tempo: [
        { beat: 0, bpm },
        { beat: length - 4, bpm },
      ],
      finalBpm: bpm * 0.6,
      lengthBeats: length,
      parts: [
        part("solo", "Solo Violin", "violin", solo),
        part("vln1", "First Violins", "violin", v1, "pizz"),
        part("vln2", "Second Violins", "violin", v2, "pizz"),
        part("vla", "Violas", "viola", vla),
        part("vc", "Cellos", "cello", vc),
        part("cb", "Double Bass", "contrabass", E.double(vc, -12, [28, 55]).map((n) => ({ ...n, vel: 0.4 }))),
        part("hpsd", "Harpsichord", "harpsichord", E.realiseContinuo(chords, vc, { rhythm: 1, vel: 0.36 })),
      ],
      annotations: [
        // From Vivaldi's own sonnet for the concerto (translated).
        { beat: 0, text: "\u201CTo pass quiet, contented days by the fire\u2026\u201D" },
        { beat: 8, text: "\u201C\u2026while outside the rain soaks everyone.\u201D Plucked violins: the raindrops." },
        { beat: 32, text: "The solo violin sings by the fireside; the violas hold the room\u2019s warmth." },
        { beat: length - 12, text: "The rain lets up as the song closes." },
      ],
    };
  },

  "mozart-nachtmusik-allegro": () =>
    nachtmusik("MozartWA-KV525-mov-01.mid", 128, 104, (length) => {
      const bar = (n) => (n - 1) * 4;
      return [
        { beat: 0, text: "A fanfare for strings: the whole orchestra in bright unison, rising up the G-major chord." },
        { beat: bar(11), text: "A softer, singing answer, still smiling." },
        { beat: bar(28), text: "The second theme, in D major: light and graceful." },
        { beat: bar(56), text: "The development: the tunes wander through new keys." },
        { beat: bar(76), text: "Home again: the opening fanfare returns." },
        { beat: length - 24, text: "A joyful coda, and a final flourish." },
      ];
    }),

  "mozart-nachtmusik-romanze": () =>
    nachtmusik("MozartWA-KV525-mov-02.mid", 76, 58, (length) => {
      const bar = (n) => (n - 1) * 4;
      return [
        { beat: 0, text: "Romanze: a love song for strings, the violins singing over a gentle pulse." },
        { beat: bar(17), text: "A new melody, warm and conversational." },
        { beat: bar(31), text: "The love song returns." },
        { beat: bar(39), text: "A cloud passes: an agitated episode in C minor." },
        { beat: bar(51), text: "Sunlight again: the first melody, one last time." },
        { beat: length - 12, text: "A tender farewell." },
      ];
    }),

  /** Corelli: Christmas Concerto, Pastorale (Mutopia 298, public domain). */
  "corelli-christmas": () => {
    const ly = (file, name) => parseLilyPond(lilyVariable(read("corelli-christmas", file).toString(), name), { language: "english" });
    const vi = ly("vi.ly", "viVI");
    const vii = ly("vii.ly", "viiVI");
    const vla = ly("vla.ly", "vlaVI");
    const clo = ly("clo.ly", "cloVI");
    const length = Math.max(vi.length, vii.length, vla.length, clo.length);
    for (const p of [vi, vii, vla, clo]) if (Math.abs(p.length - length) > 1e-6) throw new Error(`Part length mismatch: ${p.length} vs ${length}`);
    const soft = (n, k) => scaleVel(n, k);
    const chords = E.analyseHarmony([vi.notes, vii.notes, vla.notes, clo.notes], clo.notes, length, 1.5);
    // "Largo", ♩ = 75 in the source's MIDI plan (♩. = 50), easing for bars 24–26 and at the close.
    const bar = (n) => (n - 1) * 6;
    return {
      meter: [{ beat: 0, beatsPerBar: 6, pulse: 1.5 }],
      tempo: [
        { beat: 0, bpm: 75 },
        { beat: bar(24) - 0.01, bpm: 75 },
        { beat: bar(24), bpm: 70 },
        { beat: bar(27) - 0.01, bpm: 70 },
        { beat: bar(27), bpm: 75 },
        { beat: length - 10.5, bpm: 75 },
      ],
      finalBpm: 50,
      lengthBeats: length,
      parts: [
        part("vln1", "First Violins", "violin", soft(vi.notes, 1)),
        part("vln2", "Second Violins", "violin", soft(vii.notes, 0.95)),
        part("vla", "Violas", "viola", soft(vla.notes, 0.9)),
        part("vc", "Cellos", "cello", soft(clo.notes, 0.95)),
        part("cb", "Double Bass", "contrabass", E.double(clo.notes, -12, [28, 55]).map((n) => ({ ...n, vel: n.vel * 0.8 }))),
        part("hpsd", "Harpsichord", "harpsichord", E.realiseContinuo(chords, clo.notes, { rhythm: 1.5, vel: 0.34 })),
      ],
      annotations: [
        { beat: 0, text: "Pastorale \u201Cfor Christmas night\u201D: the violins rock in thirds over a shepherds\u2019 drone." },
        { beat: bar(6), text: "The full ensemble answers, forte." },
        { beat: bar(24), text: "Poco largamente: the music broadens and pauses." },
        { beat: bar(28), text: "A tempo, through warmer keys." },
        { beat: bar(42), text: "The opening lullaby returns." },
        { beat: length - 12, text: "The drone fades into the night." },
      ],
    };
  },
};

/** Written into each edition file, so the licence travels with the data. */
const CREDITS = {
  "pachelbel-canon": {
    source: "Mutopia Project, Mutopia-2015/09/02-2047: Pachelbel, Canon per 3 Violini e Basso, typeset by Michael Fischer v. Mollard from IMSLP. https://www.mutopiaproject.org/",
    licence: "CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Adapted: parts mapped to sections, double bass and harpsichord continuo added, dynamics and ending added.",
  },
  "vivaldi-winter": {
    source: "Mutopia Project, Mutopia-2010/02/08-351: Vivaldi, L'Inverno, Op. 8 No. 4, from Performers' Facsimiles. https://www.mutopiaproject.org/",
    licence: "CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/). This file is a derivative and is itself licensed CC BY-SA 3.0. Adapted: double bass and harpsichord continuo added, dynamics and ending added.",
  },
  "mozart-nachtmusik-allegro": {
    source: "Mutopia Project, Mutopia-2018/08/04-2230: Mozart, Eine kleine Nachtmusik, KV 525, I. Allegro, typeset by Mike Blackstock from Breitkopf & Härtel (1883). https://www.mutopiaproject.org/",
    licence: "Public domain. Adapted: double bass doubling the cello, slurs inferred, ending broadened.",
  },
  "mozart-nachtmusik-romanze": {
    source: "Mutopia Project, Mutopia-2018/08/04-2230: Mozart, Eine kleine Nachtmusik, KV 525, II. Romanze, typeset by Mike Blackstock from Breitkopf & Härtel (1883). https://www.mutopiaproject.org/",
    licence: "Public domain. Adapted: double bass doubling the cello, slurs inferred, ending broadened.",
  },
  "corelli-christmas": {
    source: "Mutopia Project, Mutopia-2013/02/17-298: Corelli, Concerto grosso Op. 6 No. 8, string-quartet arrangement by Ian Bailey-Mortimer from Eulenburg (1926). https://www.mutopiaproject.org/",
    licence: "Public domain. Adapted: double bass and harpsichord continuo added.",
  },
};

mkdirSync(OUT, { recursive: true });
const only = process.argv.slice(2);
for (const [id, recipe] of Object.entries(RECIPES)) {
  if (only.length && !only.includes(id)) continue;
  const r = fermata(recipe(), 2);
  const edition = {
    id,
    ...CREDITS[id],
    meter: r.meter,
    tempo: r.tempo,
    lengthBeats: r.lengthBeats,
    parts: r.parts.filter((p) => p.notes.length).map((p) => ({ ...p, notes: E.packNotes(p.notes.sort((a, b) => a.start - b.start || a.midi - b.midi)) })),
    annotations: r.annotations,
  };
  const file = join(OUT, `${id}.json`);
  writeFileSync(file, JSON.stringify(edition) + "\n");
  const counts = edition.parts.map((p) => `${p.id}:${p.notes.length / 5}`).join(" ");
  console.log(`${id.padEnd(18)} ${r.lengthBeats} beats  ${counts}  (${(JSON.stringify(edition).length / 1024).toFixed(0)} kB)`);
}
await vite.close();
