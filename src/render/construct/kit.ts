import type { BuildingType, FactionId } from '../../data';

/**
 * What a building site is made of. The four choreographies only say which parts there are and where they stand;
 * the card (`shaders.ts`) and the drawn picture (`flat.ts`) both paint from the same list.
 * Places are px of the world: x to the east, y to the south, z up. The picture of a building has its own flat px, seen from its middle.
 */
export type Color = readonly [number, number, number];
type V3 = readonly [number, number, number];
export type V4 = readonly [number, number, number, number];

export const PART = { piece: 0, ghost: 1, ring: 2, beam: 3, plate: 4, crystal: 5, voxel: 6, fissure: 7, shock: 8, dial: 9 } as const;
/** Numbers of one part: eleven groups of four. */
export const STRIDE = 44;
const TAU = Math.PI * 2, FAR = 1e4;

/** Cut of the picture of a building: page and place there, and where it lies around the middle. */
export interface Cut { page: number; u0: number; v0: number; u1: number; v1: number; x: number; y: number; w: number; h: number }
/** How far the visible picture reaches around the middle of the footprint, px. */
export interface Box { x0: number; y0: number; x1: number; y1: number }

/** Measured on the baked sprites, with whatever moves on them. */
export const BOX: Readonly<Record<BuildingType, Box>> = {
  axiom: { x0: -64, y0: -74, x1: 64, y1: 49 }, darcy: { x0: -51, y0: -84, x1: 51, y1: 45 }, boundary: { x0: -31, y0: -76, x1: 31, y1: 30 }, sanctum: { x0: -48, y0: -63, x1: 48, y1: 45 }, analyticExtractor: { x0: -31, y0: -53, x1: 31, y1: 30 },
  thmFoundry: { x0: -48, y0: -90, x1: 48, y1: 46 }, command: { x0: -63, y0: -80, x1: 63, y1: 46 }, fvm: { x0: -47, y0: -50, x1: 47, y1: 46 }, server: { x0: -32, y0: -50, x1: 32, y1: 30 }, refinery: { x0: -35, y0: -48, x1: 32, y1: 30 },
  proxyPrinter: { x0: -47, y0: -83, x1: 47, y1: 46 }, datalake: { x0: -62, y0: -90, x1: 62, y1: 45 }, orchestrator: { x0: -47, y0: -54, x1: 47, y1: 46 }, featureWell: { x0: -31, y0: -48, x1: 31, y1: 30 }, tokenCache: { x0: -31, y0: -50, x1: 31, y1: 30 },
  prior: { x0: -59, y0: -88, x1: 62, y1: 44 }, assimilator: { x0: -45, y0: -71, x1: 44, y1: 42 }, spawner: { x0: -46, y0: -80, x1: 46, y1: 39 }, variogram: { x0: -29, y0: -63, x1: 29, y1: 27 }, sampler: { x0: -28, y0: -44, x1: 29, y1: 27 },
};

// ---- curves ------------------------------------------------------------------------------------

export const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
export const smooth = (a: number, b: number, v: number): number => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
export const outCubic = (k: number): number => 1 - (1 - clamp(k)) ** 3;
export const inOut = (k: number): number => { const c = clamp(k); return c < 0.5 ? 4 * c ** 3 : 1 - (-2 * c + 2) ** 3 / 2; };
/** Past the goal and back: something that snaps into its place. */
export const outBack = (k: number, over = 1.7): number => { const c = clamp(k) - 1; return 1 + (over + 1) * c ** 3 + over * c ** 2; };
/** Always the same number for the same two, 0-1. */
export const roll = (a: number, b: number): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
/** The same with a bell curve around zero, about -2 to 2. */
export const bell = (a: number, b: number): number => (roll(a, b) + roll(a + 17.3, b) + roll(a, b + 41.9) + roll(a + 5.7, b + 9.1) - 2) * 1.7;

export const scaled = (c: Color, k: number): Color => [c[0] * k, c[1] * k, c[2] * k];
export const mixed = (a: Color, b: Color, k: number): Color => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];

// ---- parts -------------------------------------------------------------------------------------

/** Where a piece of the picture has got to: a flat turn and stretch around a pivot, a way to go, and a height. */
export interface Place { m: V4; px: number; py: number; dx: number; dy: number; z: number }
export const HOME: Place = { m: [1, 0, 0, 1], px: 0, py: 0, dx: 0, dy: 0, z: 0 };
/** Turned by `turn` and squeezed to `slim` along the direction `along`, as a plate that folds up is. */
export function folded(turn: number, along: number, slim: number, wide = 1): V4 {
  const c = Math.cos(along), s = Math.sin(along), a = slim * c * c + wide * s * s, b = (slim - wide) * c * s, d = slim * s * s + wide * c * c, C = Math.cos(turn), S = Math.sin(turn);
  return [C * a - S * b, S * a + C * b, C * b - S * d, S * b + C * d];
}

