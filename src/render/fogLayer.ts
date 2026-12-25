import { MAP_H, MAP_W, TILE, WORLD_H, WORLD_W } from '../engine/constants';
import { Fog, type FogMap } from '../map/fog';

/** Fog pixels per tile. */
const RES = 8;
const W = MAP_W * RES, H = MAP_H * RES;
const DARK = { [Fog.UNEXPLORED]: 1, [Fog.EXPLORED]: 0.5, [Fog.VISIBLE]: 0 } as Record<number, number>;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Three-state fog drawn as one coarse mask with dithered edges; it eases between states. */
export class FogLayer {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly img: ImageData;
  private readonly shown = new Float32Array(MAP_W * MAP_H).fill(1);
  private settledAt = -1;
  private last = 0;

  constructor() {
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d')!;
    this.img = this.ctx.createImageData(W, H);
  }

  update(fog: FogMap, now: number): void {
    if (now - this.last < 50 || this.settledAt === fog.version) return;
    this.last = now;
    let moving = false;
    for (let i = 0; i < this.shown.length; i++) {
      const goal = DARK[fog.state[i]];
      const d = goal - this.shown[i];
      if (d === 0) continue;
      if (Math.abs(d) < 0.04) this.shown[i] = goal;
      else { this.shown[i] += d * 0.4; moving = true; }
    }
    if (!moving) this.settledAt = fog.version;
    this.redraw();
  }

  private redraw(): void {
    const { data } = this.img;
    const s = this.shown;
    for (let y = 0; y < H; y++) {
      const gy = (y + 0.5) / RES - 0.5, y0 = Math.floor(gy), fy = gy - y0;
      const r0 = Math.max(0, y0) * MAP_W, r1 = Math.min(MAP_H - 1, y0 + 1) * MAP_W;
      for (let x = 0; x < W; x++) {
        const gx = (x + 0.5) / RES - 0.5, x0 = Math.floor(gx), fx = gx - x0;
        const a = Math.max(0, x0), b = Math.min(MAP_W - 1, x0 + 1);
        const v = (s[r0 + a] * (1 - fx) + s[r0 + b] * fx) * (1 - fy) + (s[r1 + a] * (1 - fx) + s[r1 + b] * fx) * fy;
        const o = (y * W + x) * 4;
        const q = Math.min(1, Math.max(0, Math.floor(v * 10 + BAYER[(y & 3) * 4 + (x & 3)] / 16) / 10));
        data[o] = 9; data[o + 1] = 11; data[o + 2] = 13;
        data[o + 3] = q * 255;
      }
    }
    this.ctx.putImageData(this.img, 0, 0);
  }

  draw(g: CanvasRenderingContext2D, camX: number, camY: number): void {
    // Its coarse dither is meant to be seen, also where everything else is smoothed.
    const smooth = g.imageSmoothingEnabled;
    g.imageSmoothingEnabled = false;
    g.drawImage(this.canvas, -camX, -camY, WORLD_W, WORLD_H);
    g.imageSmoothingEnabled = smooth;
  }

  /** The same mask for the minimap. */
  drawTo(g: CanvasRenderingContext2D, w: number, h: number): void {
    g.drawImage(this.canvas, 0, 0, w, h);
  }

  static readonly tile = TILE;
}
