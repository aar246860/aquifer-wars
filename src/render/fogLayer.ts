import { MAP_H, MAP_W, TILE } from '../engine/constants';
import { Fog, type FogMap } from '../map/fog';

/** Fog pixels per tile. */
const RES = 8;
const DARK = { [Fog.UNEXPLORED]: 1, [Fog.EXPLORED]: 0.5, [Fog.VISIBLE]: 0 } as Record<number, number>;
const soft = (f: number): number => f * f * (3 - 2 * f);

/** Three-state fog drawn as one coarse mask with soft edges, so that no steps show over bright water; it eases between states. */
export class FogLayer {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly img: ImageData;
  private readonly shown: Float32Array;
  /** Rows of tiles that have changed since they were last drawn, and for every pixel across: the two tiles it lies between, and how far. */
  private from = 0;
  private to: number;
  private readonly left: Uint16Array;
  private readonly right: Uint16Array;
  private readonly share: Float32Array;
  private settledAt = -1;
  private last = 0;

  constructor(private readonly w: number = MAP_W, private readonly h: number = MAP_H) {
    const W = w * RES, H = h * RES;
    this.shown = new Float32Array(w * h).fill(1);
    this.veil = new Uint8Array(w * h).fill(255);
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d')!;
    this.img = this.ctx.createImageData(W, H);
    this.to = h - 1;
    this.left = new Uint16Array(W); this.right = new Uint16Array(W); this.share = new Float32Array(W);
    for (let x = 0; x < W; x++) { const gx = (x + 0.5) / RES - 0.5, x0 = Math.floor(gx); this.left[x] = Math.max(0, x0); this.right[x] = Math.min(w - 1, x0 + 1); this.share[x] = soft(gx - x0); }
    const { data } = this.img;
    for (let o = 0; o < data.length; o += 4) { data[o] = 10; data[o + 1] = 12; data[o + 2] = 20; }
  }

  /** The same for the lit picture, which draws its own veil: 0 in sight, 128 remembered, 255 never seen, for every tile. */
  readonly veil: Uint8Array;

  update(fog: FogMap, now: number): void {
    if (now - this.last < 50 || this.settledAt === fog.version) return;
    this.last = now;
    let moving = false;
    for (let i = 0; i < this.shown.length; i++) {
      const goal = DARK[fog.state[i]];
      const d = goal - this.shown[i];
      if (d === 0) continue;
      const row = Math.floor(i / this.w);
      if (row < this.from) this.from = row;
      if (row > this.to) this.to = row;
      if (Math.abs(d) < 0.04) this.shown[i] = goal;
      else { this.shown[i] += d * 0.4; moving = true; }
    }
    if (!moving) this.settledAt = fog.version;
    if (this.to < this.from) return;
    for (let i = this.from * this.w; i < (this.to + 1) * this.w; i++) this.veil[i] = Math.round(this.shown[i] * 255);
    this.redraw();
    this.from = this.h; this.to = -1;
  }

  private redraw(): void {
    const { data } = this.img, { shown: s, left, right, share, w: across, h: down } = this, W = across * RES;
    // A changed row of tiles reaches half a row up and down.
    const top = Math.max(0, this.from * RES - RES / 2), end = Math.min(down * RES, (this.to + 1) * RES + RES / 2);
    for (let y = top; y < end; y++) {
      const gy = (y + 0.5) / RES - 0.5, y0 = Math.floor(gy), fy = soft(gy - y0);
      const r0 = Math.max(0, y0) * across, r1 = Math.min(down - 1, y0 + 1) * across;
      for (let x = 0, o = y * W * 4 + 3; x < W; x++, o += 4) {
        const a = left[x], b = right[x], fx = share[x];
        data[o] = ((s[r0 + a] * (1 - fx) + s[r0 + b] * fx) * (1 - fy) + (s[r1 + a] * (1 - fx) + s[r1 + b] * fx) * fy) * 255;
      }
    }
    this.ctx.putImageData(this.img, 0, 0, 0, top, W, end - top);
  }

  draw(g: CanvasRenderingContext2D, camX: number, camY: number): void {
    const smooth = g.imageSmoothingEnabled;
    g.imageSmoothingEnabled = true;
    g.drawImage(this.canvas, -camX, -camY, this.w * TILE, this.h * TILE);
    g.imageSmoothingEnabled = smooth;
  }

  /** The same mask for the minimap. */
  drawTo(g: CanvasRenderingContext2D, w: number, h: number): void {
    g.drawImage(this.canvas, 0, 0, w, h);
  }

  static readonly tile = TILE;
}
