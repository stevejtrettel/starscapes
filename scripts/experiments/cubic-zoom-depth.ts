/**
 * E-next — Why do cubics feel shallow at deep zoom? (question raised
 * 2026-07-06, live monic-cubics explorer)
 *
 * Setup: rebuild the LIVE picture's exact cutoffs (demos/monic-cubics
 * formulas verbatim: c = 0.035·(h/2.6)^{1/5}, ρ = 4·√(3c/2wpp), pad = c;
 * 900px viewport, square window) at a zoom ladder over a generic point,
 * and measure the population: candidates, drawn (UHP ∩ irreducible),
 * dot-size distribution in PIXELS. Quadratics on the same ladder for the
 * feel Steve is comparing against.
 *
 * PREDICTION (before the run): the quadratic population stays roughly flat
 * across the ladder (the E9 constant-ink design), but the cubic population
 * SHRINKS at deep zoom — ρ grows only like h^{-2/5} while the window loses
 * area like h², and back-of-envelope slice counting says the census falls
 * like ~h^{2/5} (≈ 2.5× per 10× of zoom). If that's right, the fix is a
 * deeper reach law in the demo sentence, not engine work.
 */

import {
  constantInkScaleMonicCubic,
  viewConeMonicCubics,
  visibleReachMonicCubics,
} from "../../src/core/collections/coneMonicCubics.ts";
import { constantInkScaleQuadratic, viewConeQuadratics, visibleDepthQuadratics } from "../../src/core/collections/coneQuadratics.ts";
import { drawBatch } from "../../src/core/drawPass.ts";
import { classic, discLaw } from "../../src/core/sizing.ts";
import { solveCubicBatch } from "../../src/core/solve/cubic.ts";
import { solveQuadraticBatch } from "../../src/core/solve/quadratic.ts";
import { allocRootSlots } from "../../src/core/solve/types.ts";
import type { Window } from "../../src/core/window.ts";

const VIEWPORT = 900; // CSS px, square
const HOME_H = 2.6;
const CENTER = { re: 0.2718, im: 1.0457 }; // generic, away from landmarks

const windowAt = (h: number): Window => ({
  left: CENTER.re - h / 2,
  top: CENTER.im + h / 2,
  worldW: h,
  worldH: h,
});

function measure(
  degree: 2 | 3, h: number,
): { candidates: number; drawn: number; minPx: number; maxPx: number; ms: number } {
  const wpp = h / VIEWPORT;
  const window = windowAt(h);
  const t0 = performance.now();

  let collection: ReturnType<typeof viewConeQuadratics>;
  let law: ReturnType<typeof classic>;
  if (degree === 2) {
    const c = constantInkScaleQuadratic(0.035, h, HOME_H);
    law = classic(c, { cap: 0.5 });
    collection = viewConeQuadratics({ window, aMax: visibleDepthQuadratics(c, wpp), pad: c / 2 });
  } else {
    const c = constantInkScaleMonicCubic(0.035, h, HOME_H);
    law = discLaw({ alpha: 0.25, beta: 0, c, degree: 3, cap: 0.5 });
    collection = viewConeMonicCubics({ window, rho: visibleReachMonicCubics(c, wpp), pad: c });
  }

  const slots = allocRootSlots(4096, degree);
  let drawn = 0;
  let minPx = Infinity;
  let maxPx = 0;
  const candidates = collection.collect((coeffs, count) => {
    if (degree === 2) solveQuadraticBatch(coeffs, count, slots);
    else solveCubicBatch(coeffs, count, slots);
    drawBatch(coeffs, count, degree, slots, (poly, dot) => {
      if (degree === 3 && !poly.irreducible) return;
      for (const root of poly.roots) {
        if (root.im <= 0) continue;
        dot(root, law.size(root), 0, 0, 0);
      }
    }, (_re, _im, rWorld) => {
      drawn++;
      const px = rWorld / wpp;
      if (px < minPx) minPx = px;
      if (px > maxPx) maxPx = px;
    });
  });
  return { candidates, drawn, minPx, maxPx, ms: performance.now() - t0 };
}

