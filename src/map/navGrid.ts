import { MAP_H, MAP_W, TILE, Terrain } from '../engine/constants';

/** Inclusive tile rectangle. */
export interface TileRect { x0: number; y0: number; x1: number; y1: number }

export class NavGrid {
  /** Number of things blocking each tile: rock, water, buildings, resources, force walls. */
  readonly blocked = new Uint8Array(MAP_W * MAP_H);
  readonly terrain: Uint8Array;
  /** Bumped on every change, so paths and flow fields know when they are stale. */
  version = 0;

  constructor(terrain: Uint8Array) {
    this.terrain = terrain;
    for (let i = 0; i < terrain.length; i++) if (terrain[i] === Terrain.ROCK || terrain[i] === Terrain.WATER) this.blocked[i] = 1;
  }

  isBlocked(tx: number, ty: number): boolean {
    return tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H || this.blocked[ty * MAP_W + tx] > 0;
  }

  isBlockedAt(x: number, y: number): boolean {
    return this.isBlocked(Math.floor(x / TILE), Math.floor(y / TILE));
  }

  terrainAt(x: number, y: number): number {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return Terrain.ROCK;
    return this.terrain[ty * MAP_W + tx];
  }

  block(tx: number, ty: number, w: number, h: number, delta: 1 | -1): void {
    for (let y = ty; y < ty + h; y++) for (let x = tx; x < tx + w; x++) this.blocked[y * MAP_W + x] += delta;
    this.version++;
  }

  /** Nearest open tile, searched ring by ring. Deterministic: ties go to the first in scan order. */
  nearestFree(tx: number, ty: number, accept?: (x: number, y: number) => boolean): { tx: number; ty: number } | null {
    const ok = (x: number, y: number) => !this.isBlocked(x, y) && (!accept || accept(x, y));
    if (ok(tx, ty)) return { tx, ty };
    for (let r = 1; r < MAP_W; r++) {
      let best: { tx: number; ty: number } | null = null;
      let bestD = Infinity;
      for (let y = ty - r; y <= ty + r; y++) {
        const edge = y === ty - r || y === ty + r;
        for (let x = tx - r; x <= tx + r; x += edge ? 1 : 2 * r) {
          if (!ok(x, y)) continue;
          const d = (x - tx) ** 2 + (y - ty) ** 2;
          if (d < bestD) { bestD = d; best = { tx: x, ty: y }; }
        }
      }
      if (best) return best;
    }
    return null;
  }

  /** Can a circle of radius r travel in a straight line between two points? */
  clearLine(x0: number, y0: number, x1: number, y1: number, r: number): boolean {
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.sqrt(dx * dx + dy * dy);
    const steps = Math.max(1, Math.ceil(len / 8));
    const k = r * 0.92;
    for (let i = 0; i <= steps; i++) {
      const x = x0 + (dx * i) / steps, y = y0 + (dy * i) / steps;
      if (
        this.isBlockedAt(x - k, y - k) || this.isBlockedAt(x + k, y - k) ||
        this.isBlockedAt(x - k, y + k) || this.isBlockedAt(x + k, y + k)
      ) return false;
    }
    return true;
  }
}
