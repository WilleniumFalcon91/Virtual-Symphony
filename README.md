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

Only the sections a piece uses take the stage. Spatial audio follows your seat.

**Ask the Maestro** (button at the top): describe a scene or feeling and the
orchestra composes a new piece for it and performs it, and suggests
public-domain works that suit the prompt. Commissions are kept in the
Programme under "Composed for you".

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
`/?peek&t=40&cam=podium&piece=winter-celebration` (`cam`: grand-tier, stalls, box, podium, cellos, brass, follow; add `&nofx` to disable postprocessing).

## Architecture

```
src/music/        Score model, meter & tempo maps, Performance timeline,
                  arrange.ts: chord charts + voice-leading accompaniment writer
  library/        Editions + concert programmes; editions/*.json are imported scores
  import/         midi.ts (Standard MIDI File reader), lilypond.ts (LilyPond subset reader),
                  edition.ts (quantise, doublings, harmonic analysis, continuo realisation)
src/audio/        AudioEngine: smplr samplers → HRTF panners → convolution hall reverb
src/stage/        Three.js / R3F: Hall, seating chart, procedural instruments,
                  IK-driven musicians, conductor, cameras, lighting, postprocessing
src/compose/      brief.ts: prompt → Brief (offline lexicon); composer.ts: Brief → Score
                  (periods, cadences, voice-led melody, textures, orchestration);
                  repertoire.ts: public-domain works for recommendations
server/maestro.ts Vite middleware: POST /api/maestro → Claude structured-output brief
src/ui/           Lobby, programme, Maestro panel, seat picker, captions, transport
src/state/        zustand store; playback clock read per frame (no React re-renders)
```

Key idea: `Performance` resolves the score to seconds once. The audio scheduler
(lookahead on the AudioContext clock) and every animated performer read the same
data, so sound and motion cannot drift apart.

## Importing scores

`npm run import-scores` rebuilds `src/music/library/editions/*.json` from the
source files in `scores/sources/` (Mutopia MIDI and LilyPond). Each recipe in
`scripts/import-scores.mjs` maps the source parts onto sections, adds double
basses and a harpsichord continuo realised from the harmony, and sets tempo,
dynamics and captions. To add a piece: put its files in `scores/sources/<id>/`,
record the licence in `scores/SOURCES.md`, and add a recipe.

## Licensing

- Compositions: public domain only (see `provenance` on each `Score`).
- Editions: the carol medley is written in code for this project. Imported editions
  carry their licence inside each JSON file and in `scores/SOURCES.md`:
  Pachelbel (CC BY 4.0, Mutopia), Corelli and Mozart (public domain, Mutopia) and
  Vivaldi (CC BY-SA 3.0, Mutopia). `editions/vivaldi-winter.json` is a derivative
  and stays under CC BY-SA 3.0; keep it as a separate file with its credit.
- Orchestra: VSCO 2 Community Edition samples (CC0), one dynamic layer per note,
  trimmed and encoded to Ogg by `scripts/build-samples.mjs` (served from `public/samples`).
- Harpsichord: Versilian Community Sample Library (CC0).
- No third-party recordings are used.

## Roadmap

1. MusicXML import (OpenScore), and a drag-and-drop MIDI import in the UI.
2. Velocity layers and round-robins from VSCO 2; harp, celesta and auxiliary percussion.
3. Composer: modulating development sections, more forms (variations, rondo), a critic pass.
