/**
 * The Brief: what the composer is asked to write. A prompt becomes a brief
 * (locally, from a lexicon of musical associations, or from Claude when the
 * Maestro service is configured); the composer turns a brief into a Score.
 *
 * Everything the composer decides is derived from these few fields, so a
 * brief plus its seed always reproduces the same piece.
 */

export const CHARACTERS = ["hymn", "nocturne", "pastoral", "waltz", "march", "heroic", "elegy", "scherzo", "lullaby", "romance", "sea", "tempest"] as const;
export type Character = (typeof CHARACTERS)[number];

export const LEADS = ["violins", "flute", "oboe", "clarinet", "cello", "horn", "trumpet", "viola", "bassoon"] as const;
export type Lead = (typeof LEADS)[number];

export type Texture = "pad" | "chorale" | "arpeggio" | "waltz" | "march" | "pulse" | "staccato" | "drone";

export interface Brief {
  prompt: string;
  title: string;
  character: Character;
  /** Tonic pitch class, 0 = C. */
  tonic: number;
  mode: "major" | "minor";
  bpm: number;
  beatsPerBar: 2 | 3 | 4;
  /** 0 = hushed and still, 1 = full force. */
  energy: number;
  /** Melody colours: first statement, second statement, contrasting episode. */
  leads: [Lead, Lead, Lead];
  /** A short line on what the music depicts, for the programme note. */
  imagery: string;
  seed: number;
  /** Programme note written by the Maestro (Claude), when available. */
  note?: string;
  source: "maestro" | "local";
}

export interface CharacterSpec {
  label: string;
  /** What the piece is called on the programme ("Nocturne", "Waltz"). */
  form: string;
  mode: "major" | "minor";
  bpm: [number, number];
  meters: (2 | 3 | 4)[];
  energy: number;
  leads: [Lead, Lead, Lead];
  texture: Texture;
  /** Major/minor tonics that suit the character (pitch classes). */
  keys: { major: number[]; minor: number[] };
}

export const CHARACTER: Record<Character, CharacterSpec> = {
  hymn: { label: "hymn", form: "Hymn", mode: "major", bpm: [60, 76], meters: [4], energy: 0.5, leads: ["horn", "violins", "trumpet"], texture: "chorale", keys: { major: [3, 10, 5, 2], minor: [7, 2] } },
  nocturne: { label: "nocturne", form: "Nocturne", mode: "major", bpm: [56, 68], meters: [4, 3], energy: 0.25, leads: ["flute", "clarinet", "cello"], texture: "arpeggio", keys: { major: [1, 3, 8, 5], minor: [1, 8, 0] } },
  pastoral: { label: "pastorale", form: "Pastorale", mode: "major", bpm: [72, 92], meters: [3], energy: 0.4, leads: ["oboe", "flute", "clarinet"], texture: "drone", keys: { major: [5, 7, 2], minor: [9, 4] } },
  waltz: { label: "waltz", form: "Waltz", mode: "major", bpm: [138, 160], meters: [3], energy: 0.6, leads: ["violins", "flute", "clarinet"], texture: "waltz", keys: { major: [2, 9, 3, 10], minor: [9, 4] } },
  march: { label: "march", form: "March", mode: "major", bpm: [108, 120], meters: [2, 4], energy: 0.8, leads: ["trumpet", "violins", "horn"], texture: "march", keys: { major: [10, 3, 5], minor: [7, 0] } },
  heroic: { label: "fanfare and anthem", form: "Anthem", mode: "major", bpm: [84, 100], meters: [4], energy: 0.85, leads: ["horn", "trumpet", "violins"], texture: "pulse", keys: { major: [2, 3, 10, 0], minor: [2, 0] } },
  elegy: { label: "elegy", form: "Elegy", mode: "minor", bpm: [50, 62], meters: [4, 3], energy: 0.3, leads: ["cello", "violins", "oboe"], texture: "pad", keys: { major: [8, 3], minor: [2, 4, 7, 0] } },
  scherzo: { label: "scherzo", form: "Scherzo", mode: "minor", bpm: [138, 168], meters: [3], energy: 0.7, leads: ["flute", "oboe", "violins"], texture: "staccato", keys: { major: [5, 7], minor: [9, 2, 4] } },
  lullaby: { label: "lullaby", form: "Berceuse", mode: "major", bpm: [56, 66], meters: [3], energy: 0.15, leads: ["flute", "clarinet", "violins"], texture: "arpeggio", keys: { major: [5, 3, 8, 1], minor: [9] } },
  romance: { label: "romance", form: "Romance", mode: "major", bpm: [66, 80], meters: [4], energy: 0.5, leads: ["violins", "cello", "oboe"], texture: "arpeggio", keys: { major: [2, 7, 3, 8], minor: [4, 9] } },
  sea: { label: "seascape", form: "Seascape", mode: "minor", bpm: [60, 76], meters: [3], energy: 0.55, leads: ["clarinet", "cello", "violins"], texture: "arpeggio", keys: { major: [2, 4, 9], minor: [2, 4, 11] } },
  tempest: { label: "tempest", form: "Tempest", mode: "minor", bpm: [120, 144], meters: [4], energy: 0.95, leads: ["violins", "horn", "trumpet"], texture: "pulse", keys: { major: [2], minor: [2, 0, 7, 4] } },
};

