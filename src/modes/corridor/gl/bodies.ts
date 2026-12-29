import { FEEL } from '../feel';
import { HEROES } from '../sim/field';
import { ROSTER } from '../sim/roster';
import type { Unit } from '../sim/units';
import { BLOW } from '../sim/world';
import { Springs } from './motion';

/** Leaning east and south, height, length along the blow, and the way off its feet, east and south. */
const S = { leanX: 0, leanY: 1, tall: 2, long: 3, offX: 4, offY: 5 } as const, EACH = 6;
/** Seconds of the white silhouette, and before the same body may light up again. */
const WHITE = 0.034, DIM = 0.13;

/**
 * What the pictures of the heroes do between their frames: they lean into their way and into a turn, coil before a blow, are drawn out
 * by it and swing back. What one direction gains the others lose, so that a body keeps its volume. None of it reaches the match.
 */
export class Bodies {
  private readonly springs = new Springs(HEROES * EACH);
  private readonly white = new Float32Array(HEROES); private readonly glare = new Float32Array(HEROES); private readonly jar = new Float32Array(HEROES); private readonly jarX = new Float32Array(HEROES); private readonly jarY = new Float32Array(HEROES);
  private beat = 0;
  /** The answer for the hero asked about last: scales, shear for each px of height, way off its feet, white light 0-1. */
  sx = 1; sy = 1; lx = 0; ly = 0; ox = 0; oy = 0; flash = 0;

  constructor() { const { f, r } = this.springs; for (let o = 0; o < HEROES * EACH; o += EACH) { f[o + S.long] = 6; f[o + S.offX] = f[o + S.offY] = 6.5; r[o + S.leanX] = r[o + S.leanY] = 1.7; } }

  reset(i: number): void { for (let k = 0; k < EACH; k++) this.springs.rest(i * EACH + k, k === S.tall || k === S.long ? 1 : 0); this.white[i] = this.jar[i] = 0; }
  clear(): void { for (let i = 0; i < HEROES; i++) this.reset(i); }

  /** The blow goes off: from the coil straight into the longest reach. By hand the body goes along, a shot throws it back. */
  strike(i: number, a: number, near: boolean, k = 1): void {
    const { y } = this.springs, o = i * EACH, c = Math.cos(a), s = Math.sin(a), go = (near ? 8 : -3.5) * k, lean = (near ? 0.3 : -0.14) * k;
    y[o + S.long] = 1 + (near ? 0.2 : 0.1) * k; y[o + S.tall] = near ? 0.97 : 1.03; y[o + S.offX] = c * go; y[o + S.offY] = s * go * 0.7; y[o + S.leanX] = c * lean; y[o + S.leanY] = s * lean * 0.5;
    for (let j = 0; j < EACH; j++) this.springs.v[o + j] = 0;
  }
  /** Struck from a direction: thrown back a little, jarred for two pictures, white for two. */
  struck(i: number, a: number, k: number): void {
    const { y } = this.springs, o = i * EACH, c = Math.cos(a), s = Math.sin(a), far = Math.min(1.4, 0.45 + k);
    if (this.glare[i] <= 0) { this.white[i] = k > 0.35 ? WHITE * 1.5 : WHITE; this.glare[i] = DIM; this.jar[i] = WHITE; this.jarX[i] = c; this.jarY[i] = s; }
    y[o + S.offX] = c * 5 * far; y[o + S.offY] = s * 3.5 * far; y[o + S.leanX] = c * 0.24 * far; y[o + S.leanY] = s * 0.1 * far; y[o + S.tall] = 1 - 0.1 * far;
  }
  /** Comes down from a leap or a throw. */
  land(i: number): void { const o = i * EACH; this.springs.y[o + S.tall] = 0.76; this.springs.v[o + S.tall] = 0; }

  step(u: Unit, i: number, dt: number): void {
    const p = this.springs, o = i * EACH, c = Math.cos(u.face), s = Math.sin(u.face);
    this.white[i] = Math.max(0, this.white[i] - dt); this.glare[i] = Math.max(0, this.glare[i] - dt); if (i === 0) this.beat ^= 1;
    if (u.hold <= 0 && dt > 0) {
      // How far the coil has got: a slow start, then all of it.
      const q = u.slot >= 0 ? 1 - u.wind / Math.max(0.03, ROSTER[u.who].skills[u.slot].wind) : u.swing > 0 ? 1 - u.swing / (u.shot > 0 ? BLOW.far : BLOW.near) : 0, e = Math.min(1, q * 1.6), big = u.slot === 3 ? 1.35 : 1, dash = u.dash && u.push > 0 ? 1 : 0, vx = dash ? u.vx / 500 : u.gx / 130, vy = dash ? u.vy / 500 : u.gy / 130, z = 0.52 * FEEL.damp;
      const { goal, f } = p; for (let j = 0; j < EACH; j++) p.z[o + j] = j < S.offX ? z : z * 1.15;
      goal[o + S.leanX] = 0.17 * vx - c * 0.17 * e * big; goal[o + S.leanY] = 0.09 * vy - s * 0.07 * e * big;
      goal[o + S.tall] = 1 - 0.13 * e * big - 0.03 * dash; f[o + S.tall] = e > 0 ? 9 : 5.5; goal[o + S.long] = 1 + 0.17 * dash;
      goal[o + S.offX] = -c * 4.5 * e * big; goal[o + S.offY] = -s * 3 * e * big; p.run(o, EACH, dt);
    }
    const { y } = p; this.flash = this.white[i] > 0 ? 1 : 0;
    if (!FEEL.motion) { this.sx = this.sy = 1; this.lx = this.ly = this.ox = this.oy = 0; return; }
    const tall = Math.max(0.6, y[o + S.tall]), long = Math.max(0.7, y[o + S.long]), thin = 1 / Math.sqrt(long), wide = 1 / Math.sqrt(tall);
    this.sx = (thin + (long - thin) * c * c) * wide; this.sy = (thin + (long - thin) * s * s * 0.6) * tall; this.lx = y[o + S.leanX]; this.ly = y[o + S.leanY]; this.ox = y[o + S.offX]; this.oy = y[o + S.offY];
    if (this.jar[i] > 0) { this.jar[i] -= dt; const k = this.beat ? 2.6 : -2.6; this.ox += this.jarX[i] * k; this.oy += this.jarY[i] * k * 0.7; }
  }
}
