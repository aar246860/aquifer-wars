// Materials and building blocks of all models. Units are px of the world: +x forward, +y left (north), +z up.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { surface } from './surface.js';

export { THREE, RoundedBoxGeometry, surface };
export const TAU = Math.PI * 2;
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const M = {
  // analyticals
  brass: { color: '#B07A22', metal: 1, wear: '#F0CB74' }, bronze: { color: '#7A5218', metal: 0.9, wear: '#C99A48' },
  ivory: { color: '#D9D2BE', metal: 0.18, wear: '#FFFFFF' }, stone: { color: '#8F8A7C', metal: 0.05, wear: '#C9C3B2' }, slab: { color: '#A39C8A', metal: 0.05, wear: '#D6CFBD', pattern: 'contour' },
  cyan: { color: '#0C3B3A', emit: '#25F0DC' }, gold: { color: '#4A3008', emit: '#FFC23C' }, lens: { color: '#0F2C3C', metal: 0.9, emit: '#4FC4FF' }, pool: { color: '#0A2E30', metal: 0.8, emit: '#0C5A56', pattern: 'contour', from: 4 },
  // numerics: dark hulls, bright edges
  gun: { color: '#59636C', metal: 0.75, wear: '#BFC9CF' }, dark: { color: '#23282D', metal: 0.6, wear: '#8D979E' }, chrome: { color: '#C3CDD3', metal: 1, wear: '#FFFFFF' }, rubber: { color: '#1C1F22', metal: 0.12, wear: '#6A6F73' },
  orange: { color: '#D9661A', metal: 0.3, wear: '#FFD9A8', grime: 1 }, hazard: { color: '#E0A020', metal: 0.25, wear: '#C8CED2', pattern: 'hazard' }, plate: { color: '#3B434A', metal: 0.65, wear: '#D5DEE3', pattern: 'panel' },
  paint: { color: '#6C7780', metal: 0.35, wear: '#D5DEE3', pattern: 'corrugated', grime: 0.6 }, crate: { color: '#C9601B', metal: 0.3, wear: '#FFD9A8', pattern: 'corrugated', grime: 0.7 }, rack: { color: '#4A5E6E', metal: 0.6, wear: '#B9CAD6', pattern: 'grille' }, deck: { color: '#454D54', metal: 0.4, wear: '#9BA5AC', pattern: 'panel', grime: 1 }, floor: { color: '#3C464E', metal: 0.3, wear: '#8E99A1', pattern: 'raster', grime: 1 },
  // the siege tower: nearly black between bright edges, so that it stands out from sand and from basalt alike
  soot: { color: '#090B0D', metal: 0.05, wear: '#F4F8FA', pattern: 'panel' }, pitch: { color: '#07090A', metal: 0.05, wear: '#C9D2D8' }, blaze: { color: '#F8FAFB', metal: 0.1, emit: '#40464A', wear: '#FFFFFF' }, flare: { color: '#FF7A1C', metal: 0.1, wear: '#FFE2BC', grime: 0.15 }, mesh: { color: '#3A1C08', emit: '#FF9A2C', pattern: 'cells', glow: 2.6 },
  steel: { color: '#929DA5', metal: 0.85, wear: '#E3EAEE' }, main: { color: '#4C7088', metal: 0.55, wear: '#B7CFDD', grime: 0.8 }, mud: { color: '#5A4330', metal: 0.02 }, glassy: { color: '#1B3A48', metal: 0.95, emit: '#0E3A4C' },
  amber: { color: '#4A2508', emit: '#FF9A2E' }, grid: { color: '#3A1C08', emit: '#FF8420', pattern: 'cells' }, ember: { color: '#3A1206', emit: '#FF5A22' }, red: { color: '#3A0D08', emit: '#FF4A2E' }, hot: { color: '#4A2C0A', emit: '#FFD08A' },
  // agents: obsidian with clear edges, signal lime
  obsidian: { color: '#1E232B', metal: 0.9, wear: '#A4B3BE' }, slate: { color: '#3C4550', metal: 0.75, wear: '#B9C6D0', pattern: 'panel' }, ash: { color: '#65717E', metal: 0.8, wear: '#DCE6EC' }, bone: { color: '#C6D1B8', metal: 0.45, wear: '#FFFFFF' },
  lime: { color: '#1E3306', emit: '#8CE81C' }, limeHi: { color: '#33420F', emit: '#D2FF6A' }, limeLow: { color: '#1A2A08', emit: '#4C8A10' }, wild: { color: '#42290A', emit: '#FF9E1A' }, wildHi: { color: '#4A3A14', emit: '#FFD683' }, green: { color: '#16280E', emit: '#8FF04A' },
  // stochastics: grown amethyst, signal emerald
  rock: { color: '#4A3560', metal: 0.12, wear: '#9A7DB8', pattern: 'rock' }, root: { color: '#6A3E9C', metal: 0.5, emit: '#7A35DC', pattern: 'crystal' }, shaft: { color: '#8653C0', metal: 0.5, emit: '#A45CFF', pattern: 'crystal' }, tip: { color: '#C3A4EC', metal: 0.55, emit: '#C9A2FF', pattern: 'crystal' }, bud: { color: '#4FD9A8', metal: 0.5, emit: '#35F0A8', pattern: 'crystal' },
  emerald: { color: '#06392A', emit: '#12DE9A' }, emeraldHi: { color: '#14503C', emit: '#7DFFCB' }, emeraldLow: { color: '#0A4A36', emit: '#0C6A4A' }, mist: { color: '#2C5244', emit: '#C2FFE2' }, earth: { color: '#4A3B40', metal: 0.03, pattern: 'rock' },
};
/** How dull each of them is, 0 a mirror and 1 chalk. Nothing here comes near a mirror: brass is old, armour is worn, stone is dry. */
const DULL = {
  brass: 0.46, bronze: 0.56, ivory: 0.54, stone: 0.86, slab: 0.82, lens: 0.2, pool: 0.24, cyan: 0.45, gold: 0.45,
  gun: 0.5, dark: 0.58, chrome: 0.26, rubber: 0.84, orange: 0.56, hazard: 0.62, plate: 0.5, paint: 0.64, crate: 0.68, rack: 0.5, deck: 0.66, floor: 0.62, soot: 0.52, pitch: 0.62, blaze: 0.42, flare: 0.52, mesh: 0.5, steel: 0.4, main: 0.5, mud: 0.95, glassy: 0.16,
  obsidian: 0.34, slate: 0.46, ash: 0.42, bone: 0.5, rock: 0.84, root: 0.38, shaft: 0.3, tip: 0.24, bud: 0.32, earth: 0.94,
};
for (const [name, rough] of Object.entries(DULL)) M[name].rough = rough;
const materials = new Map();
export const mat = (name, extra) => { const key = name + JSON.stringify(extra ?? {}); if (!materials.has(key)) materials.set(key, surface({ ...M[name], ...extra })); return materials.get(key); };
export const add = (g, geometry, material, at = [0, 0, 0], turn) => { const m = new THREE.Mesh(geometry, typeof material === 'string' ? mat(material) : material); m.position.set(...at); if (turn) m.rotation.set(...turn); g.add(m); return m; };
export const group = (build) => { const g = new THREE.Group(); build(g); return g; };
/** Box standing on z, edges broken; `top` scales its upper end. */
export function box(g, material, [x, y, z], [l, w, h], r = 0.7, turn, top = 1) {
  const geometry = new RoundedBoxGeometry(l, w, h, 3, Math.min(r, l / 2.01, w / 2.01, h / 2.01));
  if (top !== 1) { const p = geometry.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (top - 1) * (p.getZ(i) / h + 0.5); p.setXY(i, p.getX(i) * k, p.getY(i) * k); } }
  return add(g, geometry, material, [x, y, z + h / 2], turn);
}
/** Turned part round the z axis from [radius, height] pairs; corners get a small fillet of their own. */
export function turned(g, material, at, profile, n = 48) {
  const pts = [];
  profile.forEach(([r, z], i) => {
    const p = profile[i - 1], q = profile[i + 1];
    if (!p || !q) { pts.push(new THREE.Vector2(r, z)); return; }
    const cut = (o) => { const d = Math.hypot(o[0] - r, o[1] - z) || 1, k = Math.min(0.45, 0.45 / d); return new THREE.Vector2(r + (o[0] - r) * k, z + (o[1] - z) * k); };
    pts.push(cut(p), cut(q));
  });
  const geometry = new THREE.LatheGeometry(pts, n); geometry.rotateX(Math.PI / 2);
  return add(g, geometry, material, at);
}
export const disc = (g, material, at, r, h, n = 40, top = 1) => turned(g, material, at, [[0, 0], [r, 0], [r * top, h], [0, h]], n);
export const dome = (g, material, at, r, h = r, n = 32) => { const s = new THREE.SphereGeometry(r, n, 16, 0, TAU, 0, Math.PI / 2); s.rotateX(Math.PI / 2); s.scale(1, 1, h / r); return add(g, s, material, at); };
export const ball = (g, material, at, r) => add(g, new THREE.SphereGeometry(r, 24, 16), material, at);
/** Round bar between two points. */
export function bar(g, material, a, b, r, r2 = r, n = 16) {
  const from = V(...a), to = V(...b), d = to.clone().sub(from), geometry = new THREE.CylinderGeometry(r2, r, d.length(), n);
  const m = add(g, geometry, material); m.position.copy(from.add(to).multiplyScalar(0.5)); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return m;
}
export const pipe = (g, material, points, r, n = 48, closed = false) => add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => V(...p)), closed, 'centripetal'), n, r, 12, closed), material);
export const torus = (g, material, at, r, t, turn) => add(g, new THREE.TorusGeometry(r, t, 14, 72), material, at, turn);
export const bolts = (g, spots, r = 0.55, h = 0.7, material = 'chrome') => { for (const p of spots) turned(g, material, p, [[0, 0], [r, 0], [r, h * 0.7], [r * 0.6, h], [0, h]], 8); };
export const round = (n, r, z, turn = 0, r2 = r) => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * TAU; return [Math.cos(a) * r, Math.sin(a) * r2, z]; });
export const corners = (x, y) => [[x, y], [x, -y], [-x, y], [-x, -y]];
/** Side view [x, z] pushed out along y, edges broken. */
export function slab(g, material, outline, width, bevel = 0.7, y = 0) {
  const s = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, z))), geometry = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3 });
  geometry.translate(0, 0, -(width - bevel * 2) / 2); geometry.rotateX(Math.PI / 2);
  return add(g, geometry, material, [0, y, 0]);
}
/** Outline [x, y] standing on z, edges broken. */
export function plate(g, material, pts, z, h, bevel = 0.7, at = [0, 0]) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), b = Math.min(bevel, h / 2.05);
  const geometry = new THREE.ExtrudeGeometry(s, { depth: h - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2 });
  return add(g, geometry, material, [at[0], at[1], z + b]);
}
/** Body with flat faces between two outlines of the same number of points. */
export function loft(g, material, lo, hi) {
  const p = [], tri = (a, b, c) => p.push(...a, ...b, ...c), mid = (l) => l.reduce((s, q) => s.map((v, i) => v + q[i] / l.length), [0, 0, 0]), a = mid(lo), b = mid(hi);
  const area = lo.reduce((s, [x, y], i) => { const [u, v] = lo[(i + 1) % lo.length]; return s + x * v - u * y; }, 0); if (area < 0) { lo = [...lo].reverse(); hi = [...hi].reverse(); }
  lo.forEach((q, i) => { const j = (i + 1) % lo.length; tri(q, lo[j], hi[j]); tri(q, hi[j], hi[i]); tri(b, hi[i], hi[j]); tri(a, lo[j], q); });
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geometry.computeVertexNormals();
  return add(g, geometry, material);
}
/** Glowing or plain line round a closed outline at one height. */
export const seam = (g, material, pts, z, r, k = 1) => { pts.forEach(([x, y], i) => { const [a, b] = pts[(i + 1) % pts.length]; bar(g, material, [x * k, y * k, z], [a * k, b * k, z], r, r, 8); }); };

