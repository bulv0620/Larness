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
    // DOM-heavy files peak around 400 MB per fork; the default core-sized pool
    // exhausted memory on a 10-core machine and aborted a worker with SIGABRT.
    maxWorkers: 4,
  },
});
