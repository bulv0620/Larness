import { defineConfig, mergeConfig } from "vite";
import base from "./vite.config";

/**
 * Test-only build entry for the visual harness (`visual.html`). It is never
 * included in the production `index.html` build because Rollup only receives
 * this alternate input when `scripts/visual-auth.mjs` invokes this config.
 */
export default mergeConfig(
  base,
  defineConfig({
    build: {
      rollupOptions: {
        input: "visual.html",
      },
    },
  }),
);
