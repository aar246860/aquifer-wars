// Towers, cores and small ones of the corridor: cut out of the atlases of the big maps into one small atlas of their own,
// so that a match of the corridor does not have to load two whole factions. node scripts/corridor/field.mjs
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../../', import.meta.url), IN = fileURLToPath(new URL('assets/stage2/', ROOT)), OUT = fileURLToPath(new URL('assets/heroes/', ROOT));
/** Name here: atlas, name there, how many of them, every how manieth heading. */
const row = (n) => Array.from({ length: n }, (_, i) => i), half = row(16).map((i) => i * 2);
const WANT = [
  ['analyticals', 'axiom', 'core/0'], ...row(8).map((i) => ['analyticals', `axiom/moving/${i}`, `core/0/moving/${i}`]),
  ['analyticals', 'boundary', 'tower/0'], ...row(10).map((i) => ['analyticals', `boundary/moving/${i}`, `tower/0/moving/${i}`]),
  ['numerics', 'command', 'core/1'], ...row(5).map((i) => ['numerics', `command/moving/${i}`, `core/1/moving/${i}`]),
  ['numerics', 'server', 'tower/1'], ...row(10).map((i) => ['numerics', `server/moving/${i}`, `tower/1/moving/${i}`]),
  ...half.flatMap((t, i) => [['analyticals', `theis/body/0/${t}`, `blade/0/body/${i}`], ['analyticals', `theis/turret/0/${t}`, `blade/0/top/${i}`]]),
  ...half.flatMap((t, i) => [['analyticals', `probe/body/0/${t % 8}`, `lens/0/body/${i}`], ['analyticals', `probe/turret/0/${t}`, `lens/0/top/${i}`]]),
  ...half.flatMap((t, i) => [['numerics', `upwind/body/0/${t}`, `blade/1/body/${i}`], ['numerics', `upwind/turret/0/${t}`, `blade/1/top/${i}`]]),
  ...half.flatMap((t, i) => [['numerics', `rover/body/0/${t}`, `lens/1/body/${i}`], ['numerics', `rover/turret/0/${t}`, `lens/1/top/${i}`]]),
];
const webp = (q, pix) => ['webp', ['-c:v', 'libwebp', '-lossless', '0', '-quality', String(q), '-pix_fmt', pix, '-compression_level', '6']], avif = ['avif', ['-c:v', 'libaom-av1', '-still-picture', '1', '-cpu-used', '4', '-crf', '24', '-pix_fmt', 'gbrp']];
const HOW = { diffuse: webp(90, 'yuva420p'), normal: avif, emissive: webp(88, 'yuv420p'), shadow: avif, mask: avif };
const run = (args, input) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 2e9 }); if (r.status !== 0) throw new Error(String(r.stderr)); return r.stdout; };

const tables = Object.fromEntries(['analyticals', 'numerics'].map((s) => [s, JSON.parse(readFileSync(`${IN}${s}.json`, 'utf8'))]));
const W = 2048, PAGE = 1024, PAD = 8, seen = new Map(), sprites = {}, list = [];
for (const [set, from, to] of WANT) { const key = `${set}:${from}`, s = tables[set].sprites[from]; if (!s) throw new Error(key); if (!seen.has(key)) { const e = { set, s, names: [] }; seen.set(key, e); list.push(e); } seen.get(key).names.push(to); }
list.sort((a, b) => b.s[3] - a.s[3]);
let x = 0, y = 0, shelf = 0;
for (const e of list) {
  const [, , w, h] = e.s;
  if (x + w > W) { x = 0; y += shelf + PAD; shelf = 0; }
  if (Math.floor(y / PAGE) !== Math.floor((y + h - 1) / PAGE)) { y = Math.ceil(y / PAGE) * PAGE; x = 0; shelf = 0; }
  e.x = x; e.y = y; x += w + PAD; x += x & 1; shelf = Math.max(shelf, h);
  for (const n of e.names) sprites[n] = [e.x, e.y, w, h, e.s[4], e.s[5]];
}
const H = Math.ceil((y + shelf) / 16) * 16; mkdirSync(OUT, { recursive: true });
for (const [map, [kind, how]] of Object.entries(HOW)) {
  const k = map === 'shadow' || map === 'mask' ? 2 : 1, out = Buffer.alloc((W / k) * (H / k) * 4), source = {};
  for (let i = 3; i < out.length; i += 4) if (map !== 'diffuse') out[i] = 255;
  if (map === 'normal') for (let i = 0; i < out.length; i += 4) out[i] = out[i + 1] = 128;
  if (map === 'mask') for (let i = 0; i < out.length; i += 4) { out[i] = 180; out[i + 1] = 255; }
  for (const s of Object.keys(tables)) source[s] = run(['-i', `${IN}${s}_${map}.${['normal', 'shadow', 'mask'].includes(map) ? 'avif' : 'webp'}`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']);
  for (const e of list) { const [sx, sy, w, h] = e.s.map((v) => v / k), sw = tables[e.set].width / k; for (let r = 0; r < h; r++) source[e.set].copy(out, ((e.y / k + r) * W / k + e.x / k) * 4, ((sy + r) * sw + sx) * 4, ((sy + r) * sw + sx + w) * 4); }
  const file = `${OUT}field_${map}.${kind}`;
  run(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W / k}x${H / k}`, '-i', '-', ...how, '-frames:v', '1', file], out); console.log(map, statSync(file).size);
}
writeFileSync(`${OUT}field.json`, JSON.stringify({ width: W, height: H, scale: 2, turns: {}, sprites })); console.log(list.length, 'sprites', H);
