// How long the first match takes to open in a browser that has never seen the game: node scripts/corridor/opening.mjs [seconds on the choice]
import { chromium } from 'playwright';
for (const wait of (process.argv[2] ?? '0.6,6').split(',').map(Number)) {
  const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); page.on('pageerror', (e) => console.log(e.message));
  await page.goto(`http://localhost:${process.env.AW_PORT ?? 5217}/?corridor&debug`); await page.getByTestId('corridor-choose').waitFor(); await page.waitForTimeout(wait * 1000);
  const t0 = Date.now(); await page.getByTestId('corridor-start').click(); await page.waitForFunction(() => window.__CORRIDOR__?.frames > 1, null, { timeout: 90000 }); console.log(`${wait} s on the choice, then ${((Date.now() - t0) / 1000).toFixed(1)} s`); await browser.close();
}