/** Repeatable scatter in 0..1, the same as in the drawn models. */
export const roll = (i, k = 0) => { const v = Math.sin(i * 91.7 + k * 37.3 + 4.1) * 9631.7; return v - Math.floor(v); };
export const blob = (n, rx, ry, seed, rough = 0.22) => Array.from({ length: n }, (_, i) => { const a = -((i + (roll(i, seed) - 0.5) * 0.5) / n) * TAU, k = 1 - rough * roll(i, seed + 7); return [Math.cos(a) * rx * k, Math.sin(a) * ry * k]; });
/** Crystal from one point to another: a shaft that widens a little and ends in a faceted, off-centre tip. */
export function shard(g, from, to, r, seed = 1, kind = 'shaft', tip = null) {
  const a = V(...from), b = V(...to), d = b.clone().sub(a), l = d.length(), turn = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d.clone().normalize()), n = 5 + (seed % 3);
  const loop = (k, t, dx = 0) => Array.from({ length: n }, (_, i) => { const q = ((i + (roll(i, seed) - 0.5) * 0.5) / n) * TAU, s = r * k * (1 - 0.28 * roll(i, seed + 7)); return V(Math.cos(q) * s + dx, Math.sin(q) * s * 0.9, l * t).applyQuaternion(turn).add(a).toArray(); });
  const low = Math.min(from[2], to[2]), high = Math.max(from[2], to[2], low + 4), m = mat(kind, { from: low, span: high - low }), lean = (roll(seed, 3) - 0.5) * r * 0.5;
  loft(g, m, loop(0.72, 0), loop(1, 0.62)); loft(g, tip ? mat(tip, { from: low, span: high - low }) : m, loop(1, 0.62), loop(0.1, 1, lean));
}

