/**
 * What is happening on stage right now, shared by everything that animates:
 * musicians, conductor, lights, camera. Written by the store (ceremony phase)
 * and by the orchestra's frame loop (beat, loudness); read every frame.
 */
export type Phase =
  /** Before the concert, or after the applause has died down. */
  | "idle"
  /** The orchestra tunes to the A. */
  | "tuning"
  /** Applause: the conductor turns, bows to the hall, turns back. */
  | "entrance"
  /** Baton raised, the orchestra watching: the breath before the downbeat. */
  | "poised"
  | "music"
  /** After the final chord: applause and bows, house lights rise. */
  | "ovation";

/** Durations of the timed phases, in seconds. */
export const CEREMONY = { entrance: 5.2, poised: 1.7, ovation: 11 } as const;

/**
 * How long each applause recording holds its full swell before dying away
 * naturally (see AudioEngine.applause). The entrance applause is timed to be
 * silent by the downbeat. The audience's clapping follows these.
 */
export const APPLAUSE_HOLD = { entrance: CEREMONY.entrance + CEREMONY.poised - 4.3, ovation: 5.5 } as const;

const now = () => globalThis.performance.now() / 1000;

export const stage = {
  phase: "idle" as Phase,
  /** Wall-clock time the phase began (seconds). */
  since: now(),
  /** Current beat and bar shape of whatever the orchestra is playing. */
  beat: 0,
  beatsPerBar: 4,
  /** Whole-orchestra loudness, 0–1, smoothed. */
  loudness: 0,
  /** A soloist is playing right now (0–1, smoothed): the spotlight follows. */
  solo: 0,
};

export function setPhase(phase: Phase) {
  stage.phase = phase;
  stage.since = now();
}

/** Seconds since the current phase began. */
export const phaseTime = () => now() - stage.since;

/** Smooth 0→1 over [a, b]. */
export const ramp = (x: number, a: number, b: number) => {
  const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
