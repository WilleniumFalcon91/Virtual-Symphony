import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { Plugin } from "vite";
import { z } from "zod";
import { CHARACTER, CHARACTERS, LEADS, hash, type Brief } from "../src/compose/brief";

/**
 * The Maestro: Claude reads the listener's prompt and writes a composer's
 * brief (character, key, tempo, metre, colours, a title and programme note).
 * The notes themselves are always written by the rule-based composer in the
 * browser, so every piece stays harmonically sound and copyright-free.
 *
 * Runs server-side only (Vite dev and preview servers): credentials never
 * reach the browser. Credentials resolve the SDK's usual way, from
 * ANTHROPIC_API_KEY (e.g. in .env.local) or an `ant auth login` profile.
 * Without them the endpoint answers 503 and the app interprets prompts
 * locally instead.
 */

const BriefSchema = z.object({
  title: z.string().describe("An evocative concert title, 2–6 words, e.g. \u201CNocturne: Snow on the Lantern Path\u201D"),
  character: z.enum(CHARACTERS),
  tonic: z.number().int().describe("Tonic pitch class, 0 = C, 1 = C♯/D♭ … 11 = B"),
  mode: z.enum(["major", "minor"]),
  bpm: z.number().int().describe("Quarter-note tempo, 40–176"),
  beats_per_bar: z.enum(["2", "3", "4"]),
  energy: z.number().describe("0 = hushed and still … 1 = full orchestral force"),
  lead_1: z.enum(LEADS).describe("Instrument that first sings the theme"),
  lead_2: z.enum(LEADS).describe("Instrument for the theme's second statement (different from lead_1)"),
  lead_3: z.enum(LEADS).describe("Instrument for the contrasting middle episode"),
  imagery: z.string().describe("A short phrase naming what the music depicts, e.g. \u201Cfalling snow and lamplight\u201D"),
  programme_note: z.string().describe("Two or three sentences for the concert programme, describing the piece as composed"),
});

const SYSTEM = `You are the Maestro of a virtual symphony orchestra. A listener describes the piece they want; you write the composer's brief that an automatic composer will realise for full orchestra (strings, flutes, oboes, clarinets, bassoons, horns, trumpets, trombones, tuba, timpani).

Choose the character that best matches the prompt's mood and imagery:
${Object.entries(CHARACTER)
  .map(([k, s]) => `- ${k}: ${s.form}; usually ${s.mode}, ${s.bpm[0]}–${s.bpm[1]} bpm, ${s.meters.join(" or ")} beats per bar`)
  .join("\n")}

Pick a key, tempo and metre a thoughtful orchestrator would choose for that character and imagery (brass-friendly flat keys for fanfares, warm keys for strings, minor for sorrow or menace). Choose three lead instruments whose colours suit the imagery; honour any instruments the listener names. The piece follows this form: introduction, theme (lead_1), theme again (lead_2) with a counter-melody, an episode in a related key (lead_3), a return for full orchestra, and a coda. Write the programme note to match that form. Never name or imitate a specific existing copyrighted work.`;

async function writeBrief(client: Anthropic, prompt: string): Promise<Brief> {
  const response = await client.beta.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 4000,
    // A short interpretive task: low effort keeps it quick.
    output_config: { effort: "low", format: betaZodOutputFormat(BriefSchema) },
    // If the request is declined, the API retries it on a fallback model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM,
    messages: [{ role: "user", content: prompt }],
  });
  if (response.stop_reason === "refusal") throw new Error("The Maestro declined this prompt.");
  const b = response.parsed_output;
  if (!b) throw new Error("The Maestro's brief could not be read.");
  const leads: Brief["leads"] = [b.lead_1, b.lead_2 === b.lead_1 ? CHARACTER[b.character].leads[1] : b.lead_2, b.lead_3];
  return {
    prompt,
    title: b.title.slice(0, 80),
    character: b.character,
    tonic: ((Math.round(b.tonic) % 12) + 12) % 12,
    mode: b.mode,
    bpm: Math.min(176, Math.max(40, Math.round(b.bpm))),
    beatsPerBar: Number(b.beats_per_bar) as 2 | 3 | 4,
    energy: Math.min(1, Math.max(0.05, b.energy)),
    leads,
    imagery: b.imagery.slice(0, 120),
    note: b.programme_note.slice(0, 800),
    seed: hash(prompt.toLowerCase() + b.title),
    source: "maestro",
  };
}

export function maestro(): Plugin {
  let client: Anthropic | null = null;
  const mount = (middlewares: { use: (path: string, fn: (req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse) => void) => void }) =>
    middlewares.use("/api/maestro", (req, res) => {
      const send = (status: number, body: unknown) => {
        res.statusCode = status;
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify(body));
      };
      if (req.method !== "POST") return send(405, { error: "POST a JSON body: { prompt }" });
      let raw = "";
      req.on("data", (c) => {
        raw += c;
        if (raw.length > 4000) req.destroy();
      });
      req.on("end", async () => {
        let prompt = "";
        try {
          prompt = String(JSON.parse(raw).prompt ?? "").trim().slice(0, 500);
        } catch {
          return send(400, { error: "Invalid JSON" });
        }
        if (!prompt) return send(400, { error: "Empty prompt" });
        try {
          client ??= new Anthropic();
          send(200, await writeBrief(client, prompt));
        } catch (err) {
          if (err instanceof Anthropic.AuthenticationError || (err instanceof Error && /credentials|api key|apiKey|authToken/i.test(err.message) && !(err instanceof Anthropic.APIError))) {
            return send(503, { error: "The Maestro is not configured (no Anthropic credentials)." });
          }
          if (err instanceof Anthropic.RateLimitError) return send(429, { error: "The Maestro is busy; try again shortly." });
          if (err instanceof Anthropic.APIError) return send(502, { error: `Claude API error ${err.status ?? ""}`.trim() });
          send(500, { error: err instanceof Error ? err.message : "Unknown error" });
        }
      });
    });
  return {
    name: "virtual-symphony-maestro",
    configureServer(server) {
      mount(server.middlewares);
    },
    configurePreviewServer(server) {
      mount(server.middlewares);
    },
  };
}
