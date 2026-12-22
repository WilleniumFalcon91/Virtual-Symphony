import { editionScore, type Edition } from "../import/edition";
import type { Score } from "../types";
import data from "./editions/vivaldi-winter.json";

/**
 * Vivaldi, "Winter", II. Largo. The note data (./editions/vivaldi-winter.json)
 * is derived from a CC BY-SA 3.0 Mutopia edition and is kept in its own file
 * under the same licence; see scores/SOURCES.md.
 */
const edition = data as Edition;

export const vivaldiWinter: Score = editionScore(edition, {
  title: "\u201CWinter\u201D",
  subtitle: "The Four Seasons, Op. 8 No. 4 · II. Largo",
  composer: "Antonio Vivaldi",
  composerDates: "1678–1741",
  era: "Baroque",
  key: "E\u266D major",
  tags: ["baroque", "winter", "strings", "cozy", "rain"],
  programNote:
    "Vivaldi printed a sonnet with each of the Four Seasons. For this Largo: quiet, contented days by the fire while the rain outside soaks everyone. The violins play pizzicato (plucked) for the raindrops, the violas sustain the warmth of the room, and the solo violin, standing beside the conductor, sings.",
  provenance: {
    composer: "Antonio Vivaldi (1678–1741)",
    composed: "published 1725",
    status: "The composition is public domain worldwide.",
    edition: `${edition.source} Licence: ${edition.licence}`,
    sound: "VSCO 2 Community Edition strings, arco and pizzicato (CC0) · Versilian VCSL harpsichord (CC0).",
  },
});
