import { MAP_H, MAP_W, TILE } from '../engine/constants';
import type { BuildingType } from '../data';

export const Fog = { UNEXPLORED: 0, EXPLORED: 1, VISIBLE: 2 } as const;

const LONG_AGO = -1_000_000;

/** What a player remembers of an enemy building that is no longer in sight. */
export interface Ghost {
  id: number; type: BuildingType; owner: number;
  tx: number; ty: number; w: number; h: number; progress: number;
}

export class FogMap {
  readonly state: Uint8Array;
  /** Tick on which each tile was first seen. */
  private readonly firstSeen: Int32Array;
  /** Tick of the current update. What a player sees before the first tick counts as known for ages. */
  now = LONG_AGO;
  readonly ghosts = new Map<number, Ghost>();
  /** Head of each well when it was last in sight. */
  readonly heads = new Map<number, number>();
  /** Bumped per recompute, so the renderer only redraws the mask when needed. */
  version = 0;

  constructor(readonly w: number = MAP_W, readonly h: number = MAP_H) {
    this.state = new Uint8Array(w * h);
    this.firstSeen = new Int32Array(w * h).fill(LONG_AGO);
  }

  beginUpdate(): void {
    for (let i = 0; i < this.state.length; i++) if (this.state[i] === Fog.VISIBLE) this.state[i] = Fog.EXPLORED;
    this.version++;
  }

  reveal(x: number, y: number, sightTiles: number): void {
    const cx = x / TILE, cy = y / TILE;
    const rr = sightTiles * sightTiles;
    const y0 = Math.max(0, Math.floor(cy - sightTiles)), y1 = Math.min(this.h - 1, Math.ceil(cy + sightTiles));
    const x0 = Math.max(0, Math.floor(cx - sightTiles)), x1 = Math.min(this.w - 1, Math.ceil(cx + sightTiles));
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if ((tx + 0.5 - cx) ** 2 + (ty + 0.5 - cy) ** 2 > rr) continue;
        const i = ty * this.w + tx;
        if (this.state[i] === Fog.UNEXPLORED) this.firstSeen[i] = this.now;
        this.state[i] = Fog.VISIBLE;
      }
    }
  }

  at(tx: number, ty: number): number {
    return tx < 0 || ty < 0 || tx >= this.w || ty >= this.h ? Fog.UNEXPLORED : this.state[ty * this.w + tx];
  }

  /** Tick on which the ground under a point was first seen; the present for ground nobody has seen. */
  discovered(x: number, y: number): number {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    return this.at(tx, ty) === Fog.UNEXPLORED ? this.now : this.firstSeen[ty * this.w + tx];
  }

  visibleAt(x: number, y: number): boolean {
    return this.at(Math.floor(x / TILE), Math.floor(y / TILE)) === Fog.VISIBLE;
  }

  rectVisible(tx: number, ty: number, w: number, h: number): boolean {
    for (let y = ty; y < ty + h; y++) for (let x = tx; x < tx + w; x++) if (this.at(x, y) === Fog.VISIBLE) return true;
    return false;
  }
}
