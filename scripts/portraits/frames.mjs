/**
 * Frames of every figure in every mood for check.py, 30 a second: node scripts/portraits/frames.mjs <folder> [ids]
 * Taken before the picture is put together: colour, outline, and for each pixel the place of the painting it shows. Needs the dev server and a graphics card.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [out, ...only] = process.argv.slice(2), COLS = 8, COUNT = 40;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.goto(`http://localhost:${process.env.AW_PORT ?? 5188}/?debug&scenario=portraits-preview`);
await page.waitForFunction(() => window.__BUSTS__?.ready, null, { timeout: 60_000 });
const units = await page.evaluate(() => window.__BUSTS__.actors.map((a) => a.unit));
for (const unit of only.length ? only : units) for (const mood of ['REST', 'IDLE', 'SELECT', 'MOVE', 'ATTACK', 'ANNOYED', 'WARNING', 'ULTIMATE']) {
  const urls = await page.evaluate(async ({ unit, mood, COLS, COUNT }) => {
    const stage = window.__BUSTS__, w = 232, h = 248, g = document.createElement('canvas').getContext('2d'), n = mood === 'REST' ? 1 : COUNT, rows = Math.ceil(n / COLS);
    g.canvas.width = w; g.canvas.height = h;
    await stage.shelf.want(unit);
    const r = stage.shelf.renderer, W = w * 2, H = h * 2, half = new Uint16Array(W * H * 4);
    const sheet = () => { const c = new OffscreenCanvas(W * COLS, H * rows).getContext('2d'); c.fillRect(0, 0, W * COLS, H * rows); return c; }, colour = sheet(), cover = sheet(), place = sheet();
    // Half floats to bytes of the screen.
    const table = window.__TABLE__ ??= Uint8Array.from({ length: 65536 }, (_, i) => { const e = (i >> 10) & 31, m = i & 1023, v = i >> 15 ? 0 : e ? 2 ** (e - 15) * (1 + m / 1024) : m * 2 ** -24; return Math.round(255 * Math.min(1, v) ** (1 / 2.2)); });
    const plain = window.__PLAIN__ ??= Uint8Array.from({ length: 65536 }, (_, i) => { const e = (i >> 10) & 31, m = i & 1023, v = i >> 15 ? 0 : e ? 2 ** (e - 15) * (1 + m / 1024) : m * 2 ** -24; return Math.round(255 * Math.min(1, v)); });
    const wild = r.pose;
    // At rest: exactly as painted.
    if (mood === 'REST') r.pose = function (b, act) { return wild.call(this, b, { ...act, head: { yaw: 0, pitch: 0, roll: 0 }, body: { yaw: 0, pitch: 0, roll: 0, y: 0, z: 0 }, jaw: 0 }); };
    const { material } = r.busts.get(unit).mesh, paint = material.fragmentShader, trace = paint.replace(/o = vec4\(col, cover\);/, 'o = vec4(vRest.x * view.x + vRest.z * view.y + view.z, vRest.y * rows.x + rows.y, 0., 1.);').replace('if (cover < .05) discard;', 'if (cover < .5) discard;');
    if (trace === paint) throw new Error('the shader has changed');
    for (const pass of [0, 1]) { material.fragmentShader = pass ? trace : paint; material.alphaToCoverage = !pass; material.needsUpdate = true; for (let i = 0; i < n; i++) {
      stage.pose(unit, mood === 'REST' ? 'IDLE' : mood, i / 30, g);
      r.gl.readRenderTargetPixels(r.plates.get(`${w}x${h}`).shot, 0, 0, W, H, half);
      if (pass) {
        const d = new ImageData(W, H), real = (q) => { const e = (q >> 10) & 31, m = q & 1023; return q >> 15 ? 0 : e ? 2 ** (e - 15) * (1 + m / 1024) : m * 2 ** -24; };
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = ((H - 1 - y) * W + x) * 4, t = (y * W + x) * 4; d.data[t + 3] = 255; if (half[s + 3] < 15360) continue; const u = Math.max(1, Math.round(real(half[s]) * 4095)), v = Math.max(1, Math.round(real(half[s + 1]) * 4095)); d.data[t] = u >> 4; d.data[t + 1] = ((u & 15) << 4) | (v >> 8); d.data[t + 2] = v & 255; }
        place.putImageData(d, (i % COLS) * W, Math.floor(i / COLS) * H);
        continue;
      }
      const a = new ImageData(W, H), b = new ImageData(W, H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = ((H - 1 - y) * W + x) * 4, d = (y * W + x) * 4; for (let c = 0; c < 3; c++) { a.data[d + c] = table[half[s + c]]; b.data[d + c] = plain[half[s + 3]]; } a.data[d + 3] = b.data[d + 3] = 255; }
      const x = (i % COLS) * W, y = Math.floor(i / COLS) * H;
      colour.putImageData(a, x, y); cover.putImageData(b, x, y);
    } }
    material.fragmentShader = paint; material.alphaToCoverage = true; material.needsUpdate = true;
    delete r.pose;
    const url = async (c) => { const bytes = new Uint8Array(await (await c.canvas.convertToBlob({ type: 'image/png' })).arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
    return [await url(colour), await url(cover), await url(place)];
  }, { unit, mood, COLS, COUNT });
  urls.forEach((u, i) => writeFileSync(`${out}/${unit}-${mood}-${'cap'[i]}.png`, Buffer.from(u, 'base64')));
}
await browser.close();
