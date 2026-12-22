import { useState } from "react";
import { CHARACTER, LEAD_LABEL, keyName } from "../compose/brief";
import { useCommissions } from "../state/commissions";
import { useSymphony } from "../state/store";

const IDEAS = [
  "A moonlit walk through fresh snow",
  "A triumphant sunrise over the mountains",
  "A lament for an old friend",
  "A waltz in a candlelit ballroom",
  "A storm rolling in off the sea",
  "Mischievous fairies in the garden",
];

/** "Ask the Maestro": describe a piece, and the orchestra composes and performs it. */
export function Maestro({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [prompt, setPrompt] = useState("");
  const { composing, last, commission } = useCommissions();
  const switching = useSymphony((s) => s.switching);
  const selectScore = useSymphony((s) => s.selectScore);
  const busy = composing || switching;

  const submit = (text = prompt) => {
    if (!text.trim() || busy) return;
    setPrompt(text);
    void commission(text);
  };

  const b = last?.brief;
  return (
    <section className={`panel maestro ${open ? "is-open" : ""}`} aria-hidden={!open} aria-label="Ask the Maestro">
      <button className="panel__close" onClick={onClose} aria-label="Close">
        ×
      </button>
      <p className="eyebrow">A commission</p>
      <h2>Ask the Maestro</h2>
      <p className="maestro__lede">Describe a scene, a season or a feeling. The orchestra will compose a new piece for you and play it.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <textarea
          value={prompt}
          maxLength={500}
          rows={2}
          placeholder="e.g. Lanterns on a frozen lake at midnight"
          enterKeyHint="send"
          aria-label="Describe the piece you would like"
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation(); // keep the space bar for typing, not play/pause
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <div className="maestro__row">
          <div className="maestro__ideas">
            {IDEAS.map((idea) => (
              <button type="button" key={idea} className="chip" disabled={busy} onClick={() => submit(idea)}>
                {idea}
              </button>
            ))}
          </div>
          <button type="submit" className="btn btn--gold" disabled={busy || !prompt.trim()}>
            {composing ? "Composing\u2026" : switching ? "Tuning\u2026" : "Compose"}
          </button>
        </div>
      </form>

      {b && (
        <div className="maestro__result">
          <div className="rule rule--left" />
          <p className="eyebrow">{b.source === "maestro" ? "The Maestro\u2019s reading" : "The house composer\u2019s reading"}</p>
          <h3>{b.title}</h3>
          <dl className="maestro__facts">
            <dt>Character</dt>
            <dd>{CHARACTER[b.character].form}</dd>
            <dt>Key</dt>
            <dd>{keyName(b.tonic, b.mode)}</dd>
            <dt>Metre · tempo</dt>
            <dd>
              {b.beatsPerBar}/4 · {b.bpm} bpm
            </dd>
            <dt>Voices</dt>
            <dd>{b.leads.map((l) => LEAD_LABEL[l]).join(", ")}</dd>
          </dl>
          {last?.notice && <p className="fineprint">{last.notice}</p>}
          {last && last.recommendations.length > 0 && (
            <>
              <p className="eyebrow">From the repertoire</p>
              <ul className="maestro__recs">
                {last.recommendations.map((r) => (
                  <li key={r.work.id}>
                    {r.score ? (
                      <button className="linkish" disabled={busy} onClick={() => void selectScore(r.score!)}>
                        {r.work.title}
                      </button>
                    ) : (
                      <span className="maestro__rec-title">{r.work.title}</span>
                    )}
                    <span className="works__meta">
                      {r.work.composer}, {r.work.year}
                      {r.score ? " · in our library" : " · public domain, not yet in our library"}
                    </span>
                    <span className="maestro__why">{r.why}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}
