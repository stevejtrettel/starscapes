/**
 * Main-thread ↔ render-worker protocol. Requests carry a generation number;
 * the worker streams instance chunks tagged with it, requests that queue
 * behind a running job coalesce to the newest (runRenderLoop), and the
 * service drops any chunk from a superseded generation (renderService).
 * Only PLAIN DATA crosses: the camera,
 * the viewport, and optional demo params — the Picture itself lives in the
 * demo module, which both contexts import (explore.ts self-spawns it).
 */

import type { View } from "../core/window.ts";

export interface RenderRequest {
  type: "render";
  generation: number;
  view: View;
  viewportW: number;
  viewportH: number;
  /** Demo-specific plain data (slider values, dials) — handed to the
   *  picture as its second argument. Structured-cloneable only. */
  params?: unknown;
}

/** Floats per chunk instance: [x, y, radiusWorld, r, g, b]. */
export const FLOATS_PER_INSTANCE = 6;

export interface ChunkMessage {
  type: "chunk";
  generation: number;
  /**
   * Interleaved instances, FLOATS_PER_INSTANCE each: [x, y, radiusWorld,
   * r, g, b] × count (transferable). x, y are RELATIVE to the request's
   * view center (the generation's anchor): float32 cannot hold absolute
   * deep-zoom coordinates, but window-relative offsets survive the cast.
   */
  instances: Float32Array;
  count: number;
}

export interface DoneMessage {
  type: "done";
  generation: number;
  polynomials: number;
  /** The bound collection's provenance, e.g. "Φ_cone(W, A = 812)" —
   *  Collection.describe() with the derived cutoffs frozen in. */
  population: string;
  ms: number;
}

export type WorkerMessage = ChunkMessage | DoneMessage;
