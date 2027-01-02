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
      if (Math.abs(d) < 0.04) this.shown[i] = goal;
      else { this.shown[i] += d * 0.4; moving = true; }
    }
    for (let i = 0; i < this.veil.length; i++) this.veil[i] = Math.round(this.shown[i] * 255);
    if (!moving) this.settledAt = fog.version;
    this.redraw();
  }

  private redraw(): void {
    const { data } = this.img;
    const s = this.shown, { w: across, h: down } = this, W = across * RES, H = down * RES;
    for (let y = 0; y < H; y++) {
      const gy = (y + 0.5) / RES - 0.5, y0 = Math.floor(gy), fy = soft(gy - y0);
      const r0 = Math.max(0, y0) * across, r1 = Math.min(down - 1, y0 + 1) * across;
      for (let x = 0; x < W; x++) {
        const gx = (x + 0.5) / RES - 0.5, x0 = Math.floor(gx), fx = soft(gx - x0);
        const a = Math.max(0, x0), b = Math.min(across - 1, x0 + 1);
        const v = (s[r0 + a] * (1 - fx) + s[r0 + b] * fx) * (1 - fy) + (s[r1 + a] * (1 - fx) + s[r1 + b] * fx) * fy;
        const o = (y * W + x) * 4;
        data[o] = 10; data[o + 1] = 12; data[o + 2] = 20;
        data[o + 3] = v * 255;
      }
    }
    this.ctx.putImageData(this.img, 0, 0);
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
