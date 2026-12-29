/** Largest piece of time the springs are solved for at once, seconds. */
const PIECE = 1 / 240;

/**
 * Followers with inertia, all in a few arrays. Each one runs after its target like a weight on a spring:
 *   y + k1 y' + k2 y'' = x + k3 x',   k1 = z / (pi f),  k2 = 1 / (2 pi f)^2,  k3 = r z / (2 pi f).
 * f: how fast, in Hz. z: damping, below 1 it swings past the target. r: how much of the target's own speed goes in at once;
 * above 1 it runs ahead, below 0 it first draws back. Solved with the speed of the end of each piece (implicit Euler), so that
 * no frame time and no setting can make it blow up.
 */
export class Springs {
  readonly y: Float32Array; readonly v: Float32Array;
  /** What each one runs after, and how: set these, then let them run. Handing numbers over in arrays leaves no garbage behind. */
  readonly goal: Float32Array; readonly f: Float32Array; readonly z: Float32Array; readonly r: Float32Array;
  private readonly x: Float32Array;
  constructor(n: number, f = 4, z = 1, r = 0) { this.y = new Float32Array(n); this.v = new Float32Array(n); this.x = new Float32Array(n); this.goal = new Float32Array(n); this.f = new Float32Array(n).fill(f); this.z = new Float32Array(n).fill(z); this.r = new Float32Array(n).fill(r); }
  /** At rest at a place. */
  rest(i: number, y: number): void { this.y[i] = this.x[i] = this.goal[i] = y; this.v[i] = 0; }
  /** Lets `n` of them from `from` on run after their goals for `dt` seconds. */
  run(from: number, n: number, dt: number): void {
    if (!(dt > 0)) return;
    const m = Math.min(48, Math.ceil(dt / PIECE)), h = dt / m;
    for (let i = from; i < from + n; i++) {
      const w = 6.283185307 * this.f[i], x = this.goal[i], k1 = (2 * this.z[i]) / w, k2 = 1 / (w * w), to = x + (((this.r[i] * this.z[i]) / w) * (x - this.x[i])) / dt, down = 1 + (h * k1) / k2 + (h * h) / k2;
      let y = this.y[i], v = this.v[i]; for (let j = 0; j < m; j++) { v = (v + (h * (to - y)) / k2) / down; y += h * v; }
      this.x[i] = x; this.v[i] = v; this.y[i] = y;
    }
  }
}

const slope = (n: number, seed: number): number => { let a = Math.imul(n + seed * 7919, 0x27d4eb2d); a = Math.imul(a ^ (a >>> 15), 0x85ebca6b); a ^= a >>> 13; return (a & 0xffff) / 32767.5 - 1; };
/** Smooth noise along a line, about -1 to 1, zero at every whole number. */
export function drift(t: number, seed: number): number { const n = Math.floor(t), f = t - n, s = f * f * f * (f * (f * 6 - 15) + 10), a = slope(n, seed) * f, b = slope(n + 1, seed) * (f - 1); return (a + (b - a) * s) * 2; }

/** Shaking of the view: blows add to it, it fades by itself, and what is seen grows with its square. At zero there is nothing left of it. */
export class Trauma {
  power = 0; x = 0; y = 0; private t = 0;
  add(much: number): void { if (much > 0) this.power += Math.min(1, much) * (1 - this.power); }
  step(dt: number, scale: number): void {
    this.power = Math.max(0, this.power - dt * 1.7); this.t += dt * 17;
    if (this.power === 0) { this.x = this.y = 0; return; }
    const k = this.power * this.power * 11 * scale; this.x = drift(this.t, 1) * k; this.y = drift(this.t, 2) * k * 0.8;
  }
}
