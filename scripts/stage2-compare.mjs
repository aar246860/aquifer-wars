// Pictures and numbers for judging stage 2, from a running dev server: node scripts/stage2-compare.mjs [folder]
// Old and new renderer show the same tick of the same match; both are stepped by hand.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const OUT = process.argv[2] ?? 'artifacts/stage2', URL_ = `http://localhost:${process.env.AW_PORT ?? 5188}/?debug&scenario=stage2-slice`;
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function open(mode, size = { width: 1920, height: 1200 }) {
  const page = await browser.newPage({ viewport: size });
  page.on('pageerror', (e) => console.error(e.message));
  await page.goto(`${URL_}&stage2=${mode}`);
  await page.waitForFunction(() => window.__AW__?.canvas);
  // Hold the match on its first tick before anything has moved.
  await page.evaluate(() => { const g = window.__AW__; g.live = g.tickFrame.bind(g); g.tickFrame = () => {}; });
  if (mode === 'on') await page.waitForFunction(() => window.__AW__.stage, null, { timeout: 20_000 });
  await page.evaluate(() => {
    const g = window.__AW__, S = Object.getPrototypeOf(g.sim).constructor; void S;
    window.look = (x, y, zoom) => { g.camera.zoomBy(zoom / g.camera.zoom, 0, 0); g.camera.update(9, 0, 0, true); g.camera.centerOn(x * 32, y * 32); };
    window.draw = (alpha = 1, dt = 0) => g.renderer.render(g.g, g.sim, g.view(), g.fx, alpha, dt);
    window.run = (ticks) => { for (let i = 0; i < ticks; i++) { g.step(true); g.freeze = 0; for (const a of [0.5, 1]) { g.fx.update(1 / 48); g.stage?.update(1 / 48); draw(a, 1 / 48); } } };
    /** The battlefield as one picture, whichever canvases it is made of. */
    window.picture = () => { const c = Object.assign(document.createElement('canvas'), { width: g.canvas.width, height: g.canvas.height }), q = c.getContext('2d'); draw(); if (g.stage) q.drawImage(g.stage.canvas, 0, 0, c.width, c.height); q.drawImage(g.canvas, 0, 0); return c; };
    window.lit = async () => { for (let i = 0; i < 14; i++) { await new Promise((d) => setTimeout(d, 90)); draw(); } };
  });
  return page;
}
const save = (name, data) => writeFileSync(`${OUT}/${name}.png`, Buffer.from(data.split(',')[1], 'base64'));

const pages = { old: await open('off'), new: await open('on') };
/** Same moments for both, as data URLs. */
async function moment(label, at, ticks, ult = false) {
  const got = {};
  for (const [k, page] of Object.entries(pages)) got[k] = await page.evaluate(async ([[x, y, zoom], ticks, ult]) => { const g = window.__AW__; look(x, y, zoom); if (ult) g.sim.issue({ c: 'ultimate', player: 0, x: 736, y: 800 }); run(ticks); await lit(); return picture().toDataURL(); }, [at, ticks, ult]);
  await pages.new.evaluate(() => 0);
  const joined = await pages.new.evaluate(async ([a, b]) => {
    const load = async (u) => createImageBitmap(await (await fetch(u)).blob()), [p, q] = [await load(a), await load(b)], w = p.width, h = p.height, c = Object.assign(document.createElement('canvas'), { width: w, height: h * 2 + 8 }), g = c.getContext('2d'), out = {};
    const text = (t, y) => { g.font = '700 30px "Microsoft JhengHei", sans-serif'; g.fillStyle = 'rgba(8,10,12,.8)'; g.fillRect(16, y + 16, g.measureText(t).width + 32, 48); g.fillStyle = '#F2EFE9'; g.fillText(t, 32, y + 51); };
    for (const grey of [false, true]) { g.filter = grey ? 'grayscale(1)' : 'none'; g.fillStyle = '#000'; g.fillRect(0, 0, w, h * 2 + 8); g.drawImage(p, 0, 0); g.drawImage(q, 0, h + 8); g.filter = 'none'; text(grey ? '舊 2D（灰階）' : '舊 2D', 0); text(grey ? '新 2.5D（灰階）' : '新 2.5D', h + 8); out[grey ? 'grey' : 'color'] = c.toDataURL(); }
    return out;
  }, [got.old, got.new]);
  save(`compare-${label}`, joined.color); save(`grey-${label}`, joined.grey);
}
await moment('fight', [19.6, 25, 2], 30);
await moment('field', [20.5, 25.4, 1.7], 40, true);
await moment('wave', [20.5, 25.4, 1.7], 88);