const MAJOR_NAMES = ["C", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
const MINOR_NAMES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "G♯", "A", "B♭", "B"];
export function keyName(tonic: number, mode: "major" | "minor"): string {
  return `${(mode === "major" ? MAJOR_NAMES : MINOR_NAMES)[((tonic % 12) + 12) % 12]} ${mode}`;
}

export const LEAD_LABEL: Record<Lead, string> = {
  violins: "violins",
  flute: "flute",
  oboe: "oboe",
  clarinet: "clarinet",
  cello: "cellos",
  horn: "horns",
  trumpet: "trumpets",
  viola: "violas",
  bassoon: "bassoon",
};

/** Deterministic 32-bit hash of a string (FNV-1a). */
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// --- Local interpretation -----------------------------------------------------

interface Cue {
  re: RegExp;
  chars?: Partial<Record<Character, number>>;
  valence?: number;
  energy?: number;
  lead?: Lead;
  image?: string;
}

/** Words and the musical associations a composer would draw from them. */
const LEXICON: Cue[] = [
  { re: /\b(night|moon\w*|stars?|starlight|twilight|midnight|evening|dusk)\b/, chars: { nocturne: 3 }, energy: -1, image: "the night" },
  { re: /\b(sleep|lullaby|cradle|baby|dream\w*|rest)\b/, chars: { lullaby: 3, nocturne: 1 }, energy: -2, valence: 1, image: "a gentle dream" },
  { re: /\b(snow\w*|winter|frost\w*|ice|icy|cold)\b/, chars: { nocturne: 2, hymn: 1 }, energy: -0.5, lead: "flute", image: "falling snow" },
  { re: /\b(christmas|carol|advent|noel|nativity|holiday|holly)\b/, chars: { hymn: 3, waltz: 1 }, valence: 1.5, image: "the holiday season" },
  { re: /\b(spring|meadow\w*|field\w*|birds?|garden|blossom\w*|flowers?|countryside|shepherds?|farm)\b/, chars: { pastoral: 3 }, valence: 1, lead: "oboe", image: "the countryside" },
  { re: /\b(morning|dawn|sunrise|awaken\w*|daybreak)\b/, chars: { pastoral: 2, heroic: 1 }, valence: 1.5, energy: 0.5, lead: "flute", image: "the sunrise" },
  { re: /\b(summer|sun|sunny|warm\w*|golden)\b/, chars: { pastoral: 1, romance: 1 }, valence: 1, image: "a summer day" },
  { re: /\b(autumn|fall|leaves|harvest)\b/, chars: { romance: 1, elegy: 1, pastoral: 1 }, valence: -0.3, lead: "clarinet", image: "autumn" },
  { re: /\b(sea|ocean\w*|waves?|tide\w*|shore|sail\w*|harbou?r|river\w*|water)\b/, chars: { sea: 3 }, lead: "clarinet", image: "the sea" },
  { re: /\b(storm\w*|tempest|thunder\w*|lightning|wind|gale|chase|battle|war|fury|rage)\b/, chars: { tempest: 3, heroic: 1 }, energy: 2, valence: -1, image: "a storm" },
  { re: /\b(hero\w*|victor\w*|triumph\w*|glory|glorious|epic|champion\w*|conquer\w*|quest|adventure)\b/, chars: { heroic: 3 }, energy: 1.5, valence: 1.5, lead: "horn", image: "a heroic journey" },
  { re: /\b(king|queen|royal|coronation|crown|palace|ceremony|graduation|grand)\b/, chars: { heroic: 2, hymn: 1, march: 1 }, energy: 1, valence: 1, lead: "trumpet", image: "a royal ceremony" },
  { re: /\b(march\w*|parade|soldiers?|army|procession)\b/, chars: { march: 4 }, energy: 1.5, lead: "trumpet", image: "a procession" },
  { re: /\b(dance|dancing|ball|ballroom|waltz\w*|party|festive|celebrat\w*)\b/, chars: { waltz: 3, scherzo: 1 }, energy: 1, valence: 1.5, image: "a dance" },
  { re: /\b(playful|mischie\w*|fairy|fairies|sprite|elves|elf|magic\w*|whimsical|tricks?|cat|mice|bugs?|insects?|bees?)\b/, chars: { scherzo: 3 }, energy: 1, valence: 0.5, lead: "flute", image: "a mischievous sprite" },
  { re: /\b(sad|sorrow\w*|grief|griev\w*|loss|lost|mourn\w*|lament\w*|funeral|farewell|goodbye|tears?|lonel\w*|memor\w*|remember\w*|miss\w*)\b/, chars: { elegy: 3 }, valence: -2, energy: -1, lead: "cello", image: "a farewell" },
  { re: /\b(love|romance|romantic|beloved|heart|tender\w*|wedding|kiss)\b/, chars: { romance: 3 }, valence: 1, lead: "violins", image: "love" },
  { re: /\b(prayer|hymn|church|cathedral|sacred|faith|peace\w*|grace|chorale|hope)\b/, chars: { hymn: 3 }, valence: 0.8, energy: -0.3, lead: "horn", image: "a quiet prayer" },
  { re: /\b(mountains?|majestic|vast|sky|skies|eagle|alps|canyon|journey|horizon)\b/, chars: { heroic: 1, hymn: 1 }, energy: 0.5, valence: 0.8, lead: "horn", image: "a vast landscape" },
  { re: /\b(rain\w*|grey|gray|fog|mist\w*)\b/, chars: { elegy: 1, nocturne: 1 }, valence: -0.8, energy: -0.5, lead: "oboe", image: "rain" },
  { re: /\b(mysteri\w*|dark\w*|shadow\w*|haunt\w*|ghost\w*|eerie|forest|woods)\b/, chars: { nocturne: 1, sea: 1, scherzo: 1 }, valence: -1, lead: "clarinet", image: "a shadowed forest" },
  { re: /\b(joy\w*|happy|happiness|bright|cheer\w*|delight\w*|fun)\b/, valence: 2, energy: 0.5 },
  { re: /\b(calm|gentle|quiet|soft|serene|still|tranquil|relax\w*|slow)\b/, energy: -1.5, valence: 0.3 },
  { re: /\b(fast|quick|energetic|exciting|intense|powerful|bold|fierce|wild)\b/, energy: 1.5 },
  // Named instruments win over imagery.
  { re: /\b(violins?|fiddle)\b/, lead: "violins" },
  { re: /\bflutes?\b/, lead: "flute" },
  { re: /\boboes?\b/, lead: "oboe" },
  { re: /\bclarinets?\b/, lead: "clarinet" },
  { re: /\b(cellos?|violoncello)\b/, lead: "cello" },
  { re: /\b(horns?|french horn)\b/, lead: "horn" },
  { re: /\b(trumpets?|brass|fanfare)\b/, lead: "trumpet" },
  { re: /\bviolas?\b/, lead: "viola" },
  { re: /\bbassoons?\b/, lead: "bassoon" },
  { re: /\b(minor|melanchol\w*|bittersweet|wistful|longing|nostalgi\w*)\b/, valence: -1.2 },
  { re: /\bmajor\b/, valence: 1.2 },
];

