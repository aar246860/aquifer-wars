/**
 * Bakes the busts of the comms portraits: node scripts/busts/bake.mjs [theis upwind …] [--fast]
 * Each figure in figures/ is clay (sdf.mjs) in parts; what comes out is one skinned mesh in assets/busts/<name>.bust.
 * Those named hero-<faction> are the large ones of the stage: assets/stage/<faction>.hero, same format, more corners.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { Worker, isMainThread, workerData } from 'node:worker_threads';
import { gzipSync } from 'node:zlib';
import { clamp, join } from './sdf.mjs';
import { gradient, openness, settle, simplify, surface, visible, volume } from './mesh.mjs';

const BUSTS = new URL('../../assets/busts/', import.meta.url), STAGE = new URL('../../assets/stage/', import.meta.url);
/** Corners a figure may have, which keeps its file under 375 KB. Whoever has more is made coarser as a whole. */
const CORNERS = 26000, HERO_CORNERS = 48000;
const NAMES = ['probe', 'theis', 'mirror', 'axiom', 'rover', 'upwind', 'mesh', 'command', 'crawler', 'blackbox', 'pinn', 'datalake', 'seed', 'swarm', 'lurker', 'prior'];
/** Same order as in src/comms/bust/shaders.ts. */
export const KIND = { skin: 0, paint: 1, metal: 2, leather: 3, shell: 4, flesh: 5, lens: 6, cloth: 7, led: 8, eye: 9, gem: 10, bone: 11, gloss: 12, hair: 13, tube: 14, heat: 15 };

/** Yaw and pitch of everything that looks at a figure: the camera as the head turns, and the lamps. */
const VIEWS = [[-85, 0], [-65, 12], [-65, -14], [-45, 0], [-45, 20], [-25, -14], [-25, 10], [0, 0], [0, 25], [22, 0], [40, 8], [-60, 45], [30, 45], [80, 25]];

async function bake(name, fast) {
  const t0 = Date.now(), { default: figure } = await import(`./figures/${name}.mjs`);
  const k = fast ? 1.7 : figure.hero ? 1.25 : 1, all = join(...figure.parts.map((p) => p.f)), lo = [0, 1, 2].map((i) => Math.min(...figure.parts.map((p) => p.lo[i])) - 1), hi = [0, 1, 2].map((i) => Math.max(...figure.parts.map((p) => p.hi[i])) + 1);
  const room = volume(all, lo, hi, figure.hero ? (fast ? 1 : 0.7) : fast ? 0.7 : 0.45), limit = figure.hero ? HERO_CORNERS : CORNERS, names = figure.bones.map((b) => b[0]);
  const P = [], T = [], N = [], A = [], log = [];
  const clay = figure.parts.map((part) => { const v = part.v * k, raw = surface(part.f, part.lo, part.hi, v); return { part, v, raw, seen: part.whole ? raw : visible(raw, room, VIEWS) }; });
  let coarse = 1, meshes;
  for (;;) {
    meshes = clay.map(({ part, seen }) => simplify(seen, (part.error ?? 0.02) * k * (part.exact ? 1 : coarse), part.weight));
    const n = meshes.reduce((q, m) => q + m.p.length / 3, 0);
    if (n <= limit) break;
    coarse *= Math.max(1.08, (n / limit) ** 1.3);
  }
  for (const [q, { part, v, raw, seen }] of clay.entries()) {
    const mesh = meshes[q], first = P.length / 3;
    settle(part.f, mesh.p, v, 2);
    for (let i = 0; i < mesh.p.length; i += 3) {
      const [x, y, z] = [mesh.p[i], mesh.p[i + 1], mesh.p[i + 2]], g = gradient(part.f, x, y, z, part.soft ?? 0.06), l = Math.hypot(...g) || 1, n = g.map((c) => c / l);
      // How far the surface falls away on all sides: edges get worn.
      const r = part.edge ?? 0.3, a = Math.abs(n[1]) < 0.9 ? [n[2], 0, -n[0]] : [0, n[2], -n[1]], al = Math.hypot(...a), u = a.map((c) => c / al), w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
      let out = 0;
      for (const s of [u, w]) for (const m of [r, -r]) out += part.f(x + s[0] * m, y + s[1] * m, z + s[2] * m);
      const edge = clamp(out / 4 / r * 1.8, -1, 1), s = part.paint(x, y, z, n, edge), ao = Math.pow(openness(room, x, y, z, n), 1.25);
      const share = Object.entries(part.bones(x, y, z)).filter(([, q]) => q > 0.004).sort((q, h) => h[1] - q[1]).slice(0, 4), sum = share.reduce((q, h) => q + h[1], 0) || 1;
      A.push({ ...s, ao, kind: KIND[part.kind], wear: clamp((s.wear ?? 0) + Math.max(0, edge) * (part.worn ?? 1)), bone: share.map(([b]) => { const q = names.indexOf(b); if (q < 0) throw new Error(`${name}: no bone ${b}`); return q; }), share: share.map(([, q]) => q / sum) });
      P.push(x, y, z); N.push(...n);
    }
    for (const i of mesh.t) T.push(first + i);
    log.push(`${part.name} ${(raw.t.length / 3000).toFixed(0)}k>${(seen.t.length / 3000).toFixed(0)}k>${(mesh.t.length / 3000).toFixed(1)}k`);
  }
  const file = pack(figure, P, T, N, A);
  const out = figure.hero ? new URL(`${name.replace('hero-', '')}.hero`, STAGE) : new URL(`${name}.bust`, BUSTS);
  mkdirSync(new URL('.', out), { recursive: true });
  writeFileSync(out, file);
  console.log(`${name}: ${P.length / 3} corners, ${T.length / 3} triangles, ${(file.length / 1024).toFixed(0)} KB, ${((Date.now() - t0) / 1000).toFixed(0)} s, ${coarse.toFixed(2)} times as coarse\n  ${log.join(', ')}`);
}

