/**
 * Degree → batch solver: the ONE transcription of the dispatch, shared by
 * every pass over a collection (core/drawPass.ts runScene; tests). A new
 * degree's solver registers here and every consumer learns it at once.
 */
import { solveCubicBatch } from "./cubic.ts";
import { solveQuadraticBatch } from "./quadratic.ts";
import type { RootSlots } from "./types.ts";

export type BatchSolver = (coeffs: Float64Array, polyCount: number, out: RootSlots) => void;

export function solverFor(degree: number): BatchSolver {
  if (degree === 2) return solveQuadraticBatch;
  if (degree === 3) return solveCubicBatch;
  throw new Error(`no solver for degree ${degree} yet`);
}
