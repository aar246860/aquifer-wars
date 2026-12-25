/**
 * The black box of the agents for the stage: a machine ground from obsidian, with no face but a field of lime dots. Its shoulders are
 * racks of blades with their lamps between them, a network of light turns behind its head, and over the right hand hangs a cube of weights.
 * Units of 2.5 cm, as for the other heroes.
 */
import { box, bump, clamp, hose, join, lathe, limb, smax, smooth } from '../sdf.mjs';
import { coat, only } from './common.mjs';
import { both, cut, facets, on, put } from './rig.mjs';

const jet = coat([0.046, 0.05, 0.054], { rough: 0.22, metal: 0.2, vary: 0.2 }), slate = coat([0.15, 0.162, 0.166], { rough: 0.38, metal: 0.5, vary: 0.24, wear: 0.02 });
const dull = coat([0.15, 0.155, 0.16], { rough: 0.56, metal: 0.7, vary: 0.24 }), bare = coat([0.4, 0.42, 0.42], { rough: 0.32, metal: 1, vary: 0.2 }), rubber = coat([0.05, 0.053, 0.056], { rough: 0.58 });
/** Dots where `inside` is 1, black glass elsewhere. */
const dots = (inside) => (x, y, z) => ({ c: [0.02, 0.024, 0.024], rough: 0.12, metal: 0, wear: 0, mask: clamp(inside(x, y, z)) });
const light = (more) => () => ({ c: [0.05, 0.09, 0.02], rough: 0.1, metal: 0, glow: more });
const mirror = (n, d) => [[n, d], [[-n[0], n[1], n[2]], d]];

// ---- head: a wedge of black glass -----------------------------------------------------------------------
const HEAD = [0, 0.4, -0.6];
const wedge = facets(HEAD, [...mirror([0.5, 0.16, 1], 5.3), ...mirror([0.62, -0.42, 1], 5.1), ...mirror([0.75, 1, 0.34], 5.5), [[0, 1, -0.24], 6.0], ...mirror([1, 0.06, -0.1], 5.0), ...mirror([1, -0.7, 0], 5.3), [[0, 0.2, -1], 5.8], [[0, -1, 0.1], 5.9]], 0.2);
/** Where the visor is, seen from the front: wide at the brow, narrow at the chin. */
const visorArea = (x, y) => Math.max(Math.abs(x) - 3.7 - 0.2 * Math.min(0, y + 1), y - 2.9 + 0.32 * Math.abs(x), -y - 4.6 + 0.4 * Math.abs(x));
const helm = (x, y, z) => { const d = wedge(x, y, z); return smax(smax(d + 0.16 * bump(Math.abs(x) - 1.5, 0.18) * smooth(3, 4, y), -(d + 1.3), 0.2), z > 0 ? -visorArea(x, y) : -9, 0.2); };
const visor = (x, y, z) => { const d = wedge(x, y, z) + 0.42; return smax(smax(d, -(d + 1), 0.1), Math.max(visorArea(x, y) - 0.3, -z), 0.1); };
const lining = (x, y, z) => wedge(x, y, z) + 1.0;
/** Cheeks that stand off the glass, a blade over the brow, vanes that sweep back from the temples. */
const cheeks = both(join(put(cut([0.55, 2.7, 2.3], 0.7), [4.9, -1.7, 1.4], [0.1, -0.42, 0.16]), put(cut([0.7, 1.7, 2.7], 0.6), [5.3, 1.6, -1.4], [0, 0, 0.06])));
const brow = (x, y, z) => { const d = wedge(x, y, z), v = visorArea(x, y); return smax(smax(Math.abs(d - 0.35) - 0.62, Math.abs(v - 0.62) - 0.62 - 0.1 * Math.max(0, y - 1), 0.16), Math.max(1.2 - y + 0.12 * Math.abs(x), -z), 0.16); };
const vanes = both(join(...[[5.5, 1.8, -1.6, 7.8, 9.4, -8.2, 1.5], [5.7, -0.2, -2.4, 9.6, 5.2, -9.6, 1.15]].map(([a, b, c, d, e, f, w]) => on([a, b, c], [d, e, f], (u, q, o) => { const k = clamp(q / 11); return smax(smax(Math.abs(u) - 0.32, Math.abs(o) - w * (1.05 - 0.85 * k), 0.12), Math.max(-q, q - 10.6), 0.1); }))));
const jaw = put(cut([1.5, 0.95, 1.0], 0.5), [0, -4.9, 3.6], [0.3, 0, 0]);
const neck = lathe([0, -7, -1.6], [0, 1, 0.12], (a, o) => Math.max(o - 3.5 + 0.3 * Math.abs(Math.sin(a * 2.4)), Math.abs(a) - 4));
const gorget = both(join(put(cut([1.5, 2.2, 4.6], 0.8), [5.6, -6.4, -1.0], [0.05, -0.2, -0.45]), put(cut([2.6, 1.3, 1.1], 0.6), [2.6, -7.5, 4.0], [-0.35, 0.35, 0.2])));

