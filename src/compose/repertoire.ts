import { PROGRAMMES } from "../music/library";
import type { Score } from "../music/types";
import type { Brief, Character } from "./brief";

/**
 * Public-domain repertoire the Maestro can recommend. Every composition here
 * was published before 1929 and its composer died more than 70 years ago, so
 * the music itself is free to perform (recordings and modern editions may
 * still be protected, which is why the orchestra plays its own editions).
 */
export interface Work {
  id: string;
  title: string;
  composer: string;
  year: string;
  /** Characters this work exemplifies, strongest first. */
  chars: Character[];
  words: string[];
  why: string;
}

export const REPERTOIRE: Work[] = [
  { id: "pachelbel-canon", title: "Canon in D", composer: "Johann Pachelbel", year: "c. 1680", chars: ["romance", "hymn"], words: ["wedding", "love", "calm", "peace", "baroque", "strings"], why: "A ground bass beneath ever-richer variations; serene and timeless." },
  { id: "winter-celebration", title: "A Winter Celebration", composer: "Mason & Gruber", year: "1818–1839", chars: ["hymn", "waltz"], words: ["christmas", "carol", "holiday", "winter", "joy", "celebration", "snow"], why: "Joy to the World and Silent Night, arranged for full orchestra." },
  { id: "vivaldi-winter", title: "\u201CWinter\u201D, Largo (The Four Seasons)", composer: "Antonio Vivaldi", year: "1725", chars: ["nocturne", "pastoral"], words: ["winter", "snow", "rain", "fire", "cold", "cozy", "warm"], why: "Rain on the roof while you sit warm by the fire: pizzicato drops under a violin song." },
  { id: "vivaldi-spring", title: "\u201CSpring\u201D, Allegro (The Four Seasons)", composer: "Antonio Vivaldi", year: "1725", chars: ["pastoral", "scherzo"], words: ["spring", "birds", "meadow", "flowers", "joy", "bright"], why: "Birdsong in the violins and a sunny, dancing tune." },
  { id: "grieg-morning", title: "Morning Mood (Peer Gynt)", composer: "Edvard Grieg", year: "1875", chars: ["pastoral"], words: ["morning", "dawn", "sunrise", "awakening", "flute", "nature"], why: "The flute and oboe trade a rising phrase as the sun comes up." },
  { id: "grieg-mountain-king", title: "In the Hall of the Mountain King", composer: "Edvard Grieg", year: "1875", chars: ["scherzo", "tempest"], words: ["mountain", "trolls", "dark", "chase", "mischievous", "fast", "halloween"], why: "A sneaking tune that accelerates into chaos." },
  { id: "beethoven-pastoral", title: "Symphony No. 6 \u201CPastoral\u201D, I", composer: "Ludwig van Beethoven", year: "1808", chars: ["pastoral"], words: ["countryside", "fields", "spring", "nature", "walk", "happy"], why: "\u201CAwakening of cheerful feelings on arrival in the country.\u201D" },
  { id: "beethoven-storm", title: "Symphony No. 6, IV: The Storm", composer: "Ludwig van Beethoven", year: "1808", chars: ["tempest"], words: ["storm", "thunder", "rain", "lightning", "wind"], why: "Timpani thunder, piccolo lightning, and the calm after." },
  { id: "smetana-vltava", title: "Vltava (The Moldau)", composer: "Bed\u0159ich Smetana", year: "1874", chars: ["sea", "pastoral"], words: ["river", "water", "journey", "homeland", "flowing"], why: "Two flutes become a spring, then a great river flowing to Prague." },
  { id: "mendelssohn-hebrides", title: "The Hebrides (Fingal\u2019s Cave)", composer: "Felix Mendelssohn", year: "1830", chars: ["sea"], words: ["sea", "ocean", "waves", "island", "cave", "scotland", "storm"], why: "Waves rolling into a sea cave, sketched on the spot." },
  { id: "debussy-la-mer", title: "La Mer", composer: "Claude Debussy", year: "1905", chars: ["sea", "tempest"], words: ["sea", "ocean", "waves", "dawn", "wind"], why: "Three symphonic sketches of the sea from dawn to storm." },
  { id: "debussy-clair-de-lune", title: "Clair de lune", composer: "Claude Debussy", year: "1905", chars: ["nocturne", "romance"], words: ["moon", "moonlight", "moonlit", "night", "midnight", "dream", "calm", "stars", "lanterns"], why: "Moonlight in soft, floating harmonies." },
  { id: "satie-gymnopedie", title: "Gymnop\u00E9die No. 1", composer: "Erik Satie", year: "1888", chars: ["nocturne", "elegy"], words: ["calm", "melancholy", "slow", "quiet", "rain", "lonely"], why: "A slow, gently melancholy melody over swaying chords." },
  { id: "handel-water-music", title: "Water Music: Alla Hornpipe", composer: "George Frideric Handel", year: "1717", chars: ["heroic", "march"], words: ["royal", "river", "king", "celebration", "brass", "festive"], why: "Written for a king\u2019s barge on the Thames; horns and trumpets ring out." },
  { id: "handel-fireworks", title: "Music for the Royal Fireworks", composer: "George Frideric Handel", year: "1749", chars: ["heroic", "hymn"], words: ["royal", "celebration", "fireworks", "ceremony", "grand", "triumph"], why: "Pomp for a royal celebration, with brass and drums." },
  { id: "handel-zadok", title: "Zadok the Priest", composer: "George Frideric Handel", year: "1727", chars: ["hymn", "heroic"], words: ["coronation", "king", "queen", "royal", "crown", "ceremony"], why: "Sung at every British coronation since 1727." },
  { id: "handel-hallelujah", title: "Hallelujah (Messiah)", composer: "George Frideric Handel", year: "1741", chars: ["hymn", "heroic"], words: ["christmas", "joy", "glory", "faith", "celebration"], why: "The most famous chorus of all, trumpets and timpani blazing." },
  { id: "elgar-pomp", title: "Pomp and Circumstance March No. 1", composer: "Edward Elgar", year: "1901", chars: ["march", "hymn"], words: ["graduation", "ceremony", "march", "procession", "royal", "pride"], why: "A brisk march framing the great tune known as Land of Hope and Glory." },
  { id: "elgar-nimrod", title: "Nimrod (Enigma Variations)", composer: "Edward Elgar", year: "1899", chars: ["hymn", "elegy"], words: ["memory", "remember", "friend", "farewell", "noble", "loss"], why: "A portrait of a dear friend; played at memorials." },
  { id: "nutcracker-overture", title: "The Nutcracker: Overture", composer: "Pyotr Ilyich Tchaikovsky", year: "1892", chars: ["scherzo"], words: ["christmas", "ballet", "toys", "party", "playful", "light", "winter", "nutcracker"], why: "A toy-sized overture with no cellos or basses: all sparkle." },
  { id: "nutcracker-march", title: "The Nutcracker: March", composer: "Pyotr Ilyich Tchaikovsky", year: "1892", chars: ["heroic", "scherzo"], words: ["christmas", "march", "ballet", "children", "parade", "upbeat", "joy", "winter", "nutcracker", "festive"], why: "A crisp brass call and nimble strings around the Christmas tree." },
  { id: "nutcracker-trepak", title: "The Nutcracker: Russian Dance", composer: "Pyotr Ilyich Tchaikovsky", year: "1892", chars: ["scherzo"], words: ["christmas", "dance", "russian", "fast", "exciting", "energetic", "ballet", "winter", "nutcracker", "party"], why: "A minute of stamping, whirling folk dance at full tilt." },
  { id: "nutcracker-sugar-plum", title: "Dance of the Sugar Plum Fairy", composer: "Pyotr Ilyich Tchaikovsky", year: "1892", chars: ["scherzo", "nocturne"], words: ["fairy", "christmas", "magic", "sweets", "ballet", "winter", "nutcracker", "delicate"], why: "The celesta\u2019s glittering debut, tiptoeing over pizzicato." },
  { id: "nutcracker-flowers", title: "Waltz of the Flowers", composer: "Pyotr Ilyich Tchaikovsky", year: "1892", chars: ["waltz"], words: ["flowers", "dance", "ballet", "christmas", "elegant", "spring"], why: "A sweeping waltz introduced by the harp and horns." },
  { id: "strauss-blue-danube", title: "The Blue Danube", composer: "Johann Strauss II", year: "1867", chars: ["waltz", "sea"], words: ["waltz", "ballroom", "river", "dance", "vienna", "elegant", "new year"], why: "The waltz of waltzes: shimmering strings and a lilting tune." },
  { id: "brahms-lullaby", title: "Wiegenlied (Lullaby)", composer: "Johannes Brahms", year: "1868", chars: ["lullaby"], words: ["lullaby", "sleep", "baby", "cradle", "night", "gentle"], why: "The world\u2019s best-known cradle song." },
  { id: "dvorak-largo", title: "Symphony No. 9 \u201CFrom the New World\u201D, Largo", composer: "Anton\u00EDn Dvo\u0159\u00E1k", year: "1893", chars: ["elegy", "hymn"], words: ["home", "longing", "nostalgia", "memory", "evening", "prairie"], why: "The cor anglais sings of home over hushed strings." },
  { id: "sibelius-finlandia", title: "Finlandia", composer: "Jean Sibelius", year: "1899", chars: ["hymn", "heroic"], words: ["hope", "homeland", "struggle", "triumph", "hymn", "freedom"], why: "From dark brass to a radiant hymn of hope." },
  { id: "mussorgsky-bald-mountain", title: "Night on Bald Mountain", composer: "Modest Mussorgsky", year: "1867", chars: ["tempest", "scherzo"], words: ["night", "dark", "ghost", "witches", "halloween", "storm", "evil"], why: "A witches\u2019 sabbath, dispersed by the dawn bells." },
  { id: "rossini-tell", title: "William Tell Overture: Finale", composer: "Gioachino Rossini", year: "1829", chars: ["march", "heroic"], words: ["gallop", "chase", "horses", "adventure", "fast", "hero", "trumpet"], why: "The trumpet call and the famous gallop." },
  { id: "wagner-valkyries", title: "Ride of the Valkyries", composer: "Richard Wagner", year: "1856", chars: ["tempest", "heroic"], words: ["battle", "war", "epic", "ride", "storm", "brass", "fierce"], why: "Brass charging over whirling strings." },
  { id: "bach-air", title: "Air (Orchestral Suite No. 3)", composer: "J. S. Bach", year: "c. 1730", chars: ["hymn", "romance"], words: ["calm", "peace", "prayer", "serene", "wedding", "strings"], why: "A long, peaceful violin line over a walking bass." },
  { id: "mozart-nachtmusik-allegro", title: "Eine kleine Nachtmusik, I. Allegro", composer: "W. A. Mozart", year: "1787", chars: ["scherzo", "romance"], words: ["night", "serenade", "elegant", "happy", "party", "strings", "upbeat", "joy", "light", "bright", "cheerful", "love", "friends"], why: "A sparkling serenade for strings: bright, upbeat and full of warmth." },
  { id: "mozart-nachtmusik-romanze", title: "Eine kleine Nachtmusik, II. Romanze", composer: "W. A. Mozart", year: "1787", chars: ["romance", "lullaby"], words: ["love", "tender", "heartfelt", "warm", "serenade", "evening", "romantic", "sweet"], why: "The serenade\u2019s love song: tender, warm and heartfelt." },
  { id: "saint-saens-swan", title: "The Swan (Carnival of the Animals)", composer: "Camille Saint-Sa\u00EBns", year: "1886", chars: ["romance", "nocturne"], words: ["swan", "water", "lake", "graceful", "cello", "love"], why: "The cello glides over rippling accompaniment." },
  { id: "saint-saens-danse-macabre", title: "Danse macabre", composer: "Camille Saint-Sa\u00EBns", year: "1874", chars: ["scherzo", "waltz"], words: ["halloween", "ghost", "skeleton", "midnight", "dance", "spooky"], why: "Death tunes his fiddle at midnight and the skeletons waltz." },
  { id: "holst-jupiter", title: "Jupiter (The Planets)", composer: "Gustav Holst", year: "1918", chars: ["heroic", "hymn"], words: ["joy", "jolly", "space", "planets", "celebration", "noble"], why: "\u201CThe Bringer of Jollity\u201D, with its great central hymn." },
  { id: "massenet-meditation", title: "M\u00E9ditation (Tha\u00EFs)", composer: "Jules Massenet", year: "1894", chars: ["romance", "hymn"], words: ["prayer", "love", "violin", "tender", "reflection"], why: "A solo violin meditation of rare tenderness." },
  { id: "corelli-christmas", title: "Christmas Concerto: Pastorale", composer: "Arcangelo Corelli", year: "1714", chars: ["pastoral", "lullaby"], words: ["christmas", "shepherds", "nativity", "gentle", "baroque"], why: "A rocking shepherds\u2019 lullaby for Christmas night." },
  { id: "chopin-funeral", title: "Funeral March (Sonata No. 2)", composer: "Fr\u00E9d\u00E9ric Chopin", year: "1840", chars: ["elegy"], words: ["funeral", "grief", "mourning", "loss", "solemn"], why: "Solemn tread, with a consoling song at its heart." },
  { id: "rimsky-bumblebee", title: "Flight of the Bumblebee", composer: "Nikolai Rimsky-Korsakov", year: "1900", chars: ["scherzo"], words: ["bee", "bugs", "insects", "fast", "buzzing", "playful"], why: "A breathless chromatic buzz." },
  { id: "offenbach-barcarolle", title: "Barcarolle (The Tales of Hoffmann)", composer: "Jacques Offenbach", year: "1881", chars: ["sea", "romance", "nocturne"], words: ["boat", "venice", "night", "love", "water", "gondola"], why: "A gondola song, rocking on the night water." },
  { id: "schubert-ave-maria", title: "Ave Maria", composer: "Franz Schubert", year: "1825", chars: ["hymn", "lullaby"], words: ["prayer", "faith", "peace", "christmas", "sacred"], why: "A hushed, devout song." },
  { id: "grieg-ase", title: "\u00C5se\u2019s Death (Peer Gynt)", composer: "Edvard Grieg", year: "1875", chars: ["elegy"], words: ["death", "grief", "loss", "farewell", "mother"], why: "Muted strings, still and sorrowing." },
];

export interface Recommendation {
  work: Work;
  /** Present when the orchestra can perform this work now. */
  score?: Score;
  why: string;
}

const PLAYABLE = new Map(PROGRAMMES.flatMap((p) => p.entries).flatMap((e) => (e.score ? [[e.id, e.score] as const] : [])));

/** The works that best suit a prompt (and the brief read from it). */
export function recommend(brief: Brief, limit = 3): Recommendation[] {
  const words = new Set(
    brief.prompt
      .toLowerCase()
      .split(/[^\p{L}]+/u)
      .filter((w) => w.length > 2),
  );
  const ranked = REPERTOIRE.map((work) => {
    let score = 0;
    const at = work.chars.indexOf(brief.character);
    if (at === 0) score += 4;
    else if (at > 0) score += 2;
    const matched = work.words.filter((w) => w.split(" ").every((x) => [...words].some((p) => p === x || (x.length > 3 && p.startsWith(x)))));
    score += matched.length * 3;
    if (PLAYABLE.has(work.id)) score += 0.5;
    return { work, score, matched };
  })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
  return ranked.slice(0, limit).map(({ work }) => ({ work, score: PLAYABLE.get(work.id), why: work.why }));
}
