import { TILE, Terrain } from '../engine/constants';
import type { NavGrid, TileRect } from './navGrid';

const DIAG = Math.SQRT2;
const DIRS: readonly [number, number, number][] = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, DIAG], [1, -1, DIAG], [-1, 1, DIAG], [-1, -1, DIAG],
];
/** Heavy units see clay as slower ground, in line with their 0.7 speed factor. */
const CLAY_COST = 1 / 0.7;

/**
 * Binary min-heap of (key, tile). Each entry keeps the key it was pushed with, so improving a tile
 * later cannot corrupt the order. Ties break on the tile index to keep results reproducible.
 */
class Heap {
  private readonly keys: number[] = [];
  private readonly vals: number[] = [];
  get size(): number { return this.vals.length; }
  clear(): void { this.keys.length = 0; this.vals.length = 0; }
  private less(ka: number, va: number, i: number): boolean {
    return ka < this.keys[i] || (ka === this.keys[i] && va < this.vals[i]);
  }
  push(key: number, val: number): void {
    const { keys, vals } = this;
    let i = vals.length;
    keys.push(key);
    vals.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(key, val, p)) break;
      keys[i] = keys[p];
      vals[i] = vals[p];
      i = p;
    }
    keys[i] = key;
    vals[i] = val;
  }
  pop(): number {
    const { keys, vals } = this;
    const top = vals[0];
    const key = keys.pop()!;
    const val = vals.pop()!;
    const n = vals.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && this.less(keys[c + 1], vals[c + 1], c)) c++;
        if (this.less(key, val, c)) break;
        keys[i] = keys[c];
        vals[i] = vals[c];
        i = c;
      }
      keys[i] = key;
      vals[i] = val;
    }
    return top;
  }
}

/** Scratch space of the search, as large as the map it last ran on. */
let g = new Float64Array(0), parent = new Int32Array(0), closed = new Uint8Array(0);
const heap = new Heap();

function rectDistance(tx: number, ty: number, r: TileRect): number {
  const dx = Math.max(r.x0 - tx, 0, tx - r.x1);
  const dy = Math.max(r.y0 - ty, 0, ty - r.y1);
  return Math.max(dx, dy) + (DIAG - 1) * Math.min(dx, dy);
}

export interface TilePath { tiles: number[]; reached: boolean }

/**
 * A* on the tile grid. The goal is a rectangle, so a worker can path to "next to this building".
 * If the goal cannot be reached, the path leads to the closest tile that can.
 */
export function findPath(nav: NavGrid, sx: number, sy: number, goal: TileRect, heavy: boolean): TilePath {
  const { w } = nav, n = w * nav.h, start = sy * w + sx;
  if (g.length !== n) { g = new Float64Array(n); parent = new Int32Array(n); closed = new Uint8Array(n); }
  g.fill(Infinity);
  closed.fill(0);
  heap.clear();
  g[start] = 0;
  parent[start] = -1;
  heap.push(rectDistance(sx, sy, goal), start);
  let best = start, bestH = Infinity, end = -1;

  while (heap.size > 0) {
    const cur = heap.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % w, cy = (cur - cx) / w;
    const h = rectDistance(cx, cy, goal);
    if (h < bestH) { bestH = h; best = cur; }
    if (h === 0) { end = cur; break; }
    for (const [dx, dy, step] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (nav.isBlocked(nx, ny)) continue;
      if (dx !== 0 && dy !== 0 && (nav.isBlocked(cx + dx, cy) || nav.isBlocked(cx, cy + dy))) continue;
      const ni = ny * w + nx;
      if (closed[ni]) continue;
      const cost = heavy && nav.terrain[ni] === Terrain.CLAY ? step * CLAY_COST : step;
      const ng = g[cur] + cost;
      if (ng < g[ni]) {
        g[ni] = ng;
        parent[ni] = cur;
        heap.push(ng + rectDistance(nx, ny, goal), ni);
      }
    }
  }
  const tiles: number[] = [];
  for (let i = end >= 0 ? end : best; i !== -1; i = parent[i]) tiles.push(i);
  tiles.reverse();
  return { tiles, reached: end >= 0 };
}

/** One Dijkstra sweep from the goal, shared by a whole group instead of one A* per unit. */
export class FlowField {
  readonly dist: Float64Array;
  readonly version: number;

  constructor(nav: NavGrid, goalX: number, goalY: number) {
    this.version = nav.version;
    const { w } = nav;
    this.dist = new Float64Array(w * nav.h).fill(Infinity);
    const open = new Heap();
    const done = new Uint8Array(w * nav.h);
    const goal = goalY * w + goalX;
    this.dist[goal] = 0;
    open.push(0, goal);
    while (open.size > 0) {
      const cur = open.pop();
      if (done[cur]) continue;
      done[cur] = 1;
      const cx = cur % w, cy = (cur - cx) / w;
      for (const [dx, dy, step] of DIRS) {
        const nx = cx + dx, ny = cy + dy;
        if (nav.isBlocked(nx, ny)) continue;
        if (dx !== 0 && dy !== 0 && (nav.isBlocked(cx + dx, cy) || nav.isBlocked(cx, cy + dy))) continue;
        const ni = ny * w + nx;
        const nd = this.dist[cur] + step;
        if (!done[ni] && nd < this.dist[ni]) { this.dist[ni] = nd; open.push(nd, ni); }
      }
    }
  }

  /** Follow the field downhill from a tile. Null when the goal cannot be reached from there. */
  trace(nav: NavGrid, sx: number, sy: number): number[] | null {
    const { w } = nav;
    let cur = sy * w + sx;
    if (!Number.isFinite(this.dist[cur])) return null;
    const out = [cur];
    while (this.dist[cur] > 0) {
      const cx = cur % w, cy = (cur - cx) / w;
      let next = -1, bestD = this.dist[cur];
      for (const [dx, dy] of DIRS) {
        const nx = cx + dx, ny = cy + dy;
        if (nav.isBlocked(nx, ny)) continue;
        if (dx !== 0 && dy !== 0 && (nav.isBlocked(cx + dx, cy) || nav.isBlocked(cx, cy + dy))) continue;
        const ni = ny * w + nx;
        if (this.dist[ni] < bestD) { bestD = this.dist[ni]; next = ni; }
      }
      if (next < 0) return null;
      out.push(next);
      cur = next;
    }
    return out;
  }
}

export const tileCenter = (i: number, w: number): [number, number] =>
  [((i % w) + 0.5) * TILE, (Math.floor(i / w) + 0.5) * TILE];

/** Pull the string tight: drop every waypoint that the previous one can already see past. */
export function smoothPath(nav: NavGrid, x: number, y: number, tiles: number[], r: number, end?: [number, number]): number[] {
  const pts: [number, number][] = tiles.slice(1).map((i) => tileCenter(i, nav.w));
  if (end) pts.push(end);
  if (pts.length === 0) return tiles.length > 0 ? [...tileCenter(tiles[0], nav.w)] : [];
  const out: number[] = [];
  let ax = x, ay = y;
  for (let i = 0; i < pts.length - 1; i++) {
    const next = pts[i + 1];
    if (!nav.clearLine(ax, ay, next[0], next[1], r)) {
      [ax, ay] = pts[i];
      out.push(ax, ay);
    }
  }
  out.push(...pts[pts.length - 1]);
  return out;
}
