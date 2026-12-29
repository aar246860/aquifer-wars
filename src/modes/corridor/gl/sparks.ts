import { LIFT } from '../../../render/stage2/atlas';
import { FEEL } from '../feel';
import { len } from '../sim/field';
import { FORM } from '../sim/units';
import { MARK } from './shaders';
import type { Stage } from './stage';

/** Kinds of puffs of the painter, by the same numbers. */
export const P = { streak: 0, smoke: 1, flash: 2, beam: 3, shard: 4, point: 5, ring: 6, surge: 7, ebb: 8, sweep: 9, crest: 10 } as const;
const N = 1200, GLOWS = 26, SIGNS = 28;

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
  private readonly signs = new Float32Array(SIGNS * 12); private nextSign = 0;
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

  /** A figure on the ground, under all bodies, for a moment: its kind and form, place, size, colour, the manner of a faction. */
  sign(kind: number, form: number, x: number, y: number, r: number, r2: number, turn: number, hue: number, bright: number, life: number): void {
    const o = this.nextSign * 12, q = this.signs; this.nextSign = (this.nextSign + 1) % SIGNS;
    q[o] = kind; q[o + 1] = form; q[o + 2] = x; q[o + 3] = y; q[o + 4] = r; q[o + 5] = r2; q[o + 6] = turn; q[o + 7] = hue; q[o + 8] = bright; q[o + 9] = q[o + 10] = life;
  }
  /** The blade of a blow by hand: which way it swings, how far round, as a share of half a turn. */
  slash(x: number, y: number, a: number, r: number, span: number, side: number, hue: number, bright: number, life: number): void {
    const v = 0.01, o = this.next * 16; this.add(P.sweep, x, y, 12, Math.cos(a) * v, Math.sin(a) * v, 0, life, r, 0, 0, 0, hue, bright, 1); this.f[o + 9] = 0; this.f[o + 10] = span * side;
  }

  /** A blow lands: hard streaks in a narrow fan along its way, one long and flat flash across the point. Never a ball. */
  hit(x: number, y: number, a: number, hue: number, k: number): void {
    const n = Math.round(Math.min(13, 4 + k * 6) * (FEEL.trails ? FEEL.density : 0)), c = Math.cos(a), s = Math.sin(a);
    for (let i = 0; i < n; i++) { // The middle of the fan flies fastest and farthest; every fourth goes astray.
      const w = i % 4 === 3 ? rnd(-1.1, 1.1) : rnd(-0.34, 0.34), b = a + w, v = rnd(260, 520) * (0.7 + k * 0.35) * (1 - Math.abs(w) * 0.5); this.add(P.streak, x + c * 6, y + s * 6, 14, Math.cos(b) * v, Math.sin(b) * v, rnd(0, 60), rnd(0.1, 0.24), rnd(1, 1.9), 0, 0, 160, hue + (i & 1), 2, 1); }
    this.add(P.streak, x, y, 14, c * 0.01, s * 0.01, 0, 0.07, 2.6 + k * 1.4, 0, 22 + 12 * k, 0, hue + 1, 2.4, 1); this.add(P.streak, x, y, 14, -s * 0.01, c * 0.01, 0, 0.05, 2 + k, 0, 10 + 7 * k, 0, hue + 1, 2, 1);
  }
  /** Something goes off on the ground in the manner of a faction, within `r`. Its border has the colour of the side it belongs to. What it throws up flies on along `way`, from whoever sent it. */
  blast(hue: number, x: number, y: number, r: number, k: number, side = hue, way = NaN): void {
    const n = Math.round(Math.min(40, (9 + r * 0.13) * k) * (FEEL.trails ? FEEL.density : 0)), on = Number.isNaN(way) ? 0 : r * 1.3, wx = on ? Math.cos(way) * on : 0, wy = on ? Math.sin(way) * on : 0;
    this.sign(MARK.sign, FORM.circle, x, y, r, 0, on ? way : 0, hue, Math.min(1.5, 0.8 + k * 0.4), 0.34 + 0.16 * k);
    this.light(x, y, 26, r * 2.2, hue, Math.min(2.2, 1.7 * k), 0.24);
    this.add(P.ring, x, y, 0, 0, 0, 0, 0.34, r * 0.5, r * 1.7, 0, 0, side, 1.1, 0.9);
    if (hue === HUE.analyticals) {
      // Water that stands up in rings, gold sparks on its crest.
      this.add(P.surge, x, y, 0, 0, 0, 0, 0.4, r * 0.6, r * 1.2, 0, 0, side, 0.3, r > 100 ? 0.45 : 0.7);
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + rnd(-0.1, 0.1), v = r * rnd(1.2, 2.1); this.add(P.streak, x + Math.cos(a) * r * 0.35, y + Math.sin(a) * r * 0.35, 4, Math.cos(a) * v + wx, Math.sin(a) * v + wy, rnd(40, 130), rnd(0.2, 0.42), rnd(1.2, 2.2), 0, 0, 260, hue + (i % 3 === 0 ? 1 : 0), 1.7, 1); }
    } else if (hue === HUE.numerics) {
      // Molten: embers thrown on along the blow, black smoke along the border. The middle stays clear, there stand the heroes.
      for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), v = rnd(0.5, 2.6) * r; this.add(i % 4 === 0 ? P.shard : P.streak, x, y, 8, Math.cos(a) * v + wx * 1.3, Math.sin(a) * v + wy * 1.3, rnd(60, 230), rnd(0.25, 0.6), rnd(1.2, 2.6), 0, i % 4 === 0 ? 5 : 0, 420, hue, i % 4 === 0 ? 0.6 : 2, 1); }
      for (let i = 0; i < 7 * k; i++) { const a = rnd(0, 6.283), s = r * rnd(0.82, 1.05); this.dust(x + Math.cos(a) * s, y + Math.sin(a) * s, 6, Math.cos(a) * 22, Math.sin(a) * 22 - 8, rnd(0.45, 0.85), Math.min(22, r * 0.24), 26, 0.05, 0.5, 0.4); }
    } else if (hue === HUE.agents) {
      // Cells of a grid that jump out of their places.
      for (let i = 0; i < n; i++) { const gx = Math.round(rnd(-1, 1) * (r / 11)) * 11, gy = Math.round(rnd(-1, 1) * (r / 11)) * 11; if (gx * gx + gy * gy > r * r) continue; this.add(P.point, x + gx, y + gy, 2, wx, wy, rnd(30, 150), rnd(0.18, 0.5), rnd(2, 4.6), -3, 0, 120, hue, 1.5, 1); }
    } else {
      // Crystals break out of the ground, violet dust hangs above.
      for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), s = Math.sqrt(Math.random()) * r, v = rnd(20, 90); this.add(P.shard, x + Math.cos(a) * s, y + Math.sin(a) * s, 0, Math.cos(a) * v + wx * 0.7, Math.sin(a) * v + wy * 0.7, rnd(90, 260), rnd(0.3, 0.65), rnd(2, 4), 0, rnd(6, 13), 430, hue, 1.1, 1); }
      for (let i = 0; i < 4 * k; i++) this.dust(x + rnd(-r, r) * 0.5, y + rnd(-r, r) * 0.5, 4, rnd(-10, 10), rnd(-14, 2), rnd(0.5, 1), r * 0.24, r * 0.35, 0.1, -0.5, 0.3);
    }
  }
  /** Water rises from the ground and stays in the air for a moment: wells and healing. */
  spring(hue: number, x: number, y: number, r: number, n: number): void {
    for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), s = Math.sqrt(Math.random()) * r; this.add(P.streak, x + Math.cos(a) * s, y + Math.sin(a) * s, 0, 0, -0.01, rnd(50, 130), rnd(0.35, 0.8), rnd(1.2, 2.2), 0, rnd(5, 10), 40, hue, 1.3, 0.9); }
  }

  draw(stage: Stage, dt: number): void {
    const g = this.signs; for (let i = 0; i < SIGNS; i++) { const o = i * 12; if (g[o + 9] <= 0) continue; if ((g[o + 9] -= dt) <= 0) continue; const h = g[o + 7] * 3, b = g[o + 8]; stage.mark(g[o], g[o + 1], g[o + 2], g[o + 3], g[o + 4], g[o + 5], g[o + 6], 1 - g[o + 9] / g[o + 10], HUES[h] * b, HUES[h + 1] * b, HUES[h + 2] * b, 1, 0, g[o + 7] >> 1); }
    const q = this.f, { kind, glow } = this, slow = Math.exp(-dt * 2.6);
    for (let i = 0; i < N; i++) {
      if (kind[i] === 0) continue;
      const o = i * 16; if ((q[o + 6] -= dt) <= 0) { kind[i] = 0; continue; }
      const k = kind[i] - 1, left = q[o + 6] / q[o + 7];
      q[o + 5] -= q[o + 11] * dt; q[o] += q[o + 3] * dt; q[o + 1] += q[o + 4] * dt; q[o + 2] += q[o + 5] * dt; q[o + 8] += q[o + 9] * dt; q[o + 3] *= slow; q[o + 4] *= slow;
      if (q[o + 2] < 0) { q[o + 2] = 0; q[o + 5] *= -0.3; }
      const x = q[o], y = q[o + 1] - q[o + 2] * LIFT, size = Math.max(0.4, q[o + 8]);
      if (k === P.sweep) {
        const v = len(q[o + 3], q[o + 4]) || 1; stage.puff(x, y, (q[o + 3] / v) * size, (q[o + 4] / v) * size, size, k, 1 - left, q[o + 10], q[o + 12], q[o + 13], q[o + 14], q[o + 15]);
      } else if (k === P.streak || k === P.shard) {
        let ax = q[o + 3], ay = q[o + 4] - q[o + 5] * LIFT; const v = len(ax, ay) || 1, l = q[o + 10] > 0 ? q[o + 10] : Math.min(26, 2 + v * 0.045); ax = (ax / v) * l; ay = (ay / v) * l;
        stage.puff(x, y, ax, ay, size, k, 0, 0, q[o + 12], q[o + 13], q[o + 14], q[o + 15] * Math.min(1, left * 2.4));
      } else {
        const fade = k === P.smoke ? Math.min(1, left * 1.8) * Math.min(1, (1 - left) * 7) : k === P.point ? Math.min(1, left * 3) : left;
        stage.puff(x, y, size, 0, size, k, k === P.ring ? Math.min(0.3, 5 / size) : k >= P.surge ? 0.3 : 1 - left, (i * 0.618) % 1, q[o + 12], q[o + 13], q[o + 14], q[o + 15] * fade);
      }
    }
    for (let i = 0; i < GLOWS; i++) { const o = i * 9; if (glow[o + 7] <= 0) continue; glow[o + 7] -= dt; const k = Math.max(0, glow[o + 7] / glow[o + 8]); stage.light(glow[o], glow[o + 1], glow[o + 2], glow[o + 3], glow[o + 4] * k * k, glow[o + 5] * k * k, glow[o + 6] * k * k); }
  }
  clear(): void { this.kind.fill(0); this.glow.fill(0); this.signs.fill(0); }
}
