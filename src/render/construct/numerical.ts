import { beats, cellOf, cellsOf } from './beats';
import { HOME, clamp, folded, mix, outBack, outCubic, roll, smooth, type Color, type Cut, type Host, type Scene, type Shape, type Site } from './kit';

/**
 * Finite differences: a deck of steel drops to the ground, a scaffold divides the space above it into cells, and one block of armour after the
 * other falls into its cell and is welded in, red cells first and then the black ones. At the end the scaffold comes down and the hull settles.
 */
const STEEL: Color = [0.05, 0.053, 0.06], POLE: Color = [0.115, 0.115, 0.125], DARK: Color = [0.04, 0.042, 0.048], RUST: Color = [0.3, 0.145, 0.05], AMBER: Color = [1, 0.5, 0.12], ARC: Color = [1, 0.86, 0.62], GUN: Color = [0.105, 0.115, 0.135];
/** Seconds until the deck lies there, until a block does, and of the torch around it; thickness of the deck, px; fall of things that are let go. */
const DROP = 0.3, FALL = 0.36, WELD = 0.95, DECK = 5, G = 210;

type P3 = readonly [number, number, number];
interface Block { shape: Extract<Shape, { k: 'rect' }>; at: number; foot: boolean }
interface Bar { a: P3; b: P3; side: P3; wide: number; style: 0 | 1 | 2; color: Color; /** Share of the work at which it goes up, and at which it is let go. */ up: number; off: number; near: boolean; post: boolean; seed: number }
interface Plan { blocks: Block[]; bars: Bar[]; high: number }

function plan(s: Site): Plan {
  const { box, w, h } = s, W = box.x1 - box.x0, H = box.y1 - box.y0, [nx, ny] = cellsOf(s.type, cellOf(w), 2), { at } = beats(s.type), blocks: Block[] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) blocks.push({ shape: { k: 'rect', x: box.x0 + (i * W) / nx - (i ? 0 : 6), y: box.y0 + (j * H) / ny - (j ? 0 : 6), w: W / nx + (i ? 0 : 6) + (i === nx - 1 ? 6 : 0), h: H / ny + (j ? 0 : 6) + (j === ny - 1 ? 6 : 0) }, at: ((i + j) % 2) * 0.62 + (1 - j / ny) * 0.16 + roll(s.id * 3 + i, j) * 0.5, foot: j === ny - 1 });
  blocks.sort((a, b) => a.at - b.at).forEach((b, i) => { b.at = at[i]; });
  // The scaffold stands a little outside, and a little higher than what grows in it.
  const high = Math.max(26, (-h / 2 - box.y0) / 0.7 + 14), X = w / 2 + 5, Y = h / 2 + 4, cols = Math.max(2, Math.round(w / 32)), tiers = Math.max(2, Math.round(high / 24)), bars: Bar[] = [];
  const bar = (a: P3, b: P3, side: P3, wide: number, style: Bar['style'], color: Color, up: number, off: number, near: boolean, post = false): void => { bars.push({ a, b, side, wide, style, color, up, off, near, post, seed: bars.length }); };
  for (const near of [false, true]) {
    const y = near ? Y : -Y;
    for (let i = 0; i <= cols; i++) { const x = mix(-X, X, i / cols), outer = i === 0 || i === cols; if (near && !outer && cols > 2 && i % 2) continue; bar([x, y, 0], [x, y, high], [1, 0, 0], outer ? 6.5 : 3.6, outer ? 1 : 0, outer ? POLE : RUST, 0.045 + 0.05 * roll(i, near ? 1 : 2), 0.925 + 0.05 * roll(i, 5), near, true); }
    for (let k = 1; k <= tiers; k++) { const z = (high * k) / tiers, top = k === tiers; bar([-X - 3, y, z], [X + 3, y, z], [0, 0, 1], top ? 5 : 3.2, top ? 2 : 0, top ? STEEL : RUST, 0.085 + 0.12 * (k / tiers) + (near ? 0.02 : 0), 0.93 - 0.06 * (k / tiers) - (near ? 0.012 : 0), near); }
    // Braces, turn and turn about.
    for (let i = 0; i < cols; i++) { const k = (i + (near ? 1 : 0)) % 2; if (near && i > 0 && i < cols - 1) continue; const z0 = (high / tiers) * k, z1 = z0 + high / tiers; bar([mix(-X, X, i / cols), y, k ? z0 : z1], [mix(-X, X, (i + 1) / cols), y, k ? z1 : z0], [0, 0, 1], 2.2, 0, POLE, 0.17 + 0.05 * roll(i, 8), 0.865 + 0.02 * roll(i, 9), near); }
  }
  for (const x of [-X, X]) for (let k = 1; k <= tiers; k++) { const z = (high * k) / tiers; bar([x, -Y, z], [x, Y, z], [1, 0, 0], 3.2, 0, POLE, 0.13 + 0.09 * (k / tiers), 0.92 - 0.05 * (k / tiers), false); }
  return { blocks, bars, high };
}

