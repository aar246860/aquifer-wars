// Pictures of a match with everything that lies over it: node scripts/corridor/play.mjs <w>x<h> <seconds,...> <name> [touch] [query]
import { chromium } from 'playwright';
const [size = '1440x900', times = '60', name = 'play', touch = '', query = 'picks=eos,zhou,lin,null,pinn,mist'] = process.argv.slice(2), [width, height] = size.split('x').map(Number);
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), context = await browser.newContext({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch }), page = await context.newPage();
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text()); }); page.on('pageerror', (e) => console.log('page error', e.message, e.stack?.split('\n').slice(0, 4).join('\n')));
await page.goto(`http://localhost:${process.env.AW_PORT ?? 5207}/?corridor&debug&${query}`); await page.waitForFunction(() => window.__CORRIDOR__?.frames > 30, null, { timeout: 60000 });
for (const t of times.split(',').map(Number)) {
  // Run ahead with a computer player in the hero's place; it leaves the last cards for the picture.
  await page.evaluate((to) => { const m = window.__CORRIDOR__, w = m.world, me = m.minds.human; m.minds.human = -1; while (w.t < to && w.winner < 0) { m.minds.step(); w.step(); if (w.t > to - 1.5) m.minds.human = me; } m.minds.human = me; m.view.start(w, me); if (!w.units[me].offers) w.units[me].due++; }, t);
  await page.waitForTimeout(450); await page.screenshot({ path: `artifacts/corridor/${name}-${t}.png` });
  // Share of the window that no panel covers.
  console.log(t, JSON.stringify(await page.evaluate(() => { const S = 6, W = innerWidth, H = innerHeight, set = [...document.querySelectorAll('.cw-top > *, .cw-pause, .cw-deck, .cw-feed li, .cw-cards > div, .cw-hit, .cw-cast, .cw-stick')].map((e) => e.getBoundingClientRect()); let free = 0, n = 0; for (let y = S / 2; y < H; y += S) for (let x = S / 2; x < W; x += S) { n++; if (!set.some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)) free++; } return { free: (free / n).toFixed(3), small: [...document.querySelectorAll('.cw-hud button')].map((b) => { const r = b.getBoundingClientRect(); return [b.dataset.testid, Math.round(r.width), Math.round(r.height)]; }).filter(([, w, h]) => w < 48 || h < 48) }; })));
}
await browser.close();
