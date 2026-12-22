import { create } from "zustand";
import { interpret, type Brief } from "../compose/brief";
import { compose } from "../compose/composer";
import { recommend, type Recommendation } from "../compose/repertoire";
import type { Score } from "../music/types";
import { useSymphony } from "./store";

/**
 * Commissions: pieces composed for the listener from a prompt. Only the
 * briefs are stored (localStorage); scores are re-composed from them on
 * load, which is deterministic and instant.
 */

export interface Commission {
  brief: Brief;
  score: Score;
}

interface CommissionState {
  commissions: Commission[];
  composing: boolean;
  /** The latest answer: what the Maestro made of the prompt, and works to hear. */
  last: { brief: Brief; recommendations: Recommendation[]; notice?: string } | null;
  commission: (prompt: string) => Promise<void>;
  remove: (id: string) => void;
}

const STORE_KEY = "virtual-symphony:commissions";

function loadSaved(): Commission[] {
  try {
    const briefs = JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]") as Brief[];
    return briefs.map((brief) => ({ brief, score: compose(brief) }));
  } catch {
    return [];
  }
}
const save = (cs: Commission[]) => {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(cs.map((c) => c.brief)));
  } catch {
    /* private mode: keep in memory only */
  }
};

/** Ask the server-side Maestro (Claude); null when it isn't configured or fails. */
async function askMaestro(prompt: string): Promise<{ brief: Brief | null; notice?: string }> {
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), 45_000);
  try {
    const res = await fetch("/api/maestro", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prompt }),
      signal: ctl.signal,
    });
    if (res.status === 503 || res.status === 404) return { brief: null };
    if (!res.ok) return { brief: null, notice: "The Maestro was unavailable, so the house composer read your prompt instead." };
    return { brief: (await res.json()) as Brief };
  } catch {
    return { brief: null, notice: "The Maestro was unavailable, so the house composer read your prompt instead." };
  } finally {
    window.clearTimeout(timer);
  }
}

export const useCommissions = create<CommissionState>((set, get) => ({
  commissions: loadSaved(),
  composing: false,
  last: null,

  commission: async (prompt) => {
    const text = prompt.trim();
    if (!text || get().composing) return;
    set({ composing: true });
    try {
      const { brief: fromMaestro, notice } = await askMaestro(text);
      // Asking again with the same words gives a new piece, not the same one.
      const brief = fromMaestro ?? interpret(text, get().commissions.filter((c) => c.brief.prompt.trim().toLowerCase() === text.toLowerCase()).length);
      const score = compose(brief);
      const commissions = [{ brief, score }, ...get().commissions.filter((c) => c.score.id !== score.id)].slice(0, 12);
      save(commissions);
      set({ commissions, last: { brief, recommendations: recommend(brief), notice } });
      const symphony = useSymphony.getState();
      await symphony.selectScore(score);
      const after = useSymphony.getState();
      if (after.score.id === score.id && !after.playing && !after.switching && after.status === "ready") after.toggle();
    } finally {
      set({ composing: false });
    }
  },

  remove: (id) => {
    const commissions = get().commissions.filter((c) => c.score.id !== id);
    save(commissions);
    set({ commissions });
  },
}));
