/**
 * Sine, cosine, arc tangent, logarithm and distance with the same last digit everywhere.
 *
 * JavaScript leaves the last digits of Math.sin, cos, atan2, log and hypot to the browser, and a match that differs in one last digit ends
 * differently. Sums, products, quotients and square roots are fixed to the last bit, so everything here is made of these alone.
 * Whatever decides a match (engine, ai, map) calculates with these; pictures and sounds may use Math.
 */

/** A quarter turn in two parts: the first has so few digits that its multiples are exact. */
const QUARTER = 1.5707963267341256, REST = 6.077100506506192e-11;

/** Value of c0 + c1 z + c2 z² + … */
const series = (z: number, c: readonly number[]): number => { let s = 0; for (let i = c.length - 1; i >= 0; i--) s = s * z + c[i]; return s; };
const inverse = (n: number, f: (i: number) => number): number[] => Array.from({ length: n }, (_, i) => 1 / f(i));
const factorial = (n: number): number => { let f = 1; for (let i = 2; i <= n; i++) f *= i; return f; };
const sign = (i: number): number => (i % 2 ? -1 : 1);
const SIN = inverse(9, (i) => sign(i) * factorial(2 * i + 1)), COS = inverse(10, (i) => sign(i) * factorial(2 * i));
const ATAN = inverse(12, (i) => sign(i) * (2 * i + 1)), LOG = inverse(12, (i) => 2 * i + 1);

/** Sine of `a` plus `turns` quarter turns. */
function wave(a: number, turns: number): number {
  const n = Math.round(a / (Math.PI / 2)), r = a - n * QUARTER - n * REST, z = r * r, q = (((n + turns) % 4) + 4) % 4;
  const v = q % 2 ? series(z, COS) : r * series(z, SIN);
  return q > 1 ? -v : v;
}
export const sin = (a: number): number => wave(a, 0);
export const cos = (a: number): number => wave(a, 1);

/** Arc tangent of 0 to 1. */
function atan(t: number): number {
  // Turned back by an eighth of a circle where it is steep, then halved: what is left is small enough for the series.
  const steep = t > 0.4, s = steep ? (t - 1) / (t + 1) : t, h = s / (1 + Math.sqrt(1 + s * s)), v = 2 * h * series(h * h, ATAN);
  return steep ? Math.PI / 4 + v : v;
}

/** Direction of (x, y), from -π to π. */
export function atan2(y: number, x: number): number {
  const ax = Math.abs(x), ay = Math.abs(y);
  if (ax === 0 && ay === 0) return 0;
  const a = ay <= ax ? atan(ay / ax) : Math.PI / 2 - atan(ax / ay), b = x < 0 ? Math.PI - a : a;
  return y < 0 ? -b : b;
}

/** Natural logarithm of a number above zero. */
export function log(v: number): number {
  if (!(v > 0 && v < Infinity)) throw new RangeError(`log(${v})`);
  let m = v, e = 0;
  while (m > Math.SQRT2) { m /= 2; e++; }
  while (m < Math.SQRT1_2) { m *= 2; e--; }
  const s = (m - 1) / (m + 1);
  return e * Math.LN2 + 2 * s * series(s * s, LOG);
}

export const hypot = (x: number, y: number): number => Math.sqrt(x * x + y * y);
