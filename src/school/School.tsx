import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { audioContext } from "../audio/engine";
import { useApp } from "../state/app";
import { BAND_POSITIONS } from "./band";
import { Meadow } from "./Meadow";
import { BAND_PARTS, SONGS, type BandPart } from "./songs";
import { ACTIVITIES, onAnimalTap, useSchool, type ActivityId } from "./store";
import "./school.css";

/**
 * The Music School, Level 0 ("Little Ears", for toddlers with a grown-up).
 * Every activity works without reading: the band answers every tap with
 * music, nothing is ever wrong, and the owl's words at the top are for a
 * grown-up to read aloud. Leaving needs a long press, so small hands stay in.
 */

/** Timers that are all cancelled when the activity closes. */
function useTimers() {
  const ids = useRef<number[]>([]);
  useEffect(() => () => ids.current.forEach((id) => window.clearTimeout(id)), []);
  return useMemo(
    () => ({
      after(seconds: number, fn: () => void) {
        ids.current.push(window.setTimeout(fn, seconds * 1000));
      },
      clear() {
        ids.current.forEach((id) => window.clearTimeout(id));
        ids.current = [];
      },
    }),
    [],
  );
}

const who = (part: BandPart) => BAND_POSITIONS[part];

/** Whether a media query matches, kept up to date. */
function useMedia(query: string) {
  const [on, setOn] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const update = () => setOn(m.matches);
    m.addEventListener("change", update);
    return () => m.removeEventListener("change", update);
  }, [query]);
  return on;
}

// --- Pieces of the screen ---------------------------------------------------------

/** The owl's words, for a grown-up to read aloud. */
function OwlSays({ children }: { children: ReactNode }) {
  return (
    <div className="owl-says" role="status" aria-live="polite">
      <span className="owl-says__owl" aria-hidden="true">
        {"\uD83E\uDD89"}
      </span>
      <p className="owl-says__words">{children}</p>
    </div>
  );
}

/** A grown-up's exit: press and hold. */
function HoldToLeave({ onLeave }: { onLeave: () => void }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<number | null>(null);
  const start = () => {
    setHolding(true);
    timer.current = window.setTimeout(onLeave, 1300);
  };
  const cancel = () => {
    setHolding(false);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => cancel, []);
  return (
    <button
      className={`hold-leave ${holding ? "is-holding" : ""}`}
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onLeave()}
      aria-label="Leave the Music School (press and hold)"
    >
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle className="hold-leave__track" cx="18" cy="18" r="15" />
        <circle className="hold-leave__fill" cx="18" cy="18" r="15" />
      </svg>
      <span className="hold-leave__x" aria-hidden="true">
        {"\u2715"}
      </span>
      <span className="hold-leave__label">Hold to leave</span>
    </button>
  );
}

function StickerBook() {
  const stickers = useSchool((s) => s.stickers);
  return (
    <div className="sticker-book" aria-label={`${stickers.length} of ${ACTIVITIES.length} stickers`}>
      {ACTIVITIES.map((a) => (
        <span key={a.id} className={`sticker-book__slot ${stickers.includes(a.id) ? "is-earned" : ""}`} aria-hidden="true">
          {stickers.includes(a.id) ? a.sticker : ""}
        </span>
      ))}
    </div>
  );
}

function StickerEarned() {
  const earned = useSchool((s) => s.earned);
  const dismiss = useSchool((s) => s.dismissSticker);
  const open = useSchool((s) => s.open);
  const a = ACTIVITIES.find((x) => x.id === earned);
  // Ignore taps for a moment: a toddler still tapping away mustn't skip the sticker unseen.
  const [shownAt, setShownAt] = useState(0);
  useEffect(() => setShownAt(earned ? performance.now() : 0), [earned]);
  if (!a) return null;
  const done = () => {
    if (performance.now() - shownAt < 1500) return;
    dismiss();
    open(null);
  };
  return (
    <button className="sticker-earned" onClick={done} aria-label="You earned a sticker. Tap to go back to the map.">
      <span className="sticker-earned__burst" aria-hidden="true" />
      <span className="sticker-earned__sticker" aria-hidden="true">
        {a.sticker}
      </span>
      <span className="sticker-earned__words">A sticker for you!</span>
      <span className="sticker-earned__hint">Tap to go back to the map</span>
    </button>
  );
}

