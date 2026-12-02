/**
 * The DOM adapter for view controls — the ONLY layer that touches events.
 * Pointer Events (one code path for mouse, touch, pen) feed the pure
 * gesture tracker (gestures.ts); each resulting ViewGesture is applied to
 * the camera by pure math (camera.ts `applyViewGesture`). The caller owns
 * the camera — this part just turns input into camera updates.
 *
 * Cross-device notes, all handled here:
 * - `touch-action: none` — the canvas owns every touch gesture (otherwise
 *   the browser eats the pinch for page zoom and the drag for scrolling);
 *   demo pages also carry the mobile viewport meta.
 * - Pointer capture — a drag keeps working when it leaves the canvas.
 * - Secondary mouse buttons don't drag (the context menu stays usable).
 * - Trackpad pinch arrives as a ctrl-wheel; wheelGesture gives it its own
 *   sensitivity, and preventDefault stops browser page-zoom.
 */

import type { Camera } from "./camera.ts";
import { applyViewGesture } from "./camera.ts";
import { createPointerTracker, type ViewGesture, wheelGesture } from "./gestures.ts";

export function attachPanZoom(
  canvas: HTMLCanvasElement,
  getCamera: () => Camera,
  setCamera: (next: Camera) => void,
): void {
  canvas.style.touchAction = "none";
  const tracker = createPointerTracker();

  const apply = (g: ViewGesture | null): void => {
    if (g) setCamera(applyViewGesture(getCamera(), g, canvas.clientWidth, canvas.clientHeight));
  };
  const posOf = (e: PointerEvent): { x: number; y: number } => {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    const p = posOf(e);
    tracker.down(e.pointerId, p.x, p.y);
  });
  canvas.addEventListener("pointermove", (e) => {
    const p = posOf(e);
    apply(tracker.move(e.pointerId, p.x, p.y));
  });
  const lift = (e: PointerEvent): void => tracker.lift(e.pointerId);
  canvas.addEventListener("pointerup", lift);
  canvas.addEventListener("pointercancel", lift);

  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      apply(wheelGesture(e.deltaY, e.ctrlKey, e.offsetX, e.offsetY));
    },
    { passive: false },
  );
}
