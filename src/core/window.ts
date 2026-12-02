/**
 * The window and the view: the two pieces of view geometry every layer
 * shares — collections march the window, rasters map it to pixels; the
 * view is the serializable camera. Plain immutable data.
 */

/** A window on ℂ: left/top corner plus world extents. */
export interface Window {
  left: number;
  top: number;
  worldW: number;
  worldH: number;
}

/**
 * The serializable camera: center of the window in ℂ plus vertical world
 * extent; width follows the output's aspect. ONE type for the live explorer
 * (live/camera.ts aliases it) and the offline renderer — the explore →
 * print save handshake is copying this value into a print script.
 */
export interface View {
  readonly centerRe: number;
  readonly centerIm: number;
  /** Vertical extent of the window in world units. */
  readonly height: number;
}

/** The window a view spans at the given aspect ratio (width / height). */
export function windowOf(view: View, aspect: number): Window {
  const worldW = view.height * aspect;
  return {
    left: view.centerRe - worldW / 2,
    top: view.centerIm + view.height / 2,
    worldW,
    worldH: view.height,
  };
}

/** Fatten a window by `pad` on every side, so dots centered just outside
 *  the view still get drawn. */
export function fattenWindow(w: Window, pad: number): Window {
  return {
    left: w.left - pad,
    top: w.top + pad,
    worldW: w.worldW + 2 * pad,
    worldH: w.worldH + 2 * pad,
  };
}
