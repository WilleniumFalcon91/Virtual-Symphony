import type { InstrumentKind } from "./types";

/** A few plain words about each instrument, for the Spotlight's card. */
export interface InstrumentInfo {
  /** Its name, singular and for the section ("Violin", "violins"). */
  name: string;
  family: "Strings" | "Woodwinds" | "Brass" | "Percussion" | "Keyboard";
  /** How it makes its sound. */
  sound: string;
  /** Something worth knowing. */
  fact: string;
}

export const INSTRUMENT_INFO: Record<InstrumentKind, InstrumentInfo> = {
  violin: {
    name: "Violin",
    family: "Strings",
    sound: "Four strings, tuned G D A E, set ringing by a bow of horsehair or plucked with a finger (pizzicato).",
    fact: "The highest of the bowed strings: the first violins often carry the tune, and their leader is the concertmaster.",
  },
  viola: {
    name: "Viola",
    family: "Strings",
    sound: "A slightly larger violin, tuned a fifth lower (C G D A), bowed or plucked.",
    fact: "Violists read the alto clef, where the middle line is middle C. Few other instruments use it.",
  },
  cello: {
    name: "Cello",
    family: "Strings",
    sound: "Played seated with the instrument between the knees, resting on an endpin; strings tuned C G D A.",
    fact: "Its range is close to the human voice, from a deep bass to a singing tenor.",
  },
  contrabass: {
    name: "Double bass",
    family: "Strings",
    sound: "The largest bowed string, played standing or on a tall stool; tuned in fourths, E A D G.",
    fact: "It sounds an octave lower than written, so its part stays on the staff.",
  },
  flute: {
    name: "Flute",
    family: "Woodwinds",
    sound: "Air blown across the edge of a hole, like across a bottle top; no reed at all.",
    fact: "Made of metal today, it is still a woodwind: the family is named for how it plays, not what it's made of.",
  },
  oboe: {
    name: "Oboe",
    family: "Woodwinds",
    sound: "A double reed: two thin blades of cane vibrating against each other.",
    fact: "The orchestra tunes to the oboe's A before every concert.",
  },
  clarinet: {
    name: "Clarinet",
    family: "Woodwinds",
    sound: "A single reed vibrating against a mouthpiece, in a tube of dark wood.",
    fact: "It's a transposing instrument: on a B\u266D clarinet, a written C sounds B\u266D.",
  },
  bassoon: {
    name: "Bassoon",
    family: "Woodwinds",
    sound: "A double reed on a curved metal tube, feeding about two and a half metres of wooden tube folded in two.",
    fact: "It reads bass clef, and tenor clef for its high notes.",
  },
  horn: {
    name: "French horn",
    family: "Brass",
    sound: "Buzzing lips in a small mouthpiece; the sound travels about 3.7 metres of coiled tube to a wide bell.",
    fact: "The player's hand rests inside the bell, shaping the tone and even the pitch.",
  },
  trumpet: {
    name: "Trumpet",
    family: "Brass",
    sound: "Buzzing lips and three valves that open extra lengths of tube.",
    fact: "The highest of the brass, and often the brightest sound in the orchestra.",
  },
  trombone: {
    name: "Trombone",
    family: "Brass",
    sound: "Buzzing lips, with a slide instead of valves: longer tube, lower note.",
    fact: "The slide has seven positions, and it can glide smoothly between notes.",
  },
  tuba: {
    name: "Tuba",
    family: "Brass",
    sound: "The largest brass instrument: a big mouthpiece and wide, coiled tube.",
    fact: "One tuba gives the whole brass section its foundation.",
  },
  timpani: {
    name: "Timpani",
    family: "Percussion",
    sound: "Copper kettle drums struck with soft mallets; each is tuned to a definite note.",
    fact: "A pedal tightens or loosens the drumhead, so the timpanist can change pitch while playing.",
  },
  harpsichord: {
    name: "Harpsichord",
    family: "Keyboard",
    sound: "Each key lifts a small quill that plucks a string.",
    fact: "Unlike a piano, pressing a key harder doesn't make it louder.",
  },
};

/** Section names, plural, for the people (or animals) playing a part. */
export const SECTION_NAME: Partial<Record<InstrumentKind, string>> = {
  violin: "violins",
  viola: "violas",
  cello: "cellos",
  contrabass: "double basses",
  flute: "flutes",
  oboe: "oboes",
  clarinet: "clarinets",
  bassoon: "bassoons",
  horn: "horns",
  trumpet: "trumpets",
  trombone: "trombones",
  tuba: "tuba",
  timpani: "timpani",
  harpsichord: "harpsichord",
};
