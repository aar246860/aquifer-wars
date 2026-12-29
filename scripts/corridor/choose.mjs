// Pictures of the choice, the pause and the result at the sizes that matter: node scripts/corridor/choose.mjs [name]
import { chromium } from 'playwright';
const name = process.argv[2] ?? 'choose', base = `http://localhost:${process.env.AW_PORT ?? 5207}/?corridor&debug`;
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const [w, h, touch] of [[1440, 900, false], [1180, 820, true], [844, 390, true]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
  page.on('pageerror', (e) => console.log('page error', e.message)); page.on('console', (m) => { if (m.type() === 'error') console.log(m.text()); });
  const shot = (what) => page.screenshot({ path: `artifacts/corridor/${name}-${w}-${what}.png` });
  await page.goto(base); await page.getByTestId('corridor-choose').waitFor(); await page.waitForTimeout(2500); await shot('lot');
  await page.getByTestId('way-free').click(); await page.waitForTimeout(500); await page.getByTestId('hero-lin').click(); await page.waitForTimeout(2500); await shot('free');
  // Whatever is cut off or lies outside of the window.
  console.log(w, h, JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.cw-choose *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && !e.closest('svg') && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || (e.scrollWidth > e.clientWidth + 1 && e.children.length === 0 && getComputedStyle(e).display !== 'inline')); }).map((e) => `${e.tagName}.${e.className}:${e.textContent.slice(0, 12)}`).slice(0, 12))));
  await page.close();
}
await browser.close();
