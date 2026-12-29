// The other screens of the corridor in both languages: help, pause, result, notice for upright phones. node scripts/corridor/screens.mjs
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), base = `http://localhost:${process.env.AW_PORT ?? 5207}/?corridor&debug`, picks = '&picks=eos,zhou,lin,null,pinn,mist';
const spill = (page) => page.evaluate(() => [...document.querySelectorAll('[class*=cw-]')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible' && e.clientWidth > 0).map((e) => `${e.className}:${e.scrollWidth}>${e.clientWidth}`));
for (const lang of ['zh', 'en']) for (const [w, h, hand] of [[1440, 900, false], [844, 390, true]]) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: hand, isMobile: hand }), page = await context.newPage(), shot = async (n) => { await page.waitForTimeout(350); await page.screenshot({ path: `artifacts/corridor/screen-${lang}-${w}-${n}.png` }); console.log(lang, w, n, JSON.stringify(await spill(page))); };
  page.on('pageerror', (e) => console.log('page error', e.message));
  await page.goto(`${base}&lang=${lang}`); await page.getByTestId('corridor-choose').waitFor(); await page.waitForTimeout(1200); await shot('choose');
  await page.goto(`${base}&lang=${lang}${picks}`); await page.waitForFunction(() => window.__CORRIDOR__?.frames > 30, null, { timeout: 60000 });
  await page.getByTestId('corridor-pause').click(); await shot('pause'); await page.getByRole('button', { name: /操作與規則|Controls and rules/ }).click(); await shot('help'); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.evaluate(() => { const m = window.__CORRIDOR__, v = m.world; m.paused = false; m.minds.human = -1; while (v.winner < 0) { m.minds.step(); v.step(); } }); await page.waitForTimeout(4500); await shot('result'); await context.close();
}
const page = await browser.newPage({ viewport: { width: 390, height: 844 } }); await page.goto(base); await page.waitForTimeout(1500); await page.screenshot({ path: 'artifacts/corridor/screen-upright.png' });
await browser.close();
