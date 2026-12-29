import { LIFT } from '../../../render/stage2/atlas';
import type { Stage } from './stage';
import { len } from '../sim/field';

/** Kinds of puffs of the painter, by the same numbers. */
export const P = { streak: 0, smoke: 1, flash: 2, beam: 3, shard: 4, point: 5, ring: 6, surge: 7, ebb: 8 } as const;
const N = 1200, GLOWS = 26;

/** Two colours of three numbers for each hue, the second one paler: `HUE` gives the first, one more the second. */
export const HUES = new Float32Array([
  0.1, 1, 0.88, /**/ 1, 0.62, 0.12, // analyticals: cyan and gold
  1, 0.36, 0.07, /**/ 1, 0.72, 0.36, // numerics: embers
  0.45, 1, 0.08, /**/ 0.85, 1, 0.45, // agents: acid green
  0.6, 0.3, 1, /**/ 0.86, 0.62, 1, // stochastics: violet
  0.12, 0.85, 1, /**/ 0.6, 0.95, 1, // allies
  1, 0.14, 0.07, /**/ 1, 0.5, 0.3, // enemies
  1, 0.66, 0.2, /**/ 1, 0.85, 0.5, // clay
  0.25, 1, 0.6, /**/ 0.7, 1, 0.85, // healing
]);
export const HUE = { analyticals: 0, numerics: 2, agents: 4, stochastics: 6, ally: 8, foe: 10, clay: 12, heal: 14 } as const;

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

/** Everything that flies, burns and fades. One slot each in typed arrays; a full pool writes over its oldest. */
export class Sparks {
  private readonly kind = new Uint8Array(N); private readonly f = new Float32Array(N * 16); private next = 0;
  private readonly glow = new Float32Array(GLOWS * 9); private nextGlow = 0;
  /** x, y, height, speeds, life, size, growth, half axis (0: along its way), fall. */
  add(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, grow: number, long: number, fall: number, hue: number, bright: number, alpha: number): void {
    const i = this.next, q = this.f, o = i * 16, h = hue * 3; this.next = (i + 1) % N; this.kind[i] = kind + 1;
    q[o] = x; q[o + 1] = y; q[o + 2] = z; q[o + 3] = vx; q[o + 4] = vy; q[o + 5] = vz; q[o + 6] = life; q[o + 7] = life; q[o + 8] = size; q[o + 9] = grow; q[o + 10] = long; q[o + 11] = fall;
    q[o + 12] = HUES[h] * bright; q[o + 13] = HUES[h + 1] * bright; q[o + 14] = HUES[h + 2] * bright; q[o + 15] = alpha;
  }
  /** Colour by hand, for smoke and dust. */
  dust(x: number, y: number, z: number, vx: number, vy: number, life: number, size: number, grow: number, tone: number, warm: number, alpha: number): void {
    this.add(P.smoke, x, y, z, vx, vy, rnd(4, 14), life, size, grow, 0, 0, 0, 0, alpha);
    const o = ((this.next + N - 1) % N) * 16, q = this.f; q[o + 12] = tone * (1 + warm * 0.4); q[o + 13] = tone; q[o + 14] = tone * (1 - warm * 0.4);
  }
  light(x: number, y: number, z: number, reach: number, hue: number, power: number, life: number): void {
    const o = this.nextGlow * 9, q = this.glow, h = hue * 3; this.nextGlow = (this.nextGlow + 1) % GLOWS;
    q[o] = x; q[o + 1] = y; q[o + 2] = z; q[o + 3] = reach; q[o + 4] = HUES[h] * power; q[o + 5] = HUES[h + 1] * power; q[o + 6] = HUES[h + 2] * power; q[o + 7] = q[o + 8] = life;
  }

