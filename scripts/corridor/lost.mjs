/** Takes the graphics card away in the middle of a match and looks whether the picture comes back: AW_PORT=5217 node scripts/corridor/lost.mjs */
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('page error', e.message));
await page.goto(`http://localhost:${process.env.AW_PORT ?? 5207}/?corridor&debug&picks=eos,zhou,lin,null,pinn,mist&seed=3`); await page.waitForFunction(() => window.__CORRIDOR__?.frames > 200, null, { timeout: 90000 });
const state = () => page.evaluate(() => { const m = window.__CORRIDOR__; return { t: +m.world.t.toFixed(2), frames: m.frames, paused: m.paused, lost: m.stage.canvas.getContext('webgl2').isContextLost(), canvases: document.querySelectorAll('.cw-field canvas').length, said: document.querySelector('.cw-lost')?.textContent ?? '' }; });
console.log('before', await state());
await page.evaluate(() => window.__CORRIDOR__.stage.canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
await page.waitForTimeout(150); console.log('lost', await state()); await page.screenshot({ path: 'artifacts/corridor/lost-0.png' });
const began = Date.now(); await page.waitForFunction(() => !document.querySelector('.cw-lost'), null, { timeout: 60000 }); console.log(`back after ${Date.now() - began} ms`);
await page.locator('[data-testid=corridor-resume]').click(); await page.waitForTimeout(1500); console.log('after', await state()); await page.screenshot({ path: 'artifacts/corridor/lost-1.png' });
await browser.close();
