// Build launcher: `npm run build [demo-name]` — the mirror of run-demo.ts.
// Without a name, builds the landing page and every demo (today's full
// build). With a name, builds just that demo's entry (vite.config.ts reads
// the DEMO env var). Fails loudly on a typo instead of letting Rollup
// chase a phantom entry.
import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const demo = process.argv[2];
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const demosDir = path.join(root, "demos");

const hasPage = (name: string): boolean =>
  existsSync(path.join(demosDir, name, "index.html"));

const available = readdirSync(demosDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && hasPage(entry.name))
  .map((entry) => entry.name);

if (demo !== undefined && !hasPage(demo)) {
  console.error(`Demo not found: demos/${demo}/index.html`);
  console.error(`Available demos: ${available.join(", ")}`);
  process.exit(1);
}

const child = spawn("npx", ["vite", "build", "--base=./"], {
  stdio: "inherit",
  cwd: root,
  env: demo === undefined ? process.env : { ...process.env, DEMO: demo },
});
child.on("exit", (code) => process.exit(code ?? 0));