/** The bright point of a torch: light, a star, and drops of steel that fall. */
function torch(host: Host, x: number, y: number, z: number, t: number, seed: number, dt: number, k: number): void {
  // It stutters: strikes, burns, breaks off.
  const beat = Math.floor(t * 17), on = roll(seed, beat) < 0.72 ? 0.5 + 0.5 * roll(beat, seed + 3) : 0;
  if (on <= 0) return;
  host.lamp(x, y + 6, z + 6, 62, ARC, 2.8 * (0.6 + 0.4 * on) * k); host.spot(x, y - z * 0.7, 12 * on * k, [0.9, 0.72, 0.5], 0.9); host.spot(x, y - z * 0.7, 4.5, [1, 1, 1], 2.4 * on);
  if (Math.random() < dt * 34 * k) host.sparks(x, y, Math.max(2, z), Math.PI / 2, 1.9, 2, 95, ARC);
}

export function numerical(scene: Scene, s: Site, cuts: readonly Cut[]): void {
  const { blocks, bars, high } = (s.plan ??= plan(s)) as Plan, { x, y, w, h, progress: p, time: t, box, done, dt } = s, { host, body, floor } = scene, fell = s.gone < 0 ? 0 : s.gone, lost = clamp(fell / 0.9);

  // ---- the deck ----
  const came = s.since(1, 0), hang = came < DROP ? 78 * (1 - (came / DROP) ** 2) : 3.2 * Math.abs(Math.sin((came - DROP) * 16)) * Math.exp(-(came - DROP) * 9), sink = done < 0 ? 0 : smooth(0.25, 0.95, done), solid = (1 - sink) * (1 - smooth(0.55, 1, lost));
  if (came >= 0 && solid > 0.02) {
    const X = w / 2 + 9, Y = h / 2 + 7, z = hang + DECK * (1 - sink);
    scene.plate(floor, [x - X, y - Y, z], [X * 2, 0, 0], [0, Y * 2, 0], { style: 0, cell: 32, color: STEEL, metal: 0.55, lit: 1 - 0.6 * smooth(0.25, 0.5, p), alpha: solid });
    scene.plate(floor, [x - X, y + Y, z], [X * 2, 0, 0], [0, 0, -DECK * (1 - sink) - (came < DROP ? 4 : 0)], { style: 1, cell: 16, color: DARK, alpha: solid });
  }
  if (s.once(1, came, DROP)) {
    host.thud(1.1); host.flash(x, y, 14, 120, AMBER, 0.9, 0.16);
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a); host.dust(x + c * (w / 2 + 8), y + d * (h / 2 + 6), 0, 1, 8, c * 85, d * 70, 0.13); }
  }

  // Material lies ready on it, and is used up.
  const store = came < DROP || done >= 0 ? 0 : 1 - lost;
  for (const [i, [ex, ey]] of [[-0.28, 0.24], [0.1, -0.16]].entries()) {
    if (w < 80 && i) continue;
    const left = Math.max(0, 3 - Math.floor(smooth(0.2, 0.6, p) * 3.2)) * (store > 0.4 ? 1 : 0), W = w * 0.24, X = x + ex * w - W / 2, Y = y + ey * h;
    for (let k = 0; k < left; k++) { const z = hang + DECK + 6 * (k + 1), d = 2 * k; scene.plate(body, [X + d, Y - 13, z], [W, 0, 0], [0, 13, 0], { style: 3, color: GUN, metal: 0.5 }); scene.plate(body, [X + d, Y, z], [W, 0, 0], [0, 0, -5.4], { style: 1, cell: 12, color: DARK }); }
    if (left) for (let k = 0; k < 5; k++) scene.beam(body, [X + W + 9 + k * 3.4, Y - 17, hang + DECK + 2], [X + W + 9 + k * 3.4, Y + 8, hang + DECK + 2], 2.2, [1, 0, 0], { style: 0, color: RUST, seed: k });
  }

  // ---- the scaffold ----
  const frame = (near: boolean): void => {
    for (const q of bars) {
      if (q.near !== near) continue;
      const since = s.since(200 + q.seed, q.up); if (since < 0) continue;
      const grown = outCubic(since / 0.42), off = Math.max(s.since(400 + q.seed, q.off), done < 0 ? -1 : done - 0.01), falls = Math.max(off, s.gone < 0 ? -1 : fell - 0.12 * roll(q.seed, 3)), base = DECK + hang * 0.6;
      let { a, b } = q, alpha = 1;
      if (falls > 0 && q.post) {
        // Posts slide into the deck; without one to hold them they topple.
        const k = clamp(falls / 0.42) ** 2; if (k >= 1) continue;
        if (s.gone >= 0) b = [a[0] + (a[0] > 0 ? 1 : -1) * high * Math.sin(k * 1.5), a[1] + (near ? 14 : -6) * k, high * Math.cos(k * 1.5)]; else b = [a[0], a[1], high * (1 - k)];
      } else if (falls > 0) {
        // Let go: one end first, then it lies there for a moment.
        const out = Math.min(16, falls * 34) * (near ? 1 : -0.4), z0 = Math.max(1, a[2] - G * falls * falls), z1 = Math.max(1, b[2] - G * Math.max(0, falls - 0.07) ** 2);
        alpha = 1 - smooth(0.62, 0.95, falls); if (alpha <= 0.02) continue;
        if (s.once(600 + q.seed, falls, Math.sqrt(a[2] / G))) { host.dust(x + mix(a[0], b[0], roll(q.seed, 1)), y + a[1] + out, 0, 2, 5, 0, near ? 18 : 0, 0.12); host.sparks(x + a[0], y + a[1] + out, 2, 0, Math.PI, 2, 60, AMBER); }
        a = [a[0], a[1] + out, z0]; b = [b[0], b[1] + out, z1];
      }
      const A: P3 = [x + a[0], y + a[1], a[2] + base], B: P3 = [mix(A[0], x + b[0], grown), mix(A[1], y + b[1], grown), mix(A[2], b[2] + base, grown)];
      scene.beam(body, A, B, q.wide, q.side, { style: q.style, color: q.color, heat: falls > 0 ? 0 : 0.9 * Math.exp(-Math.max(0, since - 0.3) * 1.5), seed: q.seed, alpha });
      if (q.seed % 2 === 0 && s.once(800 + q.seed, since, 0.4)) host.sparks(B[0], B[1], B[2], 0, Math.PI, 3, 80, ARC);
    }
  };
  frame(false);

  // ---- the blocks ----
  const settle = done < 0 ? 0 : done < 0.12 ? 6 * (1 - (done / 0.12) ** 2) : 1.6 * Math.abs(Math.sin((done - 0.12) * 20)) * Math.exp(-(done - 0.12) * 11), lift = 6 * smooth(0.9, 0.97, p), glowing = done < 0.12 ? 0.1 : 1 + 1.8 * Math.exp(-(done - 0.12) * 4);
  let hot = false;
  if (done >= 0) scene.whole(s, cuts, { gain: glowing, crust: done < 0.12 ? 0.28 : 0, tint: GUN }, settle);
  else if (s.gone < 0) for (const [i, b] of blocks.entries()) if (s.since(1000 + i, b.at) >= FALL) scene.piece(s, cuts, b.shape, { ...HOME, dy: 4, z: lift }, { crust: 1, tint: DARK, facet: 0.1, gain: 0 });
  if (done < 0) for (const [i, b] of blocks.entries()) {
    const since = s.since(1000 + i, b.at); if (since < 0) continue;
    // One cell after the other is blown clean, and the finished hull is under it.
    const clean = s.since(1300 + i, 0.845 + (0.085 * i) / blocks.length), blown = clean < 0 ? 0 : outCubic(clean / 0.22), bare = 1 - 0.78 * blown;
    const q = b.shape, cx = q.x + q.w / 2, cy = q.y + q.h / 2;
    if (s.gone >= 0) {
      const f = Math.max(0, fell - 0.2 * roll(i, 4)), flat = 1 - smooth(0.35, 0.8, f); if (flat <= 0.03) continue;
      scene.piece(s, cuts, q, { m: folded((roll(i, 6) - 0.5) * 3 * Math.min(f, 0.5), Math.PI / 2, flat), px: cx, py: cy, dx: (roll(i, 7) - 0.5) * 60 * f, dy: Math.min(230 * f * f, Math.max(0, box.y1 - 8 - cy) + 4), z: 0 }, { crust: 0.85, tint: GUN, facet: 0.4, gain: 0 });
      continue;
    }
    const k = clamp(since / FALL), z = 64 * (1 - k * k) + (k < 1 ? 0 : 3.5 * Math.abs(Math.sin((since - FALL) * 22)) * Math.exp(-(since - FALL) * 12)), burn = since > FALL ? Math.exp(-(since - FALL) * 0.5) : 0, wide = outBack(since / 0.16, 0.6);
    scene.piece(s, cuts, q, k < 1 || z > 0.6 ? { m: [wide, 0, 0, wide], px: cx, py: cy, dx: 0, dy: 0, z: z + lift } : { ...HOME, z: lift }, { crust: bare, tint: GUN, facet: 0.36 + 0.28 * roll(i, 12), gain: glowing, seam: [1.9 * burn * burn, 0.62 * burn * burn, 0.1 * burn].map((v, n) => v + [1.5, 0.75, 0.25][n] * (clean < 0 ? 0 : Math.exp(-clean * 9))) as unknown as Color, tilt: k < 1 ? -0.25 : 0 });
    if (s.once(1300 + i, clean)) { host.dust(x + cx, y + cy, 6, 2, 5, cx > 0 ? 45 : -45, 0, 0.34); host.flash(x + cx, y + cy, 20, 70, AMBER, 0.9, 0.12); }
    if (s.once(1000 + i, since, FALL)) { host.dust(x + cx, y + Math.min(box.y1, q.y + q.h), 2, b.foot ? 3 : 1, 6, 0, 0, 0.12); host.sparks(x + cx, y + q.y + q.h, 4, 0, Math.PI, 6, 120, ARC); host.flash(x + cx, y + q.y + q.h, 18, 90, AMBER, 1.9, 0.14); if (b.foot || w > 100) host.thud(0.35); }
    // The torch runs once around the block.
    if (since > FALL && since < FALL + WELD) {
      hot = true;
      const { w: W, h: H } = q, a = ((since - FALL) / WELD) * 2 * (W + H), [ex, ey] = a < W ? [a, H] : a < W + H ? [W, H + W - a] : a < 2 * W + H ? [2 * W + H - a, 0] : [0, a - 2 * W - H];
      torch(host, x + clamp(q.x + ex, box.x0, box.x1), y + clamp(q.y + ey, box.y0, box.y1) + 14, 20, t, s.id + i, dt, 1);
    }
  }
  frame(true);
  // Whoever builds here holds a torch too, and it burns brightest while a block is hot.
  if (s.hand && done < 0 && s.gone < 0) { const [hx, hy] = s.hand, gx = clamp(hx, x - w / 2, x + w / 2), gy = clamp(hy, y - h / 2, y + h / 2 + 4), k = Math.min(1, 15 / (Math.hypot(gx - hx, gy - hy) || 1)); torch(host, mix(hx, gx, k), mix(hy, gy, k), 9, t + 0.4, s.id + 77, dt, hot ? 1.15 : 0.85); }

  // ---- steam, and the weight of it ----
  host.lamp(x, y + h * 0.25, 30, 150, AMBER, (0.3 + 0.1 * Math.sin(t * 5 + s.id)) * (done < 0 ? 1 : 1 - clamp(done)) * (1 - lost));
  if (s.gone < 0 && p > 0.86 && done < 0.55) for (const [i, side] of [-1, 1, -1, 1].entries()) if (Math.random() < dt * (done >= 0 && done < 0.35 ? 30 : 8)) host.dust(x + side * (w / 2 - 2), y + (i < 2 ? -0.12 : 0.3) * h, 13, 1, done >= 0 ? 9 : 6, side * (done >= 0 ? 150 : 95), 6, 0.42);
  if (s.once(1900, done, 0.12)) {
    host.thud(2.2); host.flash(x, y + h * 0.5 + 8, 8, 190, ARC, 6, 0.07); host.flash(x, y + h * 0.3, 16, 200, AMBER, 3.4, 0.3);
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a); host.dust(x + c * (w / 2 + 6), y + d * (h / 2 + 8), 0, 1, 10, c * 130, d * 100, 0.13); if (i % 2) host.splinter(x + c * (w / 2 + 6), y + d * (h / 2 + 8), c * 70, d * 55, 50, DARK, 0.6, true); }
    for (const [ex, ey] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) host.sparks(x + ex * w * 0.48, y + ey * h * 0.46, 4, Math.atan2(ey, ex), 0.8, 7, 170, ARC);
  }
  if (s.gone >= 0 && s.once(1990, fell, 0.25)) {
    host.thud(1.2); host.flash(x, y, 20, 150, AMBER, 2.2, 0.25); host.dust(x, y, 4, 9, 13, 0, 0, 0.1);
    for (let i = 0; i < 10; i++) { const a = roll(s.id, i) * Math.PI * 2; host.splinter(x + Math.cos(a) * w * 0.3, y + Math.sin(a) * h * 0.3, Math.cos(a) * 70, Math.sin(a) * 60, 90 + 90 * roll(i, 2), i % 3 ? GUN : AMBER, 0.9, true); }
  }
}
