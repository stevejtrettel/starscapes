/**
 * House style for gallery demos (stevejtrettel.site): the site's palette and
 * type, a title block, and one pill bar for controls, so every gallery demo
 * reads as one collection.
 *
 * Copied from threejs-demos/demos/_gallery/house.ts (itself from
 * elliptic-curve-viz). This repo renders with raw WebGL2, so the three.js
 * parts (Stage, lattice texture, materials) are dropped and the OKLCH ink
 * returns plain linear-free sRGB triples for the instance buffer.
 */

export type Look = "paper" | "dark";

export const lookFromUrl = (): Look =>
  new URLSearchParams(location.search).get("look") === "dark" ? "dark" : "paper";

const PALETTE = {
  paper: { bg: "#f7f5f0", ink: "#2c2c2c", secondary: "#6b6b6b", accent: "#3d5a80", border: "#ddd9d2", card: "rgba(247,245,240,0.8)", onAccent: "#fff" },
  dark: { bg: "#1e1d1b", ink: "#d5d3cf", secondary: "#9a9894", accent: "#7a9abb", border: "#383735", card: "rgba(30,29,27,0.72)", onAccent: "#1e1d1b" },
};

export const palette = (look: Look) => PALETTE[look];

/** Fonts, base CSS, and the shared component classes (.g-title, .g-bar, .g-chip, …). */
export function installHouseStyle(look: Look): void {
  const p = palette(look);
  const fonts = document.createElement("link");
  fonts.rel = "stylesheet";
  fonts.href = "https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,500;1,400&family=IBM+Plex+Sans:wght@400;500&display=swap";
  document.head.appendChild(fonts);

  const css = document.createElement("style");
  css.textContent = `
    html, body { height: 100%; }
    body { margin: 0; overflow: hidden; background: ${p.bg}; }
    .g-title { position: fixed; left: 28px; top: 24px; color: ${p.ink}; pointer-events: none; }
    .g-title h1 { margin: 0; font: 500 22px/1.2 'EB Garamond', Georgia, serif; letter-spacing: 0.01em; }
    .g-title p { margin: 4px 0 0; font: italic 16px/1.35 'EB Garamond', Georgia, serif; color: ${p.secondary}; max-width: 32ch; }
    .g-card { background: ${p.card}; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); border: 1px solid ${p.border}; }
    .g-bar { position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%);
      display: flex; align-items: center; gap: 14px; padding: 8px 14px; border-radius: 999px;
      font: 400 13px/1 'IBM Plex Sans', 'Helvetica Neue', sans-serif; color: ${p.ink}; }
    .g-chip { border: 0; background: none; font: inherit; color: ${p.secondary}; padding: 6px 10px; border-radius: 999px; cursor: pointer; white-space: nowrap; }
    .g-chip.on { color: ${p.onAccent}; background: ${p.accent}; }
    .g-sep { width: 1px; height: 18px; background: ${p.border}; }
    .g-label { color: ${p.secondary}; font-size: 12px; }
    .g-readout { font: italic 17px/1.3 'EB Garamond', Georgia, serif; color: ${p.ink}; }
    @media (max-width: 640px) {
      .g-bar { flex-wrap: wrap; justify-content: center; border-radius: 16px; width: calc(100% - 32px); box-sizing: border-box; bottom: 16px; }
      .g-title { left: 16px; top: 16px; } }
  `;
  document.head.appendChild(css);
}

export function addTitle(title: string, caption: string): void {
  const el = document.createElement("div");
  el.className = "g-title";
  const h = document.createElement("h1");
  h.textContent = title;
  const c = document.createElement("p");
  c.textContent = caption;
  el.append(h, c);
  document.body.appendChild(el);
}

/** The bottom pill bar; append controls to it. */
export function addBar(): HTMLDivElement {
  const bar = document.createElement("div");
  bar.className = "g-bar g-card";
  document.body.appendChild(bar);
  return bar;
}

/** Narrow (phone) viewport? */
export const isNarrow = (): boolean => window.innerWidth < 640;

/** A pill-bar chip group; returns a setter for the active index. */
export function addChips(bar: HTMLElement, labels: string[], active: number, onPick: (i: number) => void): (i: number) => void {
  const chips = labels.map((label, i) => {
    const b = document.createElement("button");
    b.className = `g-chip${i === active ? " on" : ""}`;
    b.textContent = label;
    b.addEventListener("click", () => {
      set(i);
      onPick(i);
    });
    bar.appendChild(b);
    return b;
  });
  const set = (i: number): void => chips.forEach((c, j) => c.classList.toggle("on", i === j));
  return set;
}

export function addSep(bar: HTMLElement): void {
  const s = document.createElement("span");
  s.className = "g-sep";
  bar.appendChild(s);
}

/**
 * An OKLCH ink as gamma-encoded sRGB in [0, 1] (what a plain WebGL canvas
 * shows as-is). Out-of-gamut channels are clamped. Safe in a worker.
 */
export function oklchRgb(L: number, C: number, h: number, out: Float64Array | number[] = [0, 0, 0]): Float64Array | number[] {
  const hr = (h * Math.PI) / 180;
  const a = C * Math.cos(hr);
  const b = C * Math.sin(hr);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const enc = (x: number): number => {
    const c = Math.min(1, Math.max(0, x));
    return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  };
  out[0] = enc(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
  out[1] = enc(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
  out[2] = enc(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
  return out;
}

export const oklchCss = (L: number, C: number, h: number): string => `oklch(${L} ${C} ${h})`;