function SongButtons() {
  const song = useSchool((s) => s.song);
  const setSong = useSchool((s) => s.setSong);
  return (
    <div className="song-buttons" role="group" aria-label="Choose a song">
      {SONGS.map((s) => (
        <button key={s.id} className={`round-btn ${s.id === song.id ? "is-on" : ""}`} onClick={() => setSong(s.id)} aria-label={s.title} aria-pressed={s.id === song.id} title={s.title}>
          <span aria-hidden="true">{s.icon}</span>
        </button>
      ))}
    </div>
  );
}

function ActivityBar({ children }: { children?: ReactNode }) {
  const open = useSchool((s) => s.open);
  return (
    <div className="activity-bar">
      <button className="round-btn round-btn--home" onClick={() => open(null)} aria-label="Back to the map" title="Back to the map">
        <span aria-hidden="true">{"\uD83C\uDFE1"}</span>
      </button>
      {children}
      <SongButtons />
    </div>
  );
}

// --- The map ------------------------------------------------------------------------

function Home() {
  const open = useSchool((s) => s.open);
  const stickers = useSchool((s) => s.stickers);
  const first = stickers.length === 0;
  return (
    <>
      <OwlSays>
        {first ? "Hello! I’m Professor Owl, and this is my band. What shall we play today?" : "Welcome back! Which game shall we play?"}
      </OwlSays>
      <div className="school-map">
        <p className="school-map__level">
          Level 0 · <em>Little Ears</em>
        </p>
        <div className="school-map__cards">
          {ACTIVITIES.map((a) => (
            <button key={a.id} className="activity-card" onClick={() => open(a.id)}>
              <span className="activity-card__icon" aria-hidden="true">
                {a.icon}
              </span>
              <span className="activity-card__title">{a.title}</span>
              <span className="activity-card__idea">{a.idea}</span>
              {stickers.includes(a.id) && (
                <span className="activity-card__sticker" aria-label="Sticker earned">
                  {a.sticker}
                </span>
              )}
            </button>
          ))}
        </div>
        <p className="school-map__note">Grown-ups: the owl&rsquo;s words are for you to read aloud.</p>
      </div>
    </>
  );
}

// --- Activity 1: Meet the Band ---------------------------------------------------------

