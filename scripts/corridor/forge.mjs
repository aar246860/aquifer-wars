// Makes the figures of the ten heroes: node scripts/corridor/forge.mjs [hero,hero] [folder] [texels, 1024]
// Each gets a skinned mesh (<id>.mesh, deflated) and four painted maps: colour, normal in the pose of the mesh, (open sky, metal, gloss), own light.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { chromium } from 'playwright';

const ALL = ['eos', 'zhou', 'null', 'mist', 'lin', 'shen', 'mesh', 'pinn', 'lurker', 'tide'], ROOT = new URL('../../', import.meta.url), [who = '', folder = fileURLToPath(new URL('assets/figures', ROOT)), size = '1024'] = process.argv.slice(2);
const HTML = '<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module" src="/forge/page.js"></script>';
/** The materials of the big maps, told to paint a flat layout instead of a picture. */
const flat = (s) => {
  const swap = (a, b) => { if (!s.includes(a)) throw new Error(`surface.js has changed: ${a}`); s = s.replace(a, b); };
  swap('gl_Position = projectionMatrix * viewMatrix * w;', 'gl_Position = vec4(uv * 2. - 1., 0., 1.);'); swap('* (gl_FrontFacing ? 1. : -1.)', ''); swap('if (dot(n, EYE) < 0.) n = -n;', 'if (dot(n, vNormal) < 0.) n = -n;'); swap('rim = pow(1. - abs(dot(n, EYE)), 2.)', 'rim = .25'); return s;
};
const server = createServer((req, res) => {
  if (req.url === '/') { res.setHeader('content-type', 'text/html'); res.end(HTML); return; }
  const { pathname } = new URL(req.url, 'http://x'); res.setHeader('content-type', 'text/javascript');
  if (pathname === '/forge/rig.js') { res.end(stripTypeScriptTypes(readFileSync(new URL('src/modes/corridor/gl/rig.ts', ROOT), 'utf8'))); return; }
  const file = fileURLToPath(new URL(`.${pathname.replace(/^\/forge\//, '/scripts/corridor/forge/')}`, ROOT)); if (!/\.js$/.test(file) || !existsSync(file)) { res.statusCode = 404; res.end(); return; }
  const text = readFileSync(file, 'utf8'); res.end(pathname.endsWith('/surface.js') ? flat(text) : text);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const webp = (q) => ['-c:v', 'libwebp', '-lossless', '0', '-quality', String(q), '-pix_fmt', 'yuv420p', '-compression_level', '6'], avif = (crf) => ['-c:v', 'libaom-av1', '-still-picture', '1', '-cpu-used', '4', '-crf', String(crf), '-pix_fmt', 'gbrp'];
const HOW = { albedo: ['webp', webp(82)], normal: ['avif', avif(30)], mix: ['avif', avif(38)], glow: ['webp', ['-vf', 'scale=iw/2:ih/2:flags=area', ...webp(70)]] };
try {
  mkdirSync(folder, { recursive: true });
  for (const id of who ? who.split(',') : ALL) {
    const page = await browser.newPage(); page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.error(m.text().slice(0, 1500)); }); page.on('pageerror', (e) => console.error(e.stack)); page.setDefaultTimeout(0);
    await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.ready, null, { timeout: 30_000 });
    const told = await page.evaluate(([i, s]) => window.forge(i, s), [id, Number(size)]), step = 12 * 1024 * 1024, sizes = {};
    const take = async (k) => { const n = await page.evaluate((q) => window.long(q), k), raw = Buffer.alloc(n); for (let from = 0; from < n; from += step) Buffer.from(await page.evaluate(([a, b, c]) => window.piece(a, b, c), [k, from, step]), 'base64').copy(raw, from); return raw; };
    const mesh = deflateRawSync(await take('mesh'), { level: 9 }); writeFileSync(`${folder}/${id}.mesh`, mesh); sizes.mesh = mesh.length;
    for (const [k, [kind, how]] of Object.entries(HOW)) {
      const out = `${folder}/${id}_${k}.${kind}`, r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${size}x${size}`, '-i', '-', ...how, '-frames:v', '1', out], { input: await take(k), maxBuffer: 1e9 });
      if (r.status !== 0) throw new Error(String(r.stderr)); sizes[k] = statSync(out).size;
    }
    console.log(JSON.stringify({ ...told, sizes, total: Object.values(sizes).reduce((a, b) => a + b, 0) })); await page.close();
  }
} finally { await browser.close(); server.close(); }
