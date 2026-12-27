import { EPOCHS, cellOf, cellsOf, epochAt } from './beats';
import { HOME, bell, clamp, folded, mix, outBack, outCubic, roll, scaled, smooth, type Color, type Cut, type Place, type Scene, type Shape, type Site } from './kit';

/**
 * Denoising: a cloud of latent samples hangs over a calibrated pad. With every epoch it takes one step towards what it should be, and holds still
 * in between; where it has become certain the points close into facets of dark glass. In the end one ring runs down the hull and seals it.
 */
const EMERALD: Color = [0.03, 0.9, 0.42], TEAL: Color = [0.04, 0.8, 0.6], CARBON: Color = [0.028, 0.034, 0.036], GLASS: Color = [0.05, 0.062, 0.064], UNDER: Color = [0.006, 0.008, 0.008];
const STEP = 0.26, CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const;

interface Facet { shape: Extract<Shape, { k: 'tri' }>; x: number; y: number; at: number; seed: number }
interface Sample { x: number; y: number; nx: number; ny: number; nz: number; size: number; lit: number; at: number; seed: number }
interface Plan { facets: Facet[]; samples: Sample[] }
type P2 = [number, number];

function plan(s: Site): Plan {
  const { box, w, h, id } = s, W = box.x1 - box.x0 + 8, H = box.y1 - box.y0 + 8, [nx, ny] = cellsOf(s.type, cellOf(w), 3), facets: Facet[] = [];
  const off = (i: number, n: number, seed: number): number => (i > 0 && i < n ? (seed - 0.5) * 0.6 : 0);
  const node = (i: number, j: number): P2 => [box.x0 - 4 + (W * (i + off(i, nx, roll(id + i, j)))) / nx, box.y0 - 4 + (H * (j + off(j, ny, roll(id + i, j + 30)))) / ny];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = node(i, j), b = node(i + 1, j), c = node(i, j + 1), d = node(i + 1, j + 1), two: [P2, P2, P2][] = roll(i * 3 + id, j) < 0.5 ? [[a, b, c], [d, c, b]] : [[b, d, a], [c, a, d]];
    two.forEach(([p, q, r], k) => { const seed = facets.length + 1; facets.push({ shape: { k: 'tri', p: [...p, ...q, ...r], edge: [true, true, true] }, x: (p[0] + q[0] + r[0]) / 3, y: (p[1] + q[1] + r[1]) / 3, seed, at: 0.6 * roll(seed, id) + 0.9 * (1 - (j + 0.5 * k) / ny) }); });
  }
  // Which facet becomes certain in which epoch, from the second to the last one: what stands on the ground mostly before what rests on it.
  [...facets].sort((a, b) => a.at - b.at).forEach((f, i, l) => { f.at = 2 + Math.floor((i / l.length) * (EPOCHS - 1)); });
  const samples = Array.from({ length: Math.round((w < 80 ? 1.6 : 2.1) * Math.sqrt(w * h)) }, (_, i): Sample => {
    const f = facets[Math.floor(roll(i, id + 7) * facets.length)], [ax, ay, bx, by, cx, cy] = f.shape.p, u = roll(i, 21), v = roll(i, 22) * (1 - u);
    return { x: ax + (bx - ax) * u + (cx - ax) * v, y: ay + (by - ay) * u + (cy - ay) * v, nx: clamp(bell(i, 1) * 0.3, -0.52, 0.52) * w, ny: clamp(bell(i, 2) * 0.28, -0.46, 0.52) * h, nz: 8 + Math.abs(bell(i, 3)) * 23, size: 2.8 + 3 * roll(i, 5) ** 2, lit: roll(i, 6), at: f.at, seed: i };
  });
  return { facets, samples };
}

