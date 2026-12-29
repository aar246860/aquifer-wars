// The same fight of six in two builds, sharp and with a blur of 5 px: node scripts/corridor/brawl.mjs <server> <file without ending> [picks]
// Every place, heading and moment is set by hand, so that nothing but the pictures of the heroes differs.
import { chromium } from 'playwright';
const [server, out, picks = 'zhou,lin,mist,mesh,pinn,tide'] = process.argv.slice(2), browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); page.on('pageerror', (e) => console.log(e.message));
await page.goto(`${server}/?corridor&debug&unlock&picks=${picks}&seed=8`); await page.waitForFunction(() => window.__CORRIDOR__?.frames > 3, null, { timeout: 90000 });
await page.evaluate(() => {
  const m = window.__CORRIDOR__, v = m.world, U = v.units; m.stop(); m.run = 1; v.wave = 1e9; for (const z of v.zones) z.live = false;
  const at = [[968, 742], [880, 800], [902, 700], [1150, 700], [1040, 760], [1130, 820]];
  for (let i = 0; i < 6; i++) { const u = U[i]; u.live = true; u.level = 8; u.max = u.hp = 1400 - i * 60; u.hp *= 0.55 + 0.08 * i; u.energy = 100; [u.x, u.y] = at[i]; u.px = u.x; u.py = u.y; u.face = i < 3 ? 0.1 * i : 3.1 + 0.1 * i; u.free = false; u.cd.fill(0); u.mx = i === 1 ? -0.6 : i === 3 ? 0.4 : 0; u.my = i === 1 ? 0.5 : i === 3 ? -0.5 : 0; }
  for (let i = 6; i < 14; i++) { const u = U[i]; u.live = true; u.team = i < 10 ? 0 : 1; u.max = u.hp = 300; u.x = u.px = i < 10 ? 960 + (i % 2) * 26 : 1070 + (i % 2) * 26; u.y = u.py = 650 + ((i - 6) % 4 >> 1) * 26; u.free = false; }
  m.view.x = 1024; for (let i = 0; i < 50; i++) { v.step(); m.view.draw(1, 1 / 60, false); }
  v.ask(U[1], 0, 1100, 740); v.ask(U[3], 0, 940, 750); v.ask(U[4], 0, 960, 750); for (let i = 0; i < 16; i++) { v.step(); m.view.draw(1, 1 / 60, false); }
});
await page.screenshot({ path: `${out}.png` }); await page.addStyleTag({ content: '.cw canvas { filter: blur(5px); }' }); await page.screenshot({ path: `${out}-blur.png` }); await browser.close();