function MeetTheBand() {
  const s = useSchool;
  const timers = useTimers();
  const [words, setWords] = useState<ReactNode>("Shh… the band is fast asleep. Tap an animal to wake it up!");
  const [complete, setComplete] = useState(false);

  const start = () => {
    timers.clear();
    setComplete(false);
    s.getState().setAllAwake(false);
    s.getState().setAsleep("all", true);
    s.getState().play();
    setWords("Shh… the band is fast asleep. Tap an animal to wake it up!");
  };

  useEffect(() => {
    start();
    onAnimalTap((part) => {
      const st = s.getState();
      st.cheerFor(part);
      st.showLabel(part);
      if (st.awake[part]) {
        setWords(
          <>
            That&rsquo;s the {who(part).animal}, playing the <strong>{who(part).instrument.toLowerCase()}</strong>!
          </>,
        );
        return;
      }
      st.setAwake(part, true);
      st.setAsleep(part, false);
      const awake = BAND_PARTS.filter((p) => s.getState().awake[p]).length;
      if (awake === BAND_PARTS.length) {
        setWords("The whole band is awake, playing together! Listen to them all!");
        setComplete(true);
        timers.after(5, () => s.getState().earn("meet"));
      } else {
        setWords(
          <>
            Good morning, {who(part).animal}! Hear the <strong>{who(part).instrument.toLowerCase()}</strong>? Who else is sleeping?
          </>,
        );
      }
    });
    return () => onAnimalTap(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <OwlSays>{words}</OwlSays>
      <ActivityBar>
        {complete && (
          <button className="round-btn" onClick={start} aria-label="Sleepy time: put the band to sleep again" title="Sleepy time">
            <span aria-hidden="true">{"\uD83C\uDF19"}</span>
          </button>
        )}
      </ActivityBar>
    </>
  );
}

// --- Activity 2: Loud & Quiet -------------------------------------------------------------

const LOUD_GOALS = ["loud", "quiet", "loud", "quiet"] as const;

function LoudAndQuiet() {
  const s = useSchool;
  const timers = useTimers();
  const dynamics = useSchool((st) => st.dynamics);
  const [goal, setGoal] = useState(0);
  const [cheering, setCheering] = useState(false);
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    s.getState().setAllAwake(true);
    s.getState().setDynamics(0.45);
    s.getState().play();
    // Tapping an animal is still fun here: it hops and says who it is.
    onAnimalTap((part) => {
      s.getState().cheerFor(part);
      s.getState().showLabel(part);
    });
    return () => onAnimalTap(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Has the child reached the current goal?
  useEffect(() => {
    if (cheering || goal >= LOUD_GOALS.length) return;
    const g = LOUD_GOALS[goal];
    // Forgiving: small hands rarely reach the very end.
    if ((g === "loud" && dynamics > 0.8) || (g === "quiet" && dynamics < 0.2)) {
      setCheering(true);
      if (g === "loud") for (const p of BAND_PARTS) s.getState().cheerFor(p);
      timers.after(2.6, () => {
        setCheering(false);
        const next = goal + 1;
        setGoal(next);
        if (next >= LOUD_GOALS.length) timers.after(1.5, () => s.getState().earn("loud"));
      });
    }
  }, [dynamics, goal, cheering, s, timers]);

  // Upright on big screens; across the bottom on phones (portrait, or landscape and short).
  const across = useMedia("(orientation: portrait), (max-height: 520px)");
  const setFrom = (e: { clientX: number; clientY: number }) => {
    const r = track.current!.getBoundingClientRect();
    s.getState().setDynamics(across ? (e.clientX - r.left) / r.width : 1 - (e.clientY - r.top) / r.height);
  };

  const g = LOUD_GOALS[Math.min(goal, LOUD_GOALS.length - 1)];
  const words = cheering
    ? g === "loud"
      ? "Wow, SO LOUD! The animals are playing with all their might!"
      : "Shhh… so quiet, like a tiny mouse tiptoeing."
    : goal >= LOUD_GOALS.length
      ? "You can make music loud or quiet! Keep playing with the slider."
      : g === "loud"
        ? goal === 0
          ? "Can you make the band LOUD? Push the slider all the way up!"
          : "Now make it LOUD again! All the way up!"
        : "Now make it very, very quiet… slide it all the way down. Shhh!";

  return (
    <>
      <OwlSays>{words}</OwlSays>
      <div className={`loudness ${across ? "loudness--across" : ""}`} style={{ "--v": dynamics } as CSSProperties}>
        <span className="loudness__end" aria-hidden="true">
          {"\uD83E\uDD81"}
        </span>
        <div
          ref={track}
          className="loudness__track"
          role="slider"
          aria-label="How loud the band plays"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(dynamics * 100)}
          tabIndex={0}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setFrom(e);
          }}
          onPointerMove={(e) => e.buttons && setFrom(e)}
          onPointerUp={setFrom}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp" || e.key === "ArrowRight") s.getState().setDynamics(dynamics + 0.1);
            if (e.key === "ArrowDown" || e.key === "ArrowLeft") s.getState().setDynamics(dynamics - 0.1);
          }}
        >
          <div className="loudness__fill" />
          <div className="loudness__knob" />
        </div>
        <span className="loudness__end" aria-hidden="true">
          {"\uD83D\uDC2D"}
        </span>
      </div>
      <ActivityBar />
    </>
  );
}

// --- Activity 3: Who's Playing? ------------------------------------------------------------

const ROUNDS = 4;

