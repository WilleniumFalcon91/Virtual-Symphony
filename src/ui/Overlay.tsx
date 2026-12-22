import { useEffect, useState } from "react";
import { PROGRAMMES } from "../music/library";
import { barPosition } from "../music/meter";
import { useCommissions } from "../state/commissions";
import { CAMERA_PRESETS, PEEK, clock, useSymphony } from "../state/store";
import { Maestro } from "./Maestro";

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
            <p>The orchestra is tuning…</p>
            <div className="bar">
              <div className="bar__fill" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
          </div>
        ) : (
          <button className="btn btn--gold" onClick={() => void enter()}>
            Take your seat
          </button>
        )}
        {error && <p className="error">{error}</p>}
        <p className="fineprint">Best enjoyed with headphones: the sound follows your seat in the hall.</p>
      </div>
    </div>
  );
}

function Programme({ open, onClose }: { open: boolean; onClose: () => void }) {
  const score = useSymphony((s) => s.score);
  const selectScore = useSymphony((s) => s.selectScore);
  const [about, setAbout] = useState(false);
  return (
    <aside className={`panel programme ${open ? "is-open" : ""}`} aria-hidden={!open}>
      <button className="panel__close" onClick={onClose} aria-label="Close programme">
        ×
      </button>
      {PROGRAMMES.map((p) => (
        <section key={p.title}>
          <p className="eyebrow">{p.season}</p>
          <h2>{p.title}</h2>
          <ol className="works">
            {p.entries.map((e) => (
              <li key={e.id} className={e.score ? (e.score.id === score.id ? "is-current" : "is-ready") : "is-pending"}>
                {e.score ? (
                  <button className="works__pick" onClick={() => void selectScore(e.score!)}>
                    <span className="works__title">{e.title}</span>
                    <span className="works__meta">
                      {e.composer} · {e.note}
                    </span>
                  </button>
                ) : (
                  <>
                    <span className="works__title">{e.title}</span>
                    <span className="works__meta" title="The music is public domain, but no openly licensed digital edition of the score could be found to import yet.">
                      {e.composer} · in rehearsal (awaiting an open edition)
                    </span>
                  </>
                )}
              </li>
            ))}
          </ol>
        </section>
      ))}
      <Commissions />
      <div className="rule rule--left" />
      <h3>
        {score.title} <span className="key">in {score.key}</span>
      </h3>
      <p className="meta">
        {score.composer} ({score.composerDates}) · {score.era}
      </p>
      <p className="note">{score.programNote}</p>
      <button className="linkish" onClick={() => setAbout((a) => !a)}>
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

function Commissions() {
  const { commissions, remove } = useCommissions();
  const score = useSymphony((s) => s.score);
  const selectScore = useSymphony((s) => s.selectScore);
  if (!commissions.length) return null;
  return (
    <section>
      <p className="eyebrow">Composed for you</p>
      <ol className="works">
        {commissions.map(({ score: c, brief }) => (
          <li key={c.id} className={c.id === score.id ? "is-current" : "is-ready"}>
            <button className="works__pick" onClick={() => void selectScore(c)}>
              <span className="works__title">{c.title}</span>
              <span className="works__meta">
                {c.key} · “{brief.prompt.length > 40 ? brief.prompt.slice(0, 40) + "…" : brief.prompt}”
              </span>
            </button>
            {c.id !== score.id && (
              <button className="works__remove" onClick={() => remove(c.id)} aria-label={`Remove ${c.title}`}>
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
  const { performance, score, playing } = useSymphony();
  const beat = performance.tempo.secToBeat(t);
  const current = [...score.annotations].reverse().find((a) => a.beat <= beat + 0.01);
  const show = (playing || t > 0) && current && beat - current.beat < 9;
  return (
    <div className={`caption ${show ? "is-shown" : ""}`} key={current?.beat}>
      {current?.text}
    </div>
  );
}

function Transport() {
  const t = useClockTime(12);
  const { performance, score, playing, toggle, seek, volume, setVolume, quality, setQuality, switching, progress } = useSymphony();
  const [scrub, setScrub] = useState<number | null>(null);
  const shown = scrub ?? t;
  const beat = performance.tempo.secToBeat(Math.min(shown, performance.duration));
  const bar = Math.min(barPosition(score.meter, beat).bar, barPosition(score.meter, score.lengthBeats - 1e-3).bar);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  return (
    <div className="transport panel">
      <button className="play" onClick={toggle} disabled={switching} aria-label={playing ? "Pause" : "Play"}>
        {playing ? (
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
      <div className="transport__body">
        <div className="transport__title">
          <span>
            <strong>{score.title}</strong> · {score.composer}
          </span>
          <span className="transport__time">
            {switching ? `The orchestra is tuning… ${Math.round(progress * 100)}%` : `Bar ${bar} · ${fmt(shown)} / ${fmt(performance.duration)}`}
          </span>
        </div>
        <input
          className="scrub"
          type="range"
          min={0}
          max={performance.duration}
          step={0.05}
          value={shown}
          style={{ ["--p" as string]: `${(shown / performance.duration) * 100}%` }}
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
          <input type="range" min={0} max={1.2} step={0.01} value={volume} onChange={(e) => setVolume(Number(e.target.value))} aria-label="Volume" />
        </label>
        <button className="chip" onClick={() => setQuality(quality === "high" ? "balanced" : "high")} title="Rendering quality">
          {quality === "high" ? "Lavish" : "Balanced"}
        </button>
      </div>
    </div>
  );
}

function Seats() {
  const { camera, setCamera } = useSymphony();
  return (
    <nav className="seats panel" aria-label="Choose your seat">
      <p className="eyebrow">Your seat</p>
      {CAMERA_PRESETS.map((c) => (
        <button key={c.id} className={camera === c.id ? "is-active" : ""} onClick={() => setCamera(c.id)}>
          {c.label}
        </button>
      ))}
    </nav>
  );
}

export function Overlay() {
  const status = useSymphony((s) => s.status);
  if (PEEK) return null;
  const [programmeOpen, setProgrammeOpen] = useState(false);
  const [maestroOpen, setMaestroOpen] = useState(false);
  return (
    <>
      <Lobby />
      {status === "ready" && (
        <div className="hud">
          <header className="masthead">
            <button className="btn btn--ghost" onClick={() => setProgrammeOpen((o) => !o)}>
              {programmeOpen ? "Close programme" : "Programme"}
            </button>
            <button className="btn btn--ghost btn--maestro" onClick={() => setMaestroOpen((o) => !o)}>
              {maestroOpen ? "Close" : "✦ Ask the Maestro"}
            </button>
            <div className="masthead__title">
              <span className="crest crest--sm">✦</span> The Virtual Symphony
            </div>
          </header>
          <Programme open={programmeOpen} onClose={() => setProgrammeOpen(false)} />
          <Maestro open={maestroOpen} onClose={() => setMaestroOpen(false)} />
          <Seats />
          <Caption />
          <Transport />
        </div>
      )}
    </>
  );
}
