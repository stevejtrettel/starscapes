/**
 * Device-neutral view gestures. Every way of moving the view — mouse drag,
 * touch drag, two-finger pinch, mouse wheel, trackpad pinch — reduces to
 * ONE normalized event: a scale about a screen anchor (as it was BEFORE the
 * event), then a screen translation. The camera side applies it in exactly
 * that order (camera.ts `applyViewGesture`), which makes the pinch
 * invariant exact: the world point under the fingers' midpoint stays under
 * it through every step.
 *
 * The pointer tracker is PURE — pointer ids and CSS-pixel coordinates in,
 * gestures out — so the gesture arithmetic is unit-tested without a
 * browser (test/gestures.test.ts); panZoom.ts is the thin DOM adapter
 * that feeds it. Rules:
 *
 *   1 active pointer   → pan by its motion.
 *   2 active pointers  → pinch: scale = separation ratio, anchored at the
 *                        previous midpoint, translated by the midpoint's
 *                        motion.
 *   3+ active pointers → the two OLDEST form the pinch pair; extra fingers
 *                        are tracked but move nothing. Lifting a pair
 *                        member promotes the next-oldest with no jump
 *                        (each move is measured against that pointer's own
 *                        previous position, never a stale pair reference).
 */

export interface ViewGesture {
  /** Scale factor about (aboutX, aboutY); 1 = pure pan. */
  readonly scale: number;
  /** Screen anchor of the scale, CSS px, in the PRE-gesture frame. */
  readonly aboutX: number;
  readonly aboutY: number;
  /** Screen translation applied after the scale, CSS px. */
  readonly dx: number;
  readonly dy: number;
}

export interface PointerTracker {
  down(id: number, x: number, y: number): void;
  /** Returns the gesture this movement produces, or null (unknown pointer,
   *  or a finger beyond the active pair). */
  move(id: number, x: number, y: number): ViewGesture | null;
  /** Pointer up or cancel — both just leave the gesture. */
  lift(id: number): void;
  /** Active pointer count (tests, debugging). */
  readonly active: number;
}

export function createPointerTracker(): PointerTracker {
  // Insertion order IS pointer age (Map contract) — the pair is the first two.
  const pointers = new Map<number, { x: number; y: number }>();

  return {
    get active() {
      return pointers.size;
    },
    down(id, x, y) {
      pointers.set(id, { x, y });
    },
    lift(id) {
      pointers.delete(id);
    },
    move(id, x, y) {
      const prev = pointers.get(id);
      if (!prev) return null; // hover / unknown pointer
      const gesture = gestureFor(pointers, id, prev, x, y);
      prev.x = x;
      prev.y = y;
      return gesture;
    },
  };
}

function gestureFor(
  pointers: Map<number, { x: number; y: number }>,
  id: number, prev: { x: number; y: number }, x: number, y: number,
): ViewGesture | null {
  if (pointers.size === 1) {
    return { scale: 1, aboutX: x, aboutY: y, dx: x - prev.x, dy: y - prev.y };
  }
  // The pinch pair: the two oldest pointers. A move by any other finger
  // updates its position (above) but produces no gesture.
  let first: number | undefined;
  let second: number | undefined;
  for (const key of pointers.keys()) {
    if (first === undefined) first = key;
    else if (second === undefined) second = key;
    else break;
  }
  if (id !== first && id !== second) return null;
  const other = pointers.get(id === first ? second! : first!)!;

  const prevDist = Math.hypot(prev.x - other.x, prev.y - other.y);
  const nowDist = Math.hypot(x - other.x, y - other.y);
  return {
    scale: prevDist > 0 && nowDist > 0 ? nowDist / prevDist : 1,
    aboutX: (prev.x + other.x) / 2, // the PREVIOUS midpoint — exactness lives here
    aboutY: (prev.y + other.y) / 2,
    dx: (x - prev.x) / 2, // the midpoint's motion (the other finger held still this event)
    dy: (y - prev.y) / 2,
  };
}

/**
 * Wheel → gesture: zoom about the cursor. Plain wheel keeps the house
 * sensitivity; `ctrlKey` marks a trackpad pinch (browsers deliver it as a
 * ctrl-wheel) or a deliberate ctrl+scroll — both get the finer factor the
 * gesture's small deltas expect.
 */
export function wheelGesture(deltaY: number, ctrlKey: boolean, x: number, y: number): ViewGesture {
  const sensitivity = ctrlKey ? 0.01 : 0.0015;
  return { scale: Math.exp(-deltaY * sensitivity), aboutX: x, aboutY: y, dx: 0, dy: 0 };
}
