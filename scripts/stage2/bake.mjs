// Bakes the sprites of stage 2 with three.js in headless Chromium: node scripts/stage2/bake.mjs [set,set] [name] [folder] [px per px of the world, 2]
// One atlas for what every match needs, one for each faction, and one for what its second stages add (kit-). Each has five pictures with the same places:
// _diffuse (alpha: cover), _normal (red and green: direction, blue: metal), _emissive, _shadow (half the size; red: shadow on the ground, green: height * 2, blue: sun),
// _mask (half the size; red: roughness, green: open to the sky, blue: edges rubbed bright). The mask was added later: the other four come out byte for byte as before.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ALL = ['common', 'analyticals', 'numerics', 'agents', 'stochastics', 'kit-analyticals', 'kit-numerics', 'kit-agents', 'kit-stochastics'];
const ROOT = new URL('../../', import.meta.url), [sets = '', only = '', folder = fileURLToPath(new URL('assets/stage2', ROOT)), scale = '2'] = process.argv.slice(2);
const HTML = '<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module" src="/scripts/stage2/page.js"></script>';
const server = createServer((req, res) => {
  if (req.url === '/') { res.setHeader('content-type', 'text/html'); res.end(HTML); return; }
  const path = fileURLToPath(new URL(`.${new URL(req.url, 'http://x').pathname}`, ROOT)), file = [path, `${path}.ts`].find((f) => /\.[jt]s$/.test(f) && existsSync(f) && statSync(f).isFile());
  if (!file) { res.statusCode = 404; res.end(); return; }
  // The models of the drawn sprites are the plans of the baked ones.
  const text = readFileSync(file, 'utf8');
  res.setHeader('content-type', 'text/javascript'); res.end(file.endsWith('.ts') ? stripTypeScriptTypes(text) : text);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
/** What each picture may lose: colour a little, directions and shadows less, so those keep their channels apart (no chroma). */
const webp = (q, pix) => ['webp', ['-c:v', 'libwebp', '-lossless', '0', '-quality', String(q), '-pix_fmt', pix, '-compression_level', '6']];
const avif = (crf, more = []) => ['avif', [...more, '-c:v', 'libaom-av1', '-still-picture', '1', '-cpu-used', '4', '-crf', String(crf), '-pix_fmt', 'gbrp']];
const HOW = { diffuse: webp(88, 'yuva420p'), normal: avif(26), emissive: webp(84, 'yuv420p'), shadow: avif(26, ['-vf', 'scale=iw/2:ih/2:flags=area']), mask: avif(30, ['-vf', 'scale=iw/2:ih/2:flags=area']) };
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
    console.log(JSON.stringify({ set, gpu, seconds: +seconds.toFixed(1), sprites: Object.keys(atlas.sprites).length, size: [atlas.width, atlas.height], bytes: sizes, total: Object.values(sizes).reduce((a, b) => a + b, 0) }));
    await page.close();
  }
} finally { await browser.close(); server.close(); }
