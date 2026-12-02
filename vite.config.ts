import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const page = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

// Every demos/<name>/index.html is a build entry — new demos need no config edit.
const demoPages = Object.fromEntries(
  readdirSync(page("demos"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => [entry.name, page(`demos/${entry.name}/index.html`)])
    .filter(([, html]) => existsSync(html)),
);

// `npm run build <name>` (scripts/build.ts) builds ONE demo as a movable
// archive: the demo folder becomes the Vite root, so dist/<name>/ holds
// index.html plus all of its assets with ./-relative references — copy the
// folder anywhere and it serves. The bare build keeps the whole-site
// layout (landing page + demos sharing dist/assets/).
const only = process.env.DEMO;
if (only !== undefined && demoPages[only] === undefined) {
  throw new Error(
    `DEMO=${only}: no demos/${only}/index.html — have ${Object.keys(demoPages).join(", ")}`,
  );
}

export default defineConfig(
  only !== undefined
    ? {
        root: page(`demos/${only}`),
        build: {
          outDir: page(`dist/${only}`),
          emptyOutDir: true,
        },
      }
    : {
        build: {
          rollupOptions: {
            input: { index: page("index.html"), ...demoPages },
          },
        },
      },
);
