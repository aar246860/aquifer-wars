// Second stages of the agents. Attention: many eyes on long necks, all lines to one point. Physics-informed networks: heavy plates and a cage of light that does not give.
import { add, ball, bar, box, corners, disc, group, loft, mat, round, seam, TAU, THREE, torus, turned } from './kit.js';
import { PLAN } from './agents.js';
import { frames } from './parts.js';

const { HEX, node, spark, guard, emitter, datalake, cloud } = PLAN;
const frame = (g, at, turn, k = 1) => { const f = new THREE.Group(); f.position.set(...at); f.rotation.order = 'ZYX'; f.rotation.set(...turn); f.scale.setScalar(k); g.add(f); return f; };
const LASER = { color: '#3A4A10', emit: '#E6FF7A' }, TEAL = { color: '#0C3A2A', emit: '#3CFFB0' }, TEAL_HI = { color: '#14503C', emit: '#A8FFDC' };

// ---- attention ---------------------------------------------------------------------------------

/** One head: a faceted hood with a lens of many faces in it. Looks along +x. */
function eye(g, r) {
  const ringOf = (x, k) => HEX(r * k, TAU / 12).map(([a, b]) => [x, a, b]);
  loft(g, 'obsidian', ringOf(-r * 1.25, 0.42), ringOf(-r * 0.2, 1)); loft(g, 'slate', ringOf(-r * 0.2, 1), ringOf(r * 0.5, 0.94)); loft(g, 'ash', ringOf(r * 0.5, 1.02), ringOf(r * 0.68, 1.02));
  loft(g, 'lime', ringOf(r * 0.66, 0.84), ringOf(r * 0.84, 0.66)); loft(g, mat('limeHi', LASER), ringOf(r * 0.8, 0.6), ringOf(r * 1.08, 0.26));
  ringOf(-r * 0.2, 1.01).forEach((p, i, l) => bar(g, 'lime', p, l[(i + 1) % 6], r * 0.055, r * 0.055, 8)); for (const s of [1, -1]) loft(g, 'obsidian', [[-r * 0.6, s * r * 0.7, r * 0.3], [r * 0.3, s * r * 0.9, r * 0.2], [r * 0.3, s * r * 0.9, r * 0.6], [-r * 0.6, s * r * 0.6, r * 0.6]], [[-r * 1.5, s * r * 1.3, r * 1.1], [-r * 1.3, s * r * 1.35, r * 1.1], [-r * 1.3, s * r * 1.35, r * 1.2], [-r * 1.5, s * r * 1.3, r * 1.2]]);
}
/** Three long guns under three eyes, spread like a fan and all looking ahead. */
function heads(g) {
  for (const [y, z, x, r] of [[0, 52, 2, 7.6], [19, 40, -1, 6.4], [-19, 40, -1, 6.4]]) {
    bar(g, 'ash', [0, y * 0.22, 30], [x - 7, y * 0.9, z - 2], 1.9, 1.5, 10); ball(g, 'slate', [x - 7, y * 0.9, z - 2], 2.8); eye(frame(g, [x, y, z], [0, 0, 0]), r);
    bar(g, 'obsidian', [x + 2, y, z - r - 1.6], [x + 20, y, z - r - 1.6], 2.5, 2.2, 8); bar(g, 'ash', [x + 20, y, z - r - 1.6], [x + 37, y, z - r - 1.6], 1.6, 1.4, 8); bar(g, mat('limeHi', LASER), [x + 37, y, z - r - 1.6], [x + 40.5, y, z - r - 1.6], 2.1, 1.3, 8);
    for (const d of [8, 13, 18]) torus(g, 'lime', [x + d, y, z - r - 1.6], 2.6, 0.7, [0, Math.PI / 2, 0]); box(g, 'slate', [x + 3, y, z - r - 2], [6, 4, 5], 0.6);
  }
}
/** x, y to the north, height and size of the three towers; all look down to the yard before the hall. */
const TOWERS = [[-69, 20, 80, 15], [0, 50, 98, 17], [69, 20, 80, 15]], AIM = [0, -66, 8];
function towers(g) {
  for (const [x, y, z, r] of TOWERS) {
    loft(g, 'obsidian', HEX(r * 1.15).map(([a, b]) => [a + x, b + y, 0]), HEX(r * 0.95).map(([a, b]) => [a + x, b + y, 9])); HEX(r * 0.97).forEach(([a, b], i, l) => bar(g, 'lime', [a + x, b + y, 9], [l[(i + 1) % 6][0] + x, l[(i + 1) % 6][1] + y, 9], 0.9, 0.9, 8));
    loft(g, 'slate', HEX(r * 0.52).map(([a, b]) => [a + x, b + y, 9]), HEX(r * 0.3).map(([a, b]) => [a + x, b + y, z - r * 0.7])); for (const k of [0.3, 0.52, 0.74]) { const h = 9 + (z - 9) * k; loft(g, 'ash', HEX(r * 0.56).map(([a, b]) => [a + x, b + y, h]), HEX(r * 0.5).map(([a, b]) => [a + x, b + y, h + 3])); box(g, 'lime', [x, y - r * 0.5, h + 4], [2.4, 1.6, 7], 0.4); }
  }
}
function head(g, i) {
  const [x, y, z, r] = TOWERS[i], d = [AIM[0] - x, AIM[1] - y, AIM[2] - z], flat = Math.hypot(d[0], d[1]), f = frame(g, [x, y, z], [0, Math.atan2(-d[2], flat) * 0.62, Math.atan2(d[1], d[0])]);
  eye(f, r); const l = Math.hypot(...d), from = [x + (d[0] / l) * r * 1.4, y + (d[1] / l) * r * 1.4, z + (d[2] / l) * r * 1.1];
  bar(g, mat('limeHi', { ...LASER, glass: 0.7 }), from, AIM, 1.5, 0.9, 8); if (i === 1) { torus(g, mat('limeHi', { ...LASER, glass: 0.6 }), [AIM[0], AIM[1], 1.5], 5, 0.7); ball(g, mat('limeHi', LASER), AIM, 2); }
}