const STOP = /^(a|an|the|of|for|and|in|on|with|about|me|my|something|some|song|piece|music|symphony|write|compose|create|play|make|please|like|that|is|it|to|i|want|feels?|feeling|sounds?)$/;

function titleFrom(prompt: string, form: string): string {
  const words = prompt
    .replace(/[^\p{L}\p{N}'\s-]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  // Drop leading filler ("compose a piece about…"), keep the image.
  while (words.length && STOP.test(words[0].toLowerCase())) words.shift();
  const FN = /^(of|the|and|in|on|a|an|to|at|by|for|with|through|under|over|into|across|from)$/i;
  const head = words.slice(0, 7);
  while (head.length > 1 && FN.test(head[head.length - 1])) head.pop();
  const kept = head.map((w, i) => (i > 0 && /^(of|the|and|in|on|a|an|to|at|by|for|with|through|under|over)$/i.test(w) ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1)));
  return kept.length ? `${form}: ${kept.join(" ")}` : form;
}

/** Turn a prompt into a brief with no network: the offline Maestro. */
export function interpret(prompt: string, seedSalt = 0): Brief {
  const text = prompt.toLowerCase();
  const seed = (hash(text) ^ Math.imul(seedSalt + 1, 0x9e3779b1)) >>> 0;
  const pick = <T,>(xs: readonly T[], salt: number) => xs[(seed >>> salt) % xs.length];

  const weights: Partial<Record<Character, number>> = {};
  let valence = 0;
  let energy = 0;
  let lead: Lead | undefined;
  const images: string[] = [];
  for (const cue of LEXICON) {
    const hits = text.match(new RegExp(cue.re.source, "g"))?.length ?? 0;
    if (!hits) continue;
    for (const [c, w] of Object.entries(cue.chars ?? {})) weights[c as Character] = (weights[c as Character] ?? 0) + w * hits;
    valence += (cue.valence ?? 0) * hits;
    energy += (cue.energy ?? 0) * hits;
    if (cue.lead) lead = cue.lead;
    if (cue.image && !images.includes(cue.image)) images.push(cue.image);
  }

  let character: Character;
  const ranked = Object.entries(weights).sort((a, b) => b[1] - a[1]);
  if (ranked.length) character = ranked[0][0] as Character;
  else if (valence <= -1) character = "elegy";
  else if (energy >= 1.5) character = valence < 0 ? "tempest" : "heroic";
  else if (energy <= -1) character = "nocturne";
  else character = pick(["romance", "pastoral", "hymn", "waltz"] as const, 3);

  const spec = CHARACTER[character];
  const mode: "major" | "minor" = valence <= -1 ? "minor" : valence >= 1 ? "major" : spec.mode;
  const e = Math.min(1, Math.max(0.05, spec.energy + energy * 0.12));
  const bpm = Math.round(spec.bpm[0] + (spec.bpm[1] - spec.bpm[0]) * Math.min(1, Math.max(0, 0.5 + energy * 0.2)));
  const beatsPerBar = pick(spec.meters, 5);
  const tonic = pick(spec.keys[mode], 9);
  const leads: [Lead, Lead, Lead] = [...spec.leads];
  if (lead && lead !== leads[0]) {
    const at = leads.indexOf(lead);
    if (at > 0) leads[at] = leads[0];
    leads[0] = lead;
  }

  return {
    prompt,
    title: titleFrom(prompt, spec.form),
    character,
    tonic,
    mode,
    bpm,
    beatsPerBar,
    energy: e,
    leads,
    imagery: images.slice(0, 2).join(" and ") || "your words",
    seed,
    source: "local",
  };
}