/** Outline of a piece in the px of its picture. */
export type Shape =
  | { k: 'rect'; x: number; y: number; w: number; h: number }
  /** Three corners, and whether the edges a-c, a-b and b-c lie on the outline. */
  | { k: 'tri'; p: readonly [number, number, number, number, number, number]; edge: readonly [boolean, boolean, boolean] }
  /** Part of a ring around a point: radii, middle angle, half its width. */
  | { k: 'arc'; cx: number; cy: number; r0: number; r1: number; mid: number; half: number };

/** How a piece looks: `crust` hides the finished surface under raw material of a colour, `seam` lights its outline, `gain` its own lamps, `tilt` leans it to the sun. */
export interface Skin { crust: number; tint: Color; seam: Color; gain: number; tilt: number; alpha: number; /** Way of a band of light across the picture, px. */ sheen: number; /** Below this line across the picture the crust is still there, above it is gone; how wide the ring is that draws it. On a whole picture: its own lamps are on below the line. */ sweep: number; wide: number; metal: number; /** Raw material breaks along flat faces: a number of its own for each of them, 0-1; 0 keeps the shape underneath. */ facet: number; /** Brass along its outline, px. */ rim: number }
export const SKIN: Skin = { crust: 0, tint: [0, 0, 0], seam: [0, 0, 0], gain: 1, tilt: 0, alpha: 1, sheen: FAR, sweep: -FAR, wide: 1, metal: 0.45, facet: 0, rim: 0 };

/** List of parts that grows as needed. */
export class Batch {
  data = new Float32Array(STRIDE * 256);
  n = 0;
  clear(): void { this.n = 0; }
  add(kind: number, o: V3, u: V3, v: V3, alpha: number, seed: number, groups: readonly (readonly number[])[]): void {
    let at = this.n++ * STRIDE;
    if (at + STRIDE > this.data.length) { const more = new Float32Array(this.data.length * 2); more.set(this.data); this.data = more; }
    const d = this.data;
    d[at++] = o[0]; d[at++] = o[1]; d[at++] = o[2]; d[at++] = kind;
    d[at++] = u[0]; d[at++] = u[1]; d[at++] = u[2]; d[at++] = alpha;
    d[at++] = v[0]; d[at++] = v[1]; d[at++] = v[2]; d[at++] = seed;
    for (let g = 0; g < 8; g++) for (let i = 0; i < 4; i++) d[at++] = groups[g]?.[i] ?? 0;
  }
}

/** Things in the air and light: the card has them all, the drawn picture some of them. */
export interface Host {
  /** Light on everything around, for this picture. */
  lamp(x: number, y: number, z: number, reach: number, color: Color, power: number): void;
  /** Light that burns out by itself. */
  flash(x: number, y: number, z: number, reach: number, color: Color, power: number, life: number): void;
  /** A bright spot in the air, for this picture. */
  spot(x: number, y: number, size: number, color: Color, a: number): void;
  sparks(x: number, y: number, z: number, angle: number, cone: number, n: number, speed: number, color: Color): void;
  dust(x: number, y: number, z: number, n: number, size: number, vx: number, vy: number, tone: number): void;
  /** One puff of mist, for this picture: age 0-1. */
  mist(x: number, y: number, size: number, age: number, seed: number, color: Color, a: number): void;
  /** A ring of light on the ground. */
  ring(x: number, y: number, from: number, to: number, color: Color, life: number): void;
  splinter(x: number, y: number, vx: number, vy: number, vz: number, color: Color, size: number, square: boolean): void;
  /** A blow that is felt a little. */
  thud(strength: number): void;
}

/** One building site as the choreography sees it. */
export class Site {
  readonly box: Box;
  /** Middle of the footprint and its size. */
  progress = 0;
  /** Seconds since it was finished, or since it was given up; below zero before that. */
  done = -1;
  gone = -1;
  time = 0;
  dt = 0;
  calm = false;
  /** Somebody who builds it, seen just now. */
  hand: readonly [number, number] | null = null;
  /** Things the choreography works out once. */
  plan: unknown = null;
  private readonly starts = new Map<number, number>();
  private readonly fired = new Set<number>();
  private fresh = true;

  constructor(readonly id: number, readonly type: BuildingType, readonly faction: FactionId, readonly x: number, readonly y: number, readonly w: number, readonly h: number) { this.box = BOX[type]; }

