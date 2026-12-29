// Opens the corridor in a browser with the real graphics card and takes pictures: node scripts/corridor/look.mjs <query> <w>x<h> <seconds,seconds,...> <name>
import { chromium } from 'playwright';
const [query = '', size = '1440x900', times = '3', name = 'look'] = process.argv.slice(2), [width, height] = size.split('x').map(Number);
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width, height } });
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text()); }); page.on('pageerror', (e) => console.log('page error', e.message, e.stack?.split('\n').slice(0, 4).join('\n')));
await page.goto(`http://localhost:${process.env.AW_PORT ?? 5207}/?corridor&debug&${query}`);
await page.waitForFunction(() => window.__CORRIDOR__?.frames > 3, null, { timeout: 60000 }).catch((e) => console.log(e.message));
for (const t of times.split(',').map(Number)) {
  // The match is run ahead with a computer player in the hero's place, then drawn.
  await page.evaluate((to) => { const m = window.__CORRIDOR__, w = m.world, me = m.minds.human; m.minds.human = -1; while (w.t < to && w.winner < 0) { m.minds.step(); w.step(); } m.minds.human = me; m.view.start(w, me); }, t);
  await page.waitForTimeout(500); await page.screenshot({ path: `artifacts/corridor/${name}-${t}.png` });
  console.log(t, JSON.stringify(await page.evaluate(() => { const m = window.__CORRIDOR__; return { t: m.world.t, draws: m.stage.draws, sprites: m.stage.sprites.n, puffs: m.stage.puffs.n, marks: m.stage.marks.n, tags: m.stage.tags.n, error: m.stage.error, work: Math.max(...m.work.slice(0, 60)) }; })));
}
await browser.close();
