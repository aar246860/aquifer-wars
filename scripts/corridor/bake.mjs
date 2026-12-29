// Bakes the bodies of the ten corridor heroes: node scripts/corridor/bake.mjs [hero,hero] [name] [folder] [px per px of the world, 2]
// Camera, light, materials and atlas are those of scripts/stage2; only the models come from heroes.js, and a full turn has 16 headings.
// Four pictures for each hero with the same places, as in stage 2: _diffuse, _normal, _emissive, _shadow.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ALL = ['eos', 'zhou', 'null', 'mist', 'lin', 'shen', 'mesh', 'pinn', 'lurker', 'tide'];
const ROOT = new URL('../../', import.meta.url), [sets = '', only = '', folder = fileURLToPath(new URL('assets/heroes', ROOT)), scale = '2'] = process.argv.slice(2);
const HTML = '<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module" src="/scripts/stage2/page.js"></script>';
const TURNS = 'const TURNS = 32,';
const server = createServer((req, res) => {
  if (req.url === '/') { res.setHeader('content-type', 'text/html'); res.end(HTML); return; }
  const { pathname } = new URL(req.url, 'http://x');
  res.setHeader('content-type', 'text/javascript');
  if (pathname === '/scripts/stage2/models.js') { res.end("export { SPRITES } from '/scripts/corridor/heroes.js';"); return; }
  const file = fileURLToPath(new URL(`.${pathname}`, ROOT));
  if (!/\.js$/.test(file) || !existsSync(file)) { res.statusCode = 404; res.end(); return; }
  let text = readFileSync(file, 'utf8');
  if (pathname === '/scripts/stage2/page.js') { if (!text.includes(TURNS)) throw new Error('page.js has changed: no TURNS'); text = text.replace(TURNS, 'const TURNS = 16,'); }
  res.end(text);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const webp = (q, pix) => ['webp', ['-c:v', 'libwebp', '-lossless', '0', '-quality', String(q), '-pix_fmt', pix, '-compression_level', '6']];
const avif = (crf, more = []) => ['avif', [...more, '-c:v', 'libaom-av1', '-still-picture', '1', '-cpu-used', '4', '-crf', String(crf), '-pix_fmt', 'gbrp']];
// Stronger than in stage 2: 192 cells of a small, moving figure for each hero, and ten heroes have to stay near 6 MB together.
const HOW = { diffuse: webp(18, 'yuva420p'), normal: avif(60), emissive: webp(18, 'yuv420p'), shadow: avif(60, ['-vf', 'scale=iw/2:ih/2:flags=area']) };
try {
  for (const set of sets ? sets.split(',') : ALL) {
    const page = await browser.newPage();
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.error(m.text().slice(0, 1500)); }); page.on('pageerror', (e) => console.error(e.message));
    page.setDefaultTimeout(0);
    await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.ready, null, { timeout: 30_000 });
    const { seconds, gpu, ...atlas } = await page.evaluate(([s, o, r]) => window.bake(s, o, r), [set, only, Number(scale)]);
    mkdirSync(folder, { recursive: true });
    const bytes = atlas.width * atlas.height * 4, step = 12 * 1024 * 1024, sizes = {};
    for (const [map, [kind, how]] of Object.entries(HOW)) {
      const raw = Buffer.alloc(bytes);
      for (let from = 0; from < bytes; from += step) Buffer.from(await page.evaluate(([k, a, b]) => window.piece(k, a, b), [map, from, step]), 'base64').copy(raw, from);
      const out = `${folder}/${set}_${map}.${kind}`;
      const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${atlas.width}x${atlas.height}`, '-i', '-', ...how, '-frames:v', '1', out], { input: raw, maxBuffer: 1e9 });
      if (r.status !== 0) throw new Error(String(r.stderr));
      sizes[map] = statSync(out).size;
    }
    writeFileSync(`${folder}/${set}.json`, JSON.stringify(atlas));
    // A box that begins at the very edge of the picture has been cut off.
    const edge = (set === 'tide' ? 78 : 72) - 0.1, cut = Object.entries(atlas.sprites).filter(([, s]) => s[4] <= -edge || s[5] <= -edge || s[4] + s[2] / 2 >= edge || s[5] + s[3] / 2 >= edge).map(([k]) => k);
    console.log(JSON.stringify({ set, gpu, seconds: +seconds.toFixed(1), sprites: Object.keys(atlas.sprites).length, size: [atlas.width, atlas.height], bytes: sizes, total: Object.values(sizes).reduce((a, b) => a + b, 0), cut }));
    await page.close();
  }
} finally { await browser.close(); server.close(); }
