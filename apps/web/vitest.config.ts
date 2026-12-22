import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "happy-dom",
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    restoreMocks: true,
    // DOM-heavy happy-dom files peak around 300-400 MB per fork; four forks
    // plus Vite could still abort a worker under system memory pressure. Two
    // forks keep the peak under ~700 MB, and an explicit heap limit prevents
    // V8 from choosing a smaller old-space cap on constrained hosts.
    pool: "forks",
    maxWorkers: 2,
    execArgv: ["--max-old-space-size=4096"],
  },
});
