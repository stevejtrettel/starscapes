/**
 * Parity experiment: wide field of view, forward box search vs inverse
 * march-harvest on the same window. Ground truth = every box(B) quadratic
 * with an upper-half-plane root inside the window. Reports found / missed /
 * beyond-box finds, with misses characterized by √|disc| (the |f′| exchange
 * rate — design.md, inverse sampler mathematics), and renders both images.
 */

import { box, enumerateBox, forwardBox } from "../../src/core/collections/box.ts";
import { harvestQuadratics, inverse, inverseQuadratics } from "../../src/core/collections/inverseQuadratics.ts";
import type { Collection } from "../../src/core/collections/types.ts";
import { integerPolynomials } from "../../src/core/family/lattice.ts";
import { classic } from "../../src/core/sizing.ts";
import { writePng } from "../../src/offline/png.ts";
import { render } from "../../src/pipeline/render.ts";

const BOUND = 40;
const A_MAX = 40;
const EPSILON = 0.04;
const SIZE = 800;

const view = { centerRe: 0, centerIm: 1.1, height: 2.6 };
const worldW = view.height; // square image
const left = view.centerRe - worldW / 2;
const top = view.centerIm + view.height / 2;
const window = { left, top, worldW, worldH: view.height };

const inWindow = (re: number, im: number) =>
  re >= left && re <= left + worldW && im <= top && im >= top - view.height;

// --- Ground truth: box(B) quadratics with a UHP root in the window -------
const family = integerPolynomials({ degree: 2 });
const gt = new Map<string, number>(); // key → |disc|
enumerateBox(family, box(BOUND), (coeffs, count) => {
  for (let i = 0; i < count; i++) {
    const c = coeffs[i * 3];
    const b = coeffs[i * 3 + 1];
    const a = coeffs[i * 3 + 2];
    const disc = b * b - 4 * a * c;
    if (disc >= 0) continue;
    const re = -b / (2 * a);
    const im = Math.sqrt(-disc) / (2 * a);
    if (inWindow(re, im)) gt.set(`${a},${b},${c}`, -disc);
  }
});

// --- Harvest over the same window ----------------------------------------
const hv = new Set<string>();
let beyondBox = 0;
const t0 = performance.now();
harvestQuadratics(inverse({ aMax: A_MAX, epsilon: EPSILON }), window, SIZE, SIZE, (coeffs, count) => {
  for (let i = 0; i < count; i++) {
    const c = coeffs[i * 3];
    const b = coeffs[i * 3 + 1];
    const a = coeffs[i * 3 + 2];
    hv.add(`${a},${b},${c}`);
    if (Math.abs(b) > BOUND || Math.abs(c) > BOUND) beyondBox++;
  }
});
const harvestMs = performance.now() - t0;

// --- Set comparison -------------------------------------------------------
let both = 0;
const missedDiscs: number[] = [];
for (const [key, absDisc] of gt) {
  if (hv.has(key)) both++;
  else missedDiscs.push(absDisc);
}
missedDiscs.sort((p, q) => p - q);
const pct = (n: number, d: number) => `${((100 * n) / d).toFixed(2)}%`;

console.log(`window: center ${view.centerRe} + ${view.centerIm}i, height ${view.height} — ε=${EPSILON}, aMax=${A_MAX}, seeds ${SIZE}²`);
console.log(`ground truth (box ${BOUND}, root in window): ${gt.size}`);
console.log(`harvested: ${hv.size} in ${harvestMs.toFixed(0)} ms (${beyondBox} beyond the box — unreachable by forward search)`);
console.log(`coverage: ${both}/${gt.size} = ${pct(both, gt.size)} of ground truth found`);
if (missedDiscs.length > 0) {
  const q = (f: number) => Math.sqrt(missedDiscs[Math.min(missedDiscs.length - 1, Math.floor(f * missedDiscs.length))]);
  console.log(
    `missed: ${missedDiscs.length} — √|disc| min ${q(0).toFixed(1)}, ` +
    `median ${q(0.5).toFixed(1)}, max ${q(1).toFixed(1)} ` +
    `(large √|disc| = large |f′| = sub-pixel dots, per the exchange-rate theory)`,
  );
}

// --- Render both for the eyeball diff -------------------------------------
const law = classic(0.035);
const collections: Array<[string, (w: typeof window) => Collection]> = [
  ["forward", () => forwardBox(family, BOUND)],
  ["inverse", (w) => inverseQuadratics(inverse({ aMax: A_MAX, epsilon: EPSILON }), w, SIZE, SIZE)],
];
for (const [name, collectionFor] of collections) {
  const result = render(
    { ...view },
    { width: SIZE, compositing: "opaque" },
    (v) => ({
      collection: collectionFor(v.window),
      draw(poly, dot) {
        for (const root of poly.roots) {
          if (root.im <= 0) continue;
          dot(root, law.size(root), 0.05, 0.05, 0.05);
        }
      },
    }),
  );
  writePng(`outputs/parity-${name}.png`, result.rgb, result.width, result.height);
  console.log(`parity-${name}.png: ${result.stats.polynomials} polys, ${result.stats.drawn} drawn`);
}