for (const degree of [2, 3] as const) {
  console.log(degree === 2 ? "\nQUADRATICS (reference feel)" : "\nMONIC CUBICS");
  console.log("zoom      h         candidates   drawn     minPx    maxPx     ms");
  for (const zoom of [1, 10, 100, 1000, 10000]) {
    const h = HOME_H / zoom;
    const m = measure(degree, h);
    console.log(
      `${String(zoom).padEnd(8)} ${h.toExponential(1).padEnd(9)} ` +
      `${String(m.candidates).padStart(10)} ${String(m.drawn).padStart(8)}  ` +
      `${m.minPx.toFixed(3).padStart(7)} ${m.maxPx.toFixed(1).padStart(8)} ${m.ms.toFixed(0).padStart(6)}`,
    );
  }
}

console.log("\nCUBICS: reach multiplier sweep (what does deeper cost?)");
console.log("zoom     xR    rho        candidates   drawn     minPx     ms");
for (const zoom of [10, 100, 10000]) {
  const h = HOME_H / zoom;
  const wpp = h / VIEWPORT;
  const c = constantInkScaleMonicCubic(0.035, h, HOME_H);
  const law = discLaw({ alpha: 0.25, beta: 0, c, degree: 3, cap: 0.5 });
  for (const mult of [1, 4, 16, 64, 256]) {
    if (zoom === 10000 && mult > 16) continue; // ρ > 10⁴: slice overhead makes this minutes-scale (itself a finding)
    const rho = visibleReachMonicCubics(c, wpp, 4 * mult);
    const collection = viewConeMonicCubics({ window: windowAt(h), rho, pad: c });
    const slots = allocRootSlots(4096, 3);
    let drawn = 0;
    let minPx = Infinity;
    const t0 = performance.now();
    const candidates = collection.collect((coeffs, count) => {
      solveCubicBatch(coeffs, count, slots);
      drawBatch(coeffs, count, 3, slots, (poly, dot) => {
        if (!poly.irreducible) return;
        for (const root of poly.roots) {
          if (root.im <= 0) continue;
          dot(root, law.size(root), 0, 0, 0);
        }
      }, (_re, _im, rWorld) => {
        drawn++;
        const px = rWorld / wpp;
        if (px < minPx) minPx = px;
      });
    });
    console.log(
      `${String(zoom).padEnd(8)} ${String(mult).padEnd(5)} ${rho.toExponential(2).padEnd(10)} ` +
      `${String(candidates).padStart(10)} ${String(drawn).padStart(8)} ${minPx.toFixed(3).padStart(9)} ` +
      `${(performance.now() - t0).toFixed(0).padStart(6)}`,
    );
  }
}

console.log("\nCUBICS with the density-matched capped law (the E15 fix, live sentence verbatim)");
console.log("zoom      rho        candidates   drawn     minPx     ms");
for (const zoom of [1, 10, 100, 1000, 10000]) {
  const h = HOME_H / zoom;
  const wpp = h / VIEWPORT;
  const c = constantInkScaleMonicCubic(0.035, h, HOME_H);
  const law = discLaw({ alpha: 0.25, beta: 0, c, degree: 3, cap: 0.5 });
  const rho = Math.min(visibleReachMonicCubics(c, wpp, 4 * (HOME_H / h) ** (3 / 5)), 5000);
  const collection = viewConeMonicCubics({ window: windowAt(h), rho, pad: c });
  const slots = allocRootSlots(4096, 3);
  let drawn = 0;
  let minPx = Infinity;
  const t0 = performance.now();
  const candidates = collection.collect((coeffs, count) => {
    solveCubicBatch(coeffs, count, slots);
    drawBatch(coeffs, count, 3, slots, (poly, dot) => {
      if (!poly.irreducible) return;
      for (const root of poly.roots) {
        if (root.im <= 0) continue;
        dot(root, law.size(root), 0, 0, 0);
      }
    }, (_re, _im, rWorld) => {
      drawn++;
      const px = rWorld / wpp;
      if (px < minPx) minPx = px;
    });
  });
  console.log(
    `${String(zoom).padEnd(8)} ${rho.toExponential(2).padEnd(10)} ` +
    `${String(candidates).padStart(10)} ${String(drawn).padStart(8)} ${minPx.toFixed(3).padStart(9)} ` +
    `${(performance.now() - t0).toFixed(0).padStart(6)}`,
  );
}
