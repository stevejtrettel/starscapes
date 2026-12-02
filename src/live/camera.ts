/**
 * The explorer camera IS the offline View — one serializable core type
 * (core/window.ts), so the explore → print handshake is copying a value,
 * never translating one. This file adds the pure interaction functions.
 */
import type { View } from "../core/window.ts";
import type { ViewGesture } from "./gestures.ts";

export type Camera = View;

/** World units per CSS pixel at the current viewport height. */
export function worldPerPixel(camera: Camera, viewportH: number): number {
  return camera.height / viewportH;
}

/** Screen pixel (origin top-left, y down) → point of ℂ. */
export function pixelToWorld(
  camera: Camera, px: number, py: number, viewportW: number, viewportH: number,
): { re: number; im: number } {
  const w = worldPerPixel(camera, viewportH);
  return {
    re: camera.centerRe + (px - viewportW / 2) * w,
    im: camera.centerIm - (py - viewportH / 2) * w,
  };
}

/** Drag by (dxPx, dyPx) screen pixels: the picture follows the cursor. */
export function pan(
  camera: Camera, dxPx: number, dyPx: number, viewportH: number,
): Camera {
  const w = worldPerPixel(camera, viewportH);
  return {
    centerRe: camera.centerRe - dxPx * w,
    centerIm: camera.centerIm + dyPx * w,
    height: camera.height,
  };
}

/**
 * Zoom by `factor` (> 1 zooms in) keeping the world point under the cursor
 * fixed — the invariant that makes zooming feel like diving toward a spot.
 */
export function zoomAt(
  camera: Camera, factor: number,
  px: number, py: number, viewportW: number, viewportH: number,
): Camera {
  const anchor = pixelToWorld(camera, px, py, viewportW, viewportH);
  const height = camera.height / factor;
  const w = height / viewportH;
  return {
    centerRe: anchor.re - (px - viewportW / 2) * w,
    centerIm: anchor.im + (py - viewportH / 2) * w,
    height,
  };
}

/**
 * Apply one normalized view gesture (gestures.ts): scale about the anchor
 * as it was BEFORE the gesture, then translate. Zooming at the PRE-gesture
 * anchor is what makes the pinch invariant exact — the world point under
 * the fingers' previous midpoint lands exactly under their new midpoint
 * (test/gestures.test.ts) — while wheel gestures (dx = dy = 0) reduce to
 * plain zoomAt and drags (scale = 1) to plain pan.
 */
export function applyViewGesture(
  camera: Camera, g: ViewGesture, viewportW: number, viewportH: number,
): Camera {
  const zoomed = g.scale === 1
    ? camera
    : zoomAt(camera, g.scale, g.aboutX, g.aboutY, viewportW, viewportH);
  return g.dx === 0 && g.dy === 0 ? zoomed : pan(zoomed, g.dx, g.dy, viewportH);
}