const WATER = [['#5A3413', '#8A4A18'], ['#6A5B1E', '#A08A2A'], ['#2F5F2C', '#57A04A'], ['#145F5A', '#22B0A4'], ['#0F4F80', '#2A9BE0'], ['#1263A8', '#3CB6FF']];
export { WATER };
/** Glass tube with water up to `level` of its height. */
export function standpipe(g, [x, y, z], r, h, level, [deep, bright] = WATER[3], glow = 0.42) {
  turned(g, surface({ color: deep, metal: 0.55, emit: bright, glow, pattern: 'column', from: z, span: h * level }), [x, y, z], [[0, 0], [r, 0], [r, h * level], [0, h * level]], 36);
  if (level < 0.98) turned(g, surface({ color: '#7C99A3', metal: 0.8 }), [x, y, z + h * level], [[0, 0], [r - 0.1, 0], [r - 0.1, h * (1 - level)], [0, h * (1 - level)]], 36);
  torus(g, surface({ color: deep, emit: bright, glow: 1.2 }), [x, y, z + h * level], r - 0.1, 0.35);
}
export function cage(g, material, [x, y, z], r, h, n = 3, t = 0.65) { for (let i = 0; i < n; i++) { const a = 0.5 + (i * TAU) / n; bar(g, material, [x + Math.cos(a) * r, y + Math.sin(a) * r, z], [x + Math.cos(a) * r, y + Math.sin(a) * r, z + h], t); } }

