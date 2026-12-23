import { useEffect, useRef, useState } from "react";
import type { Part, Score } from "../music/types";
import { clock, useSymphony } from "../state/store";
import { engravePart, type PartEngraving } from "./engrave";

/**
 * One section's part, engraved as ordinary sheet music (clef, key and time
 * signatures, bar numbers, wrapped into systems), lit as it plays: each note
 * glows in its family's colour while it sounds and stays softly lit after.
 * The page follows the music a system at a time, unless the reader scrolls;
 * tapping a note takes the concert there.
 */
export function PartSheet({
  score,
  part,
  written,
  loop = null,
  picking = false,
  onPickBar,
}: {
  score: Score;
  part: Part;
  /** Engrave at written pitch (transposing instruments). */
  written?: { semitones: number; label: string };
  /** Practice: bars to mark as the loop (1-based, inclusive). */
  loop?: [number, number] | null;
  /** Practice: taps choose bars instead of moving the music. */
  picking?: boolean;
  onPickBar?: (bar: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [engraving, setEngraving] = useState<PartEngraving | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Engrave for the panel's width (again if it changes much).
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      setWidth((old) => (Math.abs(old - w) > 40 ? w : old));
    });
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!width) return;
    let live = true;
    setError(null);
    engravePart(score, part, width - 8, written)
      .then((e) => live && setEngraving(e))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [score, part, width, written?.semitones]);

  // The loop's bars, shaded behind the staff.
  useEffect(() => {
    const root = page.current;
    if (!engraving || !root) return;
    root.querySelectorAll(".loop-band").forEach((el) => el.remove());
    if (!loop) return;
    const measures = [...root.querySelectorAll<SVGGElement>("g.measure")];
    const [a, b] = loop[0] <= loop[1] ? loop : [loop[1], loop[0]];
    measures.forEach((m, i) => {
      const bar = i + 1;
      if (bar < a || bar > b) return;
      // The staff lines alone (both staves of a keyboard part), so every bar's band is the same height.
      const staves = [...m.querySelectorAll<SVGGElement>("g.staff")];
      const lines = staves.flatMap((st) => [...st.querySelectorAll<SVGPathElement>(":scope > path")]).map((l) => l.getBBox());
      const box = lines.length
        ? lines.reduce<{ x: number; y: number; width: number; height: number }>((u, r) => {
            const x = Math.min(u.x, r.x);
            const y = Math.min(u.y, r.y);
            return { x, y, width: Math.max(u.x + u.width, r.x + r.width) - x, height: Math.max(u.y + u.height, r.y + r.height) - y };
          }, lines[0])
        : m.getBBox();
      const pad = (box.height * 0.6) / Math.max(1, staves.length);
      const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      rect.setAttribute("class", `loop-band${bar === a ? " loop-band--first" : ""}${bar === b ? " loop-band--last" : ""}`);
      rect.setAttribute("x", String(box.x));
      rect.setAttribute("y", String(box.y - pad));
      rect.setAttribute("width", String(box.width));
      rect.setAttribute("height", String(box.height + 2 * pad));
      m.insertBefore(rect, m.firstChild);
    });
  }, [engraving, loop?.[0], loop?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  // Light the notes with the music, and keep the current system in view.
  useEffect(() => {
    const root = page.current;
    const scroller = box.current;
    if (!engraving || !root || !scroller) return;
    const els = [...root.querySelectorAll<SVGGElement>("g.note")]
      .map((el) => ({ el, t: engraving.notes.get(el.id) }))
      .filter((n): n is { el: SVGGElement; t: { beat: number; endBeat: number } } => !!n.t)
      .sort((a, b) => a.t.beat - b.t.beat);
    const performance = useSymphony.getState().performance;
    let next = 0;
    let last = -Infinity;
    const active = new Set<(typeof els)[number]>();
    let system: Element | null = null;
    let quietUntil = 0;
    const reset = () => {
      for (const n of els) n.el.classList.remove("is-on", "is-played");
      active.clear();
      next = 0;
      system = null;
    };
    // The reader scrolling takes over from the follow for a while.
    const hold = () => (quietUntil = performance_now() + 5000);
    scroller.addEventListener("wheel", hold, { passive: true });
    scroller.addEventListener("touchmove", hold, { passive: true });

    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const beat = performance.tempo.secToBeat(clock.time);
      if (beat < last - 0.05) reset();
      last = beat;
      let newest: (typeof els)[number] | null = null;
      while (next < els.length && els[next].t.beat <= beat + 0.02) {
        const n = els[next++];
        if (beat >= n.t.endBeat) n.el.classList.add("is-played");
        else {
          n.el.classList.add("is-on");
          active.add(n);
        }
        newest = n;
      }
      for (const n of active) {
        if (beat >= n.t.endBeat) {
          n.el.classList.remove("is-on");
          n.el.classList.add("is-played");
          active.delete(n);
        }
      }
      // Follow: when the music reaches a new system, bring it to the upper third.
      const sys = newest?.el.closest("g.system") ?? null;
      if (sys && sys !== system) {
        system = sys;
        if (performance_now() > quietUntil) {
          const top = sys.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
          scroller.scrollTo({ top: Math.max(0, top - scroller.clientHeight * 0.22), behavior: "smooth" });
        }
      }
    };
    frame();
    return () => {
      cancelAnimationFrame(raf);
      scroller.removeEventListener("wheel", hold);
      scroller.removeEventListener("touchmove", hold);
    };
  }, [engraving]);

  // Tap a note: the concert jumps there. (Choosing a loop: tap a bar.)
  const onClick = (e: React.MouseEvent) => {
    if (picking) {
      // The bar under the finger: staff lines are thin, so go by each bar's box (with room above and below).
      const all = [...(page.current?.querySelectorAll<SVGGElement>("g.measure") ?? [])];
      let best = -1;
      let bestD = Infinity;
      all.forEach((m, i) => {
        const r = m.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right) return;
        const d = e.clientY < r.top ? r.top - e.clientY : e.clientY > r.bottom ? e.clientY - r.bottom : 0;
        if (d < bestD) [best, bestD] = [i, d];
      });
      if (best >= 0 && bestD < 60) onPickBar?.(best + 1);
      return;
    }
    const note = (e.target as Element).closest("g.note");
    const t = note && engraving?.notes.get(note.id);
    if (!t) return;
    const { performance, seek } = useSymphony.getState();
    seek(performance.tempo.beatToSec(t.beat));
  };

  return (
    <div className={`part-sheet${picking ? " is-picking" : ""}`} ref={box}>
      {error ? (
        <p className="part-sheet__status">The part couldn&rsquo;t be engraved: {error}</p>
      ) : !engraving ? (
        <p className="part-sheet__status">Engraving the part&hellip;</p>
      ) : (
        <div className="part-sheet__page" ref={page} onClick={onClick} dangerouslySetInnerHTML={{ __html: engraving.pages.join("") }} />
      )}
    </div>
  );
}

const performance_now = () => globalThis.performance.now();