  /**
   * Seconds since the work passed `from`, 0-1; below zero before. Everything flies at its own pace once it has been let go, so it also arrives
   * when the work rests. Whatever had been passed when the site came in sight has been there for long.
   */
  since(key: number, from: number): number {
    if (this.progress < from) return -1;
    let at = this.starts.get(key);
    if (at === undefined) { at = this.fresh && this.progress > from + 0.012 ? -1e6 : this.time; this.starts.set(key, at); }
    return this.time - at;
  }
  /** True once, when `since` passes `at`. */
  once(key: number, since: number, at = 0): boolean {
    if (since < at || this.fired.has(key)) return false;
    this.fired.add(key);
    return since < at + 0.3;
  }
  settle(): void { this.fresh = false; }
  /** Back in sight after a while: what has been passed meanwhile has been there for long. */
  resume(): void { this.fresh = true; }
}

/** Where a choreography puts its parts. */
export class Scene {
  /** On the ground, under everybody; and what stands up, in the order of the picture. */
  readonly floor = new Batch();
  readonly body = new Batch();
  constructor(public host: Host) {}

  // ---- the picture of the building ----

  /** A piece of the picture, somewhere. */
  piece(s: Site, cuts: readonly Cut[], shape: Shape, at: Place, look: Partial<Skin> = {}): void {
    const k: Skin = { ...SKIN, ...look }, away = at.z > 0.5 || at.m[0] !== 1 || at.m[3] !== 1 || at.m[1] !== 0 || at.dx !== 0 || at.dy !== 0;
    for (const c of cuts) {
      let o: [number, number], u: [number, number], v: [number, number], mask = 0, edge: V4 = [FAR, FAR, FAR, 0], cx = k.sweep, cy = k.wide;
      if (shape.k === 'tri') {
        const [ax, ay, bx, by, qx, qy] = shape.p, mx = (ax + bx + qx) / 3, my = (ay + by + qy) / 3, twice = Math.abs((bx - ax) * (qy - ay) - (by - ay) * (qx - ax));
        // A hair larger than it is, so that no ground shows between two that are home.
        const grow = away ? 1 : 1 + 1.6 / Math.sqrt(twice + 1), g = (x: number, y: number): [number, number] => [mx + (x - mx) * grow, my + (y - my) * grow], [a, b, q] = [g(ax, ay), g(bx, by), g(qx, qy)];
        if (Math.max(ax, bx, qx) < c.x || Math.min(ax, bx, qx) > c.x + c.w || Math.max(ay, by, qy) < c.y || Math.min(ay, by, qy) > c.y + c.h) continue;
        o = a; u = [b[0] - a[0], b[1] - a[1]]; v = [q[0] - a[0], q[1] - a[1]]; mask = 1;
        edge = [shape.edge[0] ? twice / Math.hypot(v[0], v[1]) : FAR, shape.edge[1] ? twice / Math.hypot(u[0], u[1]) : FAR, shape.edge[2] ? twice / Math.hypot(qx - bx, qy - by) : FAR, 0];
      } else {
        let x0: number, y0: number, x1: number, y1: number;
        if (shape.k === 'rect') { x0 = shape.x; y0 = shape.y; x1 = x0 + shape.w; y1 = y0 + shape.h; } else {
          // Smallest box around the part of the ring.
          x0 = y0 = FAR; x1 = y1 = -FAR;
          const take = (a: number, r: number): void => { const x = shape.cx + Math.cos(a) * r, y = shape.cy + Math.sin(a) * r; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
          for (let i = 0; i <= 12; i++) { const a = shape.mid + ((i / 6) - 1) * shape.half; take(a, shape.r0); take(a, shape.r1 * 1.05); }
          mask = 2; edge = [shape.r0, shape.r1, shape.mid, shape.half]; cx = shape.cx; cy = shape.cy;
          x0--; y0--; x1++; y1++;
        }
        const X0 = Math.max(x0, c.x), Y0 = Math.max(y0, c.y), X1 = Math.min(x1, c.x + c.w), Y1 = Math.min(y1, c.y + c.h);
        if (X1 <= X0 || Y1 <= Y0) continue;
        o = [X0, Y0]; u = [X1 - X0, 0]; v = [0, Y1 - Y0];
        // Edges of the block, not of the cut: how far the corner is from them.
        if (mask === 0 && shape.k === 'rect') edge = [X0 - x0, Y0 - y0, shape.w, shape.h];
      }
      const [a, b, d, e] = at.m, go = (x: number, y: number): [number, number] => [a * (x - at.px) + d * (y - at.py), b * (x - at.px) + e * (y - at.py)], O = go(o[0], o[1]), U = [a * u[0] + d * u[1], b * u[0] + e * u[1]], V = [a * v[0] + d * v[1], b * v[0] + e * v[1]];
      this.body.add(PART.piece, [s.x + at.px + at.dx + O[0], s.y + at.py + at.dy + O[1], at.z], [U[0], U[1], 0], [V[0], V[1], 0], k.alpha, (away ? 1 : 0) + 2 * Math.round(k.rim) + k.facet * 0.99, [[...o, ...u], [...v, c.page, mask], [c.x, c.y, c.w, c.h], [c.u0, c.v0, c.u1, c.v1], [...k.tint, k.tilt], [...k.seam, k.gain], edge, [k.crust, cx, cy, k.sheen]]);
    }
  }
  /** The whole picture at once. */
  whole(s: Site, cuts: readonly Cut[], look: Partial<Skin> = {}, z = 0): void { for (const c of cuts) this.piece(s, [c], { k: 'rect', x: c.x - FAR, y: c.y - FAR, w: FAR * 3, h: FAR * 3 }, { ...HOME, z }, look); }
  /** A pale second picture that has not made up its mind. */
  ghost(s: Site, cuts: readonly Cut[], dx: number, dy: number, size: number, color: Color, light: Color, alpha: number, seed: number, fill = 0.1): void {
    const foot = s.box.y1;
    for (const c of cuts) this.body.add(PART.ghost, [s.x + dx + c.x * size, s.y + dy + foot + (c.y - foot) * size, 0], [c.w * size, 0, 0], [0, c.h * size, 0], alpha, seed, [[c.x, c.y, c.w, 0], [0, c.h, c.page, 0], [c.x, c.y, c.w, c.h], [c.u0, c.v0, c.u1, c.v1], [...color, 0], [...light, 1], [], [fill]]);
  }

  // ---- made things ----

  /** A ring that lies or stands anywhere: two half axes. `side`: only its far (-1) or its near half (1). `arc` 0-1 of it from the angle `from`. Notches point inwards. */
  ring(to: Batch, mid: V3, a: V3, b: V3, o: { wide: number; from?: number; arc?: number; side?: number; notches?: number; long?: number; thick?: number; inlay?: number; lit?: number; color: Color; metal?: number; glow?: Color; alpha?: number }): void {
    const A = Math.hypot(...a), B = Math.hypot(...b);
    if (A < 0.5 || B < 0.5) return;
    to.add(PART.ring, [mid[0] - a[0] - b[0], mid[1] - a[1] - b[1], mid[2] - a[2] - b[2]], [a[0] * 2, a[1] * 2, a[2] * 2], [b[0] * 2, b[1] * 2, b[2] * 2], o.alpha ?? 1, 0, [[o.wide / Math.max(A, B), o.from ?? 0, o.arc ?? 1, o.side ?? 0], [o.notches ?? 0, (o.long ?? 0) / Math.max(A, B), o.thick ?? 0.1, o.inlay ?? 0], [A, B, o.lit ?? 1, 0], [], [...o.color, o.metal ?? 0.9], [...(o.glow ?? [0, 0, 0]), 1]]);
  }
  /** A flat bar from one point to another. `side` gives the direction of its width. Styles: girder, lattice, warning stripes, carbon with a line of light. */
  beam(to: Batch, a: V3, b: V3, wide: number, side: V3, o: { style: 0 | 1 | 2 | 3; color: Color; heat?: number; glow?: Color; metal?: number; seed?: number; alpha?: number }): void {
    const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...u);
    if (len < 0.6) return;
    to.add(PART.beam, [a[0] - side[0] * wide * 0.5, a[1] - side[1] * wide * 0.5, a[2] - side[2] * wide * 0.5], u, [side[0] * wide, side[1] * wide, side[2] * wide], o.alpha ?? 1, o.seed ?? 0, [[len, wide, o.style, o.heat ?? 0], [], [], [], [...o.color, o.metal ?? 0.7], [...(o.glow ?? [0, 0, 0]), 1]]);
  }
  /** A sheet of metal. Styles: deck with a grid, its front edge, carbon deck, block of armour. `lit`: how many of its marks are on, 0-1. */
  plate(to: Batch, o: V3, u: V3, v: V3, p: { style: 0 | 1 | 2 | 3; cell?: number; lit?: number; color: Color; metal?: number; glow?: Color; alpha?: number; seed?: number }): void {
    to.add(PART.plate, o, u, v, p.alpha ?? 1, p.seed ?? 0, [[Math.hypot(...u), Math.hypot(...v), p.cell ?? 32, p.style], [p.lit ?? 0], [], [], [...p.color, p.metal ?? 0.6], [...(p.glow ?? [0, 0, 0]), 1]]);
  }
  /** A pointed prism on the ground. */
  crystal(to: Batch, x: number, y: number, wide: number, high: number, lean: number, o: { ripe: number; color: Color; tip: Color; glow: number; seed: number }): void {
    if (high < 1) return;
    to.add(PART.crystal, [x - wide / 2, y, 0], [wide, 0, 0], [lean, 0, high], 1, o.seed, [[wide, high, roll(o.seed, 3) - 0.5, o.ripe], [], [], [], [...o.color, 0.95], [...o.tip, o.glow]]);
  }
  voxel(x: number, y: number, z: number, size: number, color: Color, glow: Color, lit: number, seed: number): void {
    if (size < 0.4) return;
    this.body.add(PART.voxel, [x - size / 2, y, z + size * 0.7], [size, 0, 0], [0, 0, -size * 1.43], 1, seed, [[size, lit], [], [], [], [...color, 0.5], [...glow, 1]]);
  }
  /** Ground that breaks open around a place: how far, 0-1, and how much light comes out. */
  fissure(x: number, y: number, w: number, h: number, open: number, light: number, tone: Color, glow: Color, seed: number, time: number): void {
    if (open > 0) this.floor.add(PART.fissure, [x - w, y - h, 0], [w * 2, 0, 0], [0, h * 2, 0], 1, seed, [[w, h, open, light], [time], [], [], [...tone, 0.05], [...glow, 1]]);
  }
  /** A dark wave in the ground with a thin bright front. */
  shock(x: number, y: number, r: number, wide: number, color: Color, glow: Color, a: number): void { this.floor.add(PART.shock, [x - r, y - r, 0], [r * 2, 0, 0], [0, r * 2, 0], a, 0, [[wide / r, r], [], [], [], [...color, 0], [...glow, 1]]); }
  /** Polished ground with light playing over it. */
  dial(x: number, y: number, r: number, open: number, light: number, color: Color, glow: Color, time: number, alpha: number): void { this.floor.add(PART.dial, [x - r, y - r, 0], [r * 2, 0, 0], [0, r * 2, 0], alpha, 0, [[r, open, light, time], [], [], [], [...color, 0.92], [...glow, 1]]); }
}