// ---- physics-informed networks -----------------------------------------------------------------

/** Leaf of a tower shield: a folded plate, pointed below, with a straight line of light down the fold. Faces +x. */
function leaf(g, w, h, m = 'obsidian') {
  const a = [[0, -w / 2, h * 0.2], [0, 0, 0], [0, w / 2, h * 0.2], [0, w / 2, h * 0.86], [0, 0, h], [0, -w / 2, h * 0.86]], out = ([, y, z], x, k) => [x + (1 - Math.abs(y) / (w / 2)) * 3.6, y * k, h / 2 + (z - h / 2) * k];
  loft(g, 'bone', a.map((p) => out(p, -2.2, 1.05)), a.map((p) => out(p, 0, 1.05))); loft(g, m, a.map((p) => out(p, 0, 0.98)), a.map((p) => out(p, 2.4, 0.84)));
  bar(g, mat('green', TEAL_HI), [7, 0, h * 0.14], [7, 0, h * 0.86], 1.15, 1.15, 8); for (const s of [1, -1]) { bar(g, mat('green', TEAL), [6.6, 0, h * 0.56], [3.6, s * w * 0.4, h * 0.74], 0.9, 0.9, 8); bar(g, mat('green', TEAL), [6.6, 0, h * 0.34], [3.6, s * w * 0.4, h * 0.5], 0.9, 0.9, 8); }
}
/** The shield: carried close at first, then set down with two more leaves beside it. */
function shield(g, up) {
  const x = up ? 27 : 23; for (const s of [1, -1]) bar(g, 'ash', [8, s * 6, 20], [x - 2, s * 7, 24], 2.5, 2.1, 10);
  leaf(frame(g, [x, 0, up ? 0 : 4], [0, -0.1, 0]), 30, up ? 52 : 46);
  if (!up) { for (const s of [1, -1]) leaf(frame(g, [x - 8, s * 17, 9], [0, -0.06, s * 0.95]), 15, 34, 'slate'); return; }
  for (const s of [1, -1]) { leaf(frame(g, [x - 7, s * 27, 0], [0, -0.1, s * 0.52]), 25, 46, 'slate'); bar(g, mat('green', TEAL_HI), [x + 4, s * 14, 50], [x - 2, s * 24, 47], 1, 1, 8); box(g, 'bone', [x + 2, s * 9, 0], [12, 5, 4], 0.8); }
  // The edge that is held: straight, level, and shut.
  const e = [[x - 14, -40, 54], [x + 3, 0, 62], [x - 14, 40, 54]]; for (const i of [0, 1]) bar(g, mat('green', TEAL_HI), e[i], e[i + 1], 1, 1, 8); for (const p of e) ball(g, 'bone', p, 2.3);
}
const PX = 72, PY = 54, PZ = 74;
/** Straight beams between four pylons, and plates on the corners of the hall. */
function hold(g) {
  for (const [x, y] of corners(PX, PY)) {
    const s = Math.sign(x), t = Math.sign(y); box(g, 'obsidian', [x, y, 0], [22, 20, 8], 1.1); loft(g, 'slate', round(4, 10, 8, TAU / 8).map(([a, b, c]) => [a + x, b + y, c]), round(4, 5.6, PZ, TAU / 8).map(([a, b, c]) => [a + x, b + y, c]));
    box(g, 'bone', [x, y, PZ], [13, 13, 4], 0.8); box(g, mat('green', TEAL_HI), [x, y, PZ + 4], [7, 7, 6], 0.8); for (const d of [1, -1]) box(g, mat('green', TEAL), [x + (d > 0 ? s * 7 : 0), y + (d > 0 ? 0 : t * 7), 12], [2, 2, 44], 0.3);
    leaf(frame(g, [x + s * 8, y + t * 9, 0], [0, -0.12, Math.atan2(t * 1.5, s)]), 30, t < 0 ? 34 : 44);
  }
  for (const z of [30, 52, PZ]) for (const s of [1, -1]) { const m = mat('green', z === PZ ? TEAL_HI : TEAL), far = s > 0 ? mat('green', { ...TEAL, glass: 0.4 }) : m, r = z === PZ ? 1.7 : 1.15; bar(g, far, [-PX + 8, s * PY, z], [PX - 8, s * PY, z], r, r, 8); bar(g, m, [s * PX, -PY + 8, z], [s * PX, PY - 8, z], r, r, 8); }
  for (const x of [-36, 0, 36]) bar(g, mat('green', { ...TEAL, glass: 0.35 }), [x, PY, 6], [x, PY, PZ], 0.8, 0.8, 8); for (const x of [-24, 24]) { bar(g, mat('green', TEAL), [x, PY, PZ], [x, -PY, PZ], 1, 1, 8); } bar(g, mat('green', TEAL), [-PX, 0, PZ], [PX, 0, PZ], 1, 1, 8);
}

