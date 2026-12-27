import { beats, cellOf } from './beats';
import { HOME, TAU, bell, clamp, folded, mix, outBack, outCubic, roll, scaled, shatter, smooth, type Color, type Cut, type Scene, type Shape, type Site } from './kit';

/**
 * Monte Carlo: the ground splits, and several buildings that might be stand over it at once, none of them quite in place. Rock and crystal push up
 * between them while they come to agree. Then the posterior collapses: all of them fall into the one that is real.
 */
const SLATE: Color = [0.05, 0.048, 0.085], UMBER: Color = [0.022, 0.021, 0.036], VIOLET: Color = [0.26, 0.05, 1], AMETHYST: Color = [0.36, 0.13, 0.78], PALE: Color = [0.42, 0.36, 0.95], DEEP: Color = [0.008, 0.004, 0.02], SIDE: Color = [0.02, 0.018, 0.034], GHOST: Color = [0.075, 0.06, 0.19], GRIT: Color = [0.085, 0.072, 0.11];
/** Seconds from the end of the work until all of them have become one. */
const GHOSTS = 3, HIT = 0.13;

interface Mass { foot: readonly [number, number]; faces: Face[]; at: number; seed: number; /** How far it stands above the ground until the end, px. */ high: number }
/** One side of a broken rock: its tone and lean, and whether it is seen from its edge below. */
interface Face { shape: Shape; facet: number; low: boolean }
interface Prism { x: number; y: number; wide: number; high: number; lean: number; at: number; seed: number; key: number }
interface Plan { masses: Mass[]; prisms: Prism[] }

/** The number that gives a side of a rock its lean away from the middle, and with it one of three tones: towards the sun, across, away. */
function lean(dx: number, dy: number): number {
  const sun = -(dx + dy) / (Math.hypot(dx, dy) * Math.SQRT2 || 1), from = sun > 0.35 ? 0.67 : sun < -0.35 ? 0.01 : 0.34, a = Math.atan2(dy, dx);
  return (a + Math.ceil((from * 41 - a) / TAU) * TAU) / 41;
}

function plan(s: Site): Plan {
  const { box, w, h, id } = s, W = box.x1 - box.x0, H = box.y1 - box.y0, { at } = beats(s.type);
  const masses = shatter(box, cellOf(w), id * 7).map((c, i): Mass => ({ foot: c.foot, high: (w < 80 ? 3 : 5) + (w < 80 ? 7 : 11) * roll(i + id, 19), seed: i + 1, faces: c.tris.map((shape): Face => { const [ax, ay, bx, by, qx, qy] = (shape as Extract<Shape, { k: 'tri' }>).p, dx = (bx + qx) / 2 - ax, dy = (by + qy) / 2 - ay; return { shape, facet: lean(dx, dy), low: dy > 0 }; }), at: 0.4 * (Math.abs(c.x - (box.x0 + box.x1) / 2) / W) + 0.34 * ((box.y1 - c.y) / H) + 0.62 * roll(i + id, 4) }));
  [...masses].sort((a, b) => a.at - b.at).forEach((m, i, l) => { m.at = at[Math.floor((i / l.length) * at.length)]; });
  const n = Math.round((w + h) / (w < 80 ? 14 : 11)), prisms = Array.from({ length: n }, (_, i): Prism => {
    const a = ((i + 0.6 * roll(i, id)) / n) * TAU, k = 0.86 + 0.26 * roll(i, id + 2), c = Math.cos(a), d = Math.sin(a), big = roll(i, id + 5);
    return { x: c * w * 0.5 * k, y: d * h * 0.5 * k, wide: 8 + 8 * big, high: (d < -0.2 ? 34 : 17) + 28 * big * (d > 0.3 ? 0.5 : 1), lean: c * 12 + bell(i, id) * 4, at: 0.16 + 0.5 * roll(i + 9, id), seed: i + (id % 50) * 1.3, key: 300 + i };
  }).sort((a, b) => a.y - b.y);
  return { masses, prisms };
}

