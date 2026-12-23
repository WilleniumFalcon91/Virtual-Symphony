import { sortedNotes, staffCount, toMusicXml } from "../music/notation";
import type { InstrumentKind, Part, Score } from "../music/types";

/**
 * Engraves a Score with Verovio (loaded on demand: it is a ~8 MB WebAssembly
 * module) as one endless system, then cuts the engraving into greyscale
 * tiles for the GPU and records where every notehead sits.
 */

export type Family = "woodwinds" | "brass" | "percussion" | "keyboard" | "strings";

export const FAMILY: Record<InstrumentKind, Family> = {
  flute: "woodwinds",
  oboe: "woodwinds",
  clarinet: "woodwinds",
  bassoon: "woodwinds",
  horn: "brass",
  trumpet: "brass",
  trombone: "brass",
  tuba: "brass",
  timpani: "percussion",
  harpsichord: "keyboard",
  violin: "strings",
  viola: "strings",
  cello: "strings",
  contrabass: "strings",
} as Record<InstrumentKind, Family>;

/** Full-score order: woodwinds, brass, percussion, keyboard, strings; high to low within each. */
const ORDER: InstrumentKind[] = ["flute", "oboe", "clarinet", "bassoon", "horn", "trumpet", "trombone", "tuba", "timpani", "harpsichord", "violin", "viola", "cello", "contrabass"];

export interface SheetNote {
  part: number;
  /** Notehead centre, in engraving units. */
  x: number;
  y: number;
  beat: number;
  endBeat: number;
  vel: number;
  /** A tied continuation (lights up, but no spark lands on it). */
  tied: boolean;
}

export interface SheetTile {
  index: number;
  /** Left edge in pixels. */
  x: number;
  width: number;
  data: Uint8Array; // ink coverage, row 0 = top
}

export interface Sheet {
  scoreId: string;
  parts: { part: Part; family: Family; top: number; bottom: number }[];
  notes: SheetNote[];
  /** Engraving units per staff space. */
  space: number;
  /** Page size in engraving units. */
  width: number;
  height: number;
  /** Pixels per engraving unit in the tiles. */
  ppu: number;
  pxHeight: number;
  pxWidth: number;
  tileWidth: number;
  tileCount: number;
  /** Rasterizes one tile (cached, a few at a time; call ahead of need). */
  tile: (index: number) => Promise<SheetTile>;
}

let toolkit: Promise<import("verovio/esm").VerovioToolkit> | null = null;
function verovio() {
  toolkit ??= (async () => {
    const [{ default: createVerovioModule }, { VerovioToolkit }] = await Promise.all([import("verovio/wasm"), import("verovio/esm")]);
    return new VerovioToolkit(await createVerovioModule());
  })();
  return toolkit;
}

/** SMuFL notehead widths in staff spaces (Bravura). */
const HEAD_WIDTH: Record<string, number> = { E0A2: 1.688, E0A3: 1.18, E0A4: 1.18, E0A0: 2.0, E0A9: 1.15 };

const cache = new Map<string, Promise<Sheet>>();

export function engrave(score: Score, staffSpacePx = 22): Promise<Sheet> {
  const key = `${score.id}@${staffSpacePx}`;
  let p = cache.get(key);
  if (!p) {
    p = build(score, staffSpacePx);
    cache.set(key, p);
    p.catch(() => cache.delete(key));
  }
  return p;
}

async function build(score: Score, staffSpacePx: number): Promise<Sheet> {
  const parts = [...score.parts].filter((p) => p.notes.length).sort((a, b) => ORDER.indexOf(a.instrument) - ORDER.indexOf(b.instrument));
  const tk = await verovio();
  tk.setOptions({
    breaks: "none",
    adjustPageHeight: true,
    header: "none",
    footer: "none",
    svgViewBox: true,
    scale: 100,
    spacingLinear: 0.32,
    spacingNonLinear: 0.6,
    spacingStaff: 10,
    staffLineWidth: 0.2,
    stemWidth: 0.24,
    pageMarginLeft: 200,
    pageMarginRight: 200,
    pageMarginTop: 300,
    pageMarginBottom: 300,
  });
  if (!tk.loadData(toMusicXml(score, parts))) throw new Error("Verovio could not read the score");
  const svg = tk.renderToSVG(1);
  const sheet = parse(svg, score.id, parts);
  sheet.ppu = staffSpacePx / sheet.space;
  sheet.pxHeight = Math.ceil(sheet.height * sheet.ppu);
  sheet.pxWidth = Math.ceil(sheet.width * sheet.ppu);
  sheet.tileWidth = TILE;
  sheet.tileCount = Math.ceil(sheet.pxWidth / TILE);
  sheet.tile = tiler(svg, sheet);
  if (import.meta.env.DEV) Object.assign(sheet, { svg });
  return sheet;
}

