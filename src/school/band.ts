import type { BandPart } from "./songs";

/**
 * The meadow band's seating on the bandstand. The animals face the visitor
 * (+z) in a gentle arc; the owl stands behind them on a stump, facing the
 * visitor too, so a child sees every face.
 */

/** Height of the bandstand floor. */
export const FLOOR_Y = 0.3;

export interface BandSeat {
  /** Where the player stands or sits (floor level). */
  pos: [number, number, number];
  /** Turn about y (0 faces the visitor). */
  rot: number;
  /** Sound source, for the spatial audio. */
  audio: [number, number, number];
  /** Radius of the (generous) tap target. */
  reach: number;
  animal: string;
  instrument: string;
  /** For the name bubble's emoji. */
  emoji: string;
  seated: boolean;
}

export const BAND_POSITIONS: Record<BandPart, BandSeat> = {
  vln: { pos: [-2.05, FLOOR_Y, 0.55], rot: 0.38, audio: [-2.05, 1.3, 0.55], reach: 0.78, animal: "Bunny", instrument: "Violin", emoji: "\uD83D\uDC30", seated: true },
  fl: { pos: [-0.72, FLOOR_Y, -0.15], rot: 0.12, audio: [-0.72, 1.3, -0.15], reach: 0.72, animal: "Duck", instrument: "Flute", emoji: "\uD83E\uDD86", seated: true },
  vc: { pos: [0.72, FLOOR_Y, -0.15], rot: -0.12, audio: [0.72, 1.0, -0.15], reach: 0.72, animal: "Bear", instrument: "Cello", emoji: "\uD83D\uDC3B", seated: true },
  timp: { pos: [2.1, FLOOR_Y, 0.35], rot: -0.42, audio: [2.1, 1.0, 0.35], reach: 0.98, animal: "Frog", instrument: "Drums", emoji: "\uD83D\uDC38", seated: false },
};

export const OWL_POS: [number, number, number] = [0, FLOOR_Y + 0.32, -1.55];

/** Where the visitor's eye (and ears) sit, and what they look at. */
export const VIEW = { pos: [0, 2.7, 7.8] as [number, number, number], target: [0, 0.82, -0.3] as [number, number, number] };
