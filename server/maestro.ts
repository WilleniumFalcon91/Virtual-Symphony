import type { Plugin } from "vite";
import { handleMaestro } from "./brief-writer.js";

/** Mounts POST /api/maestro on the Vite dev and preview servers. */
export function maestro(): Plugin {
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
        const { status, body } = await handleMaestro(raw);
        send(status, body);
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