export function stochastic(scene: Scene, s: Site, cuts: readonly Cut[]): void {
  const { masses, prisms } = (s.plan ??= plan(s)) as Plan, { x, y, w, h, id, progress: p, time: t, done } = s, { host, body } = scene, lost = s.gone < 0 ? 0 : clamp(s.gone / 0.85), end = Math.max(0, done), hit = clamp(end / HIT), after = Math.max(0, end - HIT), strain = smooth(0.86, 1, p);

  // ---- the ground ----
  const first = s.since(1, 0), open = clamp(outCubic(first / 0.5) * 0.55 + 0.45 * smooth(0, 0.16, p)) * (1 - smooth(0.2, 1.1, after)) * (1 - smooth(0.25, 1, lost));
  scene.fissure(x, y + 2, w * 1.08, h * 1.08, open, (1 + 0.25 * Math.sin(t * 1.3 + id)) * (1 - 0.6 * smooth(0.28, 0.6, p)) + 1.7 * strain + 5 * Math.exp(-after * 6) * (hit >= 1 ? 1 : 0), UMBER, VIOLET, (id % 60) * 3.7, t);
  if (s.once(1, first, 0.02)) { host.thud(0.9); host.dust(x, y, 0, 5, 9, 0, 0, 0.09); for (let i = 0; i < 9; i++) { const a = roll(i, id) * TAU; host.splinter(x + Math.cos(a) * w * 0.3, y + Math.sin(a) * h * 0.3, Math.cos(a) * 30, Math.sin(a) * 24, 70 + 70 * roll(i, 3), GRIT, 0.8, false); } }
  // Mist creeps out of the splits.
  if (done < 0.2) for (let i = 0; i < (w > 80 ? 9 : 6); i++) {
    const run = t * 0.33 + i * 0.377 + roll(i, id), born = Math.floor(run), life = run - born, a = roll(born + i * 7, id) * TAU, r = 0.2 + 0.42 * roll(born + i, 5);
    host.mist(x + Math.cos(a) * w * r + 8 * life, y + Math.sin(a) * h * r - 13 * life + 4, 12 + 15 * life, 0.25 + 0.6 * life, roll(i, born), [0.085, 0.05, 0.19], 0.4 * Math.sin(Math.PI * life) * Math.min(1, open * 2) * (1 - lost));
  }

  // ---- what might be ----
  // The spread shrinks as samples come in; at the end it trembles, and then there is none.
  const wide = w * (mix(0.2, 0.1, smooth(0.1, 0.86, p)) + 0.08 * strain), pale = (0.8 * smooth(0.03, 0.09, p) - 0.3 * smooth(0.25, 0.6, p) + 0.5 * strain) * (done < 0 ? 1 : 1 - clamp((done - HIT) / 0.1)) * (1 - lost), fill = 0.22 * (1 - smooth(0.2, 0.4, p));
  const ghost = (g: number, late = 0): void => {
    // On their way in each of them draws a trail of itself.
    if (late > 0 && (done < 0 || done > HIT + late)) return; const spread = wide * (1 - clamp((end - late) / HIT) ** 2.2) + 18 * outCubic(lost);
    if (pale < 0.02) return;
    const beat = t * (p > 0.86 ? 7 : 1.7) * (s.calm ? 0.3 : 1) + g * 0.37, n = Math.floor(beat), k = outCubic((beat - n) / 0.34), base = (g / GHOSTS) * TAU + id, draw = (row: number): number => mix(bell(g * 9 + n - 1, id + row), bell(g * 9 + n, id + row), k);
    scene.ghost(s, cuts.slice(0, 1), (Math.cos(base) * 0.75 + draw(0) * 0.55) * spread, (Math.sin(base) * 0.42 + draw(40) * 0.3) * spread, 1 + draw(80) * 0.0035 * spread, GHOST, scaled(PALE, 1 + 1.6 * hit), pale * (0.8 + 0.2 * roll(g, Math.floor(t * 14))) * (late > 0 ? 0.4 : 1), g + (n % 9), fill);
  };
  ghost(0);

  // ---- rock and crystal ----
  const prism = (near: boolean): void => {
    for (const c of prisms) {
      if (c.y > h * 0.12 !== near) continue;
      const since = s.since(c.key, c.at); if (since < 0) continue;
      const k = outBack(since / 0.75, 1.5) * mix(0.5, 1, smooth(0.62, 0.88, p)) * (1 - smooth(0, 0.16, after)) * (1 - smooth(0.05, 0.7, lost));
      scene.crystal(body, x + c.x, y + c.y, c.wide * Math.min(1, 0.4 + 0.6 * k), c.high * k, c.lean * k, { ripe: 0.3 + 0.7 * smooth(0.5, 0.9, p), color: SLATE, tip: AMETHYST, glow: 0.35 + 0.9 * strain, seed: c.seed });
      if (s.once(c.key, since)) { host.dust(x + c.x, y + c.y, 0, 2, 5, 0, 0, 0.09); for (let i = 0; i < 3; i++) host.splinter(x + c.x, y + c.y, bell(i, c.seed) * 22, bell(c.seed, i) * 16, 60 + 50 * roll(i, c.seed), GRIT, 0.5, false); }
    }
  };
  prism(false);
  const crust = done < 0 ? 1 - 0.42 * smooth(0.7, 0.88, p) : 0.7 * (1 - smooth(0, 0.22, after)), gain = done < 0 ? 0.08 : 0.08 + 0.92 * clamp(after / 0.1) + (hit >= 1 ? 1.7 * Math.exp(-after * 5) : 0), quake = done >= 0 || p < 0.86 || s.calm ? 0 : bell(Math.floor(t * 20), id) * 0.8 * strain;
  if (done >= 0) scene.whole(s, cuts, { crust, tint: SLATE, gain });
  else for (const m of masses) {
    const high = m.high * (1 - smooth(0.68, 0.9, p)) * (1 - lost);
    const since = s.since(500 + m.seed, m.at); if (since < 0) continue;
    // Each one grows out of its own foot, askew at first, and grinds into place.
    const k = clamp(since / 1.05), grow = lost > 0 ? 1 - smooth(0.05 + 0.3 * roll(m.seed, 2), 0.95, lost) : outBack(k, 1.05); if (grow < 0.03) continue;
    const rest = k >= 1 && lost === 0, small = 1 - Math.min(1, grow);
    const at = rest ? (quake === 0 && high < 0.3 ? HOME : { ...HOME, dx: quake * bell(m.seed, 6), dy: -high }) : { m: folded(bell(m.seed, 3) * 0.42 * small, Math.PI / 2, grow, Math.min(1, 0.35 + 0.65 * grow)), px: m.foot[0], py: m.foot[1], dx: 0, dy: 10 * small - high * Math.min(1, grow), z: 0 };
    // It has a body: its dark side under it, down to the ground.
    if (high > 1) for (const k of [1, 0.5]) for (const f of m.faces) if (f.low) scene.piece(s, cuts, f.shape, { ...at, dy: at.dy + high * k * Math.min(1, grow) }, { facet: 0.4, crust: 1, tint: SIDE, gain: 0 });
    for (const f of m.faces) scene.piece(s, cuts, f.shape, at, { facet: f.facet, crust: mix(1, crust, smooth(0.6, 2.4, since)), tint: SLATE, gain, seam: scaled(AMETHYST, 0.7 * Math.exp(-Math.max(0, since - 0.5) * 1.6) + 0.02 + 0.2 * strain), tilt: bell(m.seed, 7) * 0.5 * (1 - k) });
    if (s.once(500 + m.seed, since, 0.1)) { const [fx, fy] = m.foot; host.dust(x + fx, y + fy, 0, 2, 6, 0, 0, 0.1); host.splinter(x + fx, y + fy, bell(m.seed, 1) * 40, bell(m.seed, 2) * 20, 90, GRIT, 0.7, false); host.flash(x + fx, y + fy, 8, 60, VIOLET, 1, 0.35); }
  }
  prism(true); for (const late of [0.07, 0.035]) for (const g of [0, 1, 2]) ghost(g, late);
  ghost(1); ghost(2);

  // ---- collapse ----
  host.lamp(x, y + h * 0.22, 14, 130 + w * 0.25, VIOLET, (0.45 + 0.1 * Math.sin(t * 2.1 + id) + 0.8 * strain) * open);
  const wave = after / 0.36; if (hit >= 1 && wave < 1) scene.shock(x, y, mix(w * 0.4, w * 0.86 + 6, outCubic(wave)), 12, DEEP, scaled(VIOLET, 2.2 * (1 - wave)), 0.97 * (1 - wave) ** 0.45);
  if (s.once(900, done, HIT)) {
    host.thud(1.7); host.flash(x, y, 26, 190, VIOLET, 4.5, 0.26);
    for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU, c = Math.cos(a), d = Math.sin(a), v = 60 + 110 * roll(i, id); host.splinter(x + c * w * 0.42, y + d * h * 0.42, c * v, d * v * 0.8, 60 + 130 * roll(i, 8), i % 3 ? GRIT : AMETHYST, 0.9, false); host.dust(x + c * w * 0.5, y + d * h * 0.5, 0, 1, 9, c * (60 + 60 * roll(i, 2)), d * 70, 0.075); }
  }
  if (s.gone >= 0 && s.once(990, s.gone)) {
    host.flash(x, y, 18, 150, VIOLET, 2.4, 0.4); host.thud(0.7); host.dust(x, y, 0, 7, 11, 0, 0, 0.08);
    for (let i = 0; i < 9; i++) { const a = roll(i, id) * TAU; host.splinter(x + Math.cos(a) * w * 0.3, y + Math.sin(a) * h * 0.3, Math.cos(a) * 60, Math.sin(a) * 50, 60 + 70 * roll(i, 4), i % 2 ? AMETHYST : GRIT, 0.8, false); }
  }
}
