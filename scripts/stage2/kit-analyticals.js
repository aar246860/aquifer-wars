// Second stages of the analyticals. Lagging theory: two heavy sundial rings, one behind the other in time, and a gun that is charged. Metamaterials: cut glass that bends whatever comes near.
import { add, ball, bar, bolts, box, disc, group, mat, round, seam, TAU, THREE, torus, turned } from './kit.js';
import { PLAN } from './analyticals.js';

const { tide, valve, mirror, spout, axiom, cone } = PLAN;
const frame = (g, at, turn, order = 'XYZ') => { const f = new THREE.Group(); f.position.set(...at); f.rotation.order = order; f.rotation.set(...turn); g.add(f); return f; };

// ---- lagging theory ----------------------------------------------------------------------------

/** Flat band with hour marks on both faces and a line of light along its edge. */
function hours(g, r, w, t, n, light = 'gold') {
  turned(g, 'brass', [0, 0, -t / 2], [[r - w, 0], [r, 0], [r + t * 0.3, t / 2], [r, t], [r - w, t], [r - w - t * 0.2, t / 2], [r - w, 0]], 96);
  torus(g, light, [0, 0, 0], r + t * 0.34, t * 0.26); for (const s of [1, -1]) torus(g, 'bronze', [0, 0, s * t * 0.5], r - w, t * 0.16);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, big = i % 3 === 0, l = big ? w * 0.86 : w * 0.5, m = r - w / 2; for (const s of [1, -1]) box(g, big ? light : 'ivory', [Math.cos(a) * m, Math.sin(a) * m, s * t * 0.5 - 0.35], [l, big ? w * 0.2 : w * 0.11, 0.7], 0.2, [0, 0, a]); }
}
/** The gun on its column: coils along the barrel hold the charge. Two rings cross over it. */
function charged(g) {
  const z = 46;
  turned(g, 'bronze', [0, 0, 41], [[0, 0], [9.5, 0], [9.5, 3], [7, 5], [0, 5]], 40);
  bar(g, 'brass', [-15, 0, z], [6, 0, z], 5.6, 5.2, 28); bar(g, 'bronze', [6, 0, z], [30, 0, z], 3.7, 3.1, 24); bar(g, 'ivory', [29, 0, z], [37, 0, z], 4.6, 5, 24); bar(g, mat('gold', { emit: '#FFE08A' }), [36.6, 0, z], [37.6, 0, z], 3.4, 3.4, 20);
  for (const x of [10, 15, 20, 25]) torus(g, mat('gold', { emit: '#FFCE58' }), [x, 0, z], 4.7, 1.15, [0, Math.PI / 2, 0]);
  ball(g, 'ivory', [-15, 0, z], 6); torus(g, 'brass', [-12, 0, z], 5.9, 0.9, [0, Math.PI / 2, 0]); ball(g, 'gold', [-20, 0, z], 2.4);
  hours(frame(g, [0, 0, 40], [0.5, 0.42, 0]), 21, 3.8, 2.3, 20); hours(frame(g, [0, 0, 40], [-0.62, -0.3, 0.4]), 16, 3, 2, 14, mat('gold', { emit: '#FFE08A' }));
}
const TILT = [[0.66, 0, 0], [-0.5, 0.34, 0]];
/** Two rings as wide as the hall. The second gives the same light a third of a beat later, so each is a picture of its own. */
function ring(g, i) {
  if (i === 0) for (const s of [1, -1]) {
    box(g, 'slab', [s * 71, 0, 0], [20, 24, 7], 1); turned(g, 'brass', [s * 71, 0, 7], [[0, 0], [7.4, 0], [7.4, 3], [4.6, 7], [3.8, 46], [6.6, 50], [6.6, 54], [0, 54]], 36);
    for (const z of [20, 32, 44]) torus(g, 'ivory', [s * 71, 0, z], 5, 0.9); ball(g, 'gold', [s * 71, 0, 64], 5.4); torus(g, 'brass', [s * 71, 0, 64], 6.4, 1.2, [Math.PI / 2, 0, 0]);
  }
  hours(frame(g, [0, 0, 60], TILT[i]), i ? 54 : 68, i ? 8 : 9.5, i ? 4.4 : 5, i ? 24 : 36, i ? mat('gold', { emit: '#FFE08A' }) : 'gold');
}

// ---- hydraulic metamaterials -------------------------------------------------------------------