// ---- chest: two slabs of obsidian about a field of dots -------------------------------------------------
const CHEST = [0, -13.4, 0];
const breast = facets(CHEST, [...mirror([0.4, 0.42, 1], 7.6), ...mirror([0.44, -0.5, 1], 7.4), ...mirror([1, -0.32, 0.1], 11.6), ...mirror([0.5, 1, 0], 7.6), ...mirror([0.45, -1, 0], 8.8), [[0, 0, -1], 7]], 0.3);
const field = (x, y) => Math.max(Math.abs(x) - 3.1, Math.abs(y + 13.2) - 4.8, (Math.abs(x) + Math.abs(y + 13.2) - 6.7) * 0.7);
/** Conductors ground into the slabs: two side by side, with a jog of 45 degrees. */
const traces = (x, y) => { const u = Math.abs(x) - 5.3 - clamp(y + 15.4, 0, 2.2) + clamp(y + 11, 0, 1.4); let g = 0; for (let i = 0; i < 2; i++) g = Math.max(g, bump(u - 1.5 * i, 0.34)); return g * smooth(-19.4, -18.8, y) * smooth(-7.6, -8.4, y); };
const slabs = (x, y, z) => { const d = breast(x, y, z); return smax(d + 0.3 * traces(x, y) * smooth(2, 3, z), z > 0 ? -(field(x, y) - 0.5) : -9, 0.3); };
const chestField = (x, y, z) => smax(breast(x, y, z) + 1.1, Math.max(field(x, y) - 0.62, 2 - z), 0.1);
const frame = (x, y, z) => { const d = breast(x, y, z); return smax(smax(Math.abs(d + 0.1) - 0.42, Math.abs(field(x, y) - 0.45) - 0.4, 0.15), 1 - z, 0.1); };
const ribs = both(join(...[0, 1, 2].map((i) => put(cut([0.8, 1.0, 3.6], 0.5), [11.3 - 0.75 * i, -13.4 - 2.7 * i, -0.4], [0, 0.1, -0.3]))));
const edges = both(join(limb([4.7, -7.1, 5.9], [10.4, -8.0, 3.2], 0.3), limb([4.4, -19.6, 5.2], [8.6, -18.4, 3.6], 0.3)));

// ---- belly: vertebrae with light between them -------------------------------------------------------------------
const spine = (x, y, z) => { let d = 99; for (let i = 0; i < 3; i++) d = Math.min(d, put(cut([6.9 - 0.4 * Math.abs(i - 1), 1.12, 4.9], 0.95), [0, -22.6 - 2.8 * i, 0.1 - 0.2 * i])(x, y, z)); return d; };
const keels = join(...[0, 1, 2].map((i) => put(cut([1.7, 0.95, 0.9], 0.5), [0, -22.6 - 2.8 * i, 5.0 - 0.2 * i])));
const core = (x, y, z) => Math.min(box([0, -25.5, -0.6], [5.3, 6.6, 3.7], 1.4)(x, y, z), box([0, -14, -2], [9.2, 5.6, 4], 1.5)(x, y, z));
const conduits = both(join(hose([[7.4, -19.5, 2.8], [8.7, -24.5, 3.2], [7.6, -30, 3.2]], 0.7, 1.0, 0.1), hose([[8.3, -19.5, 0.2], [9.9, -24.8, 0.2], [8.6, -30.2, 0.4]], 0.7, 1.0, 0.1)));
const coolant = both(limb([4.6, -20.6, 4.2], [4.9, -30, 4.2], 0.42));

