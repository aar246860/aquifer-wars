/** The small models behind the instruments of the stage: a well by a river, a network that has learnt the well function, and kriging. */

// ---- analyticals ---------------------------------------------------------------------------------------
/** Theis' well function W(u), the exponential integral E1: its series for small u, a continued fraction beyond. */
export function theis(u: number): number {
  if (u <= 1) {
    let sum = -0.5772156649015329 - Math.log(u), term = 1;
    for (let k = 1; k < 30; k++) { term *= -u / k; sum -= term / k; }
    return sum;
  }
  let f = 0;
  for (let k = 60; k > 0; k--) f = k / (1 + k / (u + f));
  return Math.exp(-u) / (u + f);
}
/** Distance of the well from the river, which is the line x = 0. Its image pumps water in on the other side. */
export const WELL = 0.62;
/** Line of equal head number `j` around the well, for a net of `n` stream tubes: a circle with its middle on the x axis. */
export function equipotential(j: number, n: number): { x: number; r: number } {
  const k = Math.exp((-2 * Math.PI * j) / n), q = 1 - k * k;
  return { x: (WELL * (1 + k * k)) / q, r: (2 * WELL * k) / q };
}
/** Stream line number `j` of `n` from the river to the well: part of a circle through the well and its image. */
export function streamline(j: number, n: number, steps: number): [number, number][] {
  // Along it the angle at which well and image are seen apart stays the same; the head falls evenly from step to step.
  const psi = (2 * Math.PI * (j + 0.5)) / n;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const phi = (4.2 * i) / steps, d = Math.cosh(phi) - Math.cos(psi);
    return [(WELL * Math.sinh(phi)) / d, (WELL * Math.sin(psi)) / d];
  });
}

// ---- agents ------------------------------------------------------------------------------------------------
export const LAYERS = [2, 6, 1] as const;
const INTO = [[1.7, -2.3, 2.4, 0.2, -0.4, -1.6], [-0.1, 1.4, -0.3, 0.9, -1.4, -0.5]], BIAS = [1.3, -1.9, -0.5, -0.4, -1.7, 0.9];
/** What it was shown: drawdown at distances and times between 0.3 and 1, computed with the well function. */
const SHOWN = Array.from({ length: 64 }, (_, i) => [0.3 + 0.1 * (i % 8), 0.3 + 0.1 * Math.floor(i / 8)] as const);
export const drawdown = (r: number, t: number): number => theis((r * r) / (4 * t));
const scaled = (v: number): number => (v - 0.65) / 0.35;
const hidden = (r: number, t: number): number[] => BIAS.map((b, j) => Math.tanh(INTO[0][j] * scaled(r) * 0.6 + INTO[1][j] * scaled(t) * 0.6 + b));

/** Solves A x = b by elimination with pivots. */
export function solve(A: readonly (readonly number[])[], b: readonly number[]): number[] {
  const n = b.length, m = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let i = c + 1; i < n; i++) if (Math.abs(m[i][c]) > Math.abs(m[p][c])) p = i;
    [m[c], m[p]] = [m[p], m[c]];
    for (let i = c + 1; i < n; i++) { const f = m[i][c] / m[c][c]; for (let j = c; j <= n; j++) m[i][j] -= f * m[c][j]; }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) x[i] = (m[i][n] - m[i].slice(i + 1, n).reduce((s, v, k) => s + v * x[i + 1 + k], 0)) / m[i][i];
  return x;
}
/** The last layer is fitted by least squares here; the numbers of the one before were found by a search over the same examples. */
const OUT = ((): number[] => {
  const rows = SHOWN.map(([r, t]) => [...hidden(r, t), 1]), y = SHOWN.map(([r, t]) => drawdown(r, t)), n = BIAS.length + 1, at = Array.from({ length: n }, (_, i) => i);
  return solve(at.map((i) => at.map((j) => rows.reduce((s, q) => s + q[i] * q[j], i === j ? 1e-6 : 0))), at.map((i) => rows.reduce((s, q, k) => s + q[i] * y[k], 0)));
})();

export interface Thought { values: number[][]; weights: number[][][]; says: number; truth: number; trust: number }
/** One question to the network. `trust` falls with the distance from the nearest example it was shown. */
export function network(r: number, t: number): Thought {
  const mid = hidden(r, t), says = mid.reduce((s, v, i) => s + v * OUT[i], OUT[BIAS.length]), far = Math.min(...SHOWN.map(([a, b]) => Math.hypot(a - r, b - t)));
  return { values: [[scaled(r), scaled(t)], mid, [says / 2]], weights: [INTO, OUT.slice(0, BIAS.length).map((v) => [v])], says, truth: drawdown(r, t), trust: Math.exp(-((Math.max(0, far - 0.08) / 0.3) ** 2)) };
}
/** The questions wander, and now and then leave what it knows. */
export const where = (t: number): { r: number; t: number } => ({ r: 0.68 + 0.6 * Math.sin(t * 0.52 - 0.6), t: 0.78 + 0.62 * Math.sin(t * 0.37 + 0.4) });

// ---- stochastics -----------------------------------------------------------------------------------------------
export const RANGE = 0.55;
/** Spherical variogram with a sill of one and no nugget. */
export const variogram = (d: number): number => (d >= RANGE ? 1 : 1.5 * (d / RANGE) - 0.5 * (d / RANGE) ** 3);
type Spot = readonly [number, number];
const apart = (a: Spot, b: Spot): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Ordinary kriging: the weights of the boreholes at `p`, and the variance of the estimate there. */
export function estimate(holes: readonly Spot[], p: Spot): { weights: number[]; variance: number } {
  const n = holes.length, A = [...holes.map((a) => [...holes.map((b) => variogram(apart(a, b))), 1]), [...holes.map(() => 1), 0]], b = [...holes.map((a) => variogram(apart(a, p))), 1], x = solve(A, b);
  return { weights: x.slice(0, n), variance: Math.max(0, x.reduce((s, v, i) => s + v * b[i], 0)) };
}
const FIRST: readonly Spot[] = [[0.18, 0.24], [0.74, 0.16], [0.42, 0.55], [0.86, 0.72]], MOST = 13, GRID = 26;
export interface Survey { holes: Spot[]; variance: number[]; n: number; peak: Spot; mean: number; largest: number }
const surveys: Survey[] = [];
/** The survey after `step` more boreholes, each drilled where the variance was largest. After thirteen it begins again. */
export function kriging(step: number): Survey {
  const k = step % (MOST - FIRST.length + 1);
  for (let i = surveys.length; i <= k; i++) {
    const last = surveys[i - 1], holes: Spot[] = last ? [...last.holes, last.peak] : [...FIRST], spots: Spot[] = Array.from({ length: GRID * GRID }, (_, q) => [((q % GRID) + 0.5) / GRID, (Math.floor(q / GRID) + 0.5) / GRID]);
    const variance = spots.map((p) => estimate(holes, p).variance), largest = Math.max(...variance);
    surveys.push({ holes, variance, n: GRID, peak: spots[variance.indexOf(largest)], mean: variance.reduce((a, b) => a + b, 0) / variance.length, largest });
  }
  return surveys[k];
}