// Brightness of single units against the ground they stand on, without fog, bars or projections.
const contrast = {};
for (const [k, page] of Object.entries(pages)) {
  await page.reload(); await page.waitForFunction(() => window.__AW__?.canvas);
  if (k === 'new') await page.waitForFunction(() => window.__AW__.stage, null, { timeout: 20_000 });
  contrast[k] = await page.evaluate(async () => {
    const g = window.__AW__, s = g.sim; g.tickFrame = () => {}; g.renderer.showFields = false; g.renderer.fog.draw = () => {}; s.fog[0].state.fill(2);
    const spots = { '沙地': [14.4, 27.6], '玄武岩': [27.6, 25.2] }, out = {}, luma = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const shot = () => { g.renderer.render(g.g, s, g.view(), g.fx, 1, 0); const c = Object.assign(document.createElement('canvas'), { width: g.canvas.width, height: g.canvas.height }), q = c.getContext('2d'); if (g.stage) q.drawImage(g.stage.canvas, 0, 0, c.width, c.height); q.drawImage(g.canvas, 0, 0); return q.getImageData(0, 0, c.width, c.height); };
    const kept = [...s.units.values()], a = kept.find((u) => u.type === 'theis'), b = kept.find((u) => u.type === 'mesh' && u.mode !== 'siege') ?? kept.find((u) => u.type === 'mesh');
    for (const [place, [x, y]] of Object.entries(spots)) for (const u of [a, b]) {
      g.camera.zoomBy(2 / g.camera.zoom, 0, 0); g.camera.update(9, 0, 0, true); g.camera.centerOn(x * 32, y * 32);
      s.units.clear(); const empty = shot(); s.units.set(u.id, u); Object.assign(u, { x: x * 32, y: y * 32, px: x * 32, py: y * 32, hp: u.maxHp, shield: u.maxShield, heat: 0, facing: 0, pfacing: 0, turret: 0, pturret: 0, target: 0, moving: false }); const full = shot(), v = g.view();
      let unit = 0, ground = 0, away = 0, n = 0; const r = u.type === 'mesh' ? 20 : 15, cx = (x * 32 - v.camX) * v.scale, cy = (y * 32 - 6 - v.camY) * v.scale, R = r * v.scale;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { if (i * i + j * j > R * R) continue; const o = (Math.round(cy + j) * full.width + Math.round(cx + i)) * 4, p = luma(full.data, o), q = luma(empty.data, o); unit += p; ground += q; away += Math.abs(p - q); n++; }
      out[`${u.type === 'mesh' ? '攻城車' : '尖兵'}／${place}`] = { unit: Math.round(unit / n), ground: Math.round(ground / n), difference: Math.round(away / n) };
    }
    return out;
  });
}

