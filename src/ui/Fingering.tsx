import { useEffect, useId, useMemo, useState } from "react";
import { describe, fingeringFor, TIMPANI, timpaniTuning, type Fingering } from "../music/fingering";
import { handSplit, keyFifths, spell, transposedFifths, TRANSPOSING } from "../music/notation";
import type { Part, Score } from "../music/types";
import { clock, useSymphony } from "../state/store";

const LETTERS = ["C", "C", "D", "D", "E", "F", "F", "G", "G", "A", "A", "B"];
const ACC: Record<number, string> = { [-1]: "\u266D", 0: "", 1: "\u266F" };

interface Step {
  t0: number;
  /** The note shown (the top one, if several sound together). */
  midi: number;
  chord: boolean;
  /** Every note starting here, low to high. */
  notes: number[];
  /** Timpani: the hand for each stroke (R/L), alternating, starting right after a pause. */
  hands?: ("R" | "L")[];
}

/**
 * Practice: how to play the note sounding now, and the next one, on this
 * instrument (string and finger, valves, or slide position), following the music.
 */
export function FingeringStrip({ score, part, transpose }: { score: Score; part: Part; transpose: number }) {
  const performance = useSymphony((s) => s.performance);
  const steps = useMemo(() => {
    const notes = performance.parts.get(part.id)?.notes ?? [];
    const out: Step[] = [];
    for (const n of notes) {
      const last = out[out.length - 1];
      if (last && Math.abs(n.t0 - last.t0) < 0.01) {
        last.chord = true;
        last.midi = Math.max(last.midi, n.midi);
        last.notes.push(n.midi);
      } else out.push({ t0: n.t0, midi: n.midi, chord: false, notes: [n.midi] });
    }
    for (const st of out) st.notes.sort((a, b) => a - b);
    if (part.instrument === "timpani") {
      // Alternate hands, starting with the right after a breath; two drums at once take both.
      let next: "R" | "L" = "R";
      let prev = -Infinity;
      for (const st of out) {
        if (st.t0 - prev > 0.6) next = "R";
        if (st.notes.length > 1) st.hands = st.notes.map((_, i) => (i === 0 ? "L" : "R"));
        else {
          st.hands = [next];
          next = next === "R" ? "L" : "R";
        }
        prev = st.t0;
      }
    }
    return out;
  }, [performance, part.id, part.instrument]);
  const tuning = useMemo(() => (part.instrument === "timpani" ? timpaniTuning(part.notes.map((n) => n.midi)) : null), [part]);

  // Which step is sounding: updated only when it changes, not every frame.
  const [at, setAt] = useState(-1);
  useEffect(() => {
    let raf = 0;
    let shown = -2;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const t = clock.time + 0.02;
      let lo = 0;
      let hi = steps.length - 1;
      let i = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (steps[mid].t0 <= t) {
          i = mid;
          lo = mid + 1;
        } else hi = mid - 1;
      }
      if (i !== shown) {
        shown = i;
        setAt(i);
      }
    };
    frame();
    return () => cancelAnimationFrame(raf);
  }, [steps]);

  if (!steps.length) return null;
  const fifths = transposedFifths(keyFifths(score.key), transpose);
  const now = at >= 0 ? steps[at] : null;
  const next = steps[at + 1] ?? null;
  return (
    <div className="fingering" aria-live="polite">
      {now ? <Card step={now} part={part} transpose={transpose} fifths={fifths} tuning={tuning} /> : <p className="fingering__wait">Fingerings appear as the part plays.</p>}
      {next ? <Card step={next} part={part} transpose={transpose} fifths={fifths} tuning={tuning} next /> : null}
    </div>
  );
}

