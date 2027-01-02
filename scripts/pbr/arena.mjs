// The same crowded fight for every picture and every number: halls, towers, works and armoured units of two sides on one screen.
import { chromium } from '@playwright/test';

/** What each side brings: buildings with how many of each, units with how many of each. */
const SIDES = {
  analyticals: { build: [['axiom', 1], ['sanctum', 1], ['darcy', 1], ['boundary', 3]], units: [['theis', 9], ['mirror', 3], ['tide', 2], ['probe', 3]] },
  numerics: { build: [['command', 1], ['thmFoundry', 1], ['fvm', 1], ['server', 3]], units: [['upwind', 8], ['mesh', 5], ['karst', 3], ['rover', 3]] },
  agents: { build: [['datalake', 1], ['orchestrator', 1], ['proxyPrinter', 1], ['tokenCache', 3]], units: [['blackbox', 9], ['pinn', 3], ['graph', 2], ['crawler', 3]] },
  stochastics: { build: [['prior', 1], ['assimilator', 1], ['spawner', 1], ['variogram', 3]], units: [['swarm', 12], ['lurker', 3], ['braid', 2], ['seed', 3]] },
};

export const launch = (more = []) => chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--autoplay-policy=no-user-gesture-required', ...more] });

/** Opens a match, waits for the lit picture, and holds it. `metal`: off, lite or full; an older build does not know the word and ignores it. */
export async function open(browser, { home, size = [1440, 900], dpr = 1, touch = false, metal = 'full', sides = ['analyticals', 'numerics'], map = '', light = null, more = '' }) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch }), page = await context.newPage();
  page.on('pageerror', (e) => console.error('page error', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('console', m.text().slice(0, 400)); });
  if (light !== null) await page.addInitScript((l) => { localStorage.setItem('aquifer_wars_quality_v1', l ? 'light' : 'high'); }, light);
  await page.goto(`${home}/?debug&seed=5&faction=${sides[0]}&opponent=${sides[1]}${map && `&map=${map}`}&stage2=force&metal=${metal}${more}`);
  await page.waitForFunction(() => window.__AW__?.canvas, null, { timeout: 60_000 });
  await page.waitForFunction(() => window.__AW__.stage && !window.__AW__.getSnapshot().loading, null, { timeout: 120_000 });
  await page.evaluate(() => { const g = window.__AW__; g.live = g.tickFrame.bind(g); g.tickFrame = () => {}; });
  return page;
}

/** Puts both sides on the field around a place, in tiles. Every building that finds room stands, the same ones each time. */
export const stageFight = (page, sides, middle = [20, 25], setup = SIDES) => page.evaluate(([two, [mx, my], all]) => {
  const g = window.__AW__, s = g.sim, free = (x, y, w, h) => { for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) if (s.nav.isBlocked(x + i, y + j)) return false; return true; }, spots = {};
  // Every page begins at the same moment, however long it took to load.
  while (s.tick < 240) s.step(); g.stage.action.time = g.renderer.time = 20;
  // The same dice for every build, so that sparks fly alike.
  let d = 7; Math.random = () => ((d = (Math.imul(d, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (const u of [...s.units.values()]) s.units.delete(u.id);
  const SIZE = { hall: [4, 3] };
  two.forEach((f, o) => {
    const way = o ? 1 : -1;
    for (const [type, n] of all[f].build) for (let k = 0; k < n; k++) {
      // Try it with a scratch building first: its size is not known outside the engine.
      let best = null;
      for (let r = 0; r < 15 && !best; r++) for (let dy = -r; dy <= r && !best; dy++) for (let dx = -r; dx <= r && !best; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const x = Math.round(mx + way * 8.5 + dx), y = Math.round(my - 1 + dy); if ((x + 2 - mx) * way < 3.2) continue;
        const w = type === all[f].build[0][0] ? SIZE.hall[0] : 3; if (free(x, y, w, 3)) best = [x, y];
      }
      if (best) { const b = s.spawnBuilding(o, type, best[0], best[1], true); (spots[type] ??= []).push([b.x, b.y]); }
    }
    let i = 0; for (const [type, n] of all[f].units) for (let k = 0; k < n; k++, i++) { const u = s.spawnUnit(o, type, (mx + way * (1.6 + Math.floor(i / 7) * 1.5)) * 32, (my - 4.2 + (i % 7) * 1.4) * 32); u.facing = u.pfacing = u.turret = u.pturret = o ? Math.PI : 0; }
  });
  // Everything is in sight, and nothing is drawn over the metal but the bars.
  for (const f of s.fog) { f.visibleAt = () => true; f.rectVisible = () => true; f.at = () => 2; }
  const end = g.stage.end.bind(g.stage); g.stage.end = (a, b, c) => end(a, b, c, null); g.renderer.fog.draw = () => {}; g.renderer.showFields = false;
  return spots;
}, [sides, middle, setup]);

/** Both sides go for each other, and nobody falls while it is being measured. */
export const fight = (page, middle = [20, 25]) => page.evaluate(([mx, my]) => {
  const g = window.__AW__, s = g.sim, step = s.step.bind(s);
  let n = 0; const order = () => { for (const o of [0, 1]) s.issue({ c: 'amove', player: o, units: [...s.units.values()].filter((u) => u.owner === o).map((u) => u.id), x: (mx + (o ? -2 : 2)) * 32, y: my * 32 }); };
  s.step = () => { if (n++ % 90 === 0) order(); for (const u of s.units.values()) { u.hp = u.maxHp; u.shield = u.maxShield; } for (const b of s.buildings.values()) b.hp = b.maxHp; step(); };
}, middle);

export const look = (page, x, y, zoom) => page.evaluate(([a, b, z]) => { const g = window.__AW__; g.camera.zoomBy(z / g.camera.zoom, 0, 0); g.camera.update(9, 0, 0, true); g.camera.centerOn(a * 32, b * 32); g.camera.update(9, 0, 0, true); }, [x, y, zoom]);
/** Runs the simulation by hand, so that two builds show the same tick. */
export const run = (page, ticks) => page.evaluate((n) => { const g = window.__AW__; for (let i = 0; i < n; i++) { g.step(true); g.freeze = 0; g.fx.update(1 / 24); g.stage?.update(1 / 24); g.renderer.render(g.g, g.sim, g.view(), g.fx, 1, 1 / 24); } }, ticks);
/** The battlefield as one picture, without the panels. */
export const picture = async (page) => Buffer.from((await page.evaluate(() => {
  const g = window.__AW__; g.renderer.render(g.g, g.sim, g.view(), g.fx, 1, 0);
  const c = Object.assign(document.createElement('canvas'), { width: g.canvas.width, height: g.canvas.height }), q = c.getContext('2d'); q.drawImage(g.stage.canvas, 0, 0, c.width, c.height); q.drawImage(g.canvas, 0, 0); return c.toDataURL();
})).split(',')[1], 'base64');
