/**
 * The render worker's request handling (runRenderLoop.ts): requests that
 * queue up while a job runs coalesce to the NEWEST (stale cameras are never
 * solved), sequential requests each render, and chunks obey the protocol's
 * instance layout. The worker global is stubbed; the zero-timeout deferral
 * is driven with fake timers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Collection } from "../src/core/collections/types.ts";
import { integerPolynomials } from "../src/core/family/lattice.ts";
import { FLOATS_PER_INSTANCE, type RenderRequest, type WorkerMessage } from "../src/live/protocol.ts";
import { type LivePicture, runRenderLoop } from "../src/live/runRenderLoop.ts";

interface FakeSelf {
  onmessage: ((e: { data: RenderRequest }) => void) | null;
  postMessage(msg: WorkerMessage, opts?: unknown): void;
}

const collection: Collection = {
  family: integerPolynomials({ degree: 2 }),
  describe: () => "Φ_test",
  coverage: "proved",
  collect(onBatch) {
    onBatch(new Float64Array([2, 0, 1]), 1); // x² + 2: conjugate pair ±i√2
    return 1;
  },
};

const picture: LivePicture = () => ({
  collection,
  draw(poly, dot) {
    for (const root of poly.roots) {
      if (root.im > 0) dot(root, 0.1, 0, 0, 0);
    }
  },
});

const request = (generation: number): RenderRequest => ({
  type: "render",
  generation,
  view: { centerRe: 0, centerIm: 1, height: 2 },
  viewportW: 100,
  viewportH: 100,
});

describe("runRenderLoop", () => {
  let posted: WorkerMessage[];
  let self: FakeSelf;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    posted = [];
    self = {
      onmessage: null,
      postMessage: (msg) => posted.push(msg),
    };
    (globalThis as { self?: FakeSelf }).self = self;
    runRenderLoop(picture);
  });

  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as { self?: FakeSelf }).self;
  });

  const dones = () => posted.filter((m) => m.type === "done");

  it("coalesces requests queued before the job starts: only the newest renders", () => {
    self.onmessage?.({ data: request(1) });
    self.onmessage?.({ data: request(2) });
    self.onmessage?.({ data: request(3) });
    vi.runAllTimers();
    expect(dones().map((d) => d.generation)).toEqual([3]);
  });

  it("renders sequential requests one each", () => {
    self.onmessage?.({ data: request(1) });
    vi.runAllTimers();
    self.onmessage?.({ data: request(2) });
    vi.runAllTimers();
    expect(dones().map((d) => d.generation)).toEqual([1, 2]);
  });

  it("ships well-formed chunks tagged with their generation", () => {
    self.onmessage?.({ data: request(7) });
    vi.runAllTimers();
    const chunks = posted.filter((m) => m.type === "chunk");
    expect(chunks.length).toBeGreaterThan(0);
    for (const chunk of chunks) {
      expect(chunk.generation).toBe(7);
      expect(chunk.instances.length).toBe(chunk.count * FLOATS_PER_INSTANCE);
    }
    // One UHP root drawn: exactly one instance in total.
    expect(chunks.reduce((n, c) => n + c.count, 0)).toBe(1);
  });
});