  /** A blow lands: a few hard streaks along its way, a small flash. */
  hit(x: number, y: number, a: number, hue: number, k: number): void {
    const n = Math.min(12, 4 + Math.round(k * 5));
    for (let i = 0; i < n; i++) { const b = a + rnd(-0.75, 0.75), v = rnd(130, 330) * (0.7 + k * 0.4); this.add(P.streak, x, y, 14, Math.cos(b) * v, Math.sin(b) * v, rnd(10, 70), rnd(0.12, 0.28), rnd(1.1, 2), 0, 0, 160, hue + (i & 1), 1.8, 1); }
    this.add(P.flash, x, y, 14, 0, 0, 0, 0.1, 15 + 9 * k, 50, 0, 0, hue, 1.6, 0.85);
  }
  /** Something goes off on the ground in the manner of a faction, within `r`. Its border has the colour of the side it belongs to. */
  blast(hue: number, x: number, y: number, r: number, k: number, side = hue): void {
    const n = Math.min(46, Math.round((10 + r * 0.16) * k));
    this.light(x, y, 26, r * 2.2, hue, Math.min(2.2, 1.7 * k), 0.24);
    this.add(P.ring, x, y, 0, 0, 0, 0, 0.34, r * 0.5, r * 1.7, 0, 0, side, 1.1, 0.9);
    if (hue === HUE.analyticals) {
      // Water that stands up in rings, gold sparks on its crest.
      this.add(P.surge, x, y, 0, 0, 0, 0, 0.4, r * 0.6, r * 1.2, 0, 0, side, 0.3, r > 100 ? 0.45 : 0.7);
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + rnd(-0.1, 0.1), v = r * rnd(1.2, 2.1); this.add(P.streak, x + Math.cos(a) * r * 0.35, y + Math.sin(a) * r * 0.35, 4, Math.cos(a) * v, Math.sin(a) * v, rnd(40, 130), rnd(0.25, 0.5), rnd(1.2, 2.2), 0, 0, 260, hue + (i % 3 === 0 ? 1 : 0), 1.5, 1); }
    } else if (hue === HUE.numerics) {
      // Molten: a short white flash, embers in all directions, black smoke along the border. The middle stays clear, there stand the heroes.
      this.add(P.flash, x, y, 10, 0, 0, 0, 0.1, Math.min(34, r * 0.5), 160, 0, 0, hue, 1.6, 0.8);
      for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), v = rnd(0.5, 2.6) * r; this.add(i % 4 === 0 ? P.shard : P.streak, x, y, 8, Math.cos(a) * v, Math.sin(a) * v, rnd(60, 230), rnd(0.3, 0.75), rnd(1.2, 2.6), 0, i % 4 === 0 ? 5 : 0, 420, hue, i % 4 === 0 ? 0.6 : 2, 1); }
      for (let i = 0; i < 7 * k; i++) { const a = rnd(0, 6.283), s = r * rnd(0.82, 1.05); this.dust(x + Math.cos(a) * s, y + Math.sin(a) * s, 6, Math.cos(a) * 22, Math.sin(a) * 22 - 8, rnd(0.45, 0.85), Math.min(22, r * 0.24), 26, 0.05, 0.5, 0.4); }
    } else if (hue === HUE.agents) {
      // Cells of a grid that jump out of their places.
      for (let i = 0; i < n * 1.3; i++) { const gx = Math.round(rnd(-1, 1) * (r / 11)) * 11, gy = Math.round(rnd(-1, 1) * (r / 11)) * 11; if (gx * gx + gy * gy > r * r) continue; this.add(P.point, x + gx, y + gy, 2, 0, 0, rnd(30, 150), rnd(0.18, 0.5), rnd(2, 4.6), -3, 0, 120, hue, 1.5, 1); }
    } else {
      // Crystals break out of the ground, violet dust hangs above.
      for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), s = Math.sqrt(Math.random()) * r, v = rnd(20, 90); this.add(P.shard, x + Math.cos(a) * s, y + Math.sin(a) * s, 0, Math.cos(a) * v, Math.sin(a) * v, rnd(90, 260), rnd(0.3, 0.65), rnd(2, 4), 0, rnd(6, 13), 430, hue, 1.1, 1); }
      for (let i = 0; i < 4 * k; i++) this.dust(x + rnd(-r, r) * 0.5, y + rnd(-r, r) * 0.5, 4, rnd(-10, 10), rnd(-14, 2), rnd(0.5, 1), r * 0.24, r * 0.35, 0.1, -0.5, 0.3);
    }
  }
  /** Water rises from the ground and stays in the air for a moment: wells and healing. */
  spring(hue: number, x: number, y: number, r: number, n: number): void {
    for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), s = Math.sqrt(Math.random()) * r; this.add(P.streak, x + Math.cos(a) * s, y + Math.sin(a) * s, 0, 0, -0.01, rnd(50, 130), rnd(0.35, 0.8), rnd(1.2, 2.2), 0, rnd(5, 10), 40, hue, 1.3, 0.9); }
  }

  draw(stage: Stage, dt: number): void {
    const q = this.f, { kind, glow } = this, slow = Math.exp(-dt * 2.6);
    for (let i = 0; i < N; i++) {
      if (kind[i] === 0) continue;
      const o = i * 16; if ((q[o + 6] -= dt) <= 0) { kind[i] = 0; continue; }
      const k = kind[i] - 1, left = q[o + 6] / q[o + 7];
      q[o + 5] -= q[o + 11] * dt; q[o] += q[o + 3] * dt; q[o + 1] += q[o + 4] * dt; q[o + 2] += q[o + 5] * dt; q[o + 8] += q[o + 9] * dt; q[o + 3] *= slow; q[o + 4] *= slow;
      if (q[o + 2] < 0) { q[o + 2] = 0; q[o + 5] *= -0.3; }
      const x = q[o], y = q[o + 1] - q[o + 2] * LIFT, size = Math.max(0.4, q[o + 8]);
      if (k === P.streak || k === P.shard) {
        let ax = q[o + 3], ay = q[o + 4] - q[o + 5] * LIFT; const v = len(ax, ay) || 1, l = q[o + 10] > 0 ? q[o + 10] : Math.min(17, 2 + v * 0.032); ax = (ax / v) * l; ay = (ay / v) * l;
        stage.puff(x, y, ax, ay, size, k, 0, 0, q[o + 12], q[o + 13], q[o + 14], q[o + 15] * Math.min(1, left * 2.4));
      } else {
        const fade = k === P.smoke ? Math.min(1, left * 1.8) * Math.min(1, (1 - left) * 7) : k === P.point ? Math.min(1, left * 3) : left;
        stage.puff(x, y, size, 0, size, k, k === P.ring ? Math.min(0.3, 5 / size) : k >= P.surge ? 0.3 : 1 - left, (i * 0.618) % 1, q[o + 12], q[o + 13], q[o + 14], q[o + 15] * fade);
      }
    }
    for (let i = 0; i < GLOWS; i++) { const o = i * 9; if (glow[o + 7] <= 0) continue; glow[o + 7] -= dt; const k = Math.max(0, glow[o + 7] / glow[o + 8]); stage.light(glow[o], glow[o + 1], glow[o + 2], glow[o + 3], glow[o + 4] * k * k, glow[o + 5] * k * k, glow[o + 6] * k * k); }
  }
  clear(): void { this.kind.fill(0); this.glow.fill(0); }
}
