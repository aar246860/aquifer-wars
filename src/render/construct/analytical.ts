import { HOME, TAU, clamp, folded, inOut, mix, outBack, outCubic, roll, smooth, type Color, type Cut, type Place, type Scene, type Shape, type Site } from './kit';

/**
 * Closed form: the ground is ruled into rings that shrink by the same factor every time, two hoops of brass stand up around it, and the building
 * folds together out of plates that come in pairs from opposite sides, like the terms of a series that converges.
 */
const BRASS: Color = [0.5, 0.27, 0.07], OXIDE: Color = [0.09, 0.2, 0.18], STONE: Color = [0.012, 0.018, 0.024], CYAN: Color = [0.1, 0.95, 0.86], GOLD: Color = [1, 0.66, 0.2];
const RINGS = 5, RATIO = 0.27, FLIGHT = 1.35;
const LOCKS = [0.86, 0.905, 0.95] as const;

interface Leaf { shape: Shape; mid: number; at: number; from: number; way: number }

function plan(s: Site): Leaf[] {
  const { box } = s, cy = (box.y0 + box.y1) / 2, reach = Math.hypot(box.x1, (box.y1 - box.y0) / 2) + 2, big = s.w > 100, out: Leaf[] = [];
  // From the outside in; every group is a pair that faces each other.
  const bands = s.w < 80 ? [[0.52, 1, 8], [0, 0.52, 4]] : [[0.66, 1, big ? 12 : 8], [0.32, 0.66, 8], [0, 0.32, big ? 4 : 2]], groups = bands.reduce((n, b) => n + b[2] / 2, 0);
  let g = 0;
  bands.forEach(([a, b, n], band) => {
    for (let i = 0; i < n / 2; i++, g++) for (const side of [0, 1]) {
      const mid = (((i + (side * n) / 2) + 0.5) / n) * TAU;
      out.push({ shape: { k: 'arc', cx: 0, cy, r0: a * reach, r1: b * reach + (band ? 0 : 60), mid, half: Math.PI / n }, mid, at: 0.25 + (0.55 * g) / groups, from: (band % 2 ? -1 : 1) * (1.15 + 0.35 * band), way: ((a + b) / 2) * reach });
    }
  });
  return out;
}