/** Note positions and staff extents from Verovio's SVG. */
export function parse(svg: string, scoreId: string, parts: Part[]): Sheet {
  const inner = /class="definition-scale"[^>]*viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  if (!inner) throw new Error("Unexpected SVG from Verovio");
  const [width, height] = [Number(inner[1]), Number(inner[2])];
  const margin = /class="page-margin" transform="translate\((-?[\d.]+), (-?[\d.]+)\)"/.exec(svg);
  const [mx, my] = margin ? [Number(margin[1]), Number(margin[2])] : [0, 0];

  // Staff lines of the first bar give each part's staff, top to bottom (a keyboard part has two).
  const staves: number[][] = [];
  const staffRe = /class="staff">\s*((?:<path d="M[\d.]+ [\d.]+ L[\d.]+ [\d.]+"[^>]*\/>\s*){5})/g;
  const total = parts.reduce((n, p) => n + staffCount(p), 0);
  let m: RegExpExecArray | null;
  while (staves.length < total && (m = staffRe.exec(svg))) {
    staves.push([...m[1].matchAll(/M[\d.]+ ([\d.]+)/g)].map((y) => Number(y[1]) + my));
  }
  // Each part: from the top of its first staff to the bottom of its last.
  const first = parts.map((_, i) => parts.slice(0, i).reduce((n, p) => n + staffCount(p), 0));
  const space = staves[0] ? (staves[0][4] - staves[0][0]) / 4 : 180;

  const byId = new Map(parts.map((p) => [p.id, { index: parts.indexOf(p), notes: sortedNotes(p) }]));
  const notes: SheetNote[] = [];
  const noteRe = /<g id="([^"]+)" class="note[^"]*">\s*<g class="notehead">\s*<use xlink:href="#(E[0-9A-F]{3})[^"]*" transform="translate\((-?[\d.]+), (-?[\d.]+)\)/g;
  while ((m = noteRe.exec(svg))) {
    const [, id, glyph, gx, gy] = m;
    const tie = id.indexOf("~");
    const base = tie >= 0 ? id.slice(0, tie) : id;
    const dash = base.lastIndexOf("-");
    const owner = byId.get(base.slice(0, dash));
    const n = owner?.notes[Number(base.slice(dash + 1))];
    if (!owner || !n) continue;
    const x = Number(gx) + mx + ((HEAD_WIDTH[glyph] ?? 1.18) * space) / 2;
    const beat = tie >= 0 ? Number(id.slice(tie + 1)) / 48 : n.start;
    notes.push({ part: owner.index, x, y: Number(gy) + my, beat, endBeat: n.start + n.dur, vel: n.vel, tied: tie >= 0 });
  }
  notes.sort((a, b) => a.beat - b.beat || a.part - b.part || a.y - b.y);

  return {
    scoreId,
    parts: parts.map((part, i) => ({
      part,
      family: FAMILY[part.instrument] ?? "strings",
      top: staves[first[i]]?.[0] ?? 0,
      bottom: staves[first[i] + staffCount(part) - 1]?.[4] ?? 0,
    })),
    notes,
    space,
    width,
    height,
    ppu: 0,
    pxHeight: 0,
    pxWidth: 0,
    tileWidth: TILE,
    tileCount: 0,
    tile: () => Promise.reject(new Error("not rasterized")),
  };
}

const TILE = 2048;

/**
 * Tiles of ink coverage (the SVG's alpha), rasterized one at a time on
 * request and kept in a small cache: a long piece is tens of thousands of
 * pixels wide, too much to hold at once.
 */