/** Header as JSON, then planes of bytes. Every plane holds differences, which shrink well. */
function pack({ bones }, P, T, N, A) {
  const n = P.length / 3, lo = [0, 1, 2].map((i) => P.reduce((m, v, j) => (j % 3 === i ? Math.min(m, v) : m), Infinity)), hi = [0, 1, 2].map((i) => P.reduce((m, v, j) => (j % 3 === i ? Math.max(m, v) : m), -Infinity));
  const planes = [], byte = (get) => { const b = Buffer.alloc(n); let last = 0; for (let i = 0; i < n; i++) { const v = get(i) & 255; b[i] = (v - last) & 255; last = v; } planes.push(b); };
  const word = (values) => { const a = Buffer.alloc(values.length), b = Buffer.alloc(values.length); values.forEach((v, i) => { const z = v < 0 ? -2 * v - 1 : 2 * v; a[i] = z & 255; b[i] = z >> 8; }); planes.push(a, b); };
  for (let q = 0; q < 3; q++) { let last = 0; word(Array.from({ length: n }, (_, i) => { const v = Math.round(((P[3 * i + q] - lo[q]) / (hi[q] - lo[q])) * 16383), d = v - last; last = v; return d; })); }
  const u8 = (v) => Math.round(clamp(v) * 255), oct = (i) => { let [x, y, z] = [N[3 * i], N[3 * i + 1], N[3 * i + 2]]; const s = Math.abs(x) + Math.abs(y) + Math.abs(z); x /= s; y /= s; if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]; return [x, y]; };
  byte((i) => Math.round(oct(i)[0] * 127)); byte((i) => Math.round(oct(i)[1] * 127));
  for (const q of [0, 1, 2]) byte((i) => u8(A[i].c[q]));
  for (const key of ['rough', 'metal', 'wear', 'ao', 'glow', 'mask']) byte((i) => u8(A[i][key] ?? 0));
  byte((i) => A[i].kind);
  for (let q = 0; q < 4; q++) byte((i) => A[i].bone[q] ?? 0);
  for (let q = 1; q < 4; q++) byte((i) => u8(A[i].share[q] ?? 0));
  // Each corner is named by its distance from the newest one.
  let top = 0;
  word(T.map((i) => { const d = top - i; if (i >= top) top = i + 1; if (d > 32767) throw new Error('too far'); return d; }));
  const head = Buffer.from(JSON.stringify({ corners: n, triangles: T.length / 3, lo, hi, bones }));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  return gzipSync(Buffer.concat([size, head, ...planes]), { level: 9 });
}

if (isMainThread) {
  const args = process.argv.slice(2), fast = args.includes('--fast'), names = args.filter((a) => !a.startsWith('--'));
  const queue = names.length ? names : NAMES;
  await Promise.all(queue.slice(0, cpus().length).map((name) => new Promise((done, fail) => new Worker(new URL(import.meta.url), { workerData: { name, fast }, resourceLimits: { maxOldGenerationSizeMb: 6000 } }).on('error', fail).on('exit', (c) => (c ? fail(new Error(name)) : done())))));
} else await bake(workerData.name, workerData.fast);
