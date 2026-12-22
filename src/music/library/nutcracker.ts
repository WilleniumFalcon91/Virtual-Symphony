import { editionScore, type Edition } from "../import/edition";
import type { Score } from "../types";
import marchData from "./editions/nutcracker-march.json";
import overtureData from "./editions/nutcracker-overture.json";
import sugarPlumData from "./editions/nutcracker-sugar-plum.json";
import trepakData from "./editions/nutcracker-trepak.json";

/**
 * Tchaikovsky, The Nutcracker Suite, Op. 71a: four numbers, each re-scored
 * for this orchestra from a freely licensed modern arrangement by
 * scripts/import-scores.mjs; see scores/SOURCES.md. The Trepak's note data
 * is CC BY-SA 4.0 (its source's licence); the others are CC BY 4.0.
 */

const common = {
  composer: "Pyotr Ilyich Tchaikovsky",
  composerDates: "1840–1893",
  era: "Romantic",
};
const SOUND = "VSCO 2 Community Edition orchestral samples (CC0).";
const provenance = (ed: Edition, by: string) => ({
  composer: "Pyotr Ilyich Tchaikovsky (1840–1893)",
  composed: "1892",
  status: "The composition is public domain worldwide.",
  edition: `Re-scored for orchestra from ${by}. ${ed.source} Licence: ${ed.licence}`,
  sound: SOUND,
});

const overture = overtureData as Edition;
export const nutcrackerOverture: Score = editionScore(overture, {
  ...common,
  title: "The Nutcracker: Overture",
  subtitle: "Suite, Op. 71a · Ouverture miniature",
  key: "B\u266D major",
  tags: ["romantic", "christmas", "winter", "ballet", "playful", "light", "magic"],
  programNote:
    "The curtain rises on a Christmas Eve party. Tchaikovsky leaves out the cellos and basses entirely, so the little overture sounds like a toy orchestra: quick, staccato and sparkling. It sets the scene for a ballet seen through a child\u2019s eyes.",
  provenance: provenance(overture, "Charles A. Johnson\u2019s arrangement for flute choir"),
});

const march = marchData as Edition;
export const nutcrackerMarch: Score = editionScore(march, {
  ...common,
  title: "The Nutcracker: March",
  subtitle: "Suite, Op. 71a · Marche",
  key: "G major",
  tags: ["romantic", "christmas", "winter", "ballet", "march", "joyful", "upbeat", "bright"],
  programNote:
    "The children march in to see the Christmas tree. A crisp brass call is answered by light, quick strings, and the whole orchestra joins in. The middle section turns to E minor, with the flutes racing in semiquavers, before the march returns.",
  provenance: provenance(march, "Michel Rondeau\u2019s wind-band edition"),
});

const sugarPlum = sugarPlumData as Edition;
export const nutcrackerSugarPlum: Score = editionScore(sugarPlum, {
  ...common,
  title: "Dance of the Sugar Plum Fairy",
  subtitle: "The Nutcracker, Suite, Op. 71a",
  key: "E minor",
  tags: ["romantic", "christmas", "winter", "ballet", "magic", "delicate", "fairy"],
  programNote:
    "In the Land of Sweets the Sugar Plum Fairy dances. Tchaikovsky wrote her tune for the celesta, a keyboard that strikes small bells, which he had found in Paris and kept secret until the premiere. This orchestra has no celesta, so the flute sings her tune over plucked strings.",
  provenance: provenance(sugarPlum, "Charles A. Johnson\u2019s arrangement for flute choir"),
});

const trepak = trepakData as Edition;
export const nutcrackerTrepak: Score = editionScore(trepak, {
  ...common,
  title: "The Nutcracker: Russian Dance",
  subtitle: "Suite, Op. 71a · Trépak",
  key: "G major",
  tags: ["romantic", "christmas", "winter", "ballet", "dance", "fast", "exciting", "joyful"],
  programNote:
    "The Trepak, a Ukrainian and Russian folk dance, is all stamping heels and leaping dancers. It is barely a minute long, played as fast as the orchestra dares, and it speeds up again for the finish.",
  provenance: provenance(trepak, "Michel Rondeau\u2019s brass-ensemble arrangement"),
});
