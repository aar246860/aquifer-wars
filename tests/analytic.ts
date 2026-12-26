/** Exact solutions for one well in an endless, uniform aquifer. They share nothing with the solver they are held against. */
const EULER = 0.5772156649015329;

/** Theis (1935): the well function W(u) = E1(u). */
export function wellFunction(u: number): number {
  if (u <= 1) {
    let sum = -EULER - Math.log(u), term = 1;
    for (let k = 1; k < 60; k++) { term *= -u / k; sum -= term / k; }
    return sum;
  }
  let f = 0;
  for (let k = 200; k >= 1; k--) f = k / (1 + k / (u + f));
  return Math.exp(-u) / (u + f);
}
export const theis = (Q: number, T: number, S: number, r: number, t: number): number => (Q / (4 * Math.PI * T)) * wellFunction((r * r * S) / (4 * T * t));

/** Hantush and Jacob (1955): the same with leakage from above, 1/d, by direct integration over y = exp(x). */
export function hantush(Q: number, T: number, S: number, leak: number, r: number, t: number): number {
  const u = (r * r * S) / (4 * T * t), b = (r * r * leak) / (4 * T), from = Math.log(u), to = Math.log(u + 60), n = 20000, dx = (to - from) / n;
  let sum = 0;
  for (let k = 0; k <= n; k++) { const y = Math.exp(from + k * dx); sum += Math.exp(-y - b / y) * (k === 0 || k === n ? 0.5 : 1); }
  return (Q / (4 * Math.PI * T)) * sum * dx;
}

type C = [re: number, im: number];
const mul = ([a, b]: C, [c, d]: C): C => [a * c - b * d, a * d + b * c];
const div = ([a, b]: C, [c, d]: C): C => { const m = c * c + d * d; return [(a * c + b * d) / m, (b * c - a * d) / m]; };
const root = ([a, b]: C): C => { const m = Math.hypot(a, b), re = Math.sqrt((m + a) / 2); return [re, b / (2 * re)]; };
/** K0(z) for Re z > 0, from its integral over exp(-z cosh t). */
function besselK0([x, y]: C): C {
  const n = 4000, top = Math.acosh(1 + 45 / x), dt = top / n;
  let re = 0, im = 0;
  for (let k = 0; k <= n; k++) {
    const c = Math.cosh(k * dt), e = Math.exp(-x * c) * (k === 0 || k === n ? 0.5 : 1);
    re += e * Math.cos(y * c); im -= e * Math.sin(y * c);
  }
  return [re * dt, im * dt];
}

/**
 * Drawdown when the flux lags behind the gradient, q + tau dq/dt = -T grad h. In Laplace space
 *   s(p) = Q (1 + tau p) / (2 pi T p)  K0( r sqrt(S p (1 + tau p) / T) ),
 * inverted by the Fourier series of Abate and Whitt (1995) with Euler summation. The front, at r = t sqrt(T / (S tau)), is a
 * singular spike; the series is good to four digits once it has passed.
 */
export function laggingTheis(Q: number, T: number, S: number, tau: number, r: number, t: number): number {
  const A = 18.4, N = 200, M = 12;
  const f = (p: C): C => { const lag: C = [1 + tau * p[0], tau * p[1]], z = root(mul([(S / T) * p[0], (S / T) * p[1]], lag)); return div(mul(lag, besselK0([r * z[0], r * z[1]])), p); };
  const term = (k: number): number => (k % 2 ? -1 : 1) * f([A / (2 * t), (k * Math.PI) / t])[0];
  let sum = term(0) / 2;
  const partial: number[] = [];
  for (let k = 1; k <= N + M; k++) { sum += term(k); if (k >= N) partial.push(sum); }
  let binomial = 1, mean = 0;
  for (let k = 0; k <= M; k++) { mean += binomial * partial[k]; binomial = (binomial * (M - k)) / (k + 1); }
  return ((Q / (2 * Math.PI * T)) * (Math.exp(A / 2) / t) * mean) / 2 ** M;
}
