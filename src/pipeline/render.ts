/**
 * The pure offline renderer: view + image + picture → developed pixels.
 * Builds the ViewInfo, calls the picture ONCE, then runs collect → solve →
 * draw → deposit → develop. Node-free — the print harness (print.ts) owns
 * files, clocks, and logging; comparison harnesses (render-diff, cap-off)
 * call this directly for raw buffers.
 */
import type { ColoringRule } from "../core/coloring.ts";
import { runScene } from "../core/drawPass.ts";
import { type Picture, viewInfoFor } from "../core/scene.ts";
import type { View } from "../core/window.ts";
import { createRaster, depositDisk, develop, type Raster } from "../render/raster.ts";

/** The serializable camera (core/window.ts) — one type for live and print. */
export type { View };

export interface ImageSpec {
  width: number;
  height?: number;
  compositing: "additive" | "opaque";
  supersample?: number;
}

export interface RenderResult {
  rgb: Uint8ClampedArray;
  width: number;
  height: number;
  stats: {
    polynomials: number;
    roots: number;
    drawn: number;
    /** Φ's frozen provenance — Collection.describe(). */
    population: string;
  };
  /** Derived from scene.legend's declared structure, when present. */
  legend?: string;
}

/** A legend line from a coloring rule's declared structure — the
 *  describe() philosophy applied to color (design.md, coloring rules). */
export function legendOf(rule: ColoringRule): string | undefined {
  if (rule.classes && rule.palette) {
    return rule.classes
      .map((name, k) => {
        const [r, g, b] = rule.palette![k];
        return `${name} = rgb(${r}, ${g}, ${b})`;
      })
      .join(" · ");
  }
  if (rule.scalar) {
    const { label, domain, transform } = rule.scalar;
    return `${label}: ${domain[0]} → ${domain[1]} (${transform})`;
  }
  return undefined;
}

export function render(view: View, image: ImageSpec, picture: Picture): RenderResult {
  const width = image.width;
  const imgHeight = image.height ?? width;
  const ss = image.supersample ?? 2;
  const raster: Raster = createRaster(width, imgHeight, image.compositing, ss);

  const info = viewInfoFor(view, width, imgHeight);
  // World window → supersampled pixel coordinates.
  const { left, top } = info.window;
  const pxPerWorld = (imgHeight * ss) / view.height;

  const scene = picture(info);
  let drawn = 0;
  const { polynomials, roots } = runScene(scene, (re, im, rWorld, r, g, b) => {
    depositDisk(raster, (re - left) * pxPerWorld, (top - im) * pxPerWorld, rWorld * pxPerWorld, r, g, b);
    drawn++;
  });

  const legend = scene.legend ? legendOf(scene.legend) : undefined;
  return {
    rgb: develop(raster),
    width,
    height: imgHeight,
    stats: { polynomials, roots, drawn, population: scene.collection.describe() },
    ...(legend !== undefined ? { legend } : {}),
  };
}
