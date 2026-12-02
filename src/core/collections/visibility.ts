/**
 * The shared constant of the visibility depth-law derivations
 * (visibleDepthQuadratics, visibleReachMonicCubics): march to ×3 the
 * exactly-visible cutoff so sub-pixel texture survives (labeled heuristic,
 * live-sampling.md §2). It lives beside the depth laws, not in the
 * Collection contract — a collection never sees visibility or sizing
 * (design.md, "The collection model"); only the derived numbers the demo
 * computes from functions like these ever reach a constructor.
 */
export const DUST_FACTOR = 3;
