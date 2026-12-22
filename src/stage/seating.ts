import type { InstrumentKind } from "../music/types";

/**
 * Orchestral seating chart, in world coordinates (metres).
 *
 * The audience sits toward +z, looking at the stage toward −z. The conductor
 * stands at PODIUM facing the orchestra. Sections sit in arcs around the
 * podium in standard (American) seating, seen from the hall:
 *   strings:   first violins far left, seconds inner left, violas inner right,
 *              cellos right with the double bass behind them
 *   riser 1:   flutes (left) and oboes (right) behind the strings
 *   riser 2:   clarinets (left) and bassoons (right)
 *   riser 3:   horns (left), trumpets, trombones and tuba; timpani back right
 * Only the sections a piece calls for take the stage.
 */

export const STAGE_Y = 1.1;
export const PODIUM: [number, number, number] = [0, STAGE_Y, -1.6];

export interface Seat {
  id: string;
  partId: string;
  instrument: InstrumentKind;
  position: [number, number, number];
  /** Y rotation so the player faces the podium. */
  rotation: number;
  /** Desk partner index (0 = outside, 1 = inside), for stand placement. */
  chair: number;
  /** Riser tier, 0 = stage floor. */
  riser: number;
  /** Player-specific variety. */
  seed: number;
  /** Stands to play (concerto soloist): no chair, no music stand. */
  standing?: boolean;
}

export interface Desk {
  id: string;
  partId: string;
  position: [number, number, number];
  rotation: number;
}

interface DeskSpec {
  r: number;
  deg: number;
  players: 1 | 2;
}

const SECTIONS: { partId: string; instrument: Exclude<InstrumentKind, "harpsichord">; desks: DeskSpec[]; standing?: boolean }[] = [
  // A concerto soloist stands at the front, to the conductor's left.
  { partId: "solo", instrument: "violin", desks: [{ r: 1.75, deg: -118, players: 1 }], standing: true },
  {
    partId: "vln1",
    instrument: "violin",
    desks: [
      { r: 2.7, deg: -64, players: 2 },
      { r: 4.0, deg: -60, players: 2 },
    ],
  },
  {
    partId: "vln2",
    instrument: "violin",
    desks: [
      { r: 2.7, deg: -27, players: 2 },
      { r: 4.0, deg: -30, players: 2 },
    ],
  },
  {
    partId: "vla",
    instrument: "viola",
    desks: [
      { r: 2.7, deg: 12, players: 2 },
      { r: 4.0, deg: 14, players: 1 },
    ],
  },
  {
    partId: "vc",
    instrument: "cello",
    desks: [
      { r: 2.9, deg: 52, players: 2 },
      { r: 4.3, deg: 46, players: 1 },
    ],
  },
  { partId: "cb", instrument: "contrabass", desks: [{ r: 5.6, deg: 52, players: 1 }] },
  // Woodwinds
  { partId: "fl", instrument: "flute", desks: [{ r: 5.3, deg: -9, players: 2 }] },
  { partId: "ob", instrument: "oboe", desks: [{ r: 5.3, deg: 9, players: 2 }] },
  { partId: "cl", instrument: "clarinet", desks: [{ r: 6.65, deg: -8, players: 2 }] },
  { partId: "bn", instrument: "bassoon", desks: [{ r: 6.65, deg: 8, players: 2 }] },
  // Brass
  { partId: "hn", instrument: "horn", desks: [{ r: 8.0, deg: -24, players: 2 }] },
  { partId: "tpt", instrument: "trumpet", desks: [{ r: 8.0, deg: -6, players: 2 }] },
  { partId: "tbn", instrument: "trombone", desks: [{ r: 8.0, deg: 10, players: 2 }] },
  { partId: "tba", instrument: "tuba", desks: [{ r: 8.0, deg: 22, players: 1 }] },
  // Percussion
  { partId: "timp", instrument: "timpani", desks: [{ r: 8.7, deg: 36, players: 1 }] },
];

export const RISER_HEIGHT = 0.24;
/** Outer radius of each riser tier; tier n stands n × RISER_HEIGHT high. */
export const TIERS = [
  { inner: 3.35, outer: 5.95, from: -82, to: 72 },
  { inner: 5.95, outer: 7.35, from: -42, to: 42 },
  { inner: 7.35, outer: 9.7, from: -40, to: 46 },
];

function tierFor(r: number): number {
  let t = 0;
  TIERS.forEach((tier, i) => {
    if (r > tier.inner) t = i + 1;
  });
  return t;
}

function polar(r: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  // deg < 0 → audience-left (−x). The orchestra extends toward −z.
  return [PODIUM[0] + r * Math.sin(a), PODIUM[2] - r * Math.cos(a)];
}

function facePodium(x: number, z: number): number {
  return Math.atan2(PODIUM[0] - x, PODIUM[2] - z);
}

function build() {
  const seats: Seat[] = [];
  const desks: Desk[] = [];
  let seed = 1;
  for (const sec of SECTIONS) {
    sec.desks.forEach((d, di) => {
      const riser = tierFor(d.r);
      const y = STAGE_Y + riser * RISER_HEIGHT;
      const [cx, cz] = polar(d.r, d.deg);
      const rot = facePodium(cx, cz);
      // Tangent direction for side-by-side desk partners.
      const tx = Math.cos(rot);
      const tz = -Math.sin(rot);
      const wide = sec.instrument === "cello" || sec.instrument === "horn" || sec.instrument === "trombone";
      const spread = wide ? 0.55 : 0.42;
      for (let p = 0; p < d.players; p++) {
        const off = d.players === 1 ? 0 : (p === 0 ? -1 : 1) * spread;
        const x = cx + tx * off;
        const z = cz + tz * off;
        seats.push({
          id: `${sec.partId}-${di}-${p}`,
          partId: sec.partId,
          instrument: sec.instrument,
          position: [x, y, z],
          // A soloist turns half toward the audience.
          rotation: sec.standing ? facePodium(x, z) * 0.45 : facePodium(x, z),
          chair: p,
          riser,
          seed: seed++,
          standing: sec.standing,
        });
      }
      if (!sec.standing && sec.instrument !== "contrabass" && sec.instrument !== "timpani" && sec.instrument !== "tuba") {
        // The stand sits in front of the desk, toward the podium.
        const fx = Math.sin(rot);
        const fz = Math.cos(rot);
        const standDist = sec.instrument === "cello" ? 0.95 : 0.7;
        desks.push({ id: `${sec.partId}-${di}`, partId: sec.partId, position: [cx + fx * standDist, y, cz + fz * standDist], rotation: rot });
      }
    });
  }
  return { seats, desks };
}

export const { seats: SEATS, desks: DESKS } = build();

const [hx, hz] = polar(5.4, -4);
export const HARPSICHORD = {
  position: [hx, STAGE_Y + RISER_HEIGHT, hz] as [number, number, number],
  rotation: facePodium(hx, hz),
};

/** Acoustic centre of each section, for spatial audio and the cameras. */
export function sectionCentre(partId: string): [number, number, number] {
  if (partId === "hpsd") return [HARPSICHORD.position[0], HARPSICHORD.position[1] + 0.9, HARPSICHORD.position[2]];
  const s = SEATS.filter((x) => x.partId === partId);
  const c: [number, number, number] = [0, 0, 0];
  for (const seat of s) for (let i = 0; i < 3; i++) c[i] += seat.position[i] / s.length;
  c[1] += 1.0;
  return c;
}
