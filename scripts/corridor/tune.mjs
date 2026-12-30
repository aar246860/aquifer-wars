// The strip for trying things out, and the sound that gives way to a great skill: node scripts/corridor/tune.mjs
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] }), base = `http://localhost:${process.env.AW_PORT ?? 5207}/?corridor`;
for (const lang of ['zh', 'en']) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); page.on('pageerror', (e) => console.log('page error', e.message)); page.on('console', (e) => { if (e.type() === 'error') console.log(e.text()); });
  await page.goto(`${base}&debug&picks=zhou,lin,mist,mesh,pinn,tide&lang=${lang}`); await page.waitForFunction(() => window.__CORRIDOR__?.frames > 30, null, { timeout: 60000 });
  await page.getByTestId('tune').locator('summary').click(); await page.waitForTimeout(300); await page.screenshot({ path: `artifacts/corridor/tune-${lang}.png` });
  const x0 = await page.evaluate(() => window.__CORRIDOR__.world.units[0].x);
  await page.getByTestId('tune-frames').fill('8'); await page.getByTestId('tune-keep').click({ position: { x: 10, y: 10 } }); await page.waitForTimeout(60); await page.keyboard.down('KeyD'); await page.waitForTimeout(500); await page.keyboard.up('KeyD');
  console.log(lang, 'still', await page.evaluate(() => window.__CORRIDOR__.world.feel.still), 'walked', await page.evaluate((x) => Math.round(window.__CORRIDOR__.world.units[0].x - x), x0), 'focus', await page.evaluate(() => document.activeElement.tagName));
  await page.getByTestId('tune-all').click(); await page.waitForTimeout(100); console.log('all off', await page.evaluate(() => JSON.stringify(window.__CORRIDOR__.world.feel))); await page.getByTestId('tune-reset').click(); await page.waitForTimeout(100); console.log('reset', await page.evaluate(() => JSON.stringify(window.__CORRIDOR__.world.feel)));
  if (lang === 'zh') console.log(JSON.stringify(await page.evaluate(async () => { const s = window.__CORRIDOR__.sound, out = []; if (!s?.ctx) return 'no sound'; await s.ctx.resume(); const see = () => [Math.round(s.veil.frequency.value), +s.bed.gain.value.toFixed(3)]; s.duck(0.3, 0.26); for (let i = 0; i < 12; i++) { await new Promise((r) => setTimeout(r, 100)); if (i === 3) s.duck(0.5, 0.14); out.push(see()); } return out; })));
  await page.goto(`${base}&lang=${lang}`); await page.waitForTimeout(800); console.log('without debug', await page.getByTestId('tune').count()); await page.close();
}
await browser.close();
