/**
 * Pictures of the shell around the game, written to assets/shell/: node scripts/shell.mjs <what …> [--port 5188] [--half] [--bare]
 *   cover                      cover.webp, cover-far.webp (nearness, for the drift) and beta/cover.webp, from scripts/cover.glsl
 *   stage                      stage-<faction>.webp, the four in the light of the stage on nothing, for wherever it cannot run
 *   <faction>-won, <faction>-lost   result-<faction>-<won|lost>.webp, from scripts/shell/<faction>.glsl and the hero of the stage
 * --half draws a result quickly into artifacts/, --bare leaves the figure out of it.
 * Needs a graphics card; the result pictures also need the dev server, which has the hero. See assets/shell/SOURCES.md for sizes.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { STILLS } from './shell/stills.mjs';

const args = process.argv.slice(2), port = args.includes('--port') ? args[args.indexOf('--port') + 1] : process.env.AW_PORT ?? '5188', half = args.includes('--half'), bare = args.includes('--bare'), what = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--port');
const OUT = new URL('../assets/shell/', import.meta.url), read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
mkdirSync(new URL('beta/', OUT), { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 2000)); });
await page.goto(what.some((w) => w !== 'cover') ? `http://localhost:${port}/package.json` : 'about:blank');

/** Draws a scene of rays in small tiles, twice as fine as asked for, and leaves it in the page under `name`. */
const rays = (name, source, w, h, values = {}) => page.evaluate(async ([name, source, w, h, values]) => {
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true });
  canvas.width = w; canvas.height = h;
  const program = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 p; void main() { gl_Position = vec4(p, 0, 1); }'], [gl.FRAGMENT_SHADER, source]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, text); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program); gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.viewport(0, 0, w, h); gl.uniform2f(gl.getUniformLocation(program, 'size'), w, h); gl.enable(gl.SCISSOR_TEST);
  for (const [k, v] of Object.entries(values)) gl.uniform1f(gl.getUniformLocation(program, k), v);
  // Small tiles: one long draw call would make the driver give up.
  for (let y = 0; y < h; y += 90) for (let x = 0; x < w; x += 120) {
    gl.scissor(x, y, 120, 90); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    await new Promise((done) => setTimeout(done));
  }
  const copy = document.createElement('canvas'); copy.width = w; copy.height = h; copy.getContext('2d').drawImage(canvas, 0, 0);
  (window.PLATES ??= {})[name] = copy;
}, [name, source, w, h, values]);

/** Saves a plate; `job` may draw over it first. */
async function save(name, file, w, h, quality, job = '') {
  const url = await page.evaluate(async ([name, w, h, quality, job]) => {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w; c.height = h;
    g.imageSmoothingQuality = 'high';
    let from = window.PLATES[name];
    // Halving step by step keeps every line; one large step would skip some.
    while (from.width > w * 2) { const s = document.createElement('canvas'); s.width = from.width >> 1; s.height = from.height >> 1; const q = s.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(from, 0, 0, s.width, s.height); from = s; }
    g.drawImage(from, 0, 0, w, h);
    if (job === 'spread') {
      // What stands in front reaches a little over its edge, so that the drift never tears it.
      const d = g.getImageData(0, 0, w, h), a = d.data, b = new Uint8ClampedArray(a), R = 2;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) m = Math.max(m, a[(Math.min(h - 1, Math.max(0, y + j)) * w + Math.min(w - 1, Math.max(0, x + i))) * 4]); const o = (y * w + x) * 4; b[o] = b[o + 1] = b[o + 2] = m; }
      d.data.set(b); g.putImageData(d, 0, 0); g.filter = 'blur(1.6px)'; g.drawImage(c, 0, 0);
    }
    return c.toDataURL('image/webp', quality);
  }, [name, w, h, quality, job]);
  const bytes = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(new URL(file, OUT), bytes);
  console.log(`${file}: ${w} x ${h}, ${(bytes.length / 1024).toFixed(0)} KB`);
}

for (const job of what) {
  if (job === 'cover') {
    const scene = read('./cover.glsl');
    await rays('cover', scene, 3840, 2160);
    await save('cover', 'cover.webp', 1920, 1080, 0.86);
    await save('cover', 'beta/cover.webp', 1024, 576, 0.62);
    await rays('far', scene.replace('#version 300 es\n', '#version 300 es\n#define FAR\n'), 960, 540);
    await save('far', 'cover-far.webp', 480, 270, 0.9, 'spread');
    continue;
  }
  if (job === 'stage') {
    for (const faction of ['analyticals', 'numerics', 'agents', 'stochastics']) {
      await page.evaluate(async (faction) => {
        const { StageRenderer } = await import('/src/ui/shell/stage/renderer.ts'), stage = new StageRenderer(true), W = 2400, H = 1008;
        stage.pixels = 9e6; stage.calm = true; stage.choose(faction); stage.resize(W, H, 1);
        await stage.add(faction);
        for (let i = 0; i < 90; i++) stage.frame(performance.now() + i * 50);
        const c = document.createElement('canvas'); c.width = c.height = H;
        c.getContext('2d').drawImage(stage.canvas, Math.round(stage.place(faction).x * W - H / 2), 0, H, H, 0, 0, H, H);
        (window.PLATES ??= {})[faction] = c;
        stage.close();
      }, faction);
      await save(faction, `stage-${faction}.webp`, 504, 504, 0.8);
    }
    continue;
  }
  const [faction, end] = job.split('-'), still = STILLS[job], W = half ? 960 : 1920, H = half ? 540 : 1080;
  if (!still) throw new Error(`no such picture: ${job}`);
  const common = read('./cover.glsl');
  // The tools of the cover (noise, shapes, machines) stand before the ground of its own scene.
  await rays(job, common.slice(0, common.indexOf('float faultLine')) + common.slice(common.indexOf('vec2 near(vec2 a'), common.indexOf('float strata')) + (faction === 'numerics' ? read('./shell/numerics.glsl') : read('./shell/head.glsl') + read(`./shell/${faction}.glsl`) + read('./shell/tail.glsl')), half ? W : W * 2, half ? H : H * 2, { won: end === 'won' ? 1 : 0 });
  if (!bare) await page.evaluate(async ([job, faction, still]) => {
    const { StageRenderer } = await import('/src/ui/shell/stage/renderer.ts'), stage = new StageRenderer(true), plate = window.PLATES[job], w = plate.width, h = plate.height, g = plate.getContext('2d');
    stage.pixels = 9e6; stage.still = still; stage.calm = true; stage.choose(faction); stage.resize(w, h, 1);
    await stage.add(faction);
    for (let i = 0; i < 90; i++) stage.frame(performance.now() + i * 50);
    g.drawImage(stage.canvas, 0, 0, w, h);
    // Haze in front of everybody, and room for the figures on the right.
    for (const [kind, box, stops] of still.over) {
      const [x0, y0, x1, y1, r] = box.map((v, i) => v * (i % 2 ? h : w)), f = kind === 'radial' ? g.createRadialGradient(x0, y0, 0, x0, y0, r) : g.createLinearGradient(x0, y0, x1, y1);
      for (const [at, color] of stops) f.addColorStop(at, color);
      g.globalCompositeOperation = kind === 'radial' ? 'screen' : 'source-over'; g.fillStyle = f; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
    }
    stage.close();
  }, [job, faction, still]);
  await save(job, half ? `../../artifacts/${job}.webp` : `result-${job}.webp`, W, H, 0.84);
}
await browser.close();
