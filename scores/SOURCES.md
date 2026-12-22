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
| `corelli-christmas` | Mutopia-2013/02/17-298, Concerto grosso Op. 6 No. 8, string-quartet reduction | Public Domain | Arranged and typeset by Ian Bailey-Mortimer (from Eulenburg, 1926) |

Changes made on import: parts mapped to this orchestra's sections (e.g.
Pachelbel's third violin played by the violas), double basses added an octave
below the cello line, a harpsichord continuo realised from the harmony,
tempo and dynamics adjusted for performance, MIDI timing quantised.
