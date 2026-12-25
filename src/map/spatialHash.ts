import { WORLD_H, WORLD_W } from '../engine/constants';

export const CELL = 64;
const COLS = Math.ceil(WORLD_W / CELL);
const ROWS = Math.ceil(WORLD_H / CELL);

/** Uniform grid of 64 px cells. Rebuilt once per tick; a query only looks at the cells it touches. */
export class SpatialHash<T extends { x: number; y: number }> {
  private readonly cells: T[][] = Array.from({ length: COLS * ROWS }, () => []);

  private static col(x: number): number { return Math.max(0, Math.min(COLS - 1, Math.floor(x / CELL))); }
  private static row(y: number): number { return Math.max(0, Math.min(ROWS - 1, Math.floor(y / CELL))); }

  rebuild(items: Iterable<T>): void {
    for (const c of this.cells) c.length = 0;
    for (const it of items) this.cells[SpatialHash.row(it.y) * COLS + SpatialHash.col(it.x)].push(it);
  }

  /** Visits everything whose centre lies within `radius` of the point. */
  forEachNear(x: number, y: number, radius: number, visit: (item: T, distSq: number) => void): void {
    const c0 = SpatialHash.col(x - radius), c1 = SpatialHash.col(x + radius);
    const r0 = SpatialHash.row(y - radius), r1 = SpatialHash.row(y + radius);
    const rr = radius * radius;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        for (const it of this.cells[r * COLS + c]) {
          const d = (it.x - x) ** 2 + (it.y - y) ** 2;
          if (d <= rr) visit(it, d);
        }
      }
    }
  }
}
