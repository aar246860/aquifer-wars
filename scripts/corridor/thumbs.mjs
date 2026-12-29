// Plays with two thumbs on a sideways phone, through the real touch events of the browser: node scripts/corridor/thumbs.mjs
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 }), page = await context.newPage();
page.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 400)); }); page.on('pageerror', (e) => console.log('page error', e.message));
const cdp = await context.newCDPSession(page), touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
// Points named with an end are those that are lifted; the others stay.
const shot = (n) => page.screenshot({ path: `artifacts/corridor/thumbs-${n}.png` }), me = () => page.evaluate(() => { const m = window.__CORRIDOR__, u = m.world.units[m.me]; return { x: Math.round(u.x), y: Math.round(u.y), cd: [...u.cd].map((v) => +v.toFixed(2)), stick: [m.input.stickX, m.input.stickY].map((v) => +v.toFixed(2)), aim: { ...m.view.aim } }; });
const mid = async (id) => { const r = await page.getByTestId(id).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
await page.goto(`http://localhost:${process.env.AW_PORT ?? 5207}/?corridor&debug&picks=eos,zhou,lin,null,pinn,mist`); await page.waitForFunction(() => window.__CORRIDOR__?.frames > 60, null, { timeout: 60000 });
const a = await me(); await touch('touchStart', [[1, 150, 250]]); await touch('touchMove', [[1, 210, 250]]); await page.waitForTimeout(900); await shot('walk'); const b = await me(); console.log('walks', a.x, '->', b.x, b.stick);
// While the left thumb walks on, the right one aims Q up and to the left, then lets go.
const [qx, qy] = await mid('touch-Q'); await touch('touchStart', [[1, 210, 250], [2, qx, qy]]); await touch('touchMove', [[1, 210, 250], [2, qx - 40, qy - 30]]); await page.waitForTimeout(250); await shot('aim'); console.log('aims', JSON.stringify((await me()).aim));
await touch('touchEnd', [[2, qx - 40, qy - 30]]); await page.waitForTimeout(350); const c = await me(); console.log('cast Q, cooldown', c.cd[0], 'still walking', c.stick, c.x);
// W is pulled onto the place to call it off.
const [wx, wy] = await mid('touch-W'), [ox, oy] = await mid('cancel'); await touch('touchStart', [[1, 210, 250], [3, wx, wy]]); await touch('touchMove', [[1, 210, 250], [3, ox, oy]]); await page.waitForTimeout(200); await shot('cancel'); await touch('touchEnd', [[3, ox, oy]]); await page.waitForTimeout(200); const d = await me(); console.log('W called off, cooldown', d.cd[1]);
await touch('touchEnd', [[1, 210, 250]]); await page.waitForTimeout(400); const e = await me(); await page.waitForTimeout(300); console.log('stands', e.stick, Math.abs((await me()).x - e.x));
// A tap on E aims by itself.
const [ex, ey] = await mid('touch-E'); await touch('touchStart', [[4, ex, ey]]); await touch('touchEnd', [[4, ex, ey]]); await page.waitForTimeout(500); console.log('tapped E, cooldown', (await me()).cd[2]);
await page.getByTestId('corridor-pause').tap(); await page.getByTestId('corridor-paused').waitFor(); await page.waitForTimeout(200); await shot('pause');
await browser.close();
