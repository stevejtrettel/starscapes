/**
 * The render worker's half of a live demo: on each request, build the
 * ViewInfo, call the demo's picture, then collect → solve → draw → ship
 * anchor-relative instance chunks. Jobs run to completion: the constant-ink
 * law holds populations flat (~tens of thousands of dots at every zoom), so
 * every job is milliseconds-scale and supersession BETWEEN jobs is all the
 * cancellation the instrument needs — requests that queued up while a job
 * ran are coalesced to the newest (see onmessage), so a fast drag never
 * renders stale intermediate cameras.
 */
import { DEFAULT_BATCH_CAPACITY } from "../core/collections/types.ts";
import { runScene } from "../core/drawPass.ts";
import { type Scene, type ViewInfo, viewInfoFor } from "../core/scene.ts";
import { type ChunkMessage, type DoneMessage, FLOATS_PER_INSTANCE, type RenderRequest } from "./protocol.ts";

/** A live picture may read demo params (plain data crossing the protocol);
 *  a params-less Picture fits — the extra argument is simply unread. */
export type LivePicture = (view: ViewInfo, params: unknown) => Scene;

export function runRenderLoop(picture: LivePicture): void {
  let pending: RenderRequest | null = null;

  // renderJob is synchronous, so messages can only be handled between jobs.
  // Rendering on a zero timeout (a task scheduled BEHIND the queued
  // messages) lets every waiting request overwrite `pending` first — only
  // the newest camera renders; the stale ones are never solved at all.
  self.onmessage = (e: MessageEvent<RenderRequest>) => {
    const scheduled = pending !== null;
    pending = e.data;
    if (!scheduled) setTimeout(run, 0);
  };

  function run(): void {
    const job = pending;
    pending = null;
    if (job) renderJob(job);
  }

  function renderJob(job: RenderRequest): void {
    const t0 = performance.now();
    const { view } = job;
    // Instance positions are RELATIVE to the view center (protocol.ts): an
    // absolute float32 coordinate quantizes at ~|z|·6e-8, visible jitter at
    // deep zoom; the offset survives the cast because it is window-sized.
    const anchorRe = view.centerRe;
    const anchorIm = view.centerIm;

    const scene = picture(viewInfoFor(view, job.viewportW, job.viewportH), job.params);

    // Dots stream out in fixed-size transferable chunks; each transfer
    // gives the buffer away, so a fresh one is allocated per chunk.
    const CHUNK = DEFAULT_BATCH_CAPACITY;
    let instances = new Float32Array(CHUNK * FLOATS_PER_INSTANCE);
    let n = 0;
    const flush = (): void => {
      if (n === 0) return;
      const msg: ChunkMessage = {
        type: "chunk",
        generation: job.generation,
        instances: instances.subarray(0, n * FLOATS_PER_INSTANCE),
        count: n,
      };
      self.postMessage(msg, { transfer: [instances.buffer] });
      instances = new Float32Array(CHUNK * FLOATS_PER_INSTANCE);
      n = 0;
    };

    const { polynomials } = runScene(scene, (re, im, rWorld, r, g, b) => {
      const o = n * FLOATS_PER_INSTANCE;
      instances[o] = re - anchorRe;
      instances[o + 1] = im - anchorIm;
      instances[o + 2] = rWorld;
      instances[o + 3] = r;
      instances[o + 4] = g;
      instances[o + 5] = b;
      n++;
      if (n === CHUNK) flush();
    });
    flush();

    const done: DoneMessage = {
      type: "done",
      generation: job.generation,
      polynomials,
      population: scene.collection.describe(),
      ms: performance.now() - t0,
    };
    self.postMessage(done);
  }
}
