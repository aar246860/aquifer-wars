/** Sounds made for the film from sums, so that nothing has to be looked for elsewhere: mono, seconds and Hz. */
const TAU = Math.PI * 2;
/** Noise that is the same on every run. */
function dice(seed) { let s = seed; return () => { s = (s + 0x6D2B79F5) | 0; let r = Math.imul(s ^ (s >>> 15), 1 | s); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 2147483648 - 1; }; }
/** Lets one band through; `f` is its middle. State-variable filter. */
function band(rate, q) { let low = 0, mid = 0; return (x, f) => { const g = Math.tan(Math.PI * Math.min(f, rate * 0.45) / rate), h = (x - (1 / q + g) * mid - low) / (1 + g / q + g * g), b = g * h + mid; mid = g * h + b; const l = g * b + low; low = g * b + l; return b; }; }
const make = (rate, seconds, f) => Float32Array.from({ length: Math.round(rate * seconds) }, (_, i) => f(i / rate));

/** Air and two gliding voices that rise and break off on the beat. */
export function riser(rate, seconds = 1.2) {
  const n = dice(5), f = band(rate, 2.2); let a = 0, b = 0;
  return make(rate, seconds, (t) => { const k = t / seconds, hz = 130 * 2 ** (2.6 * k); a += hz / rate; b += (hz * 1.507) / rate; const saw = (p) => 2 * (p - Math.floor(p + 0.5)); return (f(n(), 260 * 2 ** (4.7 * k)) * 1.5 + (saw(a) + saw(b)) * 0.16) * k ** 2.2 * Math.min(1, (seconds - t) / 0.02) * (0.8 + 0.2 * Math.sin(TAU * t * (5 + 12 * k))); });
}
/** A tone that sinks below what one can name, for the place where the music leaves off. */
export function drop(rate, seconds = 1.9) { let p = 0; return make(rate, seconds, (t) => { p += (30 + 78 * Math.exp(-t * 2.6)) / rate; return Math.tanh(Math.sin(TAU * p) * 1.7) * Math.min(1, t / 0.006) * Math.exp(-t * 1.7) * Math.min(1, (seconds - t) / 0.1); }); }
/** One heavy blow: a kick, a crack, and a tail of air. */
export function blow(rate, seconds = 1.6) {
  const n = dice(9), f = band(rate, 0.8); let p = 0;
  return make(rate, seconds, (t) => { p += (38 + 150 * Math.exp(-t * 26)) / rate; return (Math.tanh(Math.sin(TAU * p) * 2.2) * Math.exp(-t * 3.4) + f(n(), 500 + 5200 * Math.exp(-t * 9)) * (1.2 * Math.exp(-t * 28) + 0.16 * Math.exp(-t * 3.2))) * Math.min(1, t / 0.002) * Math.min(1, (seconds - t) / 0.1); });
}
