import { CELL, beats } from './beats';
import { HOME, TAU, bell, clamp, folded, mix, outBack, outCubic, roll, shatter, smooth, type Color, type Cut, type Scene, type Shape, type Site } from './kit';

/**
 * Monte Carlo: the ground splits, and several buildings that might be stand over it at once, none of them quite in place. Rock and crystal push up
 * between them while they come to agree. Then the posterior collapses: all of them fall into the one that is real.
 */
const SLATE: Color = [0.045, 0.04, 0.062], UMBER: Color = [0.024, 0.02, 0.03], VIOLET: Color = [0.34, 0.1, 1], AMETHYST: Color = [0.42, 0.18, 0.86], DEEP: Color = [0.012, 0.006, 0.028], GHOST: Color = [0.1, 0.075, 0.2], GRIT: Color = [0.085, 0.072, 0.11];
/** Seconds from the end of the work until all of them have become one. */
const GHOSTS = 4, HIT = 0.13;

interface Mass { foot: readonly [number, number]; tris: Shape[]; at: number; seed: number }
interface Prism { x: number; y: number; wide: number; high: number; lean: number; at: number; seed: number; key: number }
interface Plan { masses: Mass[]; prisms: Prism[] }

function plan(s: Site): Plan {
  const { box, w, h, id } = s, W = box.x1 - box.x0, H = box.y1 - box.y0, { at } = beats(s.type);
  const masses = shatter(box, CELL, id * 7).map((c, i): Mass => ({ foot: c.foot, tris: c.tris, seed: i + 1, at: 0.4 * (Math.abs(c.x - (box.x0 + box.x1) / 2) / W) + 0.34 * ((box.y1 - c.y) / H) + 0.62 * roll(i + id, 4) }));
  [...masses].sort((a, b) => a.at - b.at).forEach((m, i, l) => { m.at = at[Math.floor((i / l.length) * at.length)]; });
  const n = Math.round((w + h) / 11), prisms = Array.from({ length: n }, (_, i): Prism => {
    const a = ((i + 0.6 * roll(i, id)) / n) * TAU, k = 0.86 + 0.26 * roll(i, id + 2), c = Math.cos(a), d = Math.sin(a), big = roll(i, id + 5);
    return { x: c * w * 0.5 * k, y: d * h * 0.5 * k, wide: 7 + 8 * big, high: (d < -0.2 ? 30 : 15) + 26 * big * (d > 0.3 ? 0.5 : 1), lean: c * 12 + bell(i, id) * 4, at: 0.16 + 0.5 * roll(i + 9, id), seed: i + (id % 50) * 1.3, key: 300 + i };
  }).sort((a, b) => a.y - b.y);
  return { masses, prisms };
}

