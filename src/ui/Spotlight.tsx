import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { INSTRUMENT_INFO, SECTION_NAME } from "../music/instrumentInfo";
import { TRANSPOSING } from "../music/notation";
import { hasFingering } from "../music/fingering";
import { FingeringStrip } from "./Fingering";
import type { Part } from "../music/types";
import { noteName } from "../music/theory";
import { speciesFor } from "../stage/animals";
import { SEATS } from "../stage/seating";
import { loopSeconds, useSymphony, type Practice } from "../state/store";

// The engraving engine (Verovio) loads only when a part is first opened.
const PartSheet = lazy(() => import("../score/PartSheet").then((m) => ({ default: m.PartSheet })));

const FAMILY_CLASS: Record<string, string> = { Strings: "strings", Woodwinds: "woodwinds", Brass: "brass", Percussion: "percussion", Keyboard: "keyboard" };

const SPECIES_NAME: Record<string, string> = {
  bunny: "bunnies",
  mouse: "mice",
  cat: "cats",
  fox: "foxes",
  bear: "bears",
  badger: "a badger",
  hedgehog: "a hedgehog",
  squirrel: "a squirrel",
  frog: "frogs",
  duck: "ducks",
  raccoon: "a raccoon",
};

const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/**
 * The Spotlight: the section the visitor picked, with its own part as sheet
 * music lit in time, "Hear just me", and a few words about the instrument.
 * The concert carries on underneath.
 */