// One lamp carried over ground and units: what the directions in the atlas are good for.
const sweep = await pages.new.evaluate(async () => {
  const g = window.__AW__, s = g.sim, stage = g.stage; s.units.clear();
  const make = (type, x, y, a) => { const u = s.spawnUnit(type === 'mesh' ? 1 : 0, type, x * 32, y * 32); u.facing = u.pfacing = u.turret = u.pturret = a; };
  make('theis', 20.4, 24.6, -0.6); make('mesh', 22.6, 25.2, 2.6); make('theis', 21.2, 26.6, 0.9);
  g.camera.zoomBy(3 / g.camera.zoom, 0, 0); g.camera.update(9, 0, 0, true); g.camera.centerOn(21.5 * 32, 25.4 * 32);
  const end = stage.end.bind(stage), view = g.view(), w = 960, h = 540, c = Object.assign(document.createElement('canvas'), { width: w * 2, height: h * 2 }), q = c.getContext('2d');
  for (const [i, [x, y]] of [[19.2, 25.4], [21.4, 25.6], [21.9, 24], [24, 26.2]].entries()) {
    stage.end = (a, b, k) => end(a, b, k, [{ x: x * 32, y: y * 32, z: 20, reach: 190, color: [0.5, 5.2, 4.6] }]);
    g.renderer.render(g.g, s, view, g.fx, 1, 0); const src = stage.canvas, k = Math.min(src.width / w, src.height / h), sw = w * k, sh = h * k, ox = (i % 2) * w, oy = (i >> 1) * h;
    q.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, ox, oy, w, h);
    // Where the lamp hangs.
    const z = view.scale, lx = ((x * 32 - view.camX) * z * (src.width / g.canvas.width) - (src.width - sw) / 2) / k + ox, ly = (((y * 32 - 14) - view.camY) * z * (src.height / g.canvas.height) - (src.height - sh) / 2) / k + oy;
    q.fillStyle = '#fff'; q.beginPath(); q.arc(lx, ly, 5, 0, 7); q.fill(); q.strokeStyle = '#000'; q.lineWidth = 2; q.stroke(); q.strokeRect(ox, oy, w, h);
  }
  stage.end = end; return c.toDataURL();
});
save('light-sweep', sweep);

// Frame rate with the display's own rhythm, and the pure time of a frame including the wait for the card.
const speed = {}; if (process.argv.includes('--quick')) { writeFileSync(`${OUT}/numbers.json`, JSON.stringify({ contrast }, null, 1)); console.log(JSON.stringify(contrast)); await browser.close(); process.exit(); }
for (const [name, size] of [['1920x950', { width: 1920, height: 950 }], ['2560x1300', { width: 2560, height: 1300 }]]) for (const mode of ['off', 'on']) {
  const page = await open(mode, size);
  speed[`${name} ${mode === 'on' ? '2.5D' : '2D'}`] = await page.evaluate(async () => {
    const g = window.__AW__, s = g.sim; look(20, 25, 1.3);
    for (let i = 0; i < 48; i++) { s.spawnUnit(0, 'theis', 500 + (i % 6) * 34, 660 + Math.floor(i / 6) * 40); if (i % 2) s.spawnUnit(1, 'mesh', 770 + (i % 6) * 40, 650 + Math.floor(i / 6) * 52); }
    const all = [...s.units.values()]; for (const o of [0, 1]) s.issue({ c: 'amove', player: o, units: all.filter((u) => u.owner === o).map((u) => u.id), x: o ? 500 : 800, y: 800 });
    s.issue({ c: 'ultimate', player: 0, x: 736, y: 800 }); g.tickFrame = g.live; g.paused = false; g.last = performance.now();
    const beat = await new Promise((done) => { const t = []; let l = 0; const f = (x) => { if (l) t.push(x - l); l = x; if (t.length < 420) requestAnimationFrame(f); else done(t.slice(10).sort((a, b) => a - b)); }; requestAnimationFrame(f); });
    g.tickFrame = () => {}; const cost = []; for (let i = 0; i < 60; i++) { const t = performance.now(); draw(0.5, 1 / 60); g.stage?.compositor.finish(); cost.push(performance.now() - t); } cost.sort((a, b) => a - b);
    return { units: s.units.size, median: +beat[beat.length >> 1].toFixed(1), p99: +beat[Math.floor(beat.length * 0.99)].toFixed(1), frameCost: +cost[30].toFixed(1) };
  });
  await page.close();
}
writeFileSync(`${OUT}/numbers.json`, JSON.stringify({ contrast, speed }, null, 1));
console.log(JSON.stringify({ contrast, speed }, null, 1));
await browser.close();
