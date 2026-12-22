import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { maestro } from "./server/maestro.js";

export default defineConfig(({ mode }) => {
  // Server-only secrets (never exposed to the browser): ANTHROPIC_* from .env.local.
  for (const [k, v] of Object.entries(loadEnv(mode, process.cwd(), "ANTHROPIC_"))) process.env[k] ??= v;
  return {
    plugins: [react(), maestro()],
    // Bind to IPv4 loopback explicitly: some browsers resolve localhost to 127.0.0.1.
    server: { host: "127.0.0.1", port: 5173, strictPort: true, open: true },
    preview: { host: "127.0.0.1", port: 4173 },
    build: {
      target: "es2022",
      chunkSizeWarningLimit: 1600,
    },
  };
});
