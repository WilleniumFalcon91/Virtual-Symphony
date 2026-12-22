# Score sources

Machine-readable editions imported by `scripts/import-scores.mjs` into
`src/music/library/editions/*.json`. The compositions are public domain; the
licences below apply to the *editions* (the engravers' work) and to the note
data derived from them.

| Edition | Source | Licence | Credit |
|---|---|---|---|
| `pachelbel-canon` | Mutopia-2015/09/02-2047, *Canon per 3 Violini e Basso* (from IMSLP) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Typeset by Michael Fischer v. Mollard for the Mutopia Project |
| `vivaldi-winter` | Mutopia-2010/02/08-351, *L'Inverno*, Op. 8 No. 4 (from Performers' Facsimiles) | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | Typeset for the Mutopia Project. **The derived file `src/music/library/editions/vivaldi-winter.json` is likewise licensed CC BY-SA 3.0.** |
| `mozart-nachtmusik-allegro`, `mozart-nachtmusik-romanze` | Mutopia-2018/08/04-2230, *Eine kleine Nachtmusik*, KV 525, movements I and II (from Breitkopf & Härtel, 1883) | Public Domain | Typeset by Mike Blackstock for the Mutopia Project |
| `nutcracker-overture` | IMSLP #870458, Tchaikovsky, *The Nutcracker* Suite, Op. 71a, Ouverture miniature, arranged for piccolo, 4 flutes and alto flute (MIDI) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Arranged by Charles Anthony Johnson |
| `nutcracker-sugar-plum` | IMSLP #870701, *The Nutcracker* Suite, Danse de la Fée-Dragée, arranged for 4 flutes and alto flute (MIDI) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Arranged by Charles Anthony Johnson |
| `nutcracker-march` | IMSLP #389219, *The Nutcracker* Suite, March, arranged for wind band (MusicXML) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Arranged and engraved by Michel Rondeau |
| `nutcracker-trepak` | IMSLP #553297, *The Nutcracker* Suite, Nos. 2a–c arranged for brass ensemble (MusicXML; No. 2c, Trépak) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Arranged and engraved by Michel Rondeau. **The derived file `src/music/library/editions/nutcracker-trepak.json` is likewise licensed CC BY-SA 4.0.** |
| `corelli-christmas` | Mutopia-2013/02/17-298, Concerto grosso Op. 6 No. 8, string-quartet reduction | Public Domain | Arranged and typeset by Ian Bailey-Mortimer (from Eulenburg, 1926) |

Changes made on import: parts mapped to this orchestra's sections (e.g.
Pachelbel's third violin played by the violas), double basses added an octave
below the cello line, a harpsichord continuo realised from the harmony,
tempo and dynamics adjusted for performance, MIDI timing quantised. The
Nutcracker arrangements were re-scored for full orchestra (band and brass
lines redistributed to strings, woodwinds and brass, timpani added for the
March and Trepak, the flute-choir versions returned to Tchaikovsky's keys;
the Trepak's written repeat is played out). IMSLP sources:
https://imslp.org/wiki/The_Nutcracker_(suite),_Op.71a_(Tchaikovsky,_Pyotr)

## Sound effects

| File | Source | Licence | Credit |
|---|---|---|---|
| `public/audio/applause-entrance.m4a` | BigSoundBank s0020, "Applause: 300 people" (page describes a crowd of 150) — https://bigsoundbank.com/applause-300-people-s0020.html | CC0 (public domain) | Recorded by Joseph Sardin, BigSoundBank.com |
| `public/audio/applause-ovation.m4a` | BigSoundBank s0021, "Applause: 600 People" — https://bigsoundbank.com/applause-600-people-s0021.html | CC0 (public domain) | Recorded by Joseph Sardin, BigSoundBank.com |

Changes: decoded from the OGG downloads and re-encoded as mono AAC (112 kbps).
At playback the engine holds each recording's opening swell for the needed
time, then crossfades into its own natural dying-away, and spreads it across
the stereo field.
