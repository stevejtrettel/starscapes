/**
 * The draw pass: one solved batch → styled dots, the SINGLE transcription of
 * the per-polynomial loop shared by the print pipeline and the live worker
 * (successor to stylePass.ts's per-root loop). The author's `draw` sentence
 * does the filtering, sizing, and coloring; this pass owns only the cursor
 * discipline (rows.ts) and the one drop rule on `dot`: non-finite or ≤ 0
 * radii are skipped (a multiple root under an uncapped power law has
 * |f′(z)| = 0 ⇒ radius ∞ — flagged by dropping, never drawn). Consumers
 * differ only in what `emit` does with a dot (deposit into a raster; append
 * to a GPU instance buffer).
 */
import { DEFAULT_BATCH_CAPACITY } from "./collections/types.ts";
import { PolyCursor } from "./rows.ts";
import type { Dot, Scene } from "./scene.ts";
import { solverFor } from "./solve/dispatch.ts";
import { allocRootSlots, type RootSlots } from "./solve/types.ts";

export type DotSink = (
  re: number, im: number, rWorld: number,
  red: number, green: number, blue: number,
) => void;

/**
 * Run the sentence over every polynomial of a solved batch, emitting
 * surviving dots. Returns the number of roots visited (drawn count is the
 * caller's emit count).
 */
export function drawBatch(
  coeffs: Float64Array, count: number, degree: number, slots: RootSlots,
  draw: Scene["draw"],
  emit: DotSink,
): number {
  const stride = degree + 1;
  const cursor = new PolyCursor(degree);
  const dot: Dot = (at, rWorld, r, g, b) => {
    if (!(rWorld > 0) || !Number.isFinite(rWorld)) return;
    emit(at.re, at.im, rWorld, r, g, b);
  };
  let roots = 0;
  for (let i = 0; i < count; i++) {
    cursor.advance(coeffs, i * stride, slots, i);
    roots += slots.count[i];
    draw(cursor, dot);
  }
  return roots;
}

/**
 * Run a whole scene: collect → solve → draw, emitting every surviving dot.
 * The single transcription of the full pass, shared by the print renderer
 * (pipeline/render.ts) and the live worker (live/runRenderLoop.ts) —
 * consumers differ only in what `emit` does with a dot (deposit into a
 * raster; append to an instance chunk).
 */
export function runScene(scene: Scene, emit: DotSink): { polynomials: number; roots: number } {
  const degree = scene.collection.family.degree;
  const solve = solverFor(degree);
  const slots = allocRootSlots(DEFAULT_BATCH_CAPACITY, degree);
  let roots = 0;
  const polynomials = scene.collection.collect((coeffs, count) => {
    if (count > DEFAULT_BATCH_CAPACITY) {
      // Out-of-bounds typed-array writes are SILENT in JS: an oversized
      // batch would corrupt the picture, not crash. Refuse loudly instead.
      throw new Error(
        `${scene.collection.describe()}: batch of ${count} exceeds ` +
          `DEFAULT_BATCH_CAPACITY = ${DEFAULT_BATCH_CAPACITY} (collections/types.ts)`,
      );
    }
    solve(coeffs, count, slots);
    roots += drawBatch(coeffs, count, degree, slots, scene.draw, emit);
  });
  return { polynomials, roots };
}
