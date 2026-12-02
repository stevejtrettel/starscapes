/**
 * gallery-starscape — the starscapes explorer as a gallery piece: the roots
 * of integer polynomials in the upper half plane, one disk per root, with a
 * degree toggle (integer quadratics | monic integer cubics) and endless
 * constant-ink zoom. The richer sibling of the archived starscapes-quadratic.
 *
 * The two sentences are exactly the repo's explorers (demos/quadratics,
 * demos/monic-cubics):
 *   quadratics — Φ_cone at the visible depth, the classic hyperbolic law
 *     c/√|disc| at the cube-root constant-ink scale;
 *   cubics — Φ₃ᵐᵒⁿ at the visible reach, the disc¼ law at the fifth-root
 *     constant-ink scale, irreducible only.
 * Only the upper half plane is drawn: the lower half is its mirror image
 * under conjugation.
 *
 * Colour is the polynomial's naive height H = max |coefficient| on a
 * declared log scale (absolute: the same polynomial is the same colour at
 * every zoom), rose for small H through violet to deep indigo for large H.
 * Low-height polynomials make the big disks, so the light ink sits on the
 * big disks and the dark ink on the fine dust, which keeps both legible.
 *
 * The page opens on a slow dive toward a point in the cubic picture; any
 * touch, drag or wheel stops it for good.
 */
import { constantInkScaleMonicCubic, viewConeMonicCubics, visibleReachMonicCubics } from "../../src/core/collections/coneMonicCubics.ts";
import { constantInkScaleQuadratic, viewConeQuadratics, visibleDepthQuadratics } from "../../src/core/collections/coneQuadratics.ts";
import type { Scene, ViewInfo } from "../../src/core/scene.ts";
import { classic, discLaw } from "../../src/core/sizing.ts";
import type { Camera } from "../../src/live/camera.ts";
import { zoomAt } from "../../src/live/camera.ts";
import { attachPanZoom } from "../../src/live/panZoom.ts";
import { createRenderService } from "../../src/live/renderService.ts";
import { runRenderLoop } from "../../src/live/runRenderLoop.ts";
import { addBar, addChips, addSep, installHouseStyle, type Look, lookFromUrl, oklchRgb } from "../_gallery/house.ts";
import { createDiskRenderer } from "./disks.ts";

type Degree = 2 | 3;
interface Params { degree: Degree; look: Look }

/** The constant-ink reference height: both laws are tuned at this view. */
const REF_H = 2.6;
const C0 = 0.035;
/** Quadratics get a heavier hand than the repo explorer's 0.035 (the law-browser's c dial):
 *  at the gallery's paper look the classic law at 0.035 reads as pale dust. */
const C0_QUAD = 0.06;

/**
 * How far to march the monic cubic cone. The repo's visibleReachMonicCubics
 * is ρ ∝ √(c/p), which is right for the hyperbolic law but stops short
 * under disc¼, whose world radius falls only like 1/u in u = r − s
 * (r ≈ c / (√2 · √y · u) for u ≫ y). Past ×20 or so that leaves the
 * smallest dots several pixels wide and the picture turns to sparse
 * bubbles. So: march at least to where a dot is ~2 px at the view's
 * height, never less than the repo's reach, and never more than 3.5× it
 * (population ∝ ρ³). A sampling cutoff only, not a change of law.
 */
function cubicReach(c: number, view: ViewInfo): number {
  const base = visibleReachMonicCubics(c, view.worldPerPixel);
  const y = Math.max(view.window.top - view.height / 2, view.height / 2, 1e-6);
  const toTwoPixels = c / (Math.SQRT2 * Math.sqrt(y) * 2 * view.worldPerPixel);
  return Math.min(3.5 * base, Math.max(base, toTwoPixels));
}

// ── colour: naive height on a declared log scale ────────────────────────────
const H_LO = 1;
const H_HI = 1000;
const LUT_N = 256;