export function analytical(scene: Scene, s: Site, cuts: readonly Cut[]): void {
  const leaves = (s.plan ??= plan(s)) as Leaf[], { x, y, w, h, progress: p, time: t, box, done } = s, size = Math.max(w, h), R = size * 0.65, cy = (box.y0 + box.y1) / 2, { host, floor, body } = scene, seat = roll(s.id, 1) * TAU;
  // Given up: the plates fold away again, faster than they came, and the hoops fall over.
  const lost = s.gone < 0 ? 0 : clamp(s.gone / 0.75), left = 1 - lost, end = done < 0 ? 0 : clamp(done / 1.25), slow = s.calm ? 0.25 : 1;

  // ---- the ruled ground ----
  const locks = LOCKS.map((at, i) => s.since(900 + i, at)), locked = locks.map((at) => outCubic(at / 0.26)), fade = 1 - smooth(0.35, 1, end), slam = done < 0 ? 0 : outCubic(done / 0.16), open = outCubic(s.since(1, 0.004) / 0.9) * left;
  if (fade * open > 0.02) scene.dial(x, y, R * 0.98, open, (0.3 + 0.3 * smooth(0.02, 0.25, p)) * (1 + 2 * locked[2]) * fade * (1 - 0.6 * smooth(0.3, 0.8, p)), STONE, mixed(CYAN, GOLD, 0.35), t * slow, 0.84 * fade);
  for (let k = 0; k < RINGS; k++) {
    const at = s.since(10 + k, 0.012 + k * 0.034), turn = outBack(at / 0.55, 1.2); if (at < 0) continue;
    // The outer ones are drawn in, one with every lock; all of them meet at the building when it is done.
    const step = k < 3 ? locked[k] * 0.16 : 0, r = mix(R * Math.exp(-RATIO * k) * (1 - step), size * 0.42, slam * (k < 3 ? 0.75 : 0.4)) * (1 - 0.2 * lost), wide = mix(3.6, 1.8, k / RINGS) * fade * left;
    if (wide < 0.25) continue;
    scene.ring(floor, [x, y, 0.4], [r, 0, 0], [0, r, 0], { wide, from: -Math.PI / 2 + (k % 2 ? 1 : -1) * (1 - turn) * 2.6 + (k === 2 ? inOut(locked[1]) * 0.5 : 0), arc: clamp(turn), color: k % 2 ? OXIDE : BRASS, metal: 0.95, inlay: k % 2 ? 0 : 1, lit: k === 0 ? clamp(p) : 1, glow: scaled(k % 2 ? GOLD : CYAN, 0.55 + 1.6 * slam * (1 - end)) });
    if (s.once(10 + k, at, 0.5)) { host.ring(x, y, r * 0.96, r * 1.03, scaled(GOLD, 0.5), 0.22); if (k === 0) host.sparks(x, y - r, 2, 0, Math.PI, 4, 60, GOLD); }
  }
  // Ticks click in one after the other around the dial.
  const n = w > 100 ? 48 : 36, clicks = Math.floor(clamp((p - 0.05) / 0.17) * n) / n;
  if (clicks > 0 && fade * left > 0.05) {
    const r = R * (1 - 0.16 * locked[0]) * mix(0.945, 0.6, slam);
    scene.ring(floor, [x, y, 0.5], [r, 0, 0], [0, r, 0], { wide: 0.7, notches: n, long: 5.5, thick: 1.5, from: -Math.PI / 2 + 0.001, arc: clicks, color: BRASS, alpha: fade * left });
    scene.ring(floor, [x, y, 0.6], [r, 0, 0], [0, r, 0], { wide: 0.7, notches: 8, long: 11, thick: 2.6, from: -Math.PI / 2 + 0.001, arc: clicks, color: [0.8, 0.52, 0.18], alpha: fade * left });
  }

  // ---- two hoops of brass ----
  const up = s.since(30, 0.17), notch = leaves.reduce((sum, l, i) => (i % 2 ? sum : sum + outBack(clamp((s.since(100 + i, l.at) - FLIGHT * 0.72) / 0.4), 2.2)), 0);
  const hoop = (side: number): void => {
    if (up < 0) return;
    const rise = outBack(up / 1.1, 1.1) * (1 - slam) * (1 - lost), high = (box.y1 - box.y0) * 0.36, close = 1 - 0.1 * locked[1] - 0.12 * locked[2];
    for (const q of [0, 1]) {
      // Every pair of plates turns them on by one notch.
      const a = seat + (q ? -1 : 1) * (notch * 0.42 + t * 0.1 * slow) + q * 1.9, r = R * (q ? 0.8 : 0.93) * close * mix(1, 0.62, slam), tilt = (q ? 1.02 : 0.72) * rise, c = Math.cos(a), d = Math.sin(a), wide = (q ? 2.6 : 3.4) * (1 - smooth(0.1, 0.5, end)) * left;
      if (wide < 0.3) continue;
      // One axis lies on the ground, the other leans up.
      scene.ring(body, [x, y, high * rise * 0.75], [c * r, d * r, 0], [-d * r * Math.cos(tilt), c * r * Math.cos(tilt), r * Math.sin(tilt)], { wide, side, color: q ? OXIDE : BRASS, metal: 0.95, notches: q ? 0 : 24, long: 2.4, thick: 1.1, inlay: q ? 1 : 0, glow: scaled(CYAN, 0.7) });
    }
  };
  hoop(-1);

  // ---- the plates ----
  let home = 0;
  const gain = done < 0 ? 0.22 + 0.5 * locked[2] : 1 + 1.6 * Math.exp(-done * 5), echo = Math.max(...locks.map((at) => (at < 0 ? 0 : Math.exp(-at * 6))));
  if (done >= 0) scene.whole(s, cuts, { gain, sheen: mix(box.y0 - 60, box.y1 + 90, clamp((done - 0.14) / 0.8)) });
  else leaves.forEach((l, i) => {
    const since = s.since(100 + i, l.at); if (since < 0) return;
    const k = clamp(since / FLIGHT), away = s.gone < 0 ? 0 : outCubic(lost * 1.2);
    if (k >= 1) home++;
    // A line of light runs out along the joint and goes dark; with every lock it comes back once.
    if (k >= 1 && away === 0) scene.piece(s, cuts, l.shape, HOME, { gain, seam: scaled(GOLD, 0.9 * Math.exp(-(since - FLIGHT) * 2.6) + 0.6 * echo) });
    else {
      // Edge on at first; it unfolds while it swings around, slides in, and snaps.
      const turn = 1 - inOut(k / 0.86), slide = (1 - outBack(clamp((k - 0.12) / 0.88), 1.15)) * 0.62 + away * 0.7, slim = Math.max(0.03, smooth(0, 0.38, k)) * (1 - 0.97 * smooth(0.1, 1, away)), a = l.from * turn - away * l.from * 0.8, c = Math.cos(l.mid + a), d = Math.sin(l.mid + a), mx = Math.cos(l.mid) * l.way, my = cy + Math.sin(l.mid) * l.way;
      const at: Place = { m: folded(a, l.mid, slim), px: mx, py: my, dx: c * l.way * (1 + slide) - mx, dy: cy + d * l.way * (1 + slide) - my, z: 26 * (1 - inOut((k - 0.35) / 0.65)) + 20 * away };
      scene.piece(s, cuts, l.shape, at, { gain, tilt: (1 - slim) * (Math.sin(l.mid + a) > 0 ? -0.8 : 0.9), seam: scaled(mixed(GOLD, CYAN, 0.25), 0.35 + 0.9 * smooth(0.75, 1, k)) });
    }
    if (s.once(100 + i, since, FLIGHT * 0.97)) { const r = l.way + 6, q = l.mid, gx = x + Math.cos(q) * r, gy = y + cy + Math.sin(q) * r; host.flash(gx, gy + 20, 16, 74, GOLD, 1.7, 0.2); host.sparks(gx, Math.max(y - h * 0.5, gy), 8, q, 0.7, 3, 90, GOLD); }
  });
  hoop(1);

  // ---- phase lock ----
  host.lamp(x, y + h * 0.3, 24, 130 + w * 0.3, mixed(CYAN, GOLD, 0.45), (0.25 + 0.2 * Math.min(1, p * 4) + 0.02 * home) * left * (1 - end));
  locks.forEach((at, i) => { if (s.once(910 + i, at, 0.2)) { host.flash(x, y, 22, 150, GOLD, 1.8, 0.22); host.ring(x, y, R * (1 - 0.1 * i), R * (0.88 - 0.1 * i), scaled(GOLD, 0.8), 0.2); } });
  if (s.once(920, done, 0.12)) {
    host.flash(x, y, 40, 190, GOLD, 4.2, 0.24); host.flash(x, y, 24, 150, CYAN, 2.6, 0.5); host.ring(x, y, R * 0.74, size * 0.66, scaled(GOLD, 0.6), 0.2); host.ring(x, y, size * 0.6, size * 0.8, scaled(CYAN, 0.35), 0.4);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; host.sparks(x + Math.cos(a) * w * 0.55, y + Math.sin(a) * h * 0.55, 3, a, 0.1, 2, 150, i % 2 ? GOLD : CYAN); }
    host.thud(0.7);
  }
  if (done >= 0) for (let i = 0; i < 4; i++) { const a = seat + (i * TAU) / 4, k = Math.sin(Math.PI * clamp((done - 0.1 - i * 0.07) / 0.4)); if (k > 0) host.spot(x + Math.cos(a) * w * 0.42, y + cy * 0.4 + Math.sin(a) * h * 0.3, 9 * k, GOLD, 1.3 * k); }
  if (s.gone >= 0 && s.once(990, s.gone)) {
    host.flash(x, y, 20, 140, CYAN, 2.2, 0.35); host.dust(x, y + h * 0.2, 2, 4, 8, 0, 0, 0.1);
    for (let i = 0; i < 12; i++) { const a = roll(s.id, i) * TAU, v = 40 + 80 * roll(s.id, i + 30); host.splinter(x + Math.cos(a) * w * 0.3, y + Math.sin(a) * h * 0.3, Math.cos(a) * v, Math.sin(a) * v * 0.8, 60 + 90 * roll(i, s.id), i % 3 ? BRASS : CYAN, 0.8, false); }
  }
}

const scaled = (c: Color, k: number): Color => [c[0] * k, c[1] * k, c[2] * k];
const mixed = (a: Color, b: Color, k: number): Color => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