function WhosPlaying() {
  const s = useSchool;
  const timers = useTimers();
  const [words, setWords] = useState<ReactNode>("Everyone is hiding in the bushes! Listen…");
  const game = useRef({ answer: null as BandPart | null, round: 0, locked: true, last: null as BandPart | null, done: false });

  useEffect(() => {
    const st = s.getState();
    st.setAllAwake(false);
    st.setHidden("all", true);
    st.play();

    const nextRound = () => {
      const g = game.current;
      const choices = BAND_PARTS.filter((p) => p !== g.last);
      const answer = choices[Math.floor(Math.random() * choices.length)];
      g.answer = answer;
      g.last = answer;
      g.locked = false;
      s.getState().setAwake(answer, true, 0.6);
      setWords(g.round === 0 ? "Someone is playing behind a bush. Listen… who is it? Tap the bush!" : "Listen again… who’s playing now?");
      // A gentle hint if nobody has found them for a while: their bush wiggles.
      timers.after(9, () => game.current.answer === answer && !game.current.locked && s.getState().setHint(answer));
    };
    timers.after(1.4, nextRound);

    onAnimalTap((part) => {
      const g = game.current;
      const st = s.getState();
      if (g.done) {
        st.cheerFor(part);
        st.showLabel(part);
        return;
      }
      if (g.locked || !g.answer || !st.hidden[part]) return;
      st.showLabel(part);
      if (part === g.answer) {
        g.locked = true;
        st.setHint(null);
        st.setHidden(part, false);
        st.cheerFor(part);
        setWords(
          <>
            Yes! It&rsquo;s the {who(part).animal}, playing the <strong>{who(part).instrument.toLowerCase()}</strong>!
          </>,
        );
        g.round++;
        timers.after(3.6, () => {
          if (g.round >= ROUNDS) {
            g.done = true;
            s.getState().setHidden("all", false);
            s.getState().setAllAwake(true);
            setWords("You found everyone! Here’s the whole band playing together.");
            timers.after(4.5, () => s.getState().earn("who"));
            return;
          }
          s.getState().setAwake(part, false, 0.4);
          s.getState().setHidden(part, true);
          timers.after(1.2, nextRound);
        });
      } else {
        // Not this one: peek at who it is (resting, quiet), then hide again.
        st.setHidden(part, false);
        st.setAsleep(part, true);
        setWords(
          <>
            That&rsquo;s the {who(part).animal}, having a rest. Listen again… who is playing?
          </>,
        );
        timers.after(1.9, () => {
          if (game.current.done) return;
          s.getState().setAsleep(part, false);
          s.getState().setHidden(part, true);
        });
      }
    });
    return () => {
      onAnimalTap(null);
      s.getState().setHint(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <OwlSays>{words}</OwlSays>
      <ActivityBar />
    </>
  );
}

// --- The school ------------------------------------------------------------------------

const SCREENS: Record<ActivityId, () => ReactNode> = {
  meet: () => <MeetTheBand />,
  loud: () => <LoudAndQuiet />,
  who: () => <WhosPlaying />,
};

export function School() {
  const status = useSchool((s) => s.status);
  const progress = useSchool((s) => s.progress);
  const activity = useSchool((s) => s.activity);
  const closeSchool = useApp((s) => s.closeSchool);
  const [unlocked, setUnlocked] = useState(() => audioContext().state === "running");

  useEffect(() => {
    void useSchool.getState().load();
    // The band stops when the page is hidden (timers there are throttled).
    const onHide = () => document.visibilityState === "hidden" && useSchool.getState().stop();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      useSchool.getState().close();
    };
  }, []);

  const leave = () => closeSchool();

  return (
    <div className="school">
      <Meadow />
      <div className="school-ui">
        <HoldToLeave onLeave={leave} />
        <StickerBook />
        {status !== "ready" || !unlocked ? (
          <div className="school-start">
            <p className="school-start__eyebrow">The Music School</p>
            <h1 className="school-start__title">Little Ears</h1>
            {status === "error" ? (
              <p className="school-start__error">The band couldn&rsquo;t find their instruments. Check your connection and try again.</p>
            ) : status === "loading" ? (
              <>
                <p className="school-start__words">The band is getting their instruments out…</p>
                <div className="school-start__bar">
                  <div style={{ width: `${Math.round(progress * 100)}%` }} />
                </div>
              </>
            ) : (
              <button
                className="school-start__go"
                onClick={() => {
                  void audioContext()
                    .resume()
                    .then(() => setUnlocked(true));
                }}
              >
                Let&rsquo;s play!
              </button>
            )}
          </div>
        ) : activity ? (
          <div key={activity} className="school-activity">
            {SCREENS[activity]()}
          </div>
        ) : (
          <Home />
        )}
        <StickerEarned />
      </div>
    </div>
  );
}
