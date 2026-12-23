import { useEffect, useRef, useState } from "react";
import { PROGRAMMES } from "../music/library";
import { barPosition } from "../music/meter";
import { useCommissions } from "../state/commissions";
import {
  CAMERA_PRESETS,
  PEEK,
  clock,
  neighbour,
  useSymphony,
} from "../state/store";
import { isCompact, useDeviceIntegration } from "./device";
import { Maestro } from "./Maestro";
import { FEATURES } from "../flags";
import { useApp } from "../state/app";
import { OwlMark } from "./OwlMark";
import { Spotlight } from "./Spotlight";

/** Re-render at a modest rate with the playback clock (not every frame). */
function useClockTime(hz = 12) {
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setT(clock.time), 1000 / hz);
    return () => window.clearInterval(id);
  }, [hz]);
  return t;
}

const fmt = (s: number) => {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
};

function Lobby() {
  const { status, progress, error, enter, score } = useSymphony();
  const openSchool = useApp((s) => s.openSchool);
  const loading = status === "loading";
  return (
    <div className={`lobby ${status === "ready" ? "lobby--gone" : ""}`}>
      <div className="curtain curtain--l" />
      <div className="curtain curtain--r" />
      <div className="lobby__card">
        <div className="crest">✦</div>
        <p className="eyebrow">This evening at the Hall</p>
        <h1>The Virtual Symphony</h1>
        <div className="rule" />
        <p className="lobby__programme">
          <em>A Winter’s Evening</em>
          <br />
          {score.composer} · {score.title}
        </p>
        {loading ? (
          <div className="tuning">
            <p>The musicians take their seats…</p>
            <div className="bar">
              <div
                className="bar__fill"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
          </div>
        ) : (
          <button className="btn btn--gold" onClick={() => void enter()}>
            Take your seat
          </button>
        )}
        {error && <p className="error">{error}</p>}
        <p className="fineprint">
          Best enjoyed with headphones: the sound follows your seat in the hall.
        </p>
      </div>
      {/* Not part of the concert: a signpost next door, for the children's school. */}
      {!loading && (
        <button className="school-sign" onClick={openSchool} aria-label="Next door: the Music School, music games for little ones">
          <span className="school-sign__mark">
            <OwlMark size={30} />
          </span>
          <span className="school-sign__text">
            <span className="school-sign__eyebrow">Next door</span>
            <span className="school-sign__name">The Music School</span>
            <span className="school-sign__for">Music games for little ones</span>
          </span>
          <span className="school-sign__arrow" aria-hidden="true">
            {"\u2192"}
          </span>
        </button>
      )}
    </div>
  );
}

function Programme({ open, onClose }: { open: boolean; onClose: () => void }) {
  const score = useSymphony((s) => s.score);
  const selectScore = useSymphony((s) => s.selectScore);
  const [about, setAbout] = useState(false);
  return (
    <aside
      className={`panel programme ${open ? "is-open" : ""}`}
      aria-hidden={!open}
    >
      <button
        className="panel__close"
        onClick={onClose}
        aria-label="Close programme"
      >
        ×
      </button>
      {PROGRAMMES.map((p) => (
        <section key={p.title}>
          <p className="eyebrow">{p.season}</p>
          <h2>{p.title}</h2>
          <ol className="works">
            {p.entries.map((e) => (
              <li
                key={e.id}
                className={
                  e.score
                    ? e.score.id === score.id
                      ? "is-current"
                      : "is-ready"
                    : "is-pending"
                }
              >
                {e.score ? (
                  <button
                    className="works__pick"
                    onClick={() => {
                      void selectScore(e.score!);
                      if (isCompact()) onClose(); // on a phone, show the orchestra
                    }}
                  >
                    <span className="works__title">{e.title}</span>
                    <span className="works__meta">
                      {e.composer} · {e.note}
                    </span>
                  </button>
                ) : (
                  <>
                    <span className="works__title">{e.title}</span>
                    <span
                      className="works__meta"
                      title="The music is public domain, but no openly licensed digital edition of the score could be found to import yet."
                    >
                      {e.composer} · in rehearsal (awaiting an open edition)
                    </span>
                  </>
                )}
              </li>
            ))}
          </ol>
        </section>
      ))}
      {FEATURES.maestro && <Commissions onPicked={onClose} />}
      <div className="rule rule--left" />
      <h3>
        {score.title} <span className="key">in {score.key}</span>
      </h3>
      <p className="meta">
        {score.composer} ({score.composerDates}) · {score.era}
      </p>
      <p className="note">{score.programNote}</p>
      <button
        className="linkish"
        onClick={() => setAbout((a) => !a)}
        aria-expanded={about}
      >
        {about ? "Hide" : "About"} this edition
      </button>
      {about && (
        <dl className="provenance">
          <dt>Status</dt>
          <dd>{score.provenance.status}</dd>
          <dt>Edition</dt>
          <dd>{score.provenance.edition}</dd>
          <dt>Instruments</dt>
          <dd>{score.provenance.sound}</dd>
        </dl>
      )}
    </aside>
  );
}

