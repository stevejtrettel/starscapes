/**
 * View gestures (gestures.ts + camera.ts applyViewGesture): the pure
 * gesture kernel against the invariants that make controls feel right on
 * every device — drag tracks the finger exactly, pinch scales by the
 * separation ratio and keeps the world point under the fingers' midpoint
 * EXACTLY under it, lifting fingers never jumps the view, and extra
 * fingers move nothing. Property style, seeded LCG (conventions.md).
 */
import { describe, expect, it } from "vitest";
import { applyViewGesture, type Camera, pixelToWorld } from "../src/live/camera.ts";
import { createPointerTracker, type ViewGesture, wheelGesture } from "../src/live/gestures.ts";

const W = 800;
const H = 600;
const CAM: Camera = { centerRe: 0.25, centerIm: 1.1, height: 2.6 };

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe("one pointer: drag pans, the world point stays under the finger", () => {
  it("emits the finger's motion as a pure pan", () => {
    const t = createPointerTracker();
    t.down(1, 100, 200);
    const g = t.move(1, 130, 180);
    expect(g).toEqual({ scale: 1, aboutX: 130, aboutY: 180, dx: 30, dy: -20 });
  });

  it("world-under-finger is invariant through a random drag path", () => {
    const t = createPointerTracker();
    const rand = lcg(1);
    let x = 400;
    let y = 300;
    let cam = CAM;
    const held = pixelToWorld(cam, x, y, W, H);
    t.down(7, x, y);
    for (let i = 0; i < 50; i++) {
      x += Math.floor(rand() * 41) - 20;
      y += Math.floor(rand() * 41) - 20;
      cam = applyViewGesture(cam, t.move(7, x, y)!, W, H);
      const now = pixelToWorld(cam, x, y, W, H);
      expect(now.re).toBeCloseTo(held.re, 12);
      expect(now.im).toBeCloseTo(held.im, 12);
    }
  });

  it("a move for an unknown pointer (hover) produces nothing", () => {
    const t = createPointerTracker();
    expect(t.move(9, 10, 10)).toBeNull();
  });
});

describe("two pointers: pinch", () => {
  it("scale = separation ratio, anchored at the previous midpoint", () => {
    const t = createPointerTracker();
    t.down(1, 100, 300);
    t.down(2, 300, 300);
    const g = t.move(2, 500, 300)!; // separation 200 → 400
    expect(g.scale).toBe(2);
    expect(g.aboutX).toBe(200); // previous midpoint
    expect(g.aboutY).toBe(300);
    expect(g.dx).toBe(100); // midpoint moved half the finger's motion
    expect(g.dy).toBe(0);
  });

  it("the world point under the midpoint tracks it EXACTLY, and height scales by 1/ratio", () => {
    const t = createPointerTracker();
    const rand = lcg(20260706);
    const fingers = { 1: { x: 250, y: 260 }, 2: { x: 480, y: 400 } };
    let cam = CAM;
    t.down(1, fingers[1].x, fingers[1].y);
    t.down(2, fingers[2].x, fingers[2].y);
    for (let i = 0; i < 80; i++) {
      const id = rand() < 0.5 ? 1 : 2;
      const f = fingers[id];
      const other = fingers[id === 1 ? 2 : 1];
      const prev = { ...f };
      f.x += Math.floor(rand() * 31) - 15;
      f.y += Math.floor(rand() * 31) - 15;

      const prevMid = { x: (prev.x + other.x) / 2, y: (prev.y + other.y) / 2 };
      const heldWorld = pixelToWorld(cam, prevMid.x, prevMid.y, W, H);
      const prevDist = Math.hypot(prev.x - other.x, prev.y - other.y);
      const nowDist = Math.hypot(f.x - other.x, f.y - other.y);
      const heightBefore = cam.height;

      const g = t.move(id, f.x, f.y)!;
      cam = applyViewGesture(cam, g, W, H);

      const nowMid = { x: (f.x + other.x) / 2, y: (f.y + other.y) / 2 };
      const nowWorld = pixelToWorld(cam, nowMid.x, nowMid.y, W, H);
      expect(nowWorld.re).toBeCloseTo(heldWorld.re, 12);
      expect(nowWorld.im).toBeCloseTo(heldWorld.im, 12);
      expect(cam.height).toBeCloseTo(heightBefore * (prevDist / nowDist), 12);
    }
  });

  it("coincident fingers cannot explode the scale", () => {
    const t = createPointerTracker();
    t.down(1, 100, 100);
    t.down(2, 100, 100); // zero separation
    const g = t.move(2, 140, 100)!;
    expect(g.scale).toBe(1); // guarded: no division by zero
  });
});

describe("gesture transitions never jump", () => {
  it("lifting one of two fingers continues as a clean pan", () => {
    const t = createPointerTracker();
    t.down(1, 100, 100);
    t.down(2, 300, 100);
    t.move(2, 320, 100);
    t.lift(1);
    const g = t.move(2, 330, 110)!;
    // A pan measured from finger 2's OWN last position — not the stale pair.
    expect(g).toEqual({ scale: 1, aboutX: 330, aboutY: 110, dx: 10, dy: 10 });
  });

  it("a third finger moves nothing; it inherits the pinch when a pair member lifts", () => {
    const t = createPointerTracker();
    t.down(1, 100, 100);
    t.down(2, 300, 100);
    t.down(3, 200, 400);
    expect(t.move(3, 250, 450)).toBeNull(); // extra finger: tracked, inert
    t.lift(1); // pair is now (2, 3)
    const g = t.move(3, 250, 500)!;
    expect(g.scale).not.toBe(1); // it pinches against finger 2 …
    expect(g.aboutX).toBe((300 + 250) / 2); // … from its OWN previous position: no jump
    expect(g.aboutY).toBe((100 + 450) / 2);
  });
});

describe("wheel gestures", () => {
  it("plain wheel ≡ the house zoomAt about the cursor", () => {
    const g = wheelGesture(-120, false, 333, 444);
    expect(g).toEqual({ scale: Math.exp(120 * 0.0015), aboutX: 333, aboutY: 444, dx: 0, dy: 0 });
    // dx = dy = 0 ⇒ applyViewGesture reduces to zoomAt: the cursor's world
    // point is fixed.
    const cam = applyViewGesture(CAM, g, W, H);
    const before = pixelToWorld(CAM, 333, 444, W, H);
    const after = pixelToWorld(cam, 333, 444, W, H);
    expect(after.re).toBeCloseTo(before.re, 12);
    expect(after.im).toBeCloseTo(before.im, 12);
  });

  it("a ctrl-wheel (trackpad pinch) gets the finer sensitivity", () => {
    expect(wheelGesture(-50, true, 0, 0).scale).toBe(Math.exp(50 * 0.01));
  });
});

describe("applyViewGesture degenerate forms", () => {
  it("scale 1 with zero delta is the identity", () => {
    const g: ViewGesture = { scale: 1, aboutX: 10, aboutY: 10, dx: 0, dy: 0 };
    expect(applyViewGesture(CAM, g, W, H)).toEqual(CAM);
  });
});