/** Points around which a surface breaks into cells, and the cells as fans of triangles. Edges between two cells are on the outline, those inside a fan are not. */
export function shatter(box: Box, size: number, seed: number): { x: number; y: number; foot: readonly [number, number]; tris: Shape[]; r: number }[] {
  const { x0, y0, x1, y1 } = box, nx = Math.max(2, Math.round((x1 - x0) / size)), ny = Math.max(2, Math.round((y1 - y0) / size)), at: [number, number][] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) at.push([mix(x0, x1, (i + 0.5 + (roll(seed + i, j) - 0.5) * 0.8) / nx), mix(y0, y1, (j + 0.5 + (roll(seed + i * 3, j + 50) - 0.5) * 0.8) / ny)]);
  return at.map(([cx, cy]) => {
    let poly: [number, number][] = [[x0 - 14, y0 - 14], [x1 + 14, y0 - 14], [x1 + 14, y1 + 14], [x0 - 14, y1 + 14]];
    // Whatever is nearer to another point is cut away.
    for (const [ox, oy] of at) {
      if (ox === cx && oy === cy) continue;
      const nxn = ox - cx, nyn = oy - cy, mid = (ox * ox + oy * oy - cx * cx - cy * cy) / 2, far = (p: readonly [number, number]): number => p[0] * nxn + p[1] * nyn - mid, next: [number, number][] = [];
      poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], a = far(p), b = far(q); if (a <= 0) next.push(p); if (a * b < 0) { const t = a / (a - b); next.push([mix(p[0], q[0], t), mix(p[1], q[1], t)]); } });
      poly = next;
      if (poly.length < 3) break;
    }
    const foot = poly.reduce((a, b) => (b[1] > a[1] ? b : a), poly[0] ?? [cx, cy]);
    return { x: cx, y: cy, foot: [cx, foot[1]] as const, r: Math.max(0, ...poly.map((p) => Math.hypot(p[0] - cx, p[1] - cy))), tris: poly.map((p, i): Shape => { const q = poly[(i + 1) % poly.length]; return { k: 'tri', p: [cx, cy, p[0], p[1], q[0], q[1]], edge: [false, false, true] }; }) };
  }).filter((c) => c.tris.length > 2);
}
export { TAU };