// ---- hips and legs --------------------------------------------------------------------------------------------------
const pelvis = join(put(cut([8.6, 2.5, 5.2], 1.6), [0, -32.2, -0.2]), both(put(cut([1.3, 5.6, 4.6], 0.9), [10.4, -36.6, 0.2], [0, 0, 0.16])));
const tab = facets([0, -35.2, 4.6], [...mirror([0.55, 0.1, 1], 1.7), ...mirror([1, 0.34, 0], 2.9), [[0, 1, 0], 3.4], [[0, -1, 0.3], 5.4], [[0, 0, -1], 1.4]], 0.2);
const TAB = [0, -33.6, 6.2];
const thighs = both(facets([5.8, -41, 0.2], [[[0.5, 0.1, 1], 4.4], [[-0.5, 0.1, 1], 4.4], [[1, 0, 0], 4.0], [[-1, 0, 0], 3.9], [[0.5, 0, -1], 4.4], [[-0.5, 0, -1], 4.4], [[0, 1, 0], 6.4], [[0, -1, 0], 8]], 0.3));
const cuisses = both((x, y, z) => { const p = facets([5.9, -41.4, 0.6], [[[0.42, 0.24, 1], 5.0], [[-0.42, 0.24, 1], 5.0], [[1, 0.1, 0], 4.7], [[-1, 0.1, 0], 4.3], [[0, 0, -1], -0.4], [[0, 1, 0], 4.6], [[0, -1, 0], 8]], 0.25)(x, y, z); return p + 0.24 * bump(y + 41.6 - 0.5 * Math.abs(x - 5.9), 0.24); });
const strips = both(join(limb([5.9, -42.4, 5.6], [5.9, -48, 5.7], 0.3), limb([10.9, -33.4, 4.6], [11.6, -40.2, 4.7], 0.26)));

// ---- shoulders: racks -------------------------------------------------------------------------------------------------
const RACK = [16.6, -6.4, -0.4], LEAN = [0.04, 0, -0.3];
const inRack = (f) => both(put(f, RACK, LEAN));
const blades = inRack((x, y, z) => { let d = 99; for (let i = 0; i < 4; i++) { const w = 6.6 + 0.35 * i, px = x - 0.5 - 0.75 * i, py = y - 4.4 + 2.55 * i; d = Math.min(d, smax(cut([w, 0.78, 6.6], 0.55, 0.1)(px, py, z), (Math.abs(px) + Math.abs(z) - w - 3.4) * 0.7071, 0.14) + 0.14 * bump(Math.abs(z) - 3.2, 0.2)); } return d; });
const bays = inRack((x, y, z) => smax(box([1.5, 0.4, 0], [5.4, 4.6, 5.0], 0.3)(x, y, z), (Math.abs(x - 1.5) + Math.abs(z) - 8.0) * 0.7071, 0.2));
const spikes = inRack(join(on([5.0, 4.4, -2.4], [11.6, 9.4, -5.6], (u, w, o) => smax(smax(Math.abs(u) - 0.45, Math.abs(o) - 1.7 * (1.05 - w / 9.5), 0.12), Math.max(-w, w - 8.9), 0.1), [0, 0, 1])));