const core = (g) => { ball(g, 'dark', [0, 0, 26], 8.6); disc(g, 'dark', [0, 0, 0], 12, 7, 24); disc(g, 'dark', [0, 0, 6], 2.6, 14, 16); }, mass = (g) => { disc(g, 'dark', [0, 0, 0], 13, 8, 24); disc(g, 'dark', [0, 0, 8], 8.2, 29, 24); }, hall = (g) => { datalake(g); cloud(g, 0); };
export const kits = {
  'graph+attention': { half: 92, turns: 32, build: () => group(heads), hold: () => group(core) },
  ...frames('pinn+pinn', 2, (up) => ({ half: 92, turns: 32, build: () => group((g) => shield(g, !!up)), hold: () => group(mass) })),
  'datalake+attention': { half: 160, build: () => group(towers), hold: () => group(datalake) },
  ...frames('datalake+attention/head', 3, (i) => ({ half: 166, build: () => group((g) => head(g, i)), hold: () => group((g) => { datalake(g); towers(g); }) })),
  'datalake+pinn': { half: 160, build: () => group(hold), hold: () => group(datalake) },
};
const old = { graph: (g) => { node(g, 0); spark(g); }, pinn: (g) => { guard(g, 0); emitter(g); } };
export const studies = {
  graph: { half: 90, build: () => group(old.graph) }, 'graph+attention': { half: 90, build: () => group((g) => { old.graph(g); heads(g); }) },
  pinn: { half: 90, build: () => group(old.pinn) }, 'pinn+pinn': { half: 90, build: () => group((g) => { old.pinn(g); shield(g, true); }) },
  datalake: { half: 160, still: true, build: () => group(hall) }, 'datalake+attention': { half: 160, still: true, build: () => group((g) => { hall(g); towers(g); for (const i of [0, 1, 2]) head(g, i); }) }, 'datalake+pinn': { half: 160, still: true, build: () => group((g) => { hall(g); hold(g); }) },
};
