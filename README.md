# The Virtual Symphony

An animated orchestra in a 3D concert hall that *performs* music from a symbolic
score. Every note drives the sound, the bowing, the fingering and the conductor's
beat from a single timeline.

Programme (pick from the Programme panel):

- **Canon in D** (Pachelbel): complete, from the Mutopia edition; strings and
  harpsichord continuo.
- **A Winter Celebration**: full orchestra (strings, flutes, oboes, clarinets,
  bassoons, horns, trumpets, trombones, tuba, timpani) in an original
  arrangement of *Joy to the World* and *Silent Night*.
- **"Winter", Largo** (Vivaldi): standing solo violin over pizzicato violins.
- **Christmas Concerto, Pastorale** (Corelli): 12/8, conducted in four.
- **Eine kleine Nachtmusik**, Allegro and Romanze (Mozart): strings with double bass.
- **The Nutcracker** (Tchaikovsky): Overture, March, Dance of the Sugar Plum
  Fairy and Russian Dance, re-scored for this orchestra from freely licensed
  modern arrangements (MusicXML and MIDI). There is no celesta, so the flute
  plays the Sugar Plum Fairy's tune over pizzicato strings.

Only the sections a piece uses take the stage. Spatial audio follows your seat.

**The concert ritual**: press play at the top of a piece and the house lights
dim, the orchestra tunes to the oboe's A (first piece of the evening), applause
greets the conductor, who bows, turns and raises the baton; then the downbeat.
After the final chord the bows are held in the silence, the hall applauds and
the lights come up. Press ▶▶ to skip straight to the music.
The concert then flows on: after a short pause the next piece in the programme
begins with the conductor's entrance (the orchestra tunes once per evening).
The ⏮ and ⏭ buttons beside play move between pieces and keep playing if the
music was playing.

The orchestra plays like people: phrases swell and relax, the tempo breathes
at phrase ends, sections sit a few milliseconds apart and chords on the
harpsichord are rolled (`src/music/humanize.ts`). Musicians sway with the
pulse and the dynamics, breathe, and look up to the conductor before they come
in. Stage light rises with the orchestra's loudness, a spotlight finds the
soloist, dust drifts in the light, and snow falls during winter pieces.
"Follow the Music" cuts only where a phrase begins and leans in at climaxes.

**The Score** (button at the top): the piece engraved as a full score on a
lamp-lit sheet, seen from a low angle. Each note lights in its section's colour
as it sounds (strings amber, woodwinds ice-blue, brass red, timpani violet), a
spark leaps to it from the part's previous note, and played notes stay lit. The
"Score Strip" switch in the transport shows the same score as a strip along the
bottom of the hall; it is on for new visitors and remembered once changed. Both views share one renderer (`src/score/`).