function heightLut(look: Look): Float64Array {
  const lut = new Float64Array(LUT_N * 3);
  const rgb = new Float64Array(3);
  for (let i = 0; i < LUT_N; i++) {
    const t = i / (LUT_N - 1);
    // rose (h 15) → magenta-violet → indigo (h 272); lightness falls on paper,
    // rises on dark, so the dust always contrasts with the ground.
    const hue = 28 - 133 * t; // coral 28 → magenta → violet → indigo 255 (never through green)
    const L = look === "paper" ? 0.68 - 0.34 * t : 0.58 + 0.24 * t;
    const C = 0.19 - 0.03 * t;
    oklchRgb(L, C, (hue + 360) % 360, rgb);
    lut[3 * i] = rgb[0]!;
    lut[3 * i + 1] = rgb[1]!;
    lut[3 * i + 2] = rgb[2]!;
  }
  return lut;
}

const luts: Partial<Record<Look, Float64Array>> = {};
const LOG_LO = Math.log(H_LO);
const LOG_SPAN = Math.log(H_HI) - LOG_LO;
function lutIndex(height: number): number {
  const t = (Math.log(height) - LOG_LO) / LOG_SPAN;
  return 3 * Math.round((t < 0 ? 0 : t > 1 ? 1 : t) * (LUT_N - 1));
}

// ── the picture (runs in the worker) ────────────────────────────────────────
function picture(view: ViewInfo, raw: unknown): Scene {
  const params = (raw as Params | undefined) ?? { degree: 3, look: "paper" };
  const lut = (luts[params.look] ??= heightLut(params.look));

  if (params.degree === 2) {
    const c = constantInkScaleQuadratic(C0_QUAD, view.height, REF_H);
    const law = classic(c, { cap: 0.5 });
    return {
      collection: viewConeQuadratics({
        window: view.window,
        aMax: visibleDepthQuadratics(c, view.worldPerPixel),
        pad: c / 2,
      }),
      draw(poly, dot) {
        const k = lutIndex(poly.height);
        for (const root of poly.roots) {
          if (root.im <= 0) continue;
          dot(root, law.size(root), lut[k]!, lut[k + 1]!, lut[k + 2]!);
        }
      },
    };
  }

  const c = constantInkScaleMonicCubic(C0, view.height, REF_H);
  const law = discLaw({ alpha: 0.25, beta: 0, c, degree: 3, cap: 0.5 });
  return {
    collection: viewConeMonicCubics({
      window: view.window,
      rho: cubicReach(c, view),
      pad: c,
    }),
    draw(poly, dot) {
      if (!poly.irreducible) return;
      const k = lutIndex(poly.height);
      for (const root of poly.roots) {
        if (root.im <= 0) continue;
        dot(root, law.size(root), lut[k]!, lut[k + 1]!, lut[k + 2]!);
      }
    },
  };
}

