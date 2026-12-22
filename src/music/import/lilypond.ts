import type { Note } from "../types";

/**
 * A reader for the subset of LilyPond used by simple part files such as
 * Mutopia's: `\relative` and absolute pitch entry (Dutch or English note
 * names), chords `< >`, rests, skips and multi-bar rests (`R1.*4`),
 * durations with dots, ties, slurs, dynamics, staccato, `\repeat`,
 * `\tuplet`/`\times`, and `<< >>` polyphony within a part.
 *
 * Layout commands, other articulations, markup and comments are skipped.
 * It reads one music expression (one part) and returns notes in
 * quarter-note beats, from 0.
 */

export interface LilyOptions {
  /** Note-name language; LilyPond's default is Dutch ("bes", "fis"). */
  language?: "dutch" | "english";
}

export interface LilyResult {
  notes: Note[];
  /** Length in beats, including trailing rests. */
  length: number;
}

const STEPS = "cdefgab";
const SEMITONE = [0, 2, 4, 5, 7, 9, 11];
const DYNAMIC: Record<string, number> = { ppp: 0.25, pp: 0.32, p: 0.42, mp: 0.52, mf: 0.6, f: 0.72, ff: 0.84, fff: 0.94, sf: 0.82, sfz: 0.84, fp: 0.6 };
const DECORATION = new Set(["\\<", "\\>", "\\!", "\\cresc", "\\dim", "\\decresc", "\\fermata", "\\repeatTie", "\\laissezVibrer", "\\staccato", "\\accent", "\\tenuto", "\\trill", "\\prall", "\\mordent", "\\turn", "\\upbow", "\\downbow", "\\open", "\\flageolet", "\\marcato", "\\espressivo"]);

interface Pitch {
  /** Diatonic index: octave × 7 + step, where c (no marks) is octave 4 (MIDI 48). */
  idx: number;
  midi: number;
}

function tokenize(src: string): string[] {
  const out: string[] = [];
  const re = /%\{[\s\S]*?%\}|%[^\n]*|"(?:[^"\\]|\\.)*"|<<|>>|\\\\|\\[a-zA-Z]+|\\[<>!]|[a-zA-Z]+[',]*[!?]?\d*\.*(?:\*\d+(?:\/\d+)?)?|\d+\.*|\S/g;
  for (const m of src.matchAll(re)) if (!m[0].startsWith("%")) out.push(m[0]);
  return out;
}

function alteration(name: string, lang: "dutch" | "english"): { step: string; alter: number } | null {
  const step = name[0];
  if (!STEPS.includes(step)) return null;
  const suffix = name.slice(1);
  if (suffix === "") return { step, alter: 0 };
  if (lang === "english") {
    const table: Record<string, number> = { s: 1, f: -1, ss: 2, x: 2, ff: -2, sharp: 1, flat: -1 };
    if (suffix in table) return { step, alter: table[suffix] };
    return null;
  }
  const table: Record<string, number> = { is: 1, es: -1, isis: 2, eses: -2, s: -1, ses: -2 };
  // Dutch: "as", "es" (= a♭, e♭) and "ases", "eses".
  if ((step === "a" || step === "e") && (suffix === "s" || suffix === "ses")) return { step, alter: table[suffix] };
  if (suffix === "s" || suffix === "ses") return null;
  return suffix in table ? { step, alter: table[suffix] } : null;
}