export function Spotlight() {
  const spotlight = useSymphony((s) => s.spotlight);
  const performance = useSymphony((s) => s.performance);
  const score = useSymphony((s) => s.score);
  const hearJust = useSymphony((s) => s.hearJust);
  const kids = useSymphony((s) => s.kids);
  const setSpotlight = useSymphony((s) => s.setSpotlight);
  const setHearJust = useSymphony((s) => s.setHearJust);
  const practice = useSymphony((s) => s.practice);
  const setPracticing = useSymphony((s) => s.setPracticing);
  const setPractice = useSymphony((s) => s.setPractice);
  // Choosing a loop: waiting for the first bar, or for the last after `first`.
  const [pick, setPick] = useState<null | { first: number | null }>(null);
  useEffect(() => setPick(null), [spotlight, practice === null]);

  // Sections that play in this piece, in seating order, for stepping through.
  const order = useMemo(() => [...performance.parts.values()].filter((tl) => tl.part.notes.length).map((tl) => tl.part.id), [performance]);

  useEffect(() => {
    if (!spotlight) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea")) return;
      if (e.key === "Escape") {
        if (useSymphony.getState().practice) setPracticing(false);
        else setSpotlight(null);
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const i = order.indexOf(spotlight);
        setSpotlight(order[(i + (e.key === "ArrowRight" ? 1 : order.length - 1)) % order.length]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [spotlight, order, setSpotlight, setPracticing]);

  const tl = spotlight ? performance.parts.get(spotlight) : undefined;
  if (!tl || !spotlight) return null;
  const part = score.parts.find((p) => p.id === spotlight) ?? tl.part;
  const info = INSTRUMENT_INFO[part.instrument];
  const seats = SEATS.filter((s) => s.partId === spotlight);
  const players = part.instrument === "harpsichord" ? 1 : seats.length;
  const who = kids
    ? `Played by ${list([...new Set((part.instrument === "harpsichord" ? [21] : seats.map((s) => s.seed)).map((seed) => SPECIES_NAME[speciesFor(part.instrument, seed)] ?? "animals"))])}`
    : players > 1
      ? `${players} ${SECTION_NAME[part.instrument] ?? "players"}`
      : "1 player";
  const i = order.indexOf(spotlight);
  const step = (d: 1 | -1) => setSpotlight(order[(i + d + order.length) % order.length]);
  const section = SECTION_NAME[part.instrument] ?? info.name.toLowerCase();
  const transposing = TRANSPOSING[part.instrument];
  const written = practice?.written && transposing ? { semitones: transposing.semitones, label: `${part.name} in ${transposing.key}` } : undefined;
  const shownLoop: [number, number] | null = pick?.first ? [pick.first, pick.first] : (practice?.loop ?? null);
  const onPickBar = (bar: number) => {
    if (!pick) return;
    if (pick.first === null) setPick({ first: bar });
    else {
      setPractice({ loop: [Math.min(pick.first, bar), Math.max(pick.first, bar)] });
      setPick(null);
    }
  };

  return (
    <aside
      className={`spotlight panel spotlight--${FAMILY_CLASS[info.family]}${practice ? " is-practice" : ""}`}
      aria-label={practice ? `Practice Room: ${part.name}` : `${part.name}: the part`}
    >
      <header className="spotlight__head">
        <div className="spotlight__title">
          <p className="eyebrow">{practice ? `Practice Room · ${info.family}` : `${info.family} · ${who}`}</p>
          <h2>{part.name}</h2>
        </div>
        <div className="spotlight__nav">
          <button className="icon-btn" onClick={() => step(-1)} aria-label="Previous section" title="Previous section (←)">
            {"\u2039"}
          </button>
          <button className="icon-btn" onClick={() => step(1)} aria-label="Next section" title="Next section (→)">
            {"\u203A"}
          </button>
          <button
            className="icon-btn"
            onClick={() => (practice ? setPracticing(false) : setSpotlight(null))}
            aria-label={practice ? "Back to the concert" : "Close"}
            title={practice ? "Back to the concert (Esc)" : "Close (Esc)"}
          >
            {"\u2715"}
          </button>
        </div>
      </header>

      {practice ? (
        <PracticeControls
          practice={practice}
          part={part}
          section={section}
          transposingKey={transposing?.key}
          picking={pick !== null}
          onLoopButton={() => {
            if (pick) setPick(null);
            else if (practice.loop) setPractice({ loop: null });
            else setPick({ first: null });
          }}
        />
      ) : (
        <div className="spotlight__row">
          <button className={`chip chip--strip spotlight__solo ${hearJust ? "is-on" : ""}`} onClick={() => setHearJust(!hearJust)} aria-pressed={hearJust}>
            <span>Hear just the {section}</span>
            <span className="chip__switch" aria-hidden="true" />
          </button>
          <button className="chip spotlight__practise" onClick={() => setPracticing(true)}>
            Practise this part {"\u2192"}
          </button>
        </div>
      )}

      {practice?.fingering && hasFingering(part.instrument) ? (
        <FingeringStrip score={score} part={part} transpose={written ? written.semitones : 0} />
      ) : null}

      <Suspense fallback={<div className="part-sheet"><p className="part-sheet__status">Opening the music&hellip;</p></div>}>
        <PartSheet
          key={`${score.id}/${part.id}`}
          score={score}
          part={part}
          written={written}
          loop={practice ? shownLoop : null}
          picking={!!practice && pick !== null}
          onPickBar={onPickBar}
        />
      </Suspense>

      {practice ? (
        <footer className="spotlight__card spotlight__card--practice">
          <p className="spotlight__tip" aria-live="polite">
            {pick
              ? pick.first === null
                ? "Tap the first bar you want to repeat."
                : `From bar ${pick.first}: now tap the last bar.`
              : practice.loop
                ? `Bars ${practice.loop[0]}\u2013${practice.loop[1]} go round and round. Tap a note to start from there.`
                : "Tap a note to start from there, or choose bars to repeat."}
          </p>
          {written ? (
            <p>
              Written for {info.name.toLowerCase()} in {transposing!.key}: it sounds {transposing!.semitones === 2 ? "a tone" : "a fifth"} lower than written, so this
              is what the players see on their stands.
            </p>
          ) : transposing ? (
            <p>Shown at concert pitch, as it sounds. The players read it {transposing.semitones === 2 ? "a tone" : "a fifth"} higher.</p>
          ) : null}
        </footer>
      ) : (
      <footer className="spotlight__card">
        <p>
          <strong>{info.name}.</strong> {info.sound}
        </p>
        <p className="spotlight__fact">
          {info.fact} In this piece the part ranges from <span className="nowrap">{pretty(noteName(tl.lowest))}</span> to{" "}
          <span className="nowrap">{pretty(noteName(tl.highest))}</span>.
        </p>
        <p className="spotlight__tip">Tap any note to take the concert there.</p>
      </footer>
      )}
    </aside>
  );
}

const SPEEDS = [0.4, 0.5, 0.6, 0.75, 0.9, 1];

/** Play, speed, metronome, loop, written pitch, and what you hear. */
function PracticeControls({
  practice,
  part,
  section,
  transposingKey,
  picking,
  onLoopButton,
}: {
  practice: Practice;
  part: Part;
  section: string;
  transposingKey?: string;
  picking: boolean;
  onLoopButton: () => void;
}) {
  const playing = useSymphony((s) => s.playing);
  const toggle = useSymphony((s) => s.toggle);
  const seek = useSymphony((s) => s.seek);
  const setPractice = useSymphony((s) => s.setPractice);
  const performance = useSymphony((s) => s.performance);
  const score = useSymphony((s) => s.score);
  const start = practice.loop ? loopSeconds(score, performance, practice.loop)[0] : 0;
  const bpm = Math.round(performance.tempo.bpmAt(performance.tempo.secToBeat(start)) * practice.rate);
  const listen: { id: Practice["listen"]; label: string; title: string }[] = [
    { id: "with", label: "Everyone", title: "The whole orchestra" },
    { id: "alone", label: `Just the ${section}`, title: `Only the ${section}` },
    { id: "without", label: "Play along", title: `The orchestra without the ${section}: you play the part` },
  ];
  return (
    <div className="practice">
      <div className="practice__row">
        <button className="practice__play" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
          <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
            {playing ? <path d="M4 3h3v10H4zM9 3h3v10H9z" /> : <path d="M5 2.5v11l9-5.5z" />}
          </svg>
        </button>
        <button className="icon-btn" onClick={() => seek(start)} aria-label={practice.loop ? "Back to the first bar of the loop" : "Back to the start"} title="Back to the start">
          {"\u21BA"}
        </button>
        <label className="practice__speed">
          <span className="practice__label">
            Speed <b>{Math.round(practice.rate * 100)}%</b> <span className="practice__bpm">{"\u2669"} = {bpm}</span>
          </span>
          <input
            type="range"
            min={0}
            max={SPEEDS.length - 1}
            step={1}
            value={Math.max(0, SPEEDS.indexOf(practice.rate))}
            onChange={(e) => setPractice({ rate: SPEEDS[Number(e.target.value)] })}
            aria-valuetext={`${Math.round(practice.rate * 100)} percent`}
          />
        </label>
      </div>
      <div className="practice__row practice__row--chips">
        <button className={`chip chip--strip ${practice.metronome ? "is-on" : ""}`} onClick={() => setPractice({ metronome: !practice.metronome })} aria-pressed={practice.metronome}>
          <span>Metronome</span>
          <span className="chip__switch" aria-hidden="true" />
        </button>
        <button className={`chip ${picking || practice.loop ? "is-on" : ""}`} onClick={onLoopButton} aria-pressed={!!practice.loop}>
          {picking ? "Cancel" : practice.loop ? `Bars ${practice.loop[0]}\u2013${practice.loop[1]} \u2715` : "Loop bars\u2026"}
        </button>
        {hasFingering(part.instrument) ? (
          <button className={`chip chip--strip ${practice.fingering ? "is-on" : ""}`} onClick={() => setPractice({ fingering: !practice.fingering })} aria-pressed={practice.fingering}>
            <span>Fingering</span>
            <span className="chip__switch" aria-hidden="true" />
          </button>
        ) : null}
        {transposingKey ? (
          <button className={`chip chip--strip ${practice.written ? "is-on" : ""}`} onClick={() => setPractice({ written: !practice.written })} aria-pressed={practice.written} title={`${part.name}: written pitch (in ${transposingKey}) or concert pitch`}>
            <span>Written pitch</span>
            <span className="chip__switch" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <div className="practice__listen" role="radiogroup" aria-label="What you hear">
        {listen.map((l) => (
          <button key={l.id} role="radio" aria-checked={practice.listen === l.id} className={practice.listen === l.id ? "is-on" : ""} onClick={() => setPractice({ listen: l.id })} title={l.title}>
            {l.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** "F#4" → "F♯4". */
const pretty = (n: string) => n.replace("#", "\u266F");
