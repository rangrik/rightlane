import { paraglideVitePlugin } from "@inlang/paraglide-js";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { alias } from "./aliases.ts";

/**
 * Right Lane's clickable prototype: the real Right Lane views on sample data,
 * outside the browser. Its own build, so the browser's graph, budgets and
 * startup are untouched.
 *
 *   pnpm --dir frame exec vite --config vite.rightlane-prototype.config.ts
 *   pnpm --dir frame exec vite build --config vite.rightlane-prototype.config.ts
 */
export default defineConfig({
  base: "./",
  resolve: { alias },
  plugins: [
    paraglideVitePlugin({
      project: "./project.inlang",
      outdir: "./src/shared/i18n",
      emitTsDeclarations: true,
      strategy: ["baseLocale"],
    }),
    svelte(),
    tailwindcss(),
  ],
  server: { port: 1430, open: "/rightlane-prototype.html" },
  build: {
    outDir: "dist/rightlane-prototype",
    emptyOutDir: true,
    target: "es2022",
    modulePreload: false,
    rolldownOptions: {
      input: "rightlane-prototype.html",
      output: { codeSplitting: false },
    },
  },
});
