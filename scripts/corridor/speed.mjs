// Frame times of the corridor on the real graphics card, in the worst case: six heroes who cast without pause between sixteen small ones.
// node scripts/corridor/speed.mjs [w>x<h] [slowdown of the processor] [picks] [scale of the display]
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const [size = '1440x900', slow = '1', picks = 'eos,zhou,mesh,null,pinn,mist', dpr = '1'] = process.argv.slice(2), [width, height] = size.split('x').map(Number);
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] }), page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(dpr) }), cdp = await page.context().newCDPSession(page);
page.on('pageerror', (e) => console.log('page error', e.message));
await page.goto(`http://localhost:${process.env.AW_PORT ?? 5207}/?corridor&debug&unlock${picks ? `&picks=${picks}` : ''}`);
await page.waitForFunction(() => window.__CORRIDOR__?.frames > 3, null, { timeout: 90000 });
if (Number(slow) > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(slow) });
const out = await page.evaluate(async () => {
  const m = window.__CORRIDOR__, w = m.world, gl = m.stage.gl, info = gl.getExtension('WEBGL_debug_renderer_info');
  while (w.t < 45) { m.minds.step(); w.step(); }
  // Everybody in the middle, always whole, always full of energy; a skill of each every third of a second, the great ones included.
  const old = m.minds.step.bind(m.minds); let n = 0, casts = 0;
  m.minds.step = () => {
    old(); n++;
    for (let i = 0; i < 6; i++) { const u = w.units[i]; u.hp = u.max; u.energy = 100; if (n === 1 || !u.live) { u.live = true; u.hp = u.max; u.back = 0; u.x = u.px = 1024 + (i < 3 ? -90 : 90); u.y = u.py = 740 + (i % 3) * 60; } if (Math.abs(u.x - 1024) > 300) { u.x = u.px = 1024 + (i < 3 ? -110 : 110); } u.level = Math.max(u.level, 8); if ((n + i * 3) % 20 === 0) { u.cd.fill(0); const p = w.units[i < 3 ? 3 + ((n / 20 | 0) + i) % 3 : ((n / 20 | 0) + i) % 3]; if (w.ask(u, ((n / 20 | 0) + i) % 4, p.x, p.y) !== false) casts++; } }
    for (let i = 6; i < 22; i++) { const u = w.units[i]; if (u.live) { u.hp = u.max; if (Math.abs(u.x - 1024) > 160) { u.x = u.px = 1024 + (u.team ? 1 : -1) * (60 + (i * 37) % 90); } } }
  };
  await new Promise((r) => setTimeout(r, 600));
  // Frame times without a trace of the measuring in them.
  const from = m.frames, heap0 = performance.memory?.usedJSHeapSize ?? 0; let peak = heap0, drops = 0, last = heap0, draws = 0, sprites = 0, puffs = 0; const seen = [];
  await new Promise((done) => { const id = setInterval(() => { const h = performance.memory?.usedJSHeapSize ?? 0; if (h < last - 200000) { drops++; seen.push(Math.round((last - h) / 1024)); } last = h; peak = Math.max(peak, h); draws = Math.max(draws, m.stage.draws); sprites = Math.max(sprites, m.stage.sprites.n); puffs = Math.max(puffs, m.stage.puffs.n); if (m.frames - from >= 600) { clearInterval(id); done(); } }, 100); });
  const T = m.gaps.length, gaps = [], work = []; for (let i = from; i < from + 600; i++) { gaps.push(m.gaps[i % T]); work.push(m.work[i % T]); }
  const q = (a, k) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * k))], r = (v) => Math.round(v * 100) / 100, mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  return { card: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '', picture: `${m.stage.canvas.width}x${m.stage.canvas.height}`, quality: r(m.quality), fps: r(1000 / mean(gaps)), p50: r(q(gaps, 0.5)), p95: r(q(gaps, 0.95)), p99: r(q(gaps, 0.99)), max: r(Math.max(...gaps)), workMean: r(mean(work)), workP99: r(q(work, 0.99)), workMax: r(Math.max(...work)), casts, draws, sprites, puffs, heapMB: r(peak / 1048576), heapGrowthMB: r((last - heap0) / 1048576), collections: drops, freedKB: seen, small: w.units.slice(6, 22).filter((u) => u.live).length };
});
console.log(JSON.stringify({ size, slow, dpr, ...out }));
writeFileSync(`artifacts/corridor/speed-${size}-${slow}x.json`, JSON.stringify({ size, slow, dpr, ...out }, null, 1));
await browser.close();
