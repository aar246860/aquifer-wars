// Photographs whole models for the sheets and the badges: node scripts/branches/studio.mjs <folder> <name,name|all> <heading 0-31> <tilt, degrees> <px per px of the world>
// Writes <name>@<tilt>.{diffuse,normal,emissive,shadow}.png; scripts/branches/sheet.py and badges.py light them.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = new URL('../../', import.meta.url), [folder, which = 'all', heading = '4', tilt = '55', scale = '4'] = process.argv.slice(2);
const HTML = '<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module" src="/scripts/stage2/page.js"></script>';
const server = createServer((req, res) => {
  if (req.url === '/') { res.setHeader('content-type', 'text/html'); res.end(HTML); return; }
  const path = fileURLToPath(new URL(`.${new URL(req.url, 'http://x').pathname}`, ROOT)), file = [path, `${path}.ts`].find((f) => /\.[jt]s$/.test(f) && existsSync(f) && statSync(f).isFile());
  if (!file) { res.statusCode = 404; res.end(); return; }
  const text = readFileSync(file, 'utf8'); res.setHeader('content-type', 'text/javascript'); res.end(file.endsWith('.ts') ? stripTypeScriptTypes(text) : text);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
try {
  const page = await browser.newPage(); page.on('pageerror', (e) => console.error(e.message)); page.on('console', (m) => { if (m.type() === 'error') console.error(m.text().slice(0, 800)); }); page.setDefaultTimeout(0);
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.ready, null, { timeout: 30_000 });
  mkdirSync(folder, { recursive: true });
  const all = await page.evaluate(() => window.studies);
  for (const name of which === 'all' ? all : which.split(',')) {
    const { n } = await page.evaluate(([a, h, t, r]) => window.study(a, h, t, r), [name, Number(heading), Number(tilt), Number(scale)]);
    for (const map of ['diffuse', 'normal', 'emissive', 'shadow']) {
      const bytes = n * n * 4, raw = Buffer.alloc(bytes), step = 12 * 1024 * 1024;
      for (let from = 0; from < bytes; from += step) Buffer.from(await page.evaluate(([k, a, b]) => window.piece(k, a, b), [map, from, step]), 'base64').copy(raw, from);
      const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${n}x${n}`, '-i', '-', '-frames:v', '1', `${folder}/${name}@${tilt}.${map}.png`], { input: raw, maxBuffer: 1e9 });
      if (r.status !== 0) throw new Error(String(r.stderr));
    }
    console.log(name, n);
  }
} finally { await browser.close(); server.close(); }