function Card({
  step,
  part,
  transpose,
  fifths,
  tuning,
  next = false,
}: {
  step: Step;
  part: Part;
  transpose: number;
  fifths: number;
  tuning: Map<number, number> | null;
  next?: boolean;
}) {
  const named = (m: number) => {
    const p = spell(m, fifths);
    return `${p.step}${ACC[p.alter] ?? ""}${p.octave}`;
  };
  if (part.instrument === "harpsichord" || (part.instrument === "timpani" && tuning)) {
    const split = handSplit(step.notes);
    const left = step.notes.filter((m) => m < split);
    const right = step.notes.filter((m) => m >= split);
    const words =
      part.instrument === "harpsichord"
        ? [left.length ? `Left hand: ${left.map(named).join(" ")}` : "", right.length ? `Right hand: ${right.map(named).join(" ")}` : ""].filter(Boolean).join(" · ")
        : step.notes
            .map((m, i) => `${TIMPANI[tuning!.get(m) ?? 0].size}-inch drum, ${step.hands?.[i] === "L" ? "left" : "right"} hand`)
            .join(" + ");
    return (
      <div className={`fingering__card${next ? " fingering__card--next" : ""}`}>
        <div className="fingering__note">
          <span className="fingering__when">{next ? "Next" : "Now"}</span>
          <span className="fingering__name">{step.notes.length > 2 ? `${step.notes.length} notes` : step.notes.map(named).join(" ")}</span>
        </div>
        {part.instrument === "harpsichord" ? <Keyboard notes={step.notes} split={split} /> : <Drums notes={step.notes} hands={step.hands ?? []} tuning={tuning!} named={named} />}
        <p className="fingering__words">{words}</p>
      </div>
    );
  }
  // Valves follow the note the player reads, whichever pitch the page shows.
  const f = fingeringFor(part.instrument, step.midi, step.midi + (TRANSPOSING[part.instrument]?.semitones ?? 0));
  const sp = spell(step.midi + transpose, fifths);
  const name = `${sp.step}${ACC[sp.alter] ?? ""}${sp.octave}`;
  const strings = f?.kind === "string" ? f.strings.map((m) => LETTERS[m % 12]) : [];
  return (
    <div className={`fingering__card${next ? " fingering__card--next" : ""}`}>
      <div className="fingering__note">
        <span className="fingering__when">{next ? "Next" : "Now"}</span>
        <span className="fingering__name">{name}</span>
        {step.chord ? <span className="fingering__when">top note</span> : null}
      </div>
      {f ? <Diagram f={f} names={strings} /> : null}
      <p className="fingering__words">{f ? describe(f, strings) : "No standard fingering shown for this note"}</p>
      {f?.kind === "woodwind" && f.keys.length ? (
        <ul className="fingering__keys">
          {f.keys.map((k) => (
            <li key={k}>{k}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Diagram({ f, names }: { f: Fingering; names: string[] }) {
  if (f.kind === "string") {
    // The fingerboard from the player's view: nut on the left, highest string on top.
    const n = f.strings.length;
    const y = (i: number) => 8 + (n - 1 - i) * 11;
    const span = Math.max(9, f.semitones + 2);
    const x = (d: number) => 18 + (d / span) * 128;
    return (
      <svg className="fingering__svg" viewBox="0 0 150 50" aria-hidden="true">
        <rect x="16" y="3" width="132" height={y(0) - y(n - 1) + 10} rx="2" className="fb" />
        <line x1="17" x2="17" y1="3" y2={y(0) + 5} className="nut" />
        {f.strings.map((_, i) => (
          <g key={i}>
            <text x="9" y={y(i) + 3} className={`lbl${i === f.string ? " on" : ""}`}>
              {names[i]}
            </text>
            <line x1="17" x2="148" y1={y(i)} y2={y(i)} className={`str${i === f.string ? " on" : ""}`} strokeWidth={0.7 + (n - 1 - i) * 0.25 + 0.6} />
          </g>
        ))}
        {f.finger === 0 ? (
          <circle cx="23" cy={y(f.string)} r="4.6" className="open" />
        ) : (
          <g>
            <circle cx={x(f.semitones)} cy={y(f.string)} r="5.6" className="dot" />
            <text x={x(f.semitones)} y={y(f.string) + 3} className="fin">
              {f.finger}
            </text>
          </g>
        )}
      </svg>
    );
  }
  if (f.kind === "valves") {
    const w = f.count * 30;
    return (
      <svg className="fingering__svg fingering__svg--valves" viewBox={`0 0 ${w} 34`} aria-hidden="true">
        {Array.from({ length: f.count }, (_, i) => {
          const down = f.down.includes(i + 1);
          return (
            <g key={i}>
              <rect x={i * 30 + 9} y={down ? 6 : 1} width="12" height={down ? 4 : 9} className="stem" />
              <circle cx={i * 30 + 15} cy={down ? 20 : 17} r="10" className={`valve${down ? " on" : ""}`} />
              <text x={i * 30 + 15} y={down ? 24 : 21} className={`vn${down ? " on" : ""}`}>
                {i + 1}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }
  if (f.kind === "woodwind") return <Holes f={f} />;
  // Trombone: the slide, with its seven positions.
  const px = (p: number) => 14 + (p - 1) * 21;
  return (
    <svg className="fingering__svg" viewBox="0 0 150 40" aria-hidden="true">
      <line x1="6" x2="146" y1="12" y2="12" className="tube" />
      <line x1="6" x2="146" y1="20" y2="20" className="tube" />
      {[1, 2, 3, 4, 5, 6, 7].map((p) => (
        <g key={p}>
          <line x1={px(p)} x2={px(p)} y1="24" y2="27" className="tick" />
          <text x={px(p)} y="36" className={`lbl${p === f.position ? " on" : ""}`}>
            {p}
          </text>
        </g>
      ))}
      <path d={`M6 12 H${px(f.position)} a4 4 0 0 1 0 8 H6`} className="slide" />
    </svg>
  );
}

/** A woodwind's thumb and six main holes, left hand then right, as on a fingering chart. */
function Holes({ f }: { f: Extract<Fingering, { kind: "woodwind" }> }) {
  const id = useId().replace(/:/g, "");
  const xs = [30, 48, 66, 92, 110, 128];
  const cover: Record<string, number> = { X: 1, H: 0.5, q: 0.25, t: 0.75, O: 0 };
  const hole = (x: number, y: number, r: number, c: number, key: string, label?: string) => (
    <g key={key}>
      <clipPath id={`${id}${key}`}>
        <circle cx={x} cy={y} r={r} />
      </clipPath>
      {c > 0 ? <rect x={x - r} y={y - r} width={2 * r * c} height={2 * r} className="cover" clipPath={`url(#${id}${key})`} /> : null}
      <circle cx={x} cy={y} r={r} className={`hole${c === 1 ? " on" : ""}`} />
      {label ? (
        <text x={x} y={y + 2.6} className={`hl${c === 1 ? " on" : ""}`}>
          {label}
        </text>
      ) : null}
    </g>
  );
  return (
    <svg className="fingering__svg" viewBox="0 0 150 40" aria-hidden="true">
      <line x1="20" x2="140" y1="17" y2="17" className="body" />
      {f.thumb ? hole(9, 9, 5, f.thumb === "O" ? 0 : 1, "t", f.thumb === "b" ? "B\u266D" : "T") : null}
      {f.holes.map((h, i) => hole(xs[i], 17, 7, cover[h] ?? 0, `h${i}`))}
      <text x="48" y="37" className="lbl">
        left
      </text>
      <text x="110" y="37" className="lbl">
        right
      </text>
    </svg>
  );
}

const BLACK = new Set([1, 3, 6, 8, 10]);

/** A stretch of keyboard (whole octaves, at least two) with the keys sounding lit, the left hand's in a deeper shade. */
function Keyboard({ notes, split }: { notes: number[]; split: number }) {
  let lo = Math.floor(Math.min(...notes) / 12) * 12;
  let hi = Math.floor(Math.max(...notes) / 12) * 12 + 11;
  while (hi - lo + 1 < 24) {
    if (lo > 36) lo -= 12;
    else hi += 12;
  }
  const whites: number[] = [];
  for (let m = lo; m <= hi; m++) if (!BLACK.has(m % 12)) whites.push(m);
  const w = 146 / whites.length;
  const on = new Set(notes);
  const xOf = (m: number) => whites.indexOf(m) * w + 2;
  return (
    <svg className="fingering__svg fingering__svg--keys" viewBox="0 0 150 40" aria-hidden="true">
      {whites.map((m) => (
        <rect key={m} x={xOf(m)} y="2" width={w - 0.6} height="34" rx="1" className={`wk${on.has(m) ? (m < split ? " on lh" : " on") : ""}${m === 60 ? " c4" : ""}`} />
      ))}
      {Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)
        .filter((m) => BLACK.has(m % 12))
        .map((m) => (
          <rect key={m} x={xOf(m - 1) + w * 0.65} y="2" width={w * 0.62} height="21" rx="0.8" className={`bk${on.has(m) ? (m < split ? " on lh" : " on") : ""}`} />
        ))}
      {whites.includes(60) ? <circle cx={xOf(60) + w / 2 - 0.3} cy="32" r="1.1" className="c4dot" /> : null}
    </svg>
  );
}

/** The four drums seen from the player's seat, largest on the left; the one(s) struck lit, with the hand. */
function Drums({ notes, hands, tuning, named }: { notes: number[]; hands: string[]; tuning: Map<number, number>; named: (m: number) => string }) {
  const r = [15, 13.6, 12.3, 11];
  const cx = [20, 55, 89, 121];
  const hit = new Map(notes.map((m, i) => [tuning.get(m) ?? 0, { m, hand: hands[i] ?? "R" }]));
  // What each drum is tuned to, in this piece.
  const tuned = new Map<number, number>();
  for (const [m, d] of tuning) if (!tuned.has(d)) tuned.set(d, m);
  return (
    <svg className="fingering__svg" viewBox="0 0 150 40" aria-hidden="true">
      {TIMPANI.map((_, d) => {
        const h = hit.get(d);
        const pitch = h?.m ?? tuned.get(d);
        return (
          <g key={d}>
            <circle cx={cx[d]} cy={20 - (d === 1 || d === 2 ? 3 : 0)} r={r[d]} className={`drum${h ? " on" : ""}`} />
            {pitch !== undefined ? (
              <text x={cx[d]} y={23 - (d === 1 || d === 2 ? 3 : 0)} className={`dn${h ? " on" : ""}`}>
                {named(pitch).replace(/\d+$/, "")}
              </text>
            ) : null}
            {h ? (
              <text x={cx[d]} y="39" className="lbl on">
                {h.hand === "L" ? "left" : "right"}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