// ---- arms --------------------------------------------------------------------------------------------------------------
const SHOULDER = [15.6, -9.6, 0], ELBOW = [20.4, -20.6, -0.8], WRIST = [21.2, -28.2, 6.4], R = (p) => [-p[0], p[1], p[2]];
const upper = both((x, y, z) => limb(SHOULDER, ELBOW, 2.7, 2.3)(x, y, z) + 0.2 * Math.abs(Math.sin(y * 2.1)));
const guard = both(on([17.2, -13.2, 0], ELBOW, (u, w, o) => smax(cut([2.7, 3.4, 3.2], 1.2)(u - 0.5, w - 3.2, o), -(o + 0.6), 0.2)));
const joint = both(join(limb([18.0, -20.6, -0.8], [22.9, -20.6, -0.8], 1.9), limb([17.6, -20.6, -0.8], [23.3, -20.6, -0.8], 1.05)));
const gauntlet = both(on(ELBOW, WRIST, (u, w, o) => { const k = 0.1 * w; return smax(cut([3.4 - k * 0.6, 4.7, 3.3 - k * 0.6], 1.5)(u, w - 5.6, o - 0.2), -box([0, 5.4, 3.7], [1.6, 3.2, 1.0], 0.1)(u, w, o), 0.15) + 0.16 * bump(w - 3.0, 0.2); }));
const window_ = both(on(ELBOW, WRIST, box([0, 5.4, 2.6], [1.7, 3.3, 0.4], 0.1)));
const fin = both(on(ELBOW, WRIST, (u, w, o) => { const q = w + 6.2; return smax(smax(Math.abs(u - 3.5) - 0.36, Math.abs(o + 0.3) - Math.min(2.3, 0.3 + 0.36 * q), 0.12), Math.max(-q, q - 14.6 + 0.8 * Math.abs(o + 0.3)), 0.12); }));
const cuff = both(on(ELBOW, WRIST, (u, w, o) => Math.max(Math.hypot(u, o) - 2.1 + 0.16 * Math.abs(Math.sin(w * 3)), Math.abs(w - 10.6) - 1.3)));
/** Palm, three fingers and a thumb, all plates: `open` spreads and stretches them. */
const claw = (open) => (u, w, o) => {
  let d = cut([1.9, 1.5, 0.95], 0.5)(u, w - 1.6, o);
  for (const k of [-1, 0, 1]) { const a = [1.25 * k, 2.9, 0.2], b = [(1.35 + 0.5 * open) * k, 5.2, 0.9 - 0.5 * open], c = [(1.4 + 0.9 * open) * k, 7.3 + 0.5 * open, -0.9 + 0.5 * open]; d = Math.min(d, limb(a, b, 0.66, 0.56)(u, w, o), limb(b, c, 0.56, 0.16)(u, w, o)); }
  return Math.min(d, limb([-1.8, 1.2, -0.2], [-3.2 - 0.5 * open, 2.8, -1.0], 0.62, 0.54)(u, w, o), limb([-3.2 - 0.5 * open, 2.8, -1.0], [-3.1 - open, 5.0, -2.0], 0.54, 0.15)(u, w, o));
};
const beyond = (a, b, q) => b.map((v, i) => v + (v - a[i]) * q);
const handL = on(beyond(ELBOW, WRIST, 0.06), beyond(ELBOW, WRIST, 1), claw(0)), handR = on(beyond(R(ELBOW), R(WRIST), 0.06), [-20.2, -30.6, 16], claw(1), [-1, 0, 0]);
const CUBE = [-20.6, -23.0, 12.4], GAP = 2.3;
const weights = (x, y, z) => { let d = 99; for (let i = 0; i < 27; i++) d = Math.min(d, Math.hypot(x - CUBE[0] - GAP * ((i % 3) - 1), y - CUBE[1] - GAP * ((Math.floor(i / 3) % 3) - 1), z - CUBE[2] - GAP * (Math.floor(i / 9) - 1)) - (0.38 + 0.26 * (((i * 7) % 5) / 4))); return d; };
const lattice = (x, y, z) => { const p = [x - CUBE[0], y - CUBE[1], z - CUBE[2]], e = p.map((v) => Math.abs(v - GAP * clamp(Math.round(v / GAP), -1, 1))), end = Math.max(...p.map(Math.abs)) - GAP - 0.1; return Math.max(Math.min(Math.hypot(e[0], e[1]), Math.hypot(e[1], e[2]), Math.hypot(e[0], e[2])) - 0.15, end); };