function tiler(svg: string, sheet: Sheet): (index: number) => Promise<SheetTile> {
  const outer = /<svg[^>]*viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  if (!outer) throw new Error("Unexpected SVG from Verovio");
  const outerScale = Number(outer[1]) / sheet.width; // outer viewBox units per engraving unit
  const vh = Number(outer[2]);
  const H = sheet.pxHeight;
  let canvas: HTMLCanvasElement | null = null;
  const cache = new Map<number, Promise<SheetTile>>();
  let queue: Promise<unknown> = Promise.resolve();

  const render = async (index: number): Promise<SheetTile> => {
    canvas ??= Object.assign(document.createElement("canvas"), { width: TILE, height: H });
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const x = index * TILE;
    const w = Math.min(TILE, sheet.pxWidth - x);
    const vx = (x / sheet.ppu) * outerScale;
    const vw = (TILE / sheet.ppu) * outerScale;
    // The inner (definition-scale) svg would otherwise size itself to the window.
    const windowed = svg
      .replace(/<svg([^>]*?)viewBox="[^"]*"/, `<svg$1width="${TILE}" height="${H}" preserveAspectRatio="none" viewBox="${vx} 0 ${vw} ${vh}"`)
      .replace('<svg class="definition-scale"', `<svg class="definition-scale" x="0" y="0" width="${Number(outer[1])}" height="${vh}"`);
    const url = URL.createObjectURL(new Blob([windowed], { type: "image/svg+xml" }));
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      ctx.clearRect(0, 0, TILE, H);
      ctx.drawImage(img, 0, 0, TILE, H);
    } finally {
      URL.revokeObjectURL(url);
    }
    const rgba = ctx.getImageData(0, 0, w, H).data;
    const data = new Uint8Array(w * H);
    for (let i = 0, j = 3; i < data.length; i++, j += 4) data[i] = rgba[j];
    return { index, x, width: w, data };
  };

  return (index) => {
    let p = cache.get(index);
    if (!p) {
      p = queue.then(() => render(index));
      queue = p.catch(() => undefined);
      cache.set(index, p);
      // Keep the most recent few.
      while (cache.size > 8) cache.delete(cache.keys().next().value!);
    }
    return p;
  };
}

/** One part engraved as ordinary sheet music: systems wrapped to a width, as SVG pages. */
export interface PartEngraving {
  pages: string[];
  /** Each note id in the SVG ("<part>-<index>", "~<divisions>" on tied continuations) and when it sounds. */
  notes: Map<string, { beat: number; endBeat: number }>;
}

const partCache = new Map<string, Promise<PartEngraving>>();

/**
 * Engrave one part for reading (the Spotlight): its own clef, key and time
 * signatures, bar numbers at each system and the tempo, wrapped into
 * systems `widthPx` wide at a comfortable reading size.
 */
export function engravePart(score: Score, part: Part, widthPx: number, written?: { semitones: number; label: string }): Promise<PartEngraving> {
  const width = Math.max(260, Math.round(widthPx / 20) * 20);
  const key = `${score.id}/${part.id}@${width}${written ? `+${written.semitones}` : ""}`;
  let p = partCache.get(key);
  if (!p) {
    p = (async () => {
      const tk = await verovio();
      // Verovio lays out at `scale` %, so the page is wider in its own units.
      const scale = width < 420 ? 34 : 40;
      tk.setOptions({
        breaks: "auto",
        adjustPageHeight: true,
        header: "none",
        footer: "none",
        svgViewBox: true,
        scale,
        pageWidth: Math.round((width * 100) / scale),
        pageHeight: 60000,
        pageMarginLeft: 30,
        pageMarginRight: 30,
        pageMarginTop: 80,
        pageMarginBottom: 80,
        spacingSystem: 14,
        spacingLinear: 0.25,
        spacingNonLinear: 0.6,
        staffLineWidth: 0.2,
        stemWidth: 0.24,
      });
      const xml = toMusicXml(score, [part], written ? { transpose: written.semitones, label: written.label } : {});
      if (!tk.loadData(xml)) throw new Error("Verovio could not read the part");
      const pages: string[] = [];
      const count = tk.getPageCount();
      for (let i = 1; i <= count; i++) pages.push(tk.renderToSVG(i));
      const sorted = sortedNotes(part);
      const notes = new Map<string, { beat: number; endBeat: number }>();
      for (const page of pages) {
        for (const m of page.matchAll(/<g id="([^"]+)" class="note/g)) {
          const id = m[1];
          const tie = id.indexOf("~");
          const base = tie >= 0 ? id.slice(0, tie) : id;
          const n = sorted[Number(base.slice(base.lastIndexOf("-") + 1))];
          if (!n || !base.startsWith(`${part.id}-`)) continue;
          notes.set(id, { beat: tie >= 0 ? Number(id.slice(tie + 1)) / 48 : n.start, endBeat: n.start + n.dur });
        }
      }
      return { pages, notes };
    })();
    partCache.set(key, p);
    p.catch(() => partCache.delete(key));
  }
  return p;
}
