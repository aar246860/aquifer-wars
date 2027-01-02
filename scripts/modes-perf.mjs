// The heaviest picture of the longer matches, measured on the real graphics card: four players, turbo, every ultimate at once.
//   npm run dev, or npm run build and npx vite preview, then
//   node scripts/modes-perf.mjs <address> [folder for the result]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const [home = 'http://localhost:5188', out = 'artifacts/modes'] = process.argv.slice(2), FRAMES = 600;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: process.env.HEADED !== '1', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });

const bundled = async (name) => { const { rolldown } = await import('rolldown'), b = await rolldown({ input: `src/${name}/index.ts` }), { output } = await b.generate({ format: 'esm', codeSplitting: false }); await b.close(); return output[0].code; };
async function measure({ name, width, height, touch = false, slowdown = 1, density = 1, query = 'format=ffa&turbo=1&ceasefire=5' }) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: density, locale: 'zh-TW' }), page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Counts what the cards are asked to draw, and frames in which the field has just been emptied.
  await page.addInitScript(() => {
    window.__draws = 0;
    for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) if (C) for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) { const f = C.prototype[k]; if (f) C.prototype[k] = function (...a) { window.__draws++; return f.apply(this, a); }; }
  });
  // A finished build has no source files to hand out: the two that the test needs are put together here.
  for (const name of ['ai', 'data']) await page.route(`**/src/${name}/index.ts`, async (route) => { const r = await route.fetch(); if ((r.headers()['content-type'] ?? '').includes('javascript')) return route.fulfill({ response: r }); return route.fulfill({ contentType: 'text/javascript', body: await bundled(name) }); });
  await page.goto(`${home}/?debug&seed=7&${query}`);
  await page.waitForFunction(() => !!window.__AW__);
  await page.getByTestId('versus').click();
  await page.getByTestId('start').click();
  await page.waitForFunction(() => { const s = window.__AW__.getSnapshot(); return s.phase === 'playing' && !s.loading; }, undefined, { timeout: 90_000 });
  // With nothing in the cache of the card the lit picture comes some seconds after the curtain, in every kind of match. That start is not what is measured here.
  await page.waitForFunction(() => !!window.__AW__.renderer.stage, undefined, { timeout: 60_000 });
  await page.waitForTimeout(9000);
  // A computer plays for the user too. At the end of the ceasefire all four have their branch, their ultimate and a full army.
  const field = await page.evaluate(async () => {
    const g = window.__AW__, { sim } = g, { createAi } = await import('/src/ai/index.ts'), { UNITS } = await import('/src/data/index.ts');
    g.others.push(createAi(sim.players[0].faction, 0, 4242));
    g.fastForward(300 * 24 + 2);
    // Everybody into the middle, where all can be seen at once, and nobody dies of it: the fight stays as large as it began.
    window.meet = () => {
      const x = g.worldW / 2, y = g.worldH / 2;
      for (const p of sim.players) {
        const army = [...sim.units.values()].filter((u) => u.owner === p.id && UNITS[u.type].role !== 'worker'), a = (p.id / 4) * Math.PI * 2 + 0.7;
        for (const u of army) { u.hp = u.maxHp ?? UNITS[u.type].hp; if (Math.hypot(u.x - x, u.y - y) > 420) { u.x = x + Math.cos(a) * 300 + (u.id % 9 - 4) * 20; u.y = y + Math.sin(a) * 300 + (u.id % 7 - 3) * 20; } }
        sim.issue({ c: 'amove', player: p.id, units: army.map((u) => u.id), x: x + Math.cos(a) * 90, y: y + Math.sin(a) * 90 });
      }
    };
    window.cast = (k) => { const p = sim.players[k % 4], a = k * 2.4; p.charge = 100; p.ultimateAt = 0; p.compute = Math.max(p.compute, 400); for (const c of ['ultimate', 'power']) sim.issue({ c, player: p.id, x: g.worldW / 2 + Math.cos(a) * 120, y: g.worldH / 2 + Math.sin(a) * 120 }); };
    // All of the middle is in sight for the user, as it would be with an army there.
    for (let i = 0; i < 14; i++) { window.meet(); g.fastForward(24); }
    g.centerOn(g.worldW / 2, g.worldH / 2);
    return { soldiers: [...sim.units.values()].filter((u) => UNITS[u.type].role !== 'worker').length };
  });
  await page.waitForTimeout(4000);
  const client = await context.newCDPSession(page);
  if (slowdown > 1) await client.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
  const result = await page.evaluate(async (n) => {
    const g = window.__AW__, { sim } = g, times = [], draws = [], units = [], heap0 = performance.memory?.usedJSHeapSize ?? 0;
    let peak = heap0, casts = 0;
    const long = [], watch = new PerformanceObserver((l) => { for (const e of l.getEntries()) long.push([Math.round(e.startTime), Math.round(e.duration)]); });
    try { watch.observe({ entryTypes: ['longtask'] }); } catch { /* not here */ }
    const slow = [];
    g.centerOn(g.worldW / 2, g.worldH / 2);
    await new Promise((done) => {
      let last = 0, i = 0;
      const step = (now) => {
        if (last) { times.push(now - last); if (now - last > 30) slow.push([i, Math.round(now - last), Math.round(now)]); draws.push(window.__draws); units.push(sim.units.size); peak = Math.max(peak, performance.memory?.usedJSHeapSize ?? 0); }
        window.__draws = 0; last = now;
        if (i % 45 === 0) { window.meet(); window.cast(i / 45); casts++; }
        if (i++ < n) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    });
    const sorted = [...times].sort((a, b) => a - b), q = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))], sum = times.reduce((a, b) => a + b, 0), gl = document.createElement('canvas').getContext('webgl2'), info = gl?.getExtension('WEBGL_debug_renderer_info');
    return { frames: times.length, fps: +(1000 * times.length / sum).toFixed(1), p50: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), p99: +q(0.99).toFixed(1), max: +sorted.at(-1).toFixed(1), over50: times.filter((t) => t > 50).length, over25: times.filter((t) => t > 25).length,
      draws: { mean: Math.round(draws.reduce((a, b) => a + b, 0) / draws.length), max: Math.max(...draws) }, units: { min: Math.min(...units), max: Math.max(...units) }, heapMB: { start: +(heap0 / 1048576).toFixed(1), peak: +(peak / 1048576).toFixed(1) }, casts, slow: slow.slice(0, 12), long: long.slice(0, 12), lit: !!g.renderer.stage, second: Math.round(sim.tick / 24), card: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '' };
  }, FRAMES);
  // From a click in the middle of the fight to the picture that answers it.
  await page.evaluate(() => { window.__late = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (/^pointer(down|up)$/.test(e.name)) window.__late.push(e.duration); }).observe({ type: 'event', durationThreshold: 16 }); });
  for (let i = 0; i < 20; i++) { if (i % 4 === 0) await page.evaluate((k) => { window.meet(); window.cast(k); }, i / 4); await page.mouse.click(width / 2 + (i % 5) * 20 - 40, height / 2 + (i % 3) * 20 - 20, { button: i % 2 ? 'right' : 'left' }); await page.waitForTimeout(150); }
  const late = (await page.evaluate(() => window.__late)).sort((a, b) => a - b); result.clickMs = { n: late.length, p50: late[late.length >> 1], max: late.at(-1) };
  await page.screenshot({ path: `${out}/perf-${name}.png` });
  await context.close();
  return { name, width, height, density, slowdown, ...field, ...result, errors };
}

const only = process.argv[4]?.split(','), rows = [];
for (const c of [
  { name: 'desktop', width: 1440, height: 900 }, { name: 'desktop-4x', width: 1440, height: 900, slowdown: 4 },
  { name: 'desktop-2d', width: 1440, height: 900, density: 2 }, { name: 'phone', width: 844, height: 390, touch: true, density: 2 }, { name: 'phone-4x', width: 844, height: 390, touch: true, density: 2, slowdown: 4 },
].filter((c) => !only || only.includes(c.name))) { const r = await measure(c); rows.push(r); console.log(JSON.stringify(r)); }
writeFileSync(`${out}/perf.json`, `${JSON.stringify(rows, null, 1)}\n`);
await browser.close();