export function stochastic(scene: Scene, s: Site, cuts: readonly Cut[]): void {
  const { masses, prisms } = (s.plan ??= plan(s)) as Plan, { x, y, w, h, id, progress: p, time: t, done } = s, { host, body } = scene, lost = s.gone < 0 ? 0 : clamp(s.gone / 0.85), end = Math.max(0, done), hit = clamp(end / HIT), after = Math.max(0, end - HIT), strain = smooth(0.86, 1, p);

  // ---- the ground ----
  const first = s.since(1, 0.0005), open = clamp(outCubic(first / 0.5) * 0.42 + 0.58 * smooth(0, 0.25, p)) * (1 - smooth(0.2, 1.1, after)) * (1 - smooth(0.25, 1, lost));
  scene.fissure(x, y + 2, w * 1.08, h * 1.08, open, 0.5 + 0.35 * Math.sin(t * 1.3 + id) + 1.6 * strain + 5 * Math.exp(-after * 6) * (hit >= 1 ? 1 : 0), UMBER, VIOLET, (id % 60) * 3.7, t);
  if (s.once(1, first, 0.02)) { host.thud(0.9); host.dust(x, y, 0, 5, 9, 0, 0, 0.09); for (let i = 0; i < 9; i++) { const a = roll(i, id) * TAU; host.splinter(x + Math.cos(a) * w * 0.3, y + Math.sin(a) * h * 0.3, Math.cos(a) * 30, Math.sin(a) * 24, 70 + 70 * roll(i, 3), GRIT, 0.8, false); } }
  // Mist creeps out of the splits.
  if (done < 0.2) for (let i = 0; i < (w > 80 ? 9 : 6); i++) {
    const run = t * 0.33 + i * 0.377 + roll(i, id), born = Math.floor(run), life = run - born, a = roll(born + i * 7, id) * TAU, r = 0.2 + 0.42 * roll(born + i, 5);
    host.mist(x + Math.cos(a) * w * r + 8 * life, y + Math.sin(a) * h * r - 13 * life + 4, 12 + 15 * life, 0.25 + 0.6 * life, roll(i, born), [0.085, 0.05, 0.19], 0.4 * Math.sin(Math.PI * life) * Math.min(1, open * 2) * (1 - lost));
  }

  // ---- what might be ----
  // The spread shrinks as samples come in; at the end it trembles, and then there is none.
  const spread = mix(30, 8, smooth(0.04, 0.84, p)) * (w > 100 ? 1.25 : w > 80 ? 1.1 : 0.95) * (1 - hit ** 3) + 46 * outCubic(lost), pale = (0.5 * smooth(0.005, 0.07, p) - 0.2 * smooth(0.25, 0.7, p) + 0.25 * smooth(0.86, 0.99, p)) * (done < 0 ? 1 : 1 - clamp((done - HIT * 0.7) / 0.05)) * (1 - lost);
  const ghost = (g: number): void => {
    if (pale < 0.02) return;
    const beat = t * (p > 0.86 ? 7 : 1.7) * (s.calm ? 0.3 : 1) + g * 0.37, n = Math.floor(beat), k = outCubic((beat - n) / 0.34), base = (g / GHOSTS) * TAU + id, draw = (row: number): number => mix(bell(g * 9 + n - 1, id + row), bell(g * 9 + n, id + row), k);
    scene.ghost(s, cuts, (Math.cos(base) * 0.75 + draw(0) * 0.55) * spread, (Math.sin(base) * 0.42 + draw(40) * 0.3) * spread, 1 + draw(80) * 0.0035 * spread, GHOST, scaled(g % 2 ? VIOLET : AMETHYST, 0.9), pale * (0.75 + 0.25 * roll(g, Math.floor(t * 14))) * (g < 2 ? 1 : 0.55), g + (n % 9));
  };
  ghost(0); ghost(1);

  // ---- rock and crystal ----
  const prism = (near: boolean): void => {
    for (const c of prisms) {
      if (c.y > h * 0.12 !== near) continue;
      const since = s.since(c.key, c.at); if (since < 0) continue;
      const k = outBack(since / 0.75, 1.5) * (1 - smooth(0, 0.16, after)) * (1 - smooth(0.05, 0.7, lost));
      scene.crystal(body, x + c.x, y + c.y, c.wide * Math.min(1, 0.4 + 0.6 * k), c.high * k, c.lean * k, { ripe: 0.35 + 0.65 * smooth(c.at, c.at + 0.3, p), color: SLATE, tip: AMETHYST, glow: 0.4 + 1.2 * strain, seed: c.seed });
      if (s.once(c.key, since)) { host.dust(x + c.x, y + c.y, 0, 2, 5, 0, 0, 0.09); for (let i = 0; i < 3; i++) host.splinter(x + c.x, y + c.y, bell(i, c.seed) * 22, bell(c.seed, i) * 16, 60 + 50 * roll(i, c.seed), GRIT, 0.5, false); }
    }
  };
  prism(false);
  const crust = done < 0 ? 1 - 0.45 * smooth(0.45, 0.85, p) : 0.55 * (1 - smooth(0, 0.22, after)), gain = done < 0 ? 0.12 : 0.12 + 0.88 * clamp(after / 0.1) + (hit >= 1 ? 1.7 * Math.exp(-after * 5) : 0), quake = done >= 0 || p < 0.86 || s.calm ? 0 : bell(Math.floor(t * 20), id) * 0.8 * strain;
  if (done >= 0) scene.whole(s, cuts, { crust, tint: SLATE, gain });
  else for (const m of masses) {
    const since = s.since(500 + m.seed, m.at); if (since < 0) continue;
    // Each one grows out of its own foot, askew at first, and grinds into place.
    const k = clamp(since / 1.05), grow = lost > 0 ? 1 - smooth(0.05 + 0.3 * roll(m.seed, 2), 0.95, lost) : outBack(k, 1.05); if (grow < 0.03) continue;
    const rest = k >= 1 && lost === 0, small = 1 - Math.min(1, grow);
    const at = rest ? (quake === 0 ? HOME : { ...HOME, dx: quake * bell(m.seed, 6) }) : { m: folded(bell(m.seed, 3) * 0.42 * small, Math.PI / 2, grow, Math.min(1, 0.35 + 0.65 * grow)), px: m.foot[0], py: m.foot[1], dx: 0, dy: 10 * small, z: 0 };
    for (const f of m.tris) scene.piece(s, cuts, f, at, { facet: roll(m.seed, 31), crust: mix(1, crust, smooth(0.6, 2.4, since)), tint: SLATE, gain, seam: scaled(AMETHYST, 0.85 * Math.exp(-Math.max(0, since - 0.5) * 1.3) + 0.04 + 0.35 * strain), tilt: bell(m.seed, 7) * 0.5 * (1 - k) });
    if (s.once(500 + m.seed, since, 0.1)) { const [fx, fy] = m.foot; host.dust(x + fx, y + fy, 0, 2, 6, 0, 0, 0.1); host.splinter(x + fx, y + fy, bell(m.seed, 1) * 40, bell(m.seed, 2) * 20, 90, GRIT, 0.7, false); host.flash(x + fx, y + fy, 8, 60, VIOLET, 1, 0.35); }
  }
  ghost(2); prism(true); ghost(3);

  // ---- collapse ----
  host.lamp(x, y + h * 0.22, 14, 130 + w * 0.25, VIOLET, (0.8 + 0.25 * Math.sin(t * 2.1 + id) + 1.4 * strain) * open);
  const wave = after / 0.5; if (hit >= 1 && wave < 1) scene.shock(x, y, mix(w * 0.35, w * 1.25 + 20, outCubic(wave)), 34 * (1 - 0.4 * wave), DEEP, scaled(VIOLET, 2.2 * (1 - wave)), 0.9 * (1 - wave) ** 0.7);
  if (s.once(900, done, HIT)) {
    host.thud(1.7); host.flash(x, y, 26, 220, VIOLET, 5, 0.3); host.ring(x, y, w * 0.3, w + 16, scaled(VIOLET, 0.3), 0.35);
    for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU, c = Math.cos(a), d = Math.sin(a), v = 60 + 110 * roll(i, id); host.splinter(x + c * w * 0.42, y + d * h * 0.42, c * v, d * v * 0.8, 60 + 130 * roll(i, 8), i % 3 ? GRIT : AMETHYST, 0.9, false); if (i % 2) host.dust(x + c * w * 0.5, y + d * h * 0.5, 0, 1, 9, c * 90, d * 70, 0.085); }
  }
  if (s.gone >= 0 && s.once(990, s.gone)) {
    host.flash(x, y, 18, 150, VIOLET, 2.4, 0.4); host.thud(0.7); host.dust(x, y, 0, 7, 11, 0, 0, 0.08);
    for (let i = 0; i < 9; i++) { const a = roll(i, id) * TAU; host.splinter(x + Math.cos(a) * w * 0.3, y + Math.sin(a) * h * 0.3, Math.cos(a) * 60, Math.sin(a) * 50, 60 + 70 * roll(i, 4), i % 2 ? AMETHYST : GRIT, 0.8, false); }
  }
}

const scaled = (c: Color, k: number): Color => [c[0] * k, c[1] * k, c[2] * k];
