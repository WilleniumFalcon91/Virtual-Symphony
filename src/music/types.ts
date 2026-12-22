/**
 * Core symbolic-music data model. Everything the orchestra performs — library
 * pieces today, AI compositions later — is expressed as a Score. Audio,
 * animation and (eventually) notation are all derived from the same notes.
 */

export type InstrumentKind =
  | "violin"
  | "viola"
  | "cello"
  | "contrabass"
  | "harpsichord"
  | "flute"
  | "oboe"
  | "clarinet"
  | "bassoon"
  | "horn"
  | "trumpet"
  | "trombone"
  | "tuba"
  | "timpani";

export interface Note {
  /** MIDI pitch number (60 = middle C). */
  midi: number;
  /** Onset, in beats from the start of the piece. */
  start: number;
  /** Duration in beats. */
  dur: number;
  /** Loudness 0–1. */
  vel: number;
  /** Notes sharing a slur id are played in a single bow stroke. */
  slur?: number;
}

export interface Part {
  id: string;
  name: string;
  instrument: InstrumentKind;
  /** Strings only: "pizz" plucks every note of the part (default "arco", bowed). */
  technique?: "arco" | "pizz";
  notes: Note[];
}

/** bpm at `beat`, ramping linearly to the next point (ritardando / accelerando). */
export interface TempoPoint {
  beat: number;
  bpm: number;
}

/** A time-signature change: from `beat` on, bars have `beatsPerBar` beats. */
export interface MeterPoint {
  beat: number;
  /** Bar length in quarter-note beats (12/8 → 6). */
  beatsPerBar: number;
  /** Quarter-notes per conducted beat: 1 for simple time, 1.5 for compound (6/8, 12/8). */
  pulse?: number;
}

export interface Annotation {
  beat: number;
  text: string;
}

export interface Provenance {
  composer: string;
  composed: string;
  /** Why this is safe to perform. */
  status: string;
  /** Where the notes in this edition came from. */
  edition: string;
  sound: string;
}

export interface Score {
  id: string;
  title: string;
  subtitle?: string;
  composer: string;
  composerDates: string;
  era: string;
  key: string;
  tags: string[];
  programNote: string;
  provenance: Provenance;
  /** Time signatures; the first entry must be at beat 0. */
  meter: MeterPoint[];
  tempo: TempoPoint[];
  parts: Part[];
  annotations: Annotation[];
  /** Total length in beats, including the final held chord. */
  lengthBeats: number;
}
