import type { Score } from "../types";
import { carolMedley } from "./carol-medley";
import { corelliChristmas, pachelbelCanon } from "./baroque";
import { nachtmusikAllegro, nachtmusikRomanze } from "./mozart";
import { vivaldiWinter } from "./vivaldi-winter";

export interface CatalogEntry {
  id: string;
  title: string;
  composer: string;
  note: string;
  /** Present when the piece is ready to perform. */
  score?: Score;
}

export interface Programme {
  title: string;
  season: string;
  entries: CatalogEntry[];
}

/**
 * Concert programmes. Every work listed is a public-domain composition; the
 * entries without a score are still "in rehearsal" (no edition yet).
 */
export const PROGRAMMES: Programme[] = [
  {
    title: "A Winter's Evening",
    season: "Winter · Holiday",
    entries: [
      { id: pachelbelCanon.id, title: "Canon in D", composer: "Pachelbel", note: "Strings & continuo", score: pachelbelCanon },
      { id: carolMedley.id, title: "A Winter Celebration", composer: "Mason & Gruber", note: "Full orchestra", score: carolMedley },
      { id: vivaldiWinter.id, title: "\u201CWinter\u201D, Largo", composer: "Vivaldi", note: "The Four Seasons · solo violin", score: vivaldiWinter },
      { id: nachtmusikAllegro.id, title: "Eine kleine Nachtmusik, Allegro", composer: "Mozart", note: "Serenade for strings", score: nachtmusikAllegro },
      { id: nachtmusikRomanze.id, title: "Eine kleine Nachtmusik, Romanze", composer: "Mozart", note: "The serenade\u2019s love song", score: nachtmusikRomanze },
      { id: corelliChristmas.id, title: "Christmas Concerto, Pastorale", composer: "Corelli", note: "Op. 6 No. 8", score: corelliChristmas },
    ],
  },
];
