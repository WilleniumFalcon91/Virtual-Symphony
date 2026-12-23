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

**The Spotlight**: click (or tap) any section of the orchestra. Hovering names
it; a click sends the camera gliding to it, lights it with a stage spotlight and
opens its own part as sheet music (its clef, key and time signatures, tempo and
bar numbers, wrapped like a printed part) with each note glowing in the
section's colour as it sounds. The page follows the music a system at a time,
tapping a note takes the concert there, and "Hear just the …" brings the rest of
the orchestra right down. ‹ › (or the arrow keys) step through the sections, Esc
closes; a card says how the instrument makes its sound and the part's range.
The concert carries on underneath (`src/ui/Spotlight.tsx`, `src/score/PartSheet.tsx`,
`src/stage/SectionTargets.tsx`).

**The Practice Room**: "Practise this part" in the Spotlight pauses the concert
and opens a practice room on that part, played exactly as written (no rubato) so
it keeps a steady beat. Choose the speed (40–100%, pitch unchanged, the tempo
shown), a metronome that clicks on every beat (louder on the downbeat), and
"Loop bars…": tap the first and last bar on the music and they repeat seamlessly.
Listen to everyone, just the part, or "Play along" (the orchestra without it).
Clarinets and trumpets (in B♭) and horns (in F) can be shown at written pitch, as
the players read them. Esc or ✕ goes back to the concert, where you left it.
For strings and brass, a **fingering** strip shows how to play the note sounding
now and the next one: string, finger and hand position on a fingerboard; the
valves on trumpet, horn (F side) and tuba (CC); the slide position on the
trombone. They're worked out from the pitch (`src/music/fingering.ts`): standard
learner's choices, first position and open strings where they fit. Flute, oboe,
clarinet and bassoon show the thumb and six main holes (half-holes and partly
covered holes included) with the extra keys named, from the basic charts of the
Woodwind Fingering Guide (wfg.woodwind.org); the clarinet goes by written pitch.
The harpsichord's part is engraved as keyboard music (a grand staff: right hand
in the treble clef, left hand in the bass, split as a continuo player divides
them), and its keyboard diagram lights the keys sounding, the bass in the left
hand and the chord above in the right; the timpani show which of four drums
(32, 29, 26 and 23 inch, each pitch on the drum where it sounds best) and which
hand, alternating and starting with the right after a pause.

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

**The Music School** (the second door in the lobby, or the owl button in the
hall's top bar): music lessons with the Kids Mode animals as a band of four on a
meadow bandstand (bunny on violin, duck on flute, bear on cello, frog on drums),
conducted by the owl. Level 0, *Little Ears*, is for toddlers with a grown-up:

- **Meet the Band**: the band is asleep; tap an animal to wake it, and it joins in.
- **Loud & Quiet**: a big slider makes the band play loud (lion) or quiet (mouse).
- **Who's Playing?**: the animals hide in bushes and one plays; tap the bush you hear.

Nothing is ever wrong (a wrong bush shows who's resting), each game earns a
sticker (kept on the device), and the owl's words at the top are text for a
grown-up to read aloud. Leaving needs a press-and-hold, so small hands stay in.
The songs are traditional (Twinkle Twinkle, Mary Had a Little Lamb, Row Row Row
Your Boat), arranged in `src/school/songs.ts`. Open `/?school` to go straight in.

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
src/audio/        AudioEngine: smplr samplers → per-part faders → HRTF panners → convolution
                  reverb; live speed (rate), dynamics and looping; one shared AudioContext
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
src/state/        zustand store; playback clock read per frame (no React re-renders);
                  app.ts: which building is open (concert hall or Music School)
src/school/       The Music School: songs.ts (children's songbook for the meadow band),
                  store.ts (activities, stickers, the band's own looping AudioEngine),
                  Meadow.tsx (bandstand scene, reusing the stage's animal musicians),
                  School.tsx (the map, the Level 0 activities, stickers, grown-up exit)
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