// ── the page ────────────────────────────────────────────────────────────────
if (typeof document === "undefined") {
  runRenderLoop(picture);
} else {
  const LOOK = lookFromUrl();
  installHouseStyle(LOOK);
  const query = new URLSearchParams(location.search);
  let degree: Degree = query.get("degree") === "2" ? 2 : 3;

  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;cursor:grab";
  document.body.prepend(canvas);
  const gl = canvas.getContext("webgl2", { antialias: true });
  if (!gl) throw new Error("WebGL2 unavailable");

  const bg: readonly [number, number, number] = LOOK === "paper" ? [0xf7 / 255, 0xf5 / 255, 0xf0 / 255] : [0x1e / 255, 0x1d / 255, 0x1b / 255];
  const renderer = createDiskRenderer(gl, { radiusCap: 0.5, background: bg });

  // Home frames the big arches; the opening dive heads for a point among them.
  const narrow = window.innerWidth < 640;
  const home = (): Camera => ({ centerRe: 0, centerIm: narrow ? 1.25 : 1.1, height: narrow ? 3.4 : 2.6 });
  const DIVE: Record<Degree, { re: number; im: number }> = {
    2: { re: 0.25, im: 0.42 },
    3: { re: 0.25, im: 0.42 },
  };
  let camera: Camera = home();
  const qre = query.get("re");
  if (qre !== null) DIVE[degree] = { re: Number(qre), im: Number(query.get("im")) };
  let drifting = query.get("drift") !== "0";
  const startZoom = Number(query.get("zoom") ?? (drifting ? "4" : "0"));
  if (startZoom > 0) {
    const d = DIVE[degree];
    camera = { centerRe: d.re, centerIm: d.im, height: camera.height / startZoom };
  }

  let repaint = true;
  let research = true;
  let lastRequest = 0;

  const service = createRenderService(
    () => new Worker(new URL("./main.ts", import.meta.url), { type: "module" }),
    {
      onChunk(instances, count, first, anchorRe, anchorIm) {
        if (first) renderer.begin(anchorRe, anchorIm);
        renderer.append(instances, count);
        repaint = true;
      },
      onDone() {
        repaint = true;
      },
    },
  );

  const stopDrift = (): void => {
    drifting = false;
  };
  canvas.addEventListener("pointerdown", stopDrift);
  canvas.addEventListener("wheel", stopDrift, { passive: true });
  attachPanZoom(canvas, () => camera, (next) => {
    camera = next;
    repaint = true;
    research = true;
  });
  canvas.addEventListener("pointerdown", () => (canvas.style.cursor = "grabbing"));
  canvas.addEventListener("pointerup", () => (canvas.style.cursor = "grab"));

  // ── controls: degree chips, a zoom readout, home ──────────────────────────
  const bar = addBar();
  addChips(bar, ["Quadratics", "Cubics"], degree === 2 ? 0 : 1, (i) => {
    degree = i === 0 ? 2 : 3;
    research = true;
  });
  addSep(bar);
  const readout = document.createElement("span");
  readout.className = "g-label";
  readout.style.cssText = "min-width:5.5em;text-align:center;font-variant-numeric:tabular-nums";
  bar.appendChild(readout);
  const homeBtn = document.createElement("button");
  homeBtn.className = "g-chip";
  homeBtn.textContent = "Home";
  homeBtn.addEventListener("click", () => {
    drifting = false;
    camera = home();
    repaint = true;
    research = true;
  });
  bar.appendChild(homeBtn);

  const zoomText = (): string => {
    const z = REF_H / camera.height;
    if (z < 10) return `zoom ×${z.toFixed(1)}`;
    if (z < 1e4) return `zoom ×${Math.round(z).toLocaleString("en-US")}`;
    const e = Math.floor(Math.log10(z));
    return `zoom ×${(z / 10 ** e).toFixed(1)}·10${String(e).replace(/\d/g, (d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)]!)}`;
  };

  const resize = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      repaint = true;
      research = true;
    }
  };

  // The dive: zoom about the target's screen position at a slow exponential
  // rate, while the target eases toward the centre of the screen.
  const DIVE_RATE = 0.16; // e-folds per second (≈ ×1.17/s)
  const MAX_DIVE = 1500;
  let lastT = performance.now();

  const frame = (now: number): void => {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    resize();
    if (drifting) {
      const W = canvas.clientWidth;
      const H = canvas.clientHeight;
      const d = DIVE[degree];
      const wpp = camera.height / H;
      const px = W / 2 + (d.re - camera.centerRe) / wpp;
      const py = H / 2 - (d.im - camera.centerIm) / wpp;
      camera = zoomAt(camera, Math.exp(DIVE_RATE * dt), px, py, W, H);
      // ease the target toward the centre
      const k = 1 - Math.exp(-0.25 * dt);
      camera = { ...camera, centerRe: camera.centerRe + (d.re - camera.centerRe) * k, centerIm: camera.centerIm + (d.im - camera.centerIm) * k };
      if (REF_H / camera.height > MAX_DIVE) drifting = false;
      repaint = true;
      if (now - lastRequest > 220) research = true;
    }
    if (research) {
      research = false;
      lastRequest = now;
      service.request(camera, canvas.clientWidth, canvas.clientHeight, { degree, look: LOOK } satisfies Params);
    }
    if (repaint) {
      repaint = false;
      renderer.draw(camera, canvas.clientWidth, canvas.clientHeight);
      readout.textContent = zoomText();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