function Commissions({ onPicked }: { onPicked: () => void }) {
  const { commissions, remove } = useCommissions();
  const score = useSymphony((s) => s.score);
  const selectScore = useSymphony((s) => s.selectScore);
  if (!commissions.length) return null;
  return (
    <section>
      <p className="eyebrow">Composed for you</p>
      <ol className="works">
        {commissions.map(({ score: c, brief }) => (
          <li
            key={c.id}
            className={c.id === score.id ? "is-current" : "is-ready"}
          >
            <button
              className="works__pick"
              onClick={() => {
                void selectScore(c);
                if (isCompact()) onPicked();
              }}
            >
              <span className="works__title">{c.title}</span>
              <span className="works__meta">
                {c.key} · “
                {brief.prompt.length > 40
                  ? brief.prompt.slice(0, 40) + "…"
                  : brief.prompt}
                ”
              </span>
            </button>
            {c.id !== score.id && (
              <button
                className="works__remove"
                onClick={() => remove(c.id)}
                aria-label={`Remove ${c.title}`}
              >
                ×
              </button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Caption() {
  const t = useClockTime(6);
  const { performance, score, playing, phase } = useSymphony();
  const beat = performance.tempo.secToBeat(t);
  const current = [...score.annotations]
    .reverse()
    .find((a) => a.beat <= beat + 0.01);
  const show =
    phase === "music" &&
    (playing || t > 0) &&
    current &&
    beat - current.beat < 9;
  return (
    <div className={`caption ${show ? "is-shown" : ""}`} key={current?.beat}>
      {current?.text}
    </div>
  );
}

function Transport() {
  const t = useClockTime(12);
  const {
    performance,
    score,
    playing,
    phase,
    toggle,
    seek,
    volume,
    setVolume,
    skip,
    switching,
    progress,
  } = useSymphony();
  const ritual =
    phase === "tuning" || phase === "entrance" || phase === "poised";
  const prev = neighbour(score, -1);
  const next = neighbour(score, 1);
  const ritualText =
    phase === "tuning"
      ? "The orchestra tunes to the A"
      : phase === "entrance"
        ? "Applause for the conductor"
        : phase === "poised"
          ? "The baton rises\u2026"
          : phase === "ovation"
            ? "Bravo! Applause from the hall"
            : null;
  const [scrub, setScrub] = useState<number | null>(null);
  const shown = scrub ?? t;
  const beat = performance.tempo.secToBeat(
    Math.min(shown, performance.duration),
  );
  const bar = Math.min(
    barPosition(score.meter, beat).bar,
    barPosition(score.meter, score.lengthBeats - 1e-3).bar,
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.code === "Space" &&
        !(
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement ||
          e.target instanceof HTMLButtonElement
        )
      ) {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  return (
    <div className="transport panel">
      <div className="transport__deck">
        <button
          className="skip"
          onClick={() => void skip(-1)}
          disabled={switching || !prev}
          aria-label={prev ? `Previous: ${prev.title}` : "Previous piece"}
          title={prev ? `Previous: ${prev.title}` : undefined}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <rect x="5" y="6" width="2.2" height="12" rx="0.6" />
            <path d="M19 6v12l-9.5-6z" />
          </svg>
        </button>
        <button
          className="play"
          onClick={toggle}
          disabled={switching}
          aria-label={ritual ? "Skip to the music" : playing ? "Pause" : "Play"}
          title={ritual ? "Skip to the music" : undefined}
        >
          {ritual ? (
            <svg viewBox="0 0 24 24" width="22" height="22">
              <path d="M5 6v12l8.5-6zM13.5 6v12l8.5-6z" />
            </svg>
          ) : playing ? (
            <svg viewBox="0 0 24 24" width="22" height="22">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="22" height="22">
              <path d="M8 5.5v13l11-6.5z" />
            </svg>
          )}
        </button>
        <button
          className="skip"
          onClick={() => void skip(1)}
          disabled={switching || !next}
          aria-label={next ? `Next: ${next.title}` : "Next piece"}
          title={next ? `Next: ${next.title}` : undefined}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M5 6v12l9.5-6z" />
            <rect x="16.8" y="6" width="2.2" height="12" rx="0.6" />
          </svg>
        </button>
      </div>
      <div className="transport__body">
        <div className="transport__title">
          <span>
            <strong>{score.title}</strong> · {score.composer}
          </span>
          <span className="transport__time">
            {switching ? (
              `Bringing in the instruments… ${Math.round(progress * 100)}%`
            ) : ritualText ? (
              <span className="transport__ritual">{ritualText}</span>
            ) : (
              <>
                <span className="transport__bar">Bar {bar} · </span>
                {fmt(shown)} / {fmt(performance.duration)}
              </>
            )}
          </span>
        </div>
        <input
          className="scrub"
          type="range"
          min={0}
          max={performance.duration}
          step={0.05}
          value={shown}
          style={{
            ["--p" as string]: `${(shown / performance.duration) * 100}%`,
          }}
          onChange={(e) => setScrub(Number(e.target.value))}
          onPointerUp={() => {
            if (scrub !== null) seek(scrub);
            setScrub(null);
          }}
          onKeyUp={() => {
            if (scrub !== null) seek(scrub);
            setScrub(null);
          }}
          aria-label="Position"
        />
      </div>
      <div className="transport__side">
        <label className="vol" title="Volume">
          <svg viewBox="0 0 24 24" width="16" height="16">
            <path d="M4 9h4l5-4v14l-5-4H4z" />
            <path d="M16 8.5a5 5 0 0 1 0 7" fill="none" strokeWidth="1.6" />
          </svg>
          <input
            type="range"
            min={0}
            max={1.2}
            step={0.01}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Volume"
          />
        </label>
        <BannerToggle />
        <FullscreenToggle />
      </div>
    </div>
  );
}

/** Short seat names for the phone layout's chip row. */
const SHORT_SEAT: Record<string, string> = {
  "grand-tier": "Grand Tier",
  stalls: "Stalls",
  box: "Royal Box",
  podium: "Podium",
  cellos: "Cellos",
  brass: "Brass",
  follow: "Follow",
};

function Seats() {
  // The Spotlight panel takes this corner while it's open.
  const scoreView = useSymphony((s) => s.view === "score" || !!s.spotlight);
  const { camera, setCamera } = useSymphony();
  const nav = useRef<HTMLElement>(null);
  // In the phone layout the seats are a horizontal row: keep the chosen one in view.
  useEffect(() => {
    const el = nav.current;
    const active = el?.querySelector<HTMLElement>(".is-active");
    if (!el || !active || el.scrollWidth <= el.clientWidth) return;
    el.scrollTo({
      left: active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2,
      behavior: "smooth",
    });
  }, [camera]);
  if (scoreView) return null;
  return (
    <nav className="seats panel" aria-label="Choose your seat" ref={nav}>
      <p className="eyebrow">Your seat</p>
      {CAMERA_PRESETS.map((c) => (
        <button
          key={c.id}
          className={camera === c.id ? "is-active" : ""}
          onClick={() => setCamera(c.id)}
          aria-pressed={camera === c.id}
        >
          <span className="seat__long">{c.label}</span>
          <span className="seat__short" aria-hidden="true">
            {SHORT_SEAT[c.id] ?? c.label}
          </span>
        </button>
      ))}
    </nav>
  );
}

/**
 * Desktop: the whole browser window becomes the concert (Fullscreen API).
 * F toggles it; Esc leaves, as the browser always allows.
 */
function FullscreenToggle() {
  const [on, setOn] = useState(() => !!document.fullscreenElement);
  const supported =
    document.fullscreenEnabled &&
    !window.matchMedia("(pointer: coarse)").matches;
  useEffect(() => {
    if (!supported) return;
    const sync = () => setOn(!!document.fullscreenElement);
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "KeyF" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      e.preventDefault();
      toggleFullscreen();
    };
    document.addEventListener("fullscreenchange", sync);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      window.removeEventListener("keydown", onKey);
    };
  }, [supported]);
  if (!supported) return null;
  const label = on ? "Exit full screen (F)" : "Full screen (F)";
  return (
    <button
      className={`icon-btn fullscreen-toggle ${on ? "is-on" : ""}`}
      onClick={toggleFullscreen}
      aria-pressed={on}
      aria-label={label}
      title={label}
    >
      <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
        {on ? (
          <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
        ) : (
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        )}
      </svg>
    </button>
  );
}

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else
    void document.documentElement
      .requestFullscreen({ navigationUI: "hide" })
      .catch(() => {});
}

/** Shows or hides the strip of lit score along the bottom of the hall. */
function BannerToggle() {
  const banner = useSymphony((s) => s.banner);
  const setBanner = useSymphony((s) => s.setBanner);
  const view = useSymphony((s) => s.view);
  if (view === "score") return null;
  const label = banner ? "Hide the score strip" : "Show the score strip";
  return (
    <button
      className={`chip chip--strip ${banner ? "is-on" : ""}`}
      onClick={() => setBanner(!banner)}
      aria-pressed={banner}
      aria-label={label}
      title={label}
    >
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path
          d="M2 7h20M2 10.5h20M2 14h20M2 17.5h20"
          strokeWidth="1"
          fill="none"
        />
        <ellipse
          cx="9"
          cy="15.7"
          rx="2.3"
          ry="1.6"
          transform="rotate(-20 9 15.7)"
        />
        <path d="M11.1 15.3V5.5" strokeWidth="1.2" fill="none" />
      </svg>
      <span>
        <span className="wide-only">Score </span>Strip
      </span>
      <span className="chip__switch" aria-hidden="true" />
    </button>
  );
}

function ViewToggle() {
  const view = useSymphony((s) => s.view);
  const setView = useSymphony((s) => s.setView);
  const score = view === "score";
  return (
    <button
      className="btn btn--ghost"
      onClick={() => setView(score ? "hall" : "score")}
      aria-pressed={score}
    >
      {score ? (
        <>
          <span className="wide-only">Back to the </span>Hall
        </>
      ) : (
        <>
          <span className="wide-only">The </span>Score
        </>
      )}
    </button>
  );
}

/** Kids mode: the orchestra becomes a storybook band of animals. Hidden in score view. */
function KidsToggle() {
  const kids = useSymphony((s) => s.kids);
  const setKids = useSymphony((s) => s.setKids);
  const view = useSymphony((s) => s.view);
  if (view === "score") return null;
  const label = kids
    ? "Back to the orchestra"
    : "Kids mode: an orchestra of animals";
  return (
    <button
      className={`btn btn--ghost btn--kids ${kids ? "is-on" : ""}`}
      onClick={() => setKids(!kids)}
      aria-pressed={kids}
      aria-label={label}
      title={label}
    >
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
        {/* A paw print */}
        <ellipse cx="12" cy="15.5" rx="4.6" ry="3.9" />
        <circle cx="6" cy="10" r="2" />
        <circle cx="9.6" cy="6.2" r="2" />
        <circle cx="14.4" cy="6.2" r="2" />
        <circle cx="18" cy="10" r="2" />
      </svg>
      Kids<span className="wide-only"> Mode</span>
    </button>
  );
}

/**
 * Once, the first time the music plays: a quiet line saying the musicians can
 * be picked. Gone after a few seconds, or as soon as someone is picked.
 */
const HINT_KEY = "vs.spotlightHint";
function SpotlightHint() {
  const phase = useSymphony((s) => s.phase);
  const spotlight = useSymphony((s) => s.spotlight);
  const view = useSymphony((s) => s.view);
  const [state, setState] = useState<"waiting" | "showing" | "done">(() => {
    try {
      return localStorage.getItem(HINT_KEY) ? "done" : "waiting";
    } catch {
      return "waiting";
    }
  });
  useEffect(() => {
    if (state !== "waiting" || phase !== "music" || view !== "hall") return;
    const show = window.setTimeout(() => setState("showing"), 6000);
    return () => window.clearTimeout(show);
  }, [state, phase, view]);
  useEffect(() => {
    if (state !== "showing") return;
    try {
      localStorage.setItem(HINT_KEY, "1");
    } catch {
      // No storage: it may show again next visit.
    }
    const hide = window.setTimeout(() => setState("done"), 9000);
    return () => window.clearTimeout(hide);
  }, [state]);
  useEffect(() => {
    if (spotlight && state === "showing") setState("done");
  }, [spotlight, state]);
  if (state !== "showing" || view !== "hall") return null;
  const touch = window.matchMedia("(pointer: coarse)").matches;
  return (
    <p className="spotlight-hint" role="status">
      {touch ? "Tap" : "Click"} any musician to follow their part in the music
    </p>
  );
}

/** Across the courtyard: the Music School (pauses the concert). */
function SchoolDoor() {
  const openSchool = useApp((s) => s.openSchool);
  const view = useSymphony((s) => s.view);
  if (view === "score") return null;
  return (
    <button className="btn btn--ghost btn--school" onClick={openSchool} aria-label="The Music School: music games for little ones" title="The Music School: music games for little ones">
      <OwlMark size={15} />
      <span className="wide-only">School</span>
    </button>
  );
}

export function Overlay() {
  const status = useSymphony((s) => s.status);
  if (PEEK) return null;
  const [programmeOpen, setProgrammeOpen] = useState(false);
  const [maestroOpen, setMaestroOpen] = useState(false);
  useDeviceIntegration();
  // One sheet at a time: on a phone they share the whole screen.
  const openProgramme = () => {
    setProgrammeOpen((o) => !o);
    setMaestroOpen(false);
  };
  const openMaestro = () => {
    setMaestroOpen((o) => !o);
    setProgrammeOpen(false);
  };
  return (
    <>
      <Lobby />
      {status === "ready" && (
        <div
          className={`hud ${programmeOpen || maestroOpen ? "hud--sheet" : ""}`}
        >
          <header className="masthead">
            <button
              className="btn btn--ghost"
              onClick={openProgramme}
              aria-expanded={programmeOpen}
            >
              {programmeOpen ? (
                <>
                  Close<span className="wide-only"> programme</span>
                </>
              ) : (
                "Programme"
              )}
            </button>
            {FEATURES.maestro && (
              <button
                className="btn btn--ghost btn--maestro"
                onClick={openMaestro}
                aria-expanded={maestroOpen}
              >
                {maestroOpen ? (
                  "Close"
                ) : (
                  <>
                    ✦ <span className="wide-only">Ask the </span>Maestro
                  </>
                )}
              </button>
            )}
            <ViewToggle />
            <KidsToggle />
            <SchoolDoor />
            <div className="masthead__title">
              <span className="crest crest--sm">✦</span>
              <span className="masthead__name"> The Virtual Symphony</span>
            </div>
          </header>
          <Programme
            open={programmeOpen}
            onClose={() => setProgrammeOpen(false)}
          />
          {FEATURES.maestro && (
            <Maestro open={maestroOpen} onClose={() => setMaestroOpen(false)} />
          )}
          <Seats />
          <Spotlight />
          <SpotlightHint />
          <Caption />
          <Transport />
        </div>
      )}
    </>
  );
}