// ---- behind: racks, cables, and the network that turns ---------------------------------------------------------------
const HALO = [0, 6.4, -11.5], LAYERS = [[8, 7.0, 0], [12, 10.4, 0.13], [16, 13.8, 0]];
const nodes = LAYERS.map(([n, r, a]) => Array.from({ length: n }, (_, i) => [HALO[0] + r * Math.cos(a + (i * 2 * Math.PI) / n), HALO[1] + r * Math.sin(a + (i * 2 * Math.PI) / n), HALO[2]]));
const wires = [0, 1].flatMap((l) => nodes[l].flatMap((p) => [...nodes[l + 1]].sort((a, b) => Math.hypot(a[0] - p[0], a[1] - p[1]) - Math.hypot(b[0] - p[0], b[1] - p[1])).slice(0, 3).map((q) => limb(p, q, 0.17))));
const network = (x, y, z) => { if (Math.abs(z - HALO[2]) > 1.4) return Math.abs(z - HALO[2]) - 0.8; let d = 99; for (const f of wires) d = Math.min(d, f(x, y, z)); return d; };
const neurons = (x, y, z) => { let d = 99; nodes.forEach((ring, l) => ring.forEach((p, i) => { d = Math.min(d, Math.hypot(x - p[0], y - p[1], z - p[2]) - (0.62 + 0.24 * (((i * 5 + l) % 4) / 3))); })); return d; };
/** Arcs about the network with gaps, and ticks on them. */
const arcs = lathe(HALO, [0, 0, 1], (a, o, w) => { const v = Math.abs((((w / (Math.PI / 3)) % 1) + 1) % 1 - 0.5), t = Math.sin(w * 48) * o / 48; return Math.max(Math.min(Math.hypot(a, o - 15.7) - 0.2, Math.max(Math.hypot(a, t) - 0.13, Math.abs(o - 16.2) - 0.5)), (v - 0.4) * 14); });
const prongs = both(join(on([4.6, -9, -9.4], [11.4, -3.6, -12.2], (u, w, o) => cut([0.9, 5.2, 1.3], 0.5)(u, w - 4.4, o)), on([10.4, -5.0, -12], [13.0, 0.4, -12], (u, w, o) => smax(smax(Math.abs(u) - 0.5, Math.abs(o) - 1.2 + 0.15 * w, 0.12), Math.max(-w, w - 6.4), 0.1))));
const racks = both(join(put(cut([3.5, 6.4, 2.6], 0.9), [7.9, -5.2, -8.4], [0.06, 0.12, -0.1]), put(cut([8.6, 8.4, 2.4], 1.2), [2.4, -14, -8.6])));
const rackLamps = both(put(box([0, 0.8, 2.35], [2.5, 4.4, 0.42], 0.1), [7.9, -5.2, -8.4], [0.06, 0.12, -0.1]));
const cables = both(join(hose([[6.4, -1.6, -10.4], [11.4, 3.6, -11.4], [19.2, 2.6, -10.6], [24.6, -5.6, -7.6], [23.6, -15.6, -4.6], [22.0, -21.6, -4.0]], 0.95, 1.0, 0.16), hose([[8.6, -2.6, -11.2], [13.6, 0.2, -12.2], [19.6, -1.8, -11.4], [22.4, -9.6, -8.2], [20.6, -17.6, -4.6]], 0.72, 0.9, 0.12)));