export function agents(scene: Scene, s: Site, cuts: readonly Cut[]): void {
  const { facets, samples } = (s.plan ??= plan(s)) as Plan, { x, y, w, h, progress: p, time: t, box, done } = s, { host, floor, body } = scene, lost = s.gone < 0 ? 0 : clamp(s.gone / 0.8), left = 1 - smooth(0.4, 1, lost), end = Math.max(0, done);
  const epoch = p < epochAt(0) ? -1 : Math.min(EPOCHS, Math.floor(((p - epochAt(0)) / (epochAt(EPOCHS) - epochAt(0))) * EPOCHS + 1e-6)), after = (n: number): number => s.since(20 + n, epochAt(n)), since = epoch < 0 ? 0 : after(epoch), pulse = epoch < 0 || done >= 0 ? 0 : Math.exp(-since * 5);

  // ---- the pad and its four brackets ----
  const laid = outCubic(s.since(1, 0) / 0.4), fade = (1 - smooth(0.35, 0.9, end)) * left, X = (w / 2 + 6) * laid, Y = (h / 2 + 5) * laid;
  if (laid * fade > 0.02) scene.plate(floor, [x - X, y - Y, 0.8], [X * 2, 0, 0], [0, Y * 2, 0], { style: 2, color: CARBON, metal: 0.5, glow: scaled(EMERALD, 0.6 + 0.35 * pulse), lit: s.gone >= 0 ? 0 : Math.max(0, epoch) / EPOCHS, alpha: fade });
  // The frame leaps off the pad once when all is sealed.
  const leap = clamp(end / 0.4); if (done >= 0 && leap < 1) { const k = 1 + 0.32 * outCubic(leap); scene.plate(floor, [x - X * k, y - Y * k, 0.8], [X * 2 * k, 0, 0], [0, Y * 2 * k, 0], { style: 2, color: CARBON, glow: scaled(EMERALD, 4), lit: 0, alpha: 0.4 * (1 - leap) }); }
  const corner = (near: boolean): void => {
    for (const [i, [ex, ey]] of CORNERS.entries()) {
      if (ey > 0 !== near) continue;
      const at = s.since(5 + i, 0.012 + 0.016 * i); if (at < 0) continue;
      // They come in from outside and lock; at the end they let go again.
      const out = 40 * (1 - outBack(at / 0.34, 1.3)) + 3 * pulse + 46 * smooth(0.18, 0.6, end) + 40 * smooth(0, 0.8, lost), k = clamp(at / 0.12) * (1 - smooth(0.3, 0.62, end)) * left; if (k < 0.03) continue;
      const bx = x + ex * (w / 2 + 9 + out), by = y + ey * (h / 2 + 7 + out * 0.7), long = Math.min(24, w * 0.3) * k, look = { style: 3, color: CARBON, glow: scaled(EMERALD, 0.35 + 0.6 * pulse), metal: 0.8 } as const;
      scene.beam(body, [bx, by, 3], [bx - ex * long, by, 3], 6, [0, 0, 1], look);
      scene.beam(body, [bx - ex * 3, by, 5], [bx - ex * 3, by - ey * long * 0.8, 5], 5, [1, 0, 0], look);
      scene.beam(body, [bx - ex * 2, by, 0], [bx - ex * 2, by, 15 * k], 5, [1, 0, 0], look);
      if (s.once(5 + i, at, 0.3)) { host.flash(bx, by, 10, 60, EMERALD, 1.4, 0.18); host.dust(bx, by, 0, 1, 5, ex * 20, ey * 14, 0.1); }
    }
  };
  corner(false);

  // ---- the cloud ----
  // How much of it is still noise after so many epochs.
  const noise = (n: number): number => Math.cos(clamp(n / EPOCHS) * Math.PI * 0.5) ** 1.15, go = outCubic(since / STEP), born = outCubic(s.since(2, 0.02) / 0.7), stir = (s.calm ? 1 : 5) * noise(epoch), burst = lost > 0 ? outCubic(lost) * 60 : 0;
  const cloud = (front: boolean): void => {
    if (done >= 0 || epoch < 0) return;
    for (const q of samples) {
      if ((q.seed % 2 === 0) !== front) continue;
      const kept = q.at <= epoch ? 1 - smooth(0.1, 0.5, after(q.at)) : 1; if (kept * left <= 0.02) continue;
      // Where it was after the last step, and where this one takes it. A part of the noise is drawn anew every time.
      const place = (n: number): [number, number, number] => { const k = noise(n), r = 0.21 * k; return [q.x * (1 - k) + (q.nx + clamp(bell(q.seed, n + 60), -1.2, 1.2) * w * r * 0.6) * k, q.y * (1 - k) + (q.ny + clamp(bell(q.seed, n + 90), -1.2, 1.2) * h * r * 0.6) * k, q.nz * k * 1.1]; };
      const a = place(epoch - 1), b = place(epoch), shine = roll(q.seed, Math.floor(t * 9)) < 0.12 ? 0.5 : 0, bright = q.lit > 0.6 + 0.3 * smooth(0.1, 0.5, p);
      const sx = x + mix(a[0], b[0], go) + Math.sin(t * (2 + q.lit * 3) + q.seed) * stir + bell(q.seed, 11) * burst, sy = y + mix(a[1], b[1], go) + Math.cos(t * (1.7 + q.lit * 2) + q.seed * 2) * stir * 0.7 + bell(q.seed, 12) * burst * 0.7, sz = Math.max(0, mix(a[2], b[2], go) + (1 - born) * 60 + burst * roll(q.seed, 13));
      scene.voxel(sx, sy, sz, q.size * mix(1, 0.72, smooth(0.1, 0.45, p)) * born * kept * left * (1 + 0.5 * pulse), bright ? [0.03, 0.16, 0.12] : [0.05, 0.065, 0.065], q.seed % 5 ? EMERALD : TEAL, (bright ? 0.75 : 0.06) + shine + 0.6 * pulse, q.seed);
    }
  };
  cloud(false);

  // ---- the facets ----
  const dive = s.since(60, 0.86), run = clamp((p - 0.86) / 0.11), slit = done < 0 ? 0.08 : 1 + 2 * Math.exp(-Math.max(0, done - 0.25) * 5), Rx = (box.x1 - box.x0) * 0.5 + 9, line = mix(box.y0 - Rx * 0.3 - 8, box.y1 + 6, run), ringing = dive >= 0 && run < 1 && lost === 0;
  const halo = (side: number): void => { if (ringing) scene.ring(body, [x, y + line, 0], [Rx + 2, 0, 0], [0, (Rx + 2) * 0.3, 0], { wide: 5, side, color: [0.2, 0.22, 0.22], metal: 0.8, inlay: 1, glow: scaled(EMERALD, 3.4) }); };
  halo(-1);
  if (done >= 0) scene.whole(s, cuts, { gain: slit, sweep: mix(box.y1 + 6, box.y0 - 10, clamp((done - 0.03) / 0.25)) });
  else for (const f of facets) {
    const first = after(f.at - 2); if (first < 0) continue;
    const second = after(f.at - 1), third = after(f.at), a = outCubic(first / STEP), b = second < 0 ? 0 : outCubic(second / STEP), c = third < 0 ? 0 : outCubic(third / STEP);
    // Far off and small, then nearly there, then exact.
    const loose = lost > 0 ? outCubic(lost) : (1 - c) * mix(1, 0.3, b), size = lost > 0 ? 1 - loose : mix(0.46 * a, 0.8, b) * (1 - c) + c; if (size < 0.04) continue;
    const seam = scaled(EMERALD, third < 0 ? 0.28 : 0.9 * Math.exp(-third * 3.2) + 0.07 * pulse);
    if (loose < 0.002) scene.piece(s, cuts, f.shape, HOME, { facet: roll(f.seed, 31), crust: run >= 1 ? 0 : 1, tint: GLASS, seam: run >= 1 ? [0, 0, 0] : seam, gain: slit, ...(ringing ? { sweep: line, wide: Rx } : {}) });
    else {
      const at: Place = { m: folded(bell(f.seed, 8) * loose * 1.3, f.seed, size * mix(1, 0.75, loose), size), px: f.x, py: f.y, dx: clamp(f.x + bell(f.seed, 9) * 30 * loose, -w * 0.36, w * 0.36) * loose + f.x * (1 - loose) - f.x, dy: clamp(f.y + bell(f.seed, 10) * 24 * loose, box.y0 * 0.7, h * 0.36) * loose + f.y * (1 - loose) - f.y, z: 16 * loose };
      scene.piece(s, cuts, f.shape, { ...at, dy: at.dy + 3 }, { crust: 1, tint: UNDER, facet: 0.1, gain: 0 });
      scene.piece(s, cuts, f.shape, at, { facet: roll(f.seed, 31), crust: 1, tint: GLASS, seam, gain: 0, tilt: bell(f.seed, 14) * 0.6 * loose });
    }
  }
  halo(1); cloud(true); corner(true);

  // ---- light ----
  host.lamp(x, y + h * 0.2, 30, 130 + w * 0.25, EMERALD, (0.3 - 0.15 * smooth(0.3, 0.7, p) + 0.5 * pulse) * (1 - smooth(0.2, 0.9, end)) * left);
  if (ringing) host.lamp(x, y + Math.max(line, -10) + 26, 22, 110, EMERALD, 1.5);
  if (epoch > 0 && done < 0 && s.once(100 + epoch, since)) host.flash(x, y, 34, 110, EMERALD, 0.7, 0.2);
  if (s.once(190, done, 0.04)) {
    host.flash(x, y, 34, 190, EMERALD, 3.4, 0.34); host.thud(0.6);
    for (const [ex, ey] of CORNERS) host.sparks(x + ex * w * 0.5, y + ey * h * 0.5, 6, Math.atan2(ey, ex), 0.25, 4, 170, EMERALD);
  }
  if (s.gone >= 0 && s.once(191, s.gone)) {
    host.flash(x, y, 24, 150, EMERALD, 2.2, 0.3);
    for (let i = 0; i < 10; i++) { const a = roll(s.id, i) * Math.PI * 2; host.splinter(x + Math.cos(a) * w * 0.25, y + Math.sin(a) * h * 0.2 - 10, Math.cos(a) * 90, Math.sin(a) * 70, 70 + 90 * roll(i, 2), GLASS, 0.9, false); }
  }
}
