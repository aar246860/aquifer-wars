import { bandsOf, beats } from './beats';
import { HOME, TAU, clamp, folded, inOut, mix, mixed, outBack, outCubic, roll, scaled, smooth, type Color, type Cut, type Place, type Scene, type Shape, type Site } from './kit';

/**
 * Closed form: the ground is ruled into rings that shrink by the same factor every time, hoops of brass stand up around it, and the building
 * folds together out of brass-edged plates that come in mirrored pairs, like the terms of a series that converges. In the end three rings rise,
 * close around it and hold: only then does it light up.
 */
const BRASS: Color = [0.5, 0.27, 0.07], OXIDE: Color = [0.13, 0.17, 0.12], STONE: Color = [0.012, 0.015, 0.018], UNDER: Color = [0.03, 0.028, 0.026], CYAN: Color = [0.1, 0.95, 0.86], GOLD: Color = [1, 0.66, 0.2];
const RINGS = 5, RATIO = 0.27, HIT = 0.13;
/** Share of the work at which a hoop lies down again. */
const LOCKS = [0.86, 0.905, 0.95] as const;

interface Leaf { /** Part of the innermost band. */ inner: boolean; shape: Shape; mid: number; at: number; from: number; way: number }

function plan(s: Site): Leaf[] {
  const { box } = s, cy = (box.y0 + box.y1) / 2, reach = Math.hypot(box.x1, (box.y1 - box.y0) / 2) + 2, { at } = beats(s.type), out: Leaf[] = [];
  let g = 0;
  bandsOf(s.w).forEach(([a, b, n], band) => {
    // Those of the right half, in an order that jumps between below and above; the left half mirrors it.
    const half = Math.ceil(n / 4), right = Array.from({ length: n }, (_, i) => ((i + (n > 2 ? 0.5 : 0)) / n) * TAU).filter((m) => Math.cos(m) > 1e-6).sort((p, q) => Math.sin(q) - Math.sin(p)).map((_, i, l) => l[i % 2 ? half + (i >> 1) : i >> 1] ?? l[i]);
    for (const m of right) {
      for (const side of [1, -1]) out.push({ inner: a === 0, shape: { k: 'arc', cx: 0, cy, r0: a * reach, r1: b * reach + (band ? 0 : 60), mid: side > 0 ? m : Math.PI - m, half: Math.PI / n }, mid: side > 0 ? m : Math.PI - m, at: at[g], from: side * (band % 2 ? -1 : 1) * (1.05 + 0.3 * band), way: ((a + b) / 2) * reach });
      g++;
    }
  });
  return out;
}