const bones = [
  ['hips', null, [0, -31, 0]], ['chest', 'hips', [0, -22, 0]], ['head', 'chest', [0, -6, -1.4]],
  ['armL', 'chest', SHOULDER], ['foreL', 'armL', ELBOW], ['handL', 'foreL', WRIST], ['armR', 'chest', R(SHOULDER)], ['foreR', 'armR', R(ELBOW)], ['handR', 'foreR', R(WRIST)], ['cube', 'handR', CUBE],
  ['back', 'chest', [0, -6, -11]], ['net', 'back', HALO], ['arcs', 'back', HALO],
];
const sided = (name) => (x) => ({ [name + (x > 0 ? 'L' : 'R')]: 1 });
const H = only('head'), C = only('chest'), P = only('hips'), arm = sided('arm'), fore = sided('fore');
const bend = (x, y) => { const k = smooth(-30, -20, y); return { hips: 1 - k, chest: k }; };
const slack = (x, y) => { const s = x > 0 ? 'L' : 'R', k = smooth(9, 21, Math.abs(x)); return { chest: 1 - k, [`arm${s}`]: k }; };
export default {
  hero: true,
  bones,
  parts: [
    { name: 'helm', kind: 'gloss', f: helm, lo: [-6, -6.4, -7.4], hi: [6, 7.4, 6.4], v: 0.16, error: 0.012, paint: jet, bones: H },
    { name: 'visor', kind: 'led', f: visor, lo: [-5, -5.6, -0.2], hi: [5, 4, 6.4], v: 0.14, error: 0.01, worn: 0, paint: dots((x, y) => smooth(0.1, -0.5, visorArea(x, y))), bones: H },
    { name: 'lining', kind: 'leather', f: lining, lo: [-5.4, -5.6, -6], hi: [5.4, 6, 5], v: 0.36, error: 0.06, worn: 0, paint: rubber, bones: H },
    { name: 'cheeks', kind: 'gloss', f: join(cheeks, jaw), lo: [-7, -6.6, -5], hi: [7, 4.2, 5.4], v: 0.14, error: 0.016, paint: slate, bones: H },
    { name: 'brow', kind: 'gloss', f: brow, lo: [-6, 0.6, -0.4], hi: [6, 6, 7.4], v: 0.15, error: 0.014, paint: jet, bones: H },
    { name: 'vanes', kind: 'gloss', f: vanes, lo: [-11, -2, -11], hi: [11, 11, 0.6], v: 0.15, error: 0.016, paint: slate, bones: H },
    { name: 'neck', kind: 'leather', f: neck, lo: [-4, -11.4, -6], hi: [4, -3, 2.6], v: 0.2, error: 0.034, paint: rubber, bones: (x, y) => { const k = smooth(-9, -5, y); return { head: k, chest: 1 - k }; } },
    { name: 'gorget', kind: 'gloss', f: gorget, lo: [-9, -10, -6.4], hi: [9, -3, 6], v: 0.17, error: 0.018, paint: jet, bones: C },
    { name: 'slabs', kind: 'gloss', f: slabs, lo: [-12.4, -22.6, -7.4], hi: [12.4, -5, 9.4], v: 0.21, error: 0.015, paint: jet, bones: C },
    { name: 'chestField', kind: 'led', f: chestField, lo: [-4.2, -19, 1.6], hi: [4.2, -7.4, 8.6], v: 0.18, error: 0.014, worn: 0, paint: dots((x, y) => smooth(0.3, -0.3, field(x, y))), bones: C },
    { name: 'frame', kind: 'metal', f: frame, lo: [-4.6, -19.4, 1], hi: [4.6, -7, 9.4], v: 0.15, error: 0.016, paint: bare, bones: C },
    { name: 'ribs', kind: 'paint', f: ribs, lo: [-13.4, -21, -5.4], hi: [13.4, -11, 4.6], v: 0.19, error: 0.024, paint: slate, bones: C },
    { name: 'edges', kind: 'tube', f: edges, lo: [-11, -20.4, 2.4], hi: [11, -6.6, 6.8], v: 0.14, error: 0.02, worn: 0, paint: light(0.9), bones: C },
    { name: 'spine', kind: 'gloss', f: spine, lo: [-7.4, -30, -5.4], hi: [7.4, -21, 5.6], v: 0.2, error: 0.022, paint: jet, bones: bend },
    { name: 'keels', kind: 'metal', f: keels, lo: [-2.2, -30, 3], hi: [2.2, -21, 6.4], v: 0.16, error: 0.022, paint: bare, bones: bend },
    { name: 'core', kind: 'leather', f: core, lo: [-9.6, -32.6, -6.4], hi: [9.6, -8, 3.6], v: 0.4, error: 0.07, worn: 0, paint: rubber, bones: bend },
    { name: 'conduits', kind: 'leather', f: conduits, lo: [-11.4, -31.4, -1.4], hi: [11.4, -18.4, 4.6], v: 0.19, error: 0.03, paint: rubber, bones: bend },
    { name: 'coolant', kind: 'tube', f: coolant, lo: [-5.6, -30.8, 3.4], hi: [5.6, -20, 5], v: 0.17, error: 0.03, worn: 0, paint: light(0.85), bones: bend },
    { name: 'pelvis', kind: 'gloss', f: pelvis, lo: [-13.4, -43, -5.8], hi: [13.4, -29.4, 5.4], v: 0.22, error: 0.024, paint: jet, bones: P },
    { name: 'tab', kind: 'gloss', f: tab, lo: [-3.6, -41.4, 2.6], hi: [3.6, -31.4, 7], v: 0.17, error: 0.018, paint: slate, bones: P },
    { name: 'tabLamp', kind: 'led', f: box(TAB, [1.35, 1.0, 0.36], 0.12), lo: [-1.6, -34.8, 5.6], hi: [1.6, -32.4, 6.8], v: 0.14, error: 0.02, worn: 0, paint: dots(() => 1), bones: P },
    { name: 'thighs', kind: 'metal', f: thighs, lo: [-10.4, -48.4, -5], hi: [10.4, -34, 5.4], v: 0.3, error: 0.04, paint: dull, bones: P },
    { name: 'cuisses', kind: 'gloss', f: cuisses, lo: [-11, -48.4, -0.4], hi: [11, -36, 6.6], v: 0.22, error: 0.024, paint: jet, bones: P },
    { name: 'strips', kind: 'tube', f: strips, lo: [-12.4, -48.4, 4], hi: [12.4, -33, 6.4], v: 0.14, error: 0.024, worn: 0, paint: light(0.9), bones: P },
    { name: 'blades', kind: 'gloss', f: blades, lo: [-28, -16, -7.6], hi: [28, 2.6, 7], v: 0.21, error: 0.016, paint: jet, bones: arm },
    { name: 'bays', kind: 'led', f: bays, lo: [-26, -14.4, -6], hi: [26, 1, 5.6], v: 0.22, error: 0.024, worn: 0, paint: dots(() => 0.85), bones: arm },
    { name: 'spikes', kind: 'gloss', f: spikes, lo: [-32, -8, -8], hi: [32, 4, 1], v: 0.18, error: 0.02, paint: slate, bones: arm },
    { name: 'upper', kind: 'leather', f: upper, lo: [-23.4, -23.4, -3.8], hi: [23.4, -10, 3], v: 0.26, error: 0.045, paint: rubber, bones: arm },
    { name: 'guard', kind: 'gloss', f: guard, lo: [-24, -22, -2], hi: [24, -11, 4.6], v: 0.2, error: 0.022, paint: slate, bones: arm },
    { name: 'joint', kind: 'metal', f: joint, lo: [-24.6, -22.8, -3], hi: [24.6, -18.4, 1.4], v: 0.19, error: 0.024, paint: bare, bones: fore },
    { name: 'gauntlet', kind: 'gloss', f: gauntlet, lo: [-26, -31.4, -5.4], hi: [26, -18, 10], v: 0.2, error: 0.018, paint: jet, bones: fore },
    { name: 'window', kind: 'led', f: window_, lo: [-24, -30, 0], hi: [24, -19, 9], v: 0.16, error: 0.02, worn: 0, paint: dots(() => 1), bones: fore },
    { name: 'fin', kind: 'gloss', f: fin, lo: [-26, -30, -8], hi: [26, -13.4, 9], v: 0.17, error: 0.018, paint: slate, bones: fore },
    { name: 'cuff', kind: 'metal', f: cuff, lo: [-24.4, -31.4, 3], hi: [24.4, -25, 10], v: 0.18, error: 0.026, paint: dull, bones: fore },
    { name: 'handL', kind: 'metal', f: handL, lo: [16, -38, 4.6], hi: [26, -27, 14.4], v: 0.15, error: 0.018, paint: bare, bones: only('handL') },
    { name: 'handR', kind: 'metal', f: handR, lo: [-27, -35, 4.6], hi: [-15, -25.4, 17], v: 0.15, error: 0.018, paint: bare, bones: only('handR') },
    { name: 'weights', kind: 'tube', whole: true, f: weights, lo: CUBE.map((v) => v - 3.4), hi: CUBE.map((v) => v + 3.4), v: 0.17, error: 0.02, worn: 0, paint: light(1), bones: only('cube') },
    { name: 'lattice', kind: 'tube', whole: true, f: lattice, lo: CUBE.map((v) => v - 2.8), hi: CUBE.map((v) => v + 2.8), v: 0.1, error: 0.016, worn: 0, paint: light(0.3), bones: only('cube') },
    { name: 'network', kind: 'tube', whole: true, f: network, lo: [-15, -9, -12], hi: [15, 21.6, -11], v: 0.14, error: 0.03, worn: 0, paint: light(0.25), bones: only('net') },
    { name: 'neurons', kind: 'tube', whole: true, f: neurons, lo: [-15.2, -9, -12.8], hi: [15.2, 21.8, -10.2], v: 0.2, error: 0.026, worn: 0, paint: light(1), bones: only('net') },
    { name: 'arcs', kind: 'tube', whole: true, f: arcs, lo: [-17, -10.8, -12], hi: [17, 23.6, -11], v: 0.13, error: 0.024, worn: 0, paint: light(0.6), bones: only('arcs') },
    { name: 'prongs', kind: 'gloss', f: prongs, lo: [-15, -11, -14], hi: [15, 4, -7.4], v: 0.19, error: 0.026, paint: slate, bones: only('back') },
    { name: 'racks', kind: 'paint', f: racks, lo: [-12.4, -23, -11.6], hi: [12.4, 2, -5.4], v: 0.26, error: 0.04, paint: slate, bones: C },
    { name: 'rackLamps', kind: 'led', f: rackLamps, lo: [-11.4, -10.4, -7], hi: [11.4, 1.4, -4.6], v: 0.19, error: 0.026, worn: 0, paint: dots(() => 1), bones: C },
    { name: 'cables', kind: 'leather', f: cables, lo: [-26, -23.4, -13.8], hi: [26, 5, -2.6], v: 0.19, error: 0.034, paint: rubber, bones: slack },
  ],
};
