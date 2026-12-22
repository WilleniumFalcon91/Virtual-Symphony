import { editionScore, type Edition } from "../import/edition";
import type { Score } from "../types";
import allegroData from "./editions/mozart-nachtmusik-allegro.json";
import romanzeData from "./editions/mozart-nachtmusik-romanze.json";

/**
 * Mozart, Eine kleine Nachtmusik, KV 525: imported from the Mutopia edition
 * (public domain) by scripts/import-scores.mjs; see scores/SOURCES.md.
 */

const SOUND = "VSCO 2 Community Edition strings (CC0).";
const common = {
  composer: "Wolfgang Amadeus Mozart",
  composerDates: "1756–1791",
  era: "Classical",
};

const allegro = allegroData as Edition;
export const nachtmusikAllegro: Score = editionScore(allegro, {
  ...common,
  title: "Eine kleine Nachtmusik",
  subtitle: "Serenade in G, KV 525 · I. Allegro",
  key: "G major",
  tags: ["classical", "strings", "joyful", "bright", "upbeat", "love"],
  programNote:
    "\u201CA little night music\u201D: a serenade Mozart wrote for strings in the summer of 1787, perhaps for friends. The opening is sheer good cheer, a bright fanfare in unison followed by graceful, smiling tunes. It is music for an evening among people you love.",
  provenance: {
    composer: "Wolfgang Amadeus Mozart (1756–1791)",
    composed: "1787",
    status: "The composition is public domain worldwide.",
    edition: `${allegro.source} Licence: ${allegro.licence}`,
    sound: SOUND,
  },
});

const romanze = romanzeData as Edition;
export const nachtmusikRomanze: Score = editionScore(romanze, {
  ...common,
  title: "Eine kleine Nachtmusik",
  subtitle: "Serenade in G, KV 525 · II. Romanze",
  key: "C major",
  tags: ["classical", "strings", "love", "tender", "warm"],
  programNote:
    "The Romanze is the serenade's love song: a tender melody for the first violins over a soft, steady pulse, warm in C major. A brief stormy episode in C minor only makes its return feel more like coming home.",
  provenance: {
    composer: "Wolfgang Amadeus Mozart (1756–1791)",
    composed: "1787",
    status: "The composition is public domain worldwide.",
    edition: `${romanze.source} Licence: ${romanze.licence}`,
    sound: SOUND,
  },
});
