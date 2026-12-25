/** A rectangle in world pixels. */
export interface Rect { x: number; y: number; w: number; h: number }

export interface TagRequest {
  id: number;
  /** The dashed box the tag belongs to. */
  box: Rect;
  /** The tag with the higher value gets its place first. */
  severity: number;
  wild: boolean;
}
export interface PlacedTag { id: number; x: number; y: number; wild: boolean }

export const TAG = { w: 34, h: 14 } as const;

/** Moves a floating number off everything in `taken`: up first, then to the sides. Null when the crowd leaves no room. */
export function freeSpot(want: Rect, taken: readonly Rect[]): Rect | null {
  for (const [dx, dy] of [[0, 0], [0, -11], [0, 11], [22, 0], [-22, 0], [22, -11], [-22, -11], [0, -22], [0, 22], [44, 0], [-44, 0], [44, -11], [-44, -11], [0, -33]]) {
    const r = { ...want, x: want.x + dx, y: want.y + dy };
    if (taken.every((t) => overlap(r, t) === 0)) return r;
  }
  return null;
}

/** Closest place, in growing rings around the wanted one, that touches nothing in `taken`. Null when there is none nearby. */
export function clearSpot(want: Rect, taken: readonly Rect[]): Rect | null {
  for (let ring = 0; ring <= 8; ring++) for (let i = 0; i < (ring ? 16 : 1); i++) {
    // Upwards first, then alternately to both sides.
    const a = -Math.PI / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8);
    const r = { ...want, x: Math.round(want.x + Math.cos(a) * ring * 20), y: Math.round(want.y + Math.sin(a) * ring * 14) };
    if (taken.every((t) => overlap(r, t) === 0)) return r;
  }
  return null;
}

export const overlap = (a: Rect, b: Rect): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** Places around a box, best first: below, above, then beside it. */
function spots({ x, y, w, h }: Rect): [number, number][] {
  const left = x, right = x + w - TAG.w, low = y + h, high = y - TAG.h;
  return [
    [left, low], [right, low], [left, high], [right, high],
    [x + w, y + h - TAG.h], [x - TAG.w, y + h - TAG.h], [x + w, y], [x - TAG.w, y],
  ];
}

/**
 * Finds a place for every status tag. Tags never overlap each other or a bar; among the free places the one
 * that hides the least of any unit wins. A tag without a free place is left out, so the most severe ones remain.
 */
export function layoutTags(requests: readonly TagRequest[], bars: readonly Rect[], bodies: readonly Rect[]): PlacedTag[] {
  const out: PlacedTag[] = [], taken: Rect[] = [...bars];
  for (const r of [...requests].sort((a, b) => b.severity - a.severity || a.id - b.id)) {
    let best: Rect | null = null, cover = Infinity;
    for (const [x, y] of spots(r.box)) {
      const t = { x, y, ...TAG };
      if (taken.some((k) => overlap(k, t) > 0)) continue;
      const c = bodies.reduce((s, b) => s + overlap(b, t), 0);
      if (c < cover) { cover = c; best = t; }
    }
    if (!best) continue;
    taken.push(best);
    out.push({ id: r.id, x: best.x, y: best.y, wild: r.wild });
  }
  return out;
}
