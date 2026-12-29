/** What stalls the first time it happens in a fresh browser: AW_PORT=5217 node scripts/corridor/first.mjs. One browser for each suspect. */
import { chromium } from 'playwright';
const port = process.env.AW_PORT ?? 5207, wait = 1300;
const tries = {
  nothing: () => undefined,
  veil: () => { document.querySelector('.cw-cast .cw-veil').style.transform = 'scaleY(0.6)'; },
  digits: () => { document.querySelector('.cw-cast em').textContent = '4'; },
  state: () => { document.querySelector('.cw-cast').dataset.state = 'wait'; },
  aim: () => { const { aim } = window.__CORRIDOR__.view; aim.slot = 0; aim.x = 900; aim.y = 700; },
  cast: () => { const m = window.__CORRIDOR__, u = m.world.units[0]; m.onTick = () => undefined; m.world.ask(u, 0, u.x + 200, u.y); },
  castMute: () => { const m = window.__CORRIDOR__, u = m.world.units[0]; m.onTick = () => undefined; m.sound.play = () => undefined; m.world.ask(u, 0, u.x + 200, u.y); },
  sound: () => { window.__CORRIDOR__.sound.wake(); window.__CORRIDOR__.sound.play('no', 0.5); },
  key: null,
};
for (const [name, f] of Object.entries(tries)) {
  const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`http://localhost:${port}/?corridor&debug&unlock&picks=lin,lurker,tide,shen,null,mesh&seed=3`); await page.waitForFunction(() => window.__CORRIDOR__?.frames > 150, null, { timeout: 90000 });
  await page.mouse.move(900, 450); await page.waitForTimeout(500);
  const from = await page.evaluate(() => window.__CORRIDOR__.frames);
  if (f) await page.evaluate(f); else { await page.keyboard.down('q'); await page.waitForTimeout(80); await page.keyboard.up('q'); }
  await page.waitForTimeout(wait);
  console.log(name.padEnd(9), await page.evaluate((a) => { const m = window.__CORRIDOR__; let g = 0, w = 0; for (let i = a; i < m.frames; i++) { g = Math.max(g, m.gaps[i % 1200]); w = Math.max(w, m.work[i % 1200]); } return `longest frame ${g.toFixed(0)} ms, script ${w.toFixed(1)} ms`; }, from));
  await browser.close();
}
