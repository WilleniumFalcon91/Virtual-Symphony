import { handleMaestro } from "../server/brief-writer.js";

/**
 * Vercel function for POST /api/maestro. Set ANTHROPIC_API_KEY in the Vercel
 * project's environment variables to let Claude read prompts; without it the
 * endpoint answers 503 and the app interprets prompts offline.
 */
export async function POST(request: Request): Promise<Response> {
  const raw = (await request.text()).slice(0, 4000);
  const { status, body } = await handleMaestro(raw);
  return Response.json(body, { status });
}

export function GET(): Response {
  return Response.json({ error: "POST a JSON body: { prompt }" }, { status: 405 });
}