**Kids Mode** (the paw button in the top bar) turns the orchestra into a
storybook band of animals: bunnies, mice, frogs and a fox on violins, cats and
foxes on violas, bears and frogs on the cellos, bears on the basses and low
brass, foxes on horns and trombone, ducks on flutes and trumpets, a hedgehog
oboist, a squirrel clarinettist, a badger on bassoon, a frog on timpani, a
raccoon virtuoso in its own tuxedo at the harpsichord (quicker hands, and a
showman's bounce), and on the podium a great horned owl in spectacles, whose wings
sweep with every beat and whose stare fixes each section it cues; all in
waistcoats, pinafores and bow ties. They play exactly as the human orchestra does: same
skeleton and motions, a different costume (`src/stage/animals.ts`). The choice
is remembered; add `&kids` to a peek URL to preview it.

**Ask the Maestro** (hidden for now behind a feature flag): describe a scene or
feeling and the orchestra composes a new piece for it and performs it, and
suggests public-domain works that suit the prompt. Commissions are kept in the
Programme under "Composed for you". Turn it on for one browser with
`/?feature=maestro` (`/?feature=-maestro` turns it off again), or for a build
with `VITE_FEATURE_MAESTRO=1` (`src/flags.ts`).

## Run

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # type-check + production bundle
```

Headphones recommended: each section is an HRTF-panned source at its seat, and
the listener moves with the camera.

Optional: let Claude interpret prompts (richer titles, programme notes and
orchestration choices). Put `ANTHROPIC_API_KEY=...` in `.env.local` (or run
`ant auth login`) and restart the dev server. The key stays on the server
(`server/maestro.ts`); without it, prompts are interpreted offline. Either way
the notes are written by the rule-based composer in the browser.

Dev preview without audio (handy for screenshots):
`/?peek&t=40&cam=podium&piece=winter-celebration` (`cam`: grand-tier, stalls, box, podium, cellos, brass, follow; add `&nofx` to disable postprocessing, `&run` to let time run silently, `&view=score` or `&view=banner` for the score, `&kids` for Kids Mode).

## Architecture

```
src/music/        Score model, meter & tempo maps, Performance timeline (+ loudness envelope),
                  humanize.ts: phrasing, breathing tempo, ensemble timing; tuning.ts
                  arrange.ts: chord charts + voice-leading accompaniment writer
  library/        Editions + concert programmes; editions/*.json are imported scores
  import/         midi.ts (Standard MIDI File reader), lilypond.ts (LilyPond subset reader),
                  musicxml.ts (MusicXML reader: transposition, ties, voices, repeats),
                  edition.ts (quantise, doublings, harmonic analysis, continuo realisation)
src/audio/        AudioEngine: smplr samplers → HRTF panners → convolution hall reverb
src/stage/        Three.js / R3F: Hall, seating chart, procedural instruments,
                  IK-driven musicians, conductor, cameras, lighting, postprocessing;
                  stageState.ts: the ritual phase, beat and loudness shared per frame
src/compose/      brief.ts: prompt → Brief (offline lexicon); composer.ts: Brief → Score
                  (periods, cadences, voice-led melody, textures, orchestration);
                  repertoire.ts: public-domain works for recommendations
server/maestro.ts Vite middleware: POST /api/maestro → Claude structured-output brief
src/score/        The lit score: music/notation.ts writes MusicXML, Verovio (WASM, loaded on
                  first use) engraves it, engrave.ts rasterises tiles on demand;
                  ScoreView.tsx: paper, glowing notes, sparks and camera in shaders
src/ui/           Lobby, programme, Maestro panel, seat picker, captions, transport
src/state/        zustand store; playback clock read per frame (no React re-renders)
```

Key idea: `Performance` resolves the score to seconds once. The audio scheduler
(lookahead on the AudioContext clock) and every animated performer read the same
data, so sound and motion cannot drift apart.

## Importing scores

`npm run import-scores` rebuilds `src/music/library/editions/*.json` from the
source files in `scores/sources/` (MIDI, LilyPond and MusicXML from Mutopia and IMSLP). Each recipe in
`scripts/import-scores.mjs` maps the source parts onto sections, adds double
basses and a harpsichord continuo realised from the harmony, and sets tempo,
dynamics and captions. To add a piece: put its files in `scores/sources/<id>/`,
record the licence in `scores/SOURCES.md`, and add a recipe.

## Licensing

- Compositions: public domain only (see `provenance` on each `Score`).
- Editions: the carol medley is written in code for this project. Imported editions
  carry their licence inside each JSON file and in `scores/SOURCES.md`:
  Pachelbel (CC BY 4.0, Mutopia), Corelli and Mozart (public domain, Mutopia) and
  Vivaldi (CC BY-SA 3.0, Mutopia); the Nutcracker Overture and Sugar Plum Fairy
  (CC BY 4.0, arrangements by Charles A. Johnson, IMSLP), March (CC BY 4.0,
  Michel Rondeau, IMSLP) and Russian Dance (CC BY-SA 4.0, Michel Rondeau, IMSLP).
  `editions/vivaldi-winter.json` and `editions/nutcracker-trepak.json` are
  derivatives of share-alike editions and stay under those licences; keep each
  as a separate file with its credit.
- Orchestra: VSCO 2 Community Edition samples (CC0), one dynamic layer per note,
  trimmed and encoded to Ogg by `scripts/build-samples.mjs` (served from `public/samples`).
- Harpsichord: Versilian Community Sample Library (CC0), "Harpsichord, Flemish - 8'",
  served from `public/samples/harpsichord` (preset built by `scripts/build-harpsichord.mjs`),
  so a concert makes no requests to other sites.
- Applause: recorded by Joseph Sardin, BigSoundBank.com (CC0).
- Engraving: Verovio (LGPL-3.0), loaded unmodified from npm as a separate chunk.
- No third-party music recordings are used.

## Roadmap

1. Drag-and-drop MIDI and MusicXML import in the UI; Waltz of the Flowers once an open edition exists.
2. Velocity layers and round-robins from VSCO 2; harp, celesta and auxiliary percussion.
3. Composer: modulating development sections, more forms (variations, rondo), a critic pass.
