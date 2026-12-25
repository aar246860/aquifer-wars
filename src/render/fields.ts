/** Pure geometry behind the two factions' ground projections. No canvas in here, so it can be unit tested. */
export type Pt = [number, number];

/**
 * Flow net of a well and its image well at (+a, 0) and (-a, 0), from bipolar coordinates.
 * Lines of constant sigma are streamlines (arcs through both wells), lines of constant tau are
 * equipotentials (circles around either well). The boundary itself is the equipotential tau = 0.
 */
export const bipolar = (a: number, sigma: number, tau: number): Pt => {
  const d = Math.cosh(tau) - Math.cos(sigma);
  return [(a * Math.sinh(tau)) / d, (a * Math.sin(sigma)) / d];
};

export interface FlowNet { stream: Pt[][]; equip: Pt[][] }

export function flowNet(a: number, reach: number, lines = 14): FlowNet {
  const cut = (pts: Pt[]): Pt[][] => {
    const out: Pt[][] = [];
    let run: Pt[] = [];
    for (const p of pts) {
      if (Math.hypot(p[0], p[1]) <= reach) run.push(p);
      else { if (run.length > 1) out.push(run); run = []; }
    }
    if (run.length > 1) out.push(run);
    return out;
  };
  const stream: Pt[][] = [], equip: Pt[][] = [];
  for (let i = 0; i < lines; i++) {
    const sigma = ((i + 0.5) / lines) * Math.PI * 2;
    // From the real well (+) to its image (-): the direction the water runs.
    stream.push(...cut(Array.from({ length: 281 }, (_, k) => bipolar(a, sigma, 3.4 - (k / 280) * 6.8))));
  }
  for (const tau of [0.45, 0.9, 1.4, 2, 2.7]) {
    for (const s of [tau, -tau]) {
      equip.push(...cut(Array.from({ length: 241 }, (_, k) => bipolar(a, 0.0001 + (k / 240) * (Math.PI * 2 - 0.0002), s))));
    }
  }
  return { stream, equip };
}

export interface Cell { x: number; y: number; s: number }
/** Something the mesh adapts to: cells within `reach` exist, and they get finer towards the point. */
export interface Focus { x: number; y: number; reach: number }

export const COARSE = 64, FINE = 8;
/** A cell splits while a focus is closer than this many of its own widths. */
const GRADING = 1.5;

/** World-aligned quadtree, so meshes of neighbouring rams join into one grid instead of overlapping. */
export function adaptiveMesh(foci: readonly Focus[]): Cell[] {
  const roots = new Set<string>(), out: Cell[] = [];
  const split = (x: number, y: number, s: number): void => {
    const near = Math.min(...foci.map((f) => Math.hypot(Math.max(x - f.x, 0, f.x - x - s), Math.max(y - f.y, 0, f.y - y - s))));
    if (s > FINE && near < s * GRADING) {
      const h = s / 2;
      split(x, y, h); split(x + h, y, h); split(x, y + h, h); split(x + h, y + h, h);
    } else out.push({ x, y, s });
  };
  for (const f of foci) {
    for (let y = Math.floor((f.y - f.reach) / COARSE); y <= (f.y + f.reach) / COARSE; y++) {
      for (let x = Math.floor((f.x - f.reach) / COARSE); x <= (f.x + f.reach) / COARSE; x++) {
        if (Math.hypot((x + 0.5) * COARSE - f.x, (y + 0.5) * COARSE - f.y) > f.reach || roots.has(`${x},${y}`)) continue;
        roots.add(`${x},${y}`);
        split(x * COARSE, y * COARSE, COARSE);
      }
    }
  }
  return out;
}

/** Grid nodes a siege pulse jumps through, from the ram to the target. */
export function pulseNodes(x0: number, y0: number, x1: number, y1: number, step = 26, grid = 16): Pt[] {
  const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / step));
  const steep = Math.abs(y1 - y0) > Math.abs(x1 - x0);
  const out: Pt[] = [[x0, y0]];
  for (let i = 1; i < n; i++) {
    const zig = i % 2 ? grid / 2 : -grid / 2;
    const snap = (v: number): number => Math.round(v / grid) * grid;
    out.push([snap(x0 + ((x1 - x0) * i) / n + (steep ? zig : 0)), snap(y0 + ((y1 - y0) * i) / n + (steep ? 0 : zig))]);
  }
  out.push([x1, y1]);
  return out;
}
