import path from "node:path";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  // Make everything in .env (including server-only keys) available as process.env on the server.
  Object.assign(process.env, { ...loadEnv(mode, process.cwd(), ""), ...process.env });
  return {
    resolve: { alias: { "@": path.resolve(process.cwd(), "src") } },
    plugins: [tanstackStart({ srcDirectory: "src" }), nitro(), react()],
  };
});
