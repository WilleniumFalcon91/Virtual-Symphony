import { editionScore, type Edition } from "../import/edition";
import type { Score } from "../types";
import canonData from "./editions/pachelbel-canon.json";
import corelliData from "./editions/corelli-christmas.json";

/**
 * Baroque works imported from published public-domain and openly licensed
 * editions by scripts/import-scores.mjs (see scores/SOURCES.md). The note
 * data lives in ./editions/*.json, each file carrying its own licence.
 */

const SOUND = "VSCO 2 Community Edition strings (CC0) · Versilian VCSL harpsichord (CC0).";

const canon = canonData as Edition;
export const pachelbelCanon: Score = editionScore(canon, {
  title: "Canon in D",
  subtitle: "Canon per 3 Violini e Basso",
  composer: "Johann Pachelbel",
  composerDates: "1653–1706",
  era: "Baroque",
  key: "D major",
  tags: ["baroque", "strings", "wedding", "calm", "winter"],
  programNote:
    "Three violins play the same melody, each entering two bars after the last, over a bass of eight notes that repeats twenty-eight times. Pachelbel builds a whole world from that ground: stately crotchets, running semiquavers, flourishes and dotted dances, all in strict canon. Played here complete, with the third violin given to the violas and a harpsichord continuo.",
  provenance: {
    composer: "Johann Pachelbel (1653–1706)",
    composed: "c. 1680–1706",
    status: "The composition is public domain worldwide.",
    edition: `${canon.source} Licence: ${canon.licence}`,
    sound: SOUND,
  },
});

const corelli = corelliData as Edition;
export const corelliChristmas: Score = editionScore(corelli, {
  title: "Christmas Concerto",
  subtitle: "Op. 6 No. 8 · VI. Pastorale: Largo",
  composer: "Arcangelo Corelli",
  composerDates: "1653–1713",
  era: "Baroque",
  key: "G major",
  tags: ["baroque", "christmas", "pastoral", "lullaby", "winter"],
  programNote:
    "Corelli's concerto was \u201Cmade for the night of Christmas\u201D, and closes with this Pastorale: violins rocking in gentle thirds over a long-held bass, like shepherds\u2019 pipes over a drone. It is in 12/8, so the conductor beats four slow pulses, each of three quavers.",
  provenance: {
    composer: "Arcangelo Corelli (1653–1713)",
    composed: "published 1714",
    status: "The composition is public domain worldwide.",
    edition: `${corelli.source} Licence: ${corelli.licence}`,
    sound: SOUND,
  },
});
