// Frame times, draw calls and memory of the crowded fight on the real graphics card.
// node scripts/pbr/measure.mjs <home> <label> <metal: off|lite|full> [desk|slow|phone,...] [file]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fight, launch, look, open, stageFight } from './arena.mjs';

const [home, label, metal = 'full', which = 'desk,slow,phone', file = 'artifacts/pbr/numbers.json'] = process.argv.slice(2), FRAMES = 600;
const KINDS = { desk: { size: [1440, 900], light: false }, slow: { size: [1440, 900], light: false, rate: 4 }, phone: { size: [844, 390], dpr: 3, touch: true, rate: 4, light: null } };
const sides = ['analyticals', 'numerics'], browser = await launch(), rows = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
mkdirSync(dirname(file), { recursive: true });

for (const kind of which.split(',')) {
  const k = KINDS[kind], page = await open(browser, { home, metal, sides, ...k }), cdp = await page.context().newCDPSession(page);
  await stageFight(page, sides); await fight(page); await look(page, 20, 25, kind === 'phone' ? 0.8 : 1);
  await page.evaluate(() => { const g = window.__AW__; g.tickFrame = g.live; g.paused = false; g.last = performance.now(); });
  if (k.rate) await cdp.send('Emulation.setCPUThrottlingRate', { rate: k.rate });
  await page.waitForTimeout(3000);

  // How long a hand waits: from the moment the browser has an event until the page deals with it, and how long the camera needs to follow a held key.
  await page.evaluate(() => { window.waits = []; for (const e of ['pointermove', 'keydown', 'pointerdown']) window.addEventListener(e, (v) => { window.waits.push(performance.now() - v.timeStamp); }, true); });
  const counted = page.evaluate(async (n) => {
    const g = window.__AW__, gaps = new Float64Array(n), work = new Float64Array(n), old = g.tickFrame; let i = -1, last = 0;
    g.tickFrame = (now) => { const t = performance.now(); old(now); if (i >= 0 && i < n) { gaps[i] = now - last; work[i] = performance.now() - t; } last = now; i++; };
    const heap = performance.memory?.usedJSHeapSize ?? 0; let peak = heap, before = heap, gc = 0;
    while (i < n) { await new Promise((d) => setTimeout(d, 100)); const h = performance.memory?.usedJSHeapSize ?? 0; if (h < before - 2e5) gc++; before = h; peak = Math.max(peak, h); }
    g.tickFrame = old; const q = (a, s) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * s))], r = (v) => Math.round(v * 100) / 100, mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    return { fps: r(1000 / mean(gaps)), p50: r(q(gaps, 0.5)), p95: r(q(gaps, 0.95)), p99: r(q(gaps, 0.99)), max: r(Math.max(...gaps)), over50: gaps.filter((v) => v > 50).length, work: r(mean(work)), workP99: r(q(work, 0.99)), heapMB: r(peak / 1048576), collections: gc };
  }, FRAMES);
  let busy = true; counted.finally(() => { busy = false; });
  for (let i = 0; busy && i < 400; i++) { await page.mouse.move(300 + (i % 20) * 9, 220 + (i % 7) * 8); await new Promise((d) => setTimeout(d, 45)); }
  const beat = await counted;
  const input = await page.evaluate(() => { const a = window.waits.sort((x, y) => x - y), r = (v) => Math.round(v * 10) / 10; return { events: a.length, waitP50: r(a[a.length >> 1] ?? 0), waitP95: r(a[Math.floor(a.length * 0.95)] ?? 0), waitMax: r(a.at(-1) ?? 0) }; });
  // The camera: a push of 200 px has to be there in the next picture, however slow the machine is.
  const camera = await page.evaluate(async () => { const g = window.__AW__, frame = () => new Promise((d) => requestAnimationFrame(d)), late = []; for (let i = 0; i < 20; i++) { await frame(); const from = g.camX, t = performance.now(); g.camera.moveBy(i % 2 ? 60 : -60, 0); let n = 0; while (g.camX === from && n++ < 20) await frame(); late.push(performance.now() - t); } late.sort((a, b) => a - b); return { followsP50: Math.round(late[10]), followsMax: Math.round(late[19]) }; });
  if (k.rate) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

  // Draw calls and bytes sent to the card for one picture, counted apart from the clock.
  const calls = await page.evaluate(async () => {
    const g = window.__AW__, gl = g.stage.compositor.gl, c = { draws: 0, programs: 0, binds: 0, made: 0 }, old = {};
    const count = (name, key) => { old[name] = gl[name]; gl[name] = (...a) => { c[key]++; return old[name].apply(gl, a); }; };
    count('drawArrays', 'draws'); count('drawArraysInstanced', 'draws'); count('drawElements', 'draws'); count('drawElementsInstanced', 'draws'); count('useProgram', 'programs'); count('bindTexture', 'binds'); count('createTexture', 'made'); count('createBuffer', 'made'); count('createFramebuffer', 'made');
    for (let i = 0; i < 60; i++) await new Promise((d) => requestAnimationFrame(d));
    for (const n of Object.keys(old)) delete gl[n];
    return Object.fromEntries(Object.entries(c).map(([n, v]) => [n, Math.round((v / 60) * 10) / 10]));
  });
  // What one picture costs page and card together, without the rhythm of the display.
  const cost = await page.evaluate(() => { const g = window.__AW__; g.tickFrame = () => {}; const t = []; for (let i = 0; i < 90; i++) { const a = performance.now(); g.renderer.render(g.g, g.sim, g.view(), g.fx, 0.5, 1 / 60); g.stage.compositor.finish(); t.push(performance.now() - a); } t.sort((a, b) => a - b); return { cost50: Math.round(t[45] * 100) / 100, cost95: Math.round(t[85] * 100) / 100 }; });
  // Rubbish made by the picture alone, bytes for each.
  await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 1024, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  await page.evaluate(() => { const g = window.__AW__; for (let i = 0; i < 200; i++) g.renderer.render(g.g, g.sim, g.view(), g.fx, 0.5, 1 / 60); });
  const { profile } = await cdp.send('HeapProfiler.stopSampling'); let all = 0, mine = 0; const walk = (n) => { all += n.selfSize; if (/compositor/i.test(n.callFrame.url) || ['render', 'use', 'load', 'march'].includes(n.callFrame.functionName)) mine += n.selfSize; n.children.forEach(walk); }; walk(profile.head);
  const extra = await page.evaluate(() => ({ units: window.__AW__.sim.units.size, buildings: window.__AW__.sim.buildings.size, picture: `${window.__AW__.stage.canvas.width}x${window.__AW__.stage.canvas.height}`, cardMB: Math.round(window.__AW__.stage.compositor.bytes / 1048576), level: window.__AW__.stage.compositor.level ?? null }));
  const row = { label, kind, metal, ...beat, ...input, ...camera, ...calls, ...cost, rubbishKB: Math.round(all / 200 / 102.4) / 10, ...extra };
  console.log(JSON.stringify(row)); const at = rows.findIndex((r) => r.label === label && r.kind === kind && r.metal === metal); if (at < 0) rows.push(row); else rows[at] = row;
  writeFileSync(file, JSON.stringify(rows, null, 1)); await page.context().close();
}
await browser.close();