const GLASS = { color: '#2C8C9A', metal: 0.9, emit: '#15707C', glass: 0.5 }, EDGE = { emit: '#8CFFF4' };
/** Pane of cut glass between the corners, with lit edges. `gold`: which of the edges is warm. */
function pane(g, pts, t = 1, r = 0.55, gold = -1, glass = GLASS) {
  const v = pts.map((p) => new THREE.Vector3(...p)), n = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).normalize().multiplyScalar(t / 2), p = [], tri = (a, b, c) => p.push(...a.toArray(), ...b.toArray(), ...c.toArray());
  const up = v.map((q) => q.clone().add(n)), lo = v.map((q) => q.clone().sub(n));
  for (let i = 1; i < v.length - 1; i++) { tri(up[0], up[i], up[i + 1]); tri(lo[0], lo[i + 1], lo[i]); }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geometry.computeVertexNormals(); add(g, geometry, mat('cyan', glass));
  pts.forEach((a, i) => bar(g, i === gold ? mat('gold', { emit: '#FFD36A' }) : mat('cyan', EDGE), a, pts[(i + 1) % pts.length], r, r, 8));
}
/** Three blades on either side, swept back like the collar of a cloak, and a six-sided lens in front. */
function wings(g) {
  for (const s of [1, -1]) {
    bar(g, 'brass', [-3, s * 9, 34], [-6, s * 21, 40], 1.7, 1.2); ball(g, 'brass', [-6, s * 21, 40], 2.3);
    pane(g, [[4, s * 20, 30], [-4, s * 26, 46], [-16, s * 32, 55], [-12, s * 23, 35]], 1.2, 0.6, 1); pane(g, [[2, s * 23, 25], [-8, s * 34, 42], [-22, s * 42, 44], [-13, s * 27, 25]], 1.2, 0.6, 1); pane(g, [[2, s * 23, 17], [-7, s * 35, 24], [-22, s * 43, 27], [-12, s * 27, 14]], 1.2, 0.6, 1);
  }
  const H = round(6, 10.5, 0, TAU / 12).map(([a, b]) => [18, a, 32 + b]); bar(g, 'brass', [4, 0, 31], [18, 0, 21.5], 1.5); H.forEach((p, i) => { bar(g, 'brass', p, H[(i + 1) % 6], 1.5); ball(g, 'ivory', p, 1.9); });
  pane(g, H.map(([x, y, z]) => [x, y * 0.86, 32 + (z - 32) * 0.86]), 1.6, 0.7, -1, { ...GLASS, emit: '#39D8E0', glass: 0.55 });
}
const LOW = round(8, 76, 5, TAU / 16, 62), MID = round(8, 70, 46, TAU / 16, 55), HIGH = round(8, 36, 88, TAU / 16, 28);
/** A dome of flat panes over the hall, held by ribs. Every other pane is left out, so that the hall stays in sight. */
function prism(g) {
  LOW.forEach((a, i) => {
    const j = (i + 1) % 8, b = LOW[j], south = a[1] < 0 && b[1] < 0, rib = (p, q, r) => bar(g, 'brass', p, q, r, r, 10);
    box(g, 'slab', [a[0], a[1], 0], [13, 13, 6], 1, [0, 0, (i / 8) * TAU]); rib(a, MID[i], 2.1); rib(MID[i], HIGH[i], 1.8); rib(MID[i], MID[j], 1.7); rib(HIGH[i], HIGH[j], 1.7); ball(g, 'ivory', MID[i], 3.3); ball(g, 'cyan', HIGH[i], 2.6);
    if (i % 2 === 0 && !south) pane(g, [a, b, MID[j], MID[i]], 1, 0.6);
    if (i % 2) pane(g, [MID[i], MID[j], HIGH[j], HIGH[i]], 1.2, 1, 2); else pane(g, [MID[i], MID[j], HIGH[j], HIGH[i]], 1, 0.7, -1, { ...GLASS, glass: 0.24 });
  });
  pane(g, HIGH, 1.4, 0.9, 1); bar(g, 'brass', [0, 0, 88], [0, 0, 100], 2, 1.2); const s = round(4, 12, 0, 0), tip = [0, 0, 138], foot = [0, 0, 98]; s.forEach(([x, y], i) => { const [u, v] = s[(i + 1) % 4]; for (const e of [tip, foot]) pane(g, [[x, y, 116], [u, v, 116], e], 0.6, 0.6, -1, { ...GLASS, emit: '#46E6EA', glass: 0.8 }); });
}

const column = (g) => { disc(g, 'dark', [0, 0, 0], 19, 4, 32); disc(g, 'dark', [0, 0, 4], 8.4, 42, 32); }, well = (g) => { mirror(g); spout(g); }, hall = (g) => { axiom(g); cone(g, 0); };
export const kits = {
  'tide+lagging': { half: 86, turns: 32, build: () => group(charged), hold: () => group(column) },
  'mirror+metamaterial': { half: 86, turns: 32, build: () => group(wings), hold: () => group(well) },
  ...Object.fromEntries([0, 1].map((i) => [`axiom+lagging/${i}`, { half: 150, build: () => group((g) => ring(g, i)), hold: () => group((g) => { hall(g); ring(g, 1 - i); }) }])),
  'axiom+metamaterial': { half: 156, build: () => group(prism), hold: () => group(hall) },
};
const far = (g) => { tide(g, 1); valve(g); };
export const studies = {
  tide: { half: 90, build: () => group(far) }, 'tide+lagging': { half: 90, build: () => group((g) => { tide(g, 1); charged(g); }) },
  mirror: { half: 90, build: () => group(well) }, 'mirror+metamaterial': { half: 90, build: () => group((g) => { well(g); wings(g); }) },
  axiom: { half: 160, still: true, build: () => group(hall) }, 'axiom+lagging': { half: 160, still: true, build: () => group((g) => { hall(g); ring(g, 0); ring(g, 1); }) }, 'axiom+metamaterial': { half: 160, still: true, build: () => group((g) => { hall(g); prism(g); }) },
};