/** Tracked running gear along x. */
export function track(g, y, length, { R = 4.8, width = 8.4, pads = 30, hub = 'orange', guard = 'orange', wheels = 5 } = {}) {
  const half = length / 2 - R, round = Math.PI * R, all = 2 * (2 * half + round);
  for (let i = 0; i < pads; i++) {
    let s = (i / pads) * all, x, z, a;
    if (s < 2 * half) { x = -half + s; z = 0; a = 0; }
    else if ((s -= 2 * half) < round) { a = s / R; x = half + Math.sin(a) * R; z = R - Math.cos(a) * R; a = -a; }
    else if ((s -= round) < 2 * half) { x = half - s; z = 2 * R; a = Math.PI; }
    else { s -= 2 * half; a = s / R; x = -half - Math.sin(a) * R; z = R + Math.cos(a) * R; a = Math.PI - a; }
    add(g, new RoundedBoxGeometry(all / pads - 0.5, width, 1.5, 2, 0.35), 'rubber', [x, y, z + 0.7], [0, a, 0]);
    add(g, new RoundedBoxGeometry(0.9, width * 0.78, 0.9, 2, 0.25), 'dark', [x + Math.sin(a) * -0.9, y, z + 0.7 - Math.cos(a) * 0.9], [0, a, 0]);
  }
  for (let i = 0; i < wheels; i++) {
    const x = -half + (i * 2 * half) / (wheels - 1), r = i % (wheels - 1) ? R - 1.3 : R - 0.8;
    add(g, new THREE.CylinderGeometry(r, r, width - 1.4, 24), 'dark', [x, y, R + 0.7]); add(g, new THREE.CylinderGeometry(r * 0.45, r * 0.55, width - 0.4, 16), hub, [x, y, R + 0.7]);
  }
  if (guard) box(g, guard, [0, y + Math.sign(y) * 0.8, 2 * R + 1.3], [length - 7, width - 0.8, 1.8], 0.7);
}