const NAME_RE = /^([a-z]+)([',]*)([!?]?)(\d+\.*)?$/;
const REST_RE = /^([rsR])(\d+\.*)?(?:\*(\d+)(?:\/(\d+))?)?$/;

function durationBeats(d: string): number {
  const m = /^(\d+)(\.*)$/.exec(d)!;
  let add = 4 / Number(m[1]);
  let total = add;
  for (let i = 0; i < m[2].length; i++) total += add /= 2;
  return total;
}

export function parseLilyPond(src: string, opts: LilyOptions = {}): LilyResult {
  const lang = opts.language ?? (/english\.ly|\\language\s+"english"/.test(src) ? "english" : "dutch");
  const toks = tokenize(src);
  let i = 0;
  const peek = () => toks[i];
  const next = () => toks[i++];

  let vel = 0.5;
  let slurId = 0;
  let inSlur = false;
  const notes: (Note & { tied?: boolean })[] = [];

  interface Ctx {
    time: number;
    dur: number;
    rel: Pitch | null;
  }

  const readName = (tok: string) => {
    const m = NAME_RE.exec(tok);
    if (!m) return null;
    const a = alteration(m[1], lang);
    if (!a) return null;
    return { ...a, marks: m[2], dur: m[4] };
  };

  const place = (ctx: Ctx, n: { step: string; alter: number; marks: string }): Pitch => {
    const s = STEPS.indexOf(n.step);
    let idx: number;
    if (ctx.rel) {
      // \relative: the step within a fourth of the previous note.
      idx = Math.floor(ctx.rel.idx / 7) * 7 + s;
      while (idx - ctx.rel.idx > 3) idx -= 7;
      while (ctx.rel.idx - idx > 3) idx += 7;
    } else idx = 4 * 7 + s;
    for (const ch of n.marks) idx += ch === "'" ? 7 : -7;
    return { idx, midi: Math.floor(idx / 7) * 12 + SEMITONE[s] + n.alter };
  };

  const absolute = (tok: string): Pitch | null => {
    const n = readName(tok);
    return n ? place({ time: 0, dur: 1, rel: null }, n) : null;
  };

  /** Ties, slurs, dynamics, articulations and markup after a note or chord. */
  const decorations = () => {
    const d = { tie: false, stacc: false, open: false, close: false };
    for (;;) {
      const t = peek();
      if (t === undefined) break;
      if (t === "~") d.tie = true;
      else if (t === "(") d.open = true;
      else if (t === ")") d.close = true;
      else if (t === "[" || t === "]" || t === "!" || t === "?") {
        /* beams, cautionary accidentals */
      } else if (t === "-" || t === "^" || t === "_") {
        next();
        const a = peek();
        if (a === ".") d.stacc = true;
        else if (a === "(") d.open = true;
        else if (a === ")") d.close = true;
        else if (a?.startsWith("\\")) dynamic(a);
        else if (a === undefined) break;
        // others ("-", ">", "^", markup strings) are simply consumed
      } else if (t.startsWith("\\") && (DYNAMIC[t.slice(1)] !== undefined || DECORATION.has(t))) dynamic(t);
      else if (t.startsWith('"')) {
        /* markup */
      } else break;
      next();
    }
    return d;
  };

  const dynamic = (c: string) => {
    const v = DYNAMIC[c.slice(1)];
    if (v !== undefined) vel = v;
  };

  const sound = (ctx: Ctx, pitches: number[]) => {
    const d = decorations();
    const beats = ctx.dur;
    const added: Note[] = [];
    for (const midi of pitches) {
      // A tie extends the earlier note of the same pitch that ends here.
      let tiedFrom: (Note & { tied?: boolean }) | undefined;
      for (let k = notes.length - 1; k >= 0; k--) {
        const n = notes[k];
        if (n.tied && n.midi === midi && Math.abs(n.start + n.dur - ctx.time) < 1e-6) {
          tiedFrom = n;
          break;
        }
      }
      if (tiedFrom) {
        tiedFrom.dur += beats;
        tiedFrom.tied = d.tie;
        continue;
      }
      const n: Note & { tied?: boolean } = { midi, start: ctx.time, dur: beats, vel };
      if (d.stacc) n.dur = beats * 0.5;
      if (d.tie) n.tied = true;
      if (inSlur || d.open) n.slur = d.open && !inSlur ? slurId + 1 : slurId;
      notes.push(n);
      added.push(n);
    }
    if (d.open && !inSlur) {
      inSlur = true;
      slurId++;
    }
    if (d.close && inSlur && !d.open) inSlur = false;
    ctx.time += beats;
  };

  const skipArgs = (cmd: string) => {
    switch (cmd) {
      case "\\time":
        next();
        if (peek() === "/") {
          next();
          next();
        }
        return;
      case "\\key":
        next();
        next();
        return;
      case "\\tempo":
        if (peek()?.startsWith('"')) next();
        if (/^\d/.test(peek() ?? "")) {
          next();
          if (peek() === "=") {
            next();
            next();
          }
        }
        return;
      case "\\partial":
      case "\\clef":
      case "\\mark":
      case "\\bar":
      case "\\include":
      case "\\language":
        next();
        return;
      case "\\set":
      case "\\override":
      case "\\once":
        // e.g. \set Staff.midiInstrument = #"violin": skip to the value.
        while (i < toks.length && peek() !== "=" && peek() !== "{" && peek() !== "}") next();
        if (peek() === "=") {
          next();
          next();
          if (peek()?.startsWith('"')) next();
        }
        return;
    }
  };

  const music = (ctx: Ctx): void => {
    const t = peek();
    if (t === undefined) return;

    if (t === "{") {
      next();
      while (i < toks.length && peek() !== "}") music(ctx);
      next();
      return;
    }

    if (t === "<<") {
      next();
      const start = ctx.time;
      let end = start;
      while (i < toks.length && peek() !== ">>") {
        if (peek() === "\\\\") {
          next();
          continue;
        }
        // Each voice starts together; relative pitch chains through them, as in LilyPond.
        const voice: Ctx = { time: start, dur: ctx.dur, rel: ctx.rel };
        music(voice);
        end = Math.max(end, voice.time);
        ctx.rel = voice.rel;
        ctx.dur = voice.dur;
      }
      next();
      ctx.time = end;
      return;
    }

    if (t === "<") {
      next();
      const pitches: number[] = [];
      let first: Pitch | null = null;
      while (i < toks.length && peek() !== ">") {
        const n = readName(next());
        if (!n) continue;
        const p = place(ctx, n);
        if (ctx.rel) ctx.rel = p;
        first ??= p;
        pitches.push(p.midi);
      }
      next();
      // The next note is relative to the chord's first note.
      if (ctx.rel && first) ctx.rel = first;
      if (/^\d+\.*$/.test(peek() ?? "")) ctx.dur = durationBeats(next());
      sound(ctx, pitches);
      return;
    }

    if (t.startsWith("\\")) {
      next();
      switch (t) {
        case "\\relative": {
          // \relative c' { … } (the reference is absolute); bare \relative { … } starts from f.
          const ref = peek() !== "{" ? absolute(next()) : null;
          const saved = ctx.rel;
          ctx.rel = ref ?? { idx: 4 * 7 + 3, midi: 53 };
          music(ctx);
          ctx.rel = saved;
          return;
        }
        case "\\absolute": {
          const saved = ctx.rel;
          ctx.rel = null;
          music(ctx);
          ctx.rel = saved;
          return;
        }
        case "\\repeat": {
          const kind = next();
          const times = Number(next());
          const at = i;
          const plays = kind === "volta" ? Math.min(times, 2) : times;
          for (let k = 0; k < plays; k++) {
            i = at;
            music(ctx);
          }
          if (peek() === "\\alternative") {
            next();
            music(ctx); // each ending once, in order
          }
          return;
        }
        case "\\new":
        case "\\context": {
          next(); // Voice, Staff…
          if (peek() === "=") {
            next();
            next();
          }
          music(ctx);
          return;
        }
        case "\\times":
        case "\\tuplet": {
          const a = Number(next());
          let b = 1;
          if (peek() === "/") {
            next();
            b = Number(next());
          }
          const scale = t === "\\times" ? a / b : b / a;
          const startT = ctx.time;
          const from = notes.length;
          music(ctx);
          for (let k = from; k < notes.length; k++) {
            notes[k].start = startT + (notes[k].start - startT) * scale;
            notes[k].dur *= scale;
          }
          ctx.time = startT + (ctx.time - startT) * scale;
          return;
        }
        default:
          dynamic(t);
          skipArgs(t);
          return;
      }
    }

    const rest = REST_RE.exec(t);
    if (rest) {
      next();
      if (rest[2]) ctx.dur = durationBeats(rest[2]);
      const beats = ctx.dur * (rest[3] ? Number(rest[3]) / Number(rest[4] ?? 1) : 1);
      decorations();
      ctx.time += beats;
      return;
    }

    const n = readName(t);
    if (n) {
      next();
      const p = place(ctx, n);
      if (ctx.rel) ctx.rel = p;
      if (n.dur) ctx.dur = durationBeats(n.dur);
      sound(ctx, [p.midi]);
      return;
    }

    next(); // bar checks, identifiers, stray symbols
  };

  const root: Ctx = { time: 0, dur: 1, rel: null };
  while (i < toks.length) music(root);

  // A slur over a single note is no slur.
  const counts = new Map<number, number>();
  for (const n of notes) if (n.slur) counts.set(n.slur, (counts.get(n.slur) ?? 0) + 1);
  const out: Note[] = notes.map(({ midi, start, dur, vel, slur }) => (slur && counts.get(slur)! > 1 ? { midi, start, dur, vel, slur } : { midi, start, dur, vel }));
  return { notes: out.sort((a, b) => a.start - b.start || a.midi - b.midi), length: root.time };
}
