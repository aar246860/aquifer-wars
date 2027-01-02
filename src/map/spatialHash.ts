import { WORLD_H, WORLD_W } from '../engine/constants';

export const CELL = 64;

/** Uniform grid of 64 px cells. Rebuilt once per tick; a query only looks at the cells it touches. */
export class SpatialHash<T extends { x: number; y: number }> {
  private readonly cells: T[][];
  private readonly cols: number;
  private readonly rows: number;

  constructor(worldW: number = WORLD_W, worldH: number = WORLD_H) {
    this.cols = Math.ceil(worldW / CELL);
    this.rows = Math.ceil(worldH / CELL);
    this.cells = Array.from({ length: this.cols * this.rows }, () => []);
  }

  private col(x: number): number { return Math.max(0, Math.min(this.cols - 1, Math.floor(x / CELL))); }
  private row(y: number): number { return Math.max(0, Math.min(this.rows - 1, Math.floor(y / CELL))); }

  rebuild(items: Iterable<T>): void {
    for (const c of this.cells) c.length = 0;
    for (const it of items) this.cells[this.row(it.y) * this.cols + this.col(it.x)].push(it);
  }

  /** Visits everything whose centre lies within `radius` of the point. */
  forEachNear(x: number, y: number, radius: number, visit: (item: T, distSq: number) => void): void {
    const c0 = this.col(x - radius), c1 = this.col(x + radius);
    const r0 = this.row(y - radius), r1 = this.row(y + radius);
    const rr = radius * radius;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        for (const it of this.cells[r * this.cols + c]) {
          const d = (it.x - x) ** 2 + (it.y - y) ** 2;
          if (d <= rr) visit(it, d);
        }
      }
    }
  }
}