// ---- the drawn models as a starting point ------------------------------------------------------

/** Colours of the drawn models (src/render) and what they are made of here. */
const SKIN = {
  '#F2EFE9': 'ivory', '#CFC7B4': 'stone', '#C59B27': 'brass', '#93711B': 'bronze', '#2EC4B6': 'cyan', '#7FF3E8': 'cyan', '#E4FFFC': ['cyan', { emit: '#C8FFF8' }], '#FFCF4A': 'gold', '#17474A': 'pool', '#A9F3EB': 'cyan',
  '#7C868F': 'plate', '#4C545B': 'dark', '#E07A22': 'orange', '#D9483B': 'red', '#2C3135': 'rubber', '#EE7A1E': 'amber', '#A3AEB5': 'steel', '#6E5138': 'mud', '#5F87A3': 'main', '#5E7588': 'rack', '#DCE6EA': 'chrome', '#8FC24A': 'green', '#4A555E': 'floor', '#3F5261': 'gun', '#FF5A2A': 'ember', '#9A7B55': 'stone',
  '#1C1F24': 'obsidian', '#30363E': 'slate', '#4B545F': 'ash', '#626D79': 'ash', '#84CC16': 'lime', '#C6F26A': 'limeHi', '#4C7A12': 'limeLow', '#6BA512': 'limeLow', '#F59E0B': 'wild', '#FFD27A': 'wildHi', '#DDE6D2': 'bone',
  '#2A1A3A': 'rock', '#4C2A6A': 'root', '#6D4296': 'shaft', '#A783CC': 'tip', '#10B981': 'emerald', '#0B6E50': 'emeraldLow', '#6EE7B7': 'emeraldHi', '#A7F3D0': 'mist', '#3B2F33': 'earth',
};
const LOOK = { corrugated: { '#7C868F': 'paint', '#4C545B': 'dark', '#E07A22': 'crate', '#5E7588': 'rack' }, panel: { '#4C545B': 'deck', '#CFC7B4': 'slab' }, hazard: { '#E07A22': 'hazard' }, contour: { '#CFC7B4': 'slab', '#17474A': 'pool' }, raster: { '#4A555E': 'floor' }, grid: { '*': 'grid' }, tread: { '*': 'rubber' } };
/** Turns a list of drawn solids into meshes; y points down the screen there. `skip` leaves solids out. */
export function fromSolids(g, solids, skip = () => false) {
  for (const [index, s] of solids.entries()) {
    if (skip(s, index) || (s.glass && s.pattern !== 'slices')) continue;
    let made = (s.pattern && (LOOK[s.pattern]?.[s.c] ?? LOOK[s.pattern]?.['*'])) || SKIN[s.c] || null, extra = {};
    if (Array.isArray(made)) [made, extra] = made;
    if (s.pattern && ['screen', 'jobs', 'streams', 'points', 'tokens', 'layers', 'jacobian', 'slices', 'swirl'].includes(s.pattern)) {
      const z = s.at?.[2] ?? 0, h = s.size?.[2] ?? s.h ?? 1, light = { screen: 'amber', jobs: 'amber', streams: 'cyan', points: 'lime', tokens: 'lime', layers: 'lime', jacobian: 'ember', slices: 'cyan', swirl: 'cyan' }[s.pattern];
      made = light; extra = { pattern: s.pattern, phase: s.phase ?? 0, from: s.pattern === 'jacobian' ? s.at[0] * 1 : z, span: s.pattern === 'jacobian' ? z : h, ...(s.pattern === 'points' || s.pattern === 'tokens' || s.pattern === 'layers' ? { color: '#1B2027', metal: 0.85 } : {}), ...(s.glass ? { glass: 0.62 } : {}) };
    } else if (s.glow && !(made && M[made].emit)) { made = 'cyan'; extra = { color: '#202020', emit: s.c }; }
    else if (!made) { made = 'stone'; extra = { color: s.c }; }
    const lit = !!M[made].emit && M[made].pattern !== 'crystal', at = s.at ? [s.at[0], -s.at[1], s.at[2]] : null;
    if (M[made].pattern === 'crystal') { const z0 = at ? at[2] : Math.min(s.from[2], s.to[2]), z1 = at ? at[2] + (s.h ?? s.size?.[2] ?? 8) : Math.max(s.from[2], s.to[2]); extra = { ...extra, from: z0, span: Math.max(4, z1 - z0) }; }
    const m = mat(made, extra);
    if (s.k === 'box') box(g, m, at, s.size, lit ? 0.25 : 0.8, s.rot ? [0, 0, -s.rot] : undefined, s.top ?? 1);
    else if (s.k === 'cyl') { const n = s.n ?? 14; if (n < 9) { const pts = round(n, s.r, 0, -(s.rot ?? 0)); loft(g, m, pts.map(([x, y]) => [at[0] + x, at[1] + y, at[2]]), pts.map(([x, y]) => [at[0] + x * (s.top ?? 1), at[1] + y * (s.top ?? 1), at[2] + s.h])); } else disc(g, m, at, s.r, s.h, 48, s.top ?? 1); }
    else if (s.k === 'dome') dome(g, m, at, s.r, s.h);
    else if (s.k === 'ring') turned(g, m, at, [[s.inner, 0], [s.r, 0], [s.r, s.h], [s.inner, s.h], [s.inner, 0]], 72);
    else if (s.k === 'lathe') { const top = s.profile.at(-1), closed = lit || s.n === 48 || top[0] < 0.5 ? s.profile : [...s.profile, [0, top[1]]]; turned(g, lit ? surface({ ...M[made], ...extra, double: true }) : m, at, closed, 80); }
    else if (s.k === 'poly') {
      const pts = s.pts.map(([x, y]) => [x, -y]), a = s.base ?? 1, b = s.top ?? 1;
      if (a === 1 && b > 0.9 && b <= 1 && M[made].pattern !== 'crystal') plate(g, m, pts, at[2], s.h, 0.8, [at[0], at[1]]);
      else loft(g, m, pts.map(([x, y]) => [at[0] + x * a, at[1] + y * a, at[2]]), pts.map(([x, y]) => [at[0] + x * b, at[1] + y * b, at[2] + s.h]));
    } else if (s.k === 'tube') bar(g, m, [s.from[0], -s.from[1], s.from[2]], [s.to[0], -s.to[1], s.to[2]], s.r, s.r2 ?? s.r, 14);
  }
}
/** Parts that stand on a hull shade it: a stand-in that looks the same from every side. */
export const stand = (r, z, h) => group((g) => disc(g, 'dark', [0, 0, z], r, h, 24));