export function analytical(scene: Scene, s: Site, cuts: readonly Cut[]): void {
  const leaves = (s.plan ??= plan(s)) as Leaf[], { x, y, w, h, progress: p, time: t, box, done } = s, size = Math.max(w, h), R = size * 0.65, cy = (box.y0 + box.y1) / 2, { host, floor, body } = scene, small = w < 80, flight = beats(s.type).lag / 0.97, slow = s.calm ? 0.25 : 1;
  // Given up: the plates fold away again, faster than they came, and the hoops fall over.
  const lost = s.gone < 0 ? 0 : clamp(s.gone / 0.75), left = 1 - lost, after = done - HIT, end = clamp(after / 1.1);

  // ---- the ruled ground ----
  // It is all there is at first, and steps back once there is a building to look at.
  const locks = LOCKS.map((at, i) => s.since(900 + i, at)), locked = locks.map((at) => outCubic(at / 0.4)), shut = done < 0 ? 0 : clamp(done / HIT) ** 2.2, fade = 1 - smooth(0.02, 0.26, after), rest = 1 - smooth(0.22, 0.34, p), open = outCubic(s.since(1, 0) / 0.9) * left;
  if (fade * open > 0.02) scene.dial(x, y, R * 0.98, open, (0.3 + 0.3 * smooth(0.02, 0.2, p)) * mix(0.4, 1, rest), STONE, mixed(CYAN, GOLD, 0.6), t * slow, mix(0.1, 0.84, rest) * fade * (1 - shut));
  for (let k = 0; k < RINGS; k++) {
    const at = s.since(10 + k, k * 0.036), turn = outBack(at / 0.55, 1.2); if (at < 0) continue;
    // At the lock even the ruled ground draws in to the edge of the building.
    const r = mix(R, size * 0.56, shut) * Math.exp(-RATIO * k) * (1 - 0.2 * lost), wide = mix(4, 2, k / RINGS) * fade * left * (k < 2 ? 1 : rest);
    if (wide < 0.4) continue;
    scene.ring(floor, [x, y, 0.4], [r, 0, 0], [0, r, 0], { wide, from: -Math.PI / 2 + (k % 2 ? 1 : -1) * (1 - turn) * 2.6, arc: clamp(turn), color: k % 2 ? OXIDE : BRASS, metal: 0.8, inlay: k % 2 ? 0 : 1, lit: k === 0 ? clamp(p) : 1, glow: scaled(k === 0 ? CYAN : GOLD, 0.5) });
    if (s.once(10 + k, at, 0.5) && k === 0) host.sparks(x, y - r, 2, 0, Math.PI, 4, 60, GOLD);
  }
  // Ticks click in one after the other around the dial.
  const n = w > 100 ? 48 : small ? 24 : 36, clicks = Math.floor(clamp((p - 0.05) / 0.17) * n) / n;
  if (clicks > 0 && fade * left > 0.05) {
    const r = mix(R, size * 0.56, shut) * 0.945;
    scene.ring(floor, [x, y, 0.5], [r, 0, 0], [0, r, 0], { wide: 0.7, notches: n, long: 5.5, thick: 1.5, from: -Math.PI / 2 + 0.001, arc: clicks, color: BRASS, alpha: fade * left });
    scene.ring(floor, [x, y, 0.6], [r, 0, 0], [0, r, 0], { wide: 0.7, notches: small ? 4 : 8, long: 11, thick: 2.6, from: -Math.PI / 2 + 0.001, arc: clicks, color: [0.8, 0.52, 0.18], alpha: fade * left });
  }

  // ---- hoops of brass, and the three rings that close ----
  const up = s.since(30, 0.15), notch = leaves.reduce((sum, l, i) => (i % 2 ? sum : sum + outBack(clamp((s.since(100 + i, l.at) - flight * 0.72) / 0.4), 2.2)), 0), high = -box.y0 / 0.7;
  const hoop = (side: number): void => {
    if (up >= 0 && done < 0) for (let q = 0; q < (small ? 1 : 2); q++) {
      // Every pair of plates turns them on by an eighth. They lie down one after the other when the plates are home.
      const flat = 1 - locked[q], rise = outBack(up / 1.1, 1.1) * flat * (1 - lost), a = Math.PI / 8 + (q ? -1 : 1) * notch * (Math.PI / 4) + q * Math.PI * 0.5, r = R * (q ? 0.82 : 0.95), tilt = (q ? 0.58 : 0.68) * rise, c = Math.cos(a), d = Math.sin(a), wide = (q ? 3 : 4) * left;
      if (wide < 0.4 || (up > 1 && rise < 0.02 && lost === 0)) continue;
      scene.ring(body, [x, y, high * 0.3 * rise], [c * r, d * r, 0], [-d * r * Math.cos(tilt), c * r * Math.cos(tilt), r * Math.sin(tilt)], { wide, side, color: q ? OXIDE : BRASS, metal: 0.8, notches: q || small ? 0 : 24, long: 2.6, thick: 1.3, inlay: q ? 1 : 0, glow: scaled(GOLD, 0.7) });
    }
    if (done >= 0) for (let k = 0; k < 3; k++) {
      const go = clamp(done / HIT) ** 2.2, gone = smooth(0.12, 0.5, after - 0.05 * k), r = mix(R * (1.12 - 0.1 * k), size * (0.52 - 0.03 * k), go); if (gone >= 0.98) continue;
      scene.ring(body, [x, y, go * high * (0.12 + 0.24 * k)], [r, 0, 0], [0, r * 0.82, 0], { wide: 3.4 * (1 - gone), side, color: BRASS, metal: 0.8, inlay: 1, glow: scaled(k === 1 ? CYAN : GOLD, 1 + (after >= 0 ? 3 * Math.exp(-after * 9) : 1.5 * go)) });
    }
  };
  hoop(-1);

  // ---- the plates ----
  let home = 0;
  const lit = after < 0 ? 0.12 : 1 + 1.15 * Math.exp(-after * 5), echo = Math.max(...locks.map((at) => (at < 0 ? 0 : Math.exp(-at * 6)))), joint = done >= 0 ? 0 : 3 * (1 - smooth(0.88, 0.99, p));
  if (after >= 0) scene.whole(s, cuts, { gain: lit, sheen: mix(box.y0 - 60, box.y1 + 90, clamp((after - 0.05) / 0.8)) });
  else leaves.forEach((l, i) => {
    const since = s.since(100 + i, l.at); if (since < 0) return;
    const k = clamp(since / flight), away = s.gone < 0 ? 0 : outCubic(lost * 1.3);
    if (k >= 1) home++;
    // A line of light runs out along the joint and goes dark; with every hoop that lies down it comes back once.
    if (k >= 1 && away === 0) scene.piece(s, cuts, l.shape, HOME, { gain: lit, rim: l.inner ? joint * (1 - smooth(0.15, 0.9, since - flight)) : joint, seam: scaled(GOLD, 0.8 * Math.exp(-(since - flight) * 3) + 0.5 * echo) });
    else {
      // It opens like a leaf while it swings around, slides in, and snaps. Its back is dark.
      const turn = 1 - inOut(k / 0.86), slide = (1 - outBack(clamp((k - 0.12) / 0.88), 1.15)) * 0.62 + away * 0.6, slim = mix(0.3, 1, smooth(0, 0.6, k)) * (1 - away), a = l.from * turn - away * l.from * 0.8, c = Math.cos(l.mid + a), d = Math.sin(l.mid + a), mx = Math.cos(l.mid) * l.way, my = cy + Math.sin(l.mid) * l.way, wide = mix(0.45, 1, outBack(k / 0.3, 1.2)) * (1 - 0.5 * away);
      // Edge on it is only a splinter: it is seen from where it has a face.
      if (Math.min(slim, wide) < 0.52) return;
      const at: Place = { m: folded(a, l.mid, slim * Math.min(1, wide), wide), px: mx, py: my, dx: c * l.way * (1 + slide) - mx, dy: cy + d * l.way * (1 + slide) - my, z: 26 * (1 - inOut((k - 0.35) / 0.65)) + 20 * away };
      scene.piece(s, cuts, l.shape, { ...at, dy: at.dy + 3.5 }, { crust: 1, tint: UNDER, facet: 0.4, gain: 0 });
      scene.piece(s, cuts, l.shape, at, { gain: 0.1, rim: 4, crust: 0.7 * (1 - smooth(0.25, 0.7, k)), tint: UNDER, facet: 0.4, tilt: (1 - slim) * 0.8 });
    }
    if (s.once(100 + i, since, flight * 0.97)) { const r = l.way + 6, q = l.mid, gx = x + Math.cos(q) * r, gy = y + cy + Math.sin(q) * r; host.flash(gx, gy + 20, 16, 62, GOLD, 1.5, 0.18); host.sparks(gx, Math.max(y - h * 0.5, gy), 8, q, 0.7, 3, 90, GOLD); if (!small) host.dust(gx, Math.min(y + h / 2, gy + 14), 0, 1, 5, 0, 0, 0.1); }
  });
  hoop(1);

  // ---- phase lock ----
  host.lamp(x, y + h * 0.3, 24, 120 + w * 0.3, mixed(CYAN, GOLD, 0.7), (0.3 + 0.015 * home) * left * (1 - end));
  locks.forEach((at, i) => { if ((i < 2 && !(small && i === 1)) && s.once(910 + i, at, 0.36)) { host.flash(x, y, 22, 110, GOLD, 1.3, 0.2); host.dust(x, y + h * 0.5, 0, 2, 6, 0, 10, 0.1); } });
  if (s.once(920, done, HIT)) {
    host.flash(x, y + h * 0.3, 30, 170, GOLD, 3.2, 0.16); host.flash(x, y, 24, 140, CYAN, 2, 0.45); host.spot(x, y + cy, size * 0.55, GOLD, 1.1);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; host.sparks(x + Math.cos(a) * w * 0.52, y + Math.sin(a) * h * 0.46, 8, a, 0.1, 2, 150, i % 2 ? GOLD : CYAN); }
    host.thud(0.8);
  }
  if (after >= 0) for (let i = 0; i < 4; i++) { const a = roll(s.id, 1) * TAU + (i * TAU) / 4, k = Math.sin(Math.PI * clamp((after - 0.05 - i * 0.08) / 0.36)); if (k > 0) host.spot(x + Math.cos(a) * w * 0.4, y + cy * 0.4 + Math.sin(a) * h * 0.3, 8 * k, GOLD, 1.2 * k); }
  if (s.gone >= 0 && s.once(990, s.gone)) {
    host.flash(x, y, 20, 130, GOLD, 2, 0.3); host.dust(x, y + h * 0.2, 2, 4, 8, 0, 0, 0.1);
    for (let i = 0; i < 12; i++) { const a = roll(s.id, i) * TAU, v = 40 + 80 * roll(s.id, i + 30); host.splinter(x + Math.cos(a) * w * 0.3, y + Math.sin(a) * h * 0.3, Math.cos(a) * v, Math.sin(a) * v * 0.8, 60 + 90 * roll(i, s.id), i % 3 ? BRASS : CYAN, 0.8, false); }
  }
}
