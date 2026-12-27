/**
 * The public build as visitors get it, below /aquifer-wars/: every request answered, no error, music and voices there.
 *   node scripts/pages.mjs [folder for pictures]             builds into the folder's site/, serves it on a free port and walks through it
 *   node scripts/pages.mjs [folder for pictures] <address>   walks through a site that is already up
 * AW_GPU=1 walks with the graphics card.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { build, preview } from 'vite';

const out = resolve(process.argv[2] ?? 'artifacts/pages'), BASE = '/aquifer-wars/';
let address = process.argv[3], server = null;
mkdirSync(out, { recursive: true });
if (!address) {
  process.env.VITE_BASE = BASE;
  const outDir = `${out}/site`;
  await build({ logLevel: 'error', build: { outDir, emptyOutDir: true } });
  server = await preview({ build: { outDir }, preview: { port: 5290, strictPort: false } });
  address = `http://localhost:${server.httpServer.address().port}${BASE}`;
}
const args = ['--autoplay-policy=no-user-gesture-required', ...(process.env.AW_GPU ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : [])];
const browser = await chromium.launch({ args }), page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const bad = [], got = new Map(), scripts = new Set();
const SIDES = ['analyticals', 'numerics', 'agents', 'stochastics'];
page.on('console', (m) => { if (m.type() === 'error') bad.push(`console: ${m.text()}`); });
page.on('pageerror', (e) => bad.push(`page: ${e.message}`));
page.on('requestfailed', (r) => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') bad.push(`request: ${r.url()} ${r.failure()?.errorText}`); });
page.on('response', (r) => {
  const url = new URL(r.url());
  if (r.status() >= 400) bad.push(`http ${r.status()}: ${r.url()}`);
  if (url.protocol.startsWith('http') && !r.url().startsWith(address)) bad.push(`outside: ${r.url()}`);
  if (r.request().resourceType() === 'script') scripts.add(r.url());
  const kind = url.pathname.split('.').at(-1); got.set(kind, (got.get(kind) ?? 0) + 1);
});
const id = (name) => page.getByTestId(name), shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const check = (ok, what) => { if (!ok) bad.push(what); console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const enter = async (query = '') => { const answer = await page.goto(address + query); await page.waitForLoadState('load'); return answer.status(); };
const flat = () => page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth);
const mp3 = (name) => page.waitForResponse((r) => new RegExp(`/${name}-[^/]*\\.mp3`).test(r.url()), { timeout: 20_000 }).then((r) => r.status() < 300, () => false);

try {
  // The menu has its music from the first gesture on.
  const theme = mp3('theme');
  check(await enter('?intro=0') === 200, 'the address answers 200');
  check(!got.has('mp4') && !got.has('webm'), 'no film for whoever does not watch it');
  await id('title').waitFor();
  await page.waitForTimeout(1500);
  check(await flat(), 'cover without scroll bars');
  await shot('cover');
  await id('about').click();
  check(await id('about-home').getAttribute('href') === 'https://aar246860.github.io/yflin_web/', 'about leads back to the website');
  await shot('about');
  await page.keyboard.press('Escape');
  check(await theme, 'theme music arrives');

  await id('tutorial').click();
  await id('lesson').waitFor();
  check(await id('lesson').getAttribute('data-chapter') === '1', 'tutorial opens at chapter 1');
  await page.waitForTimeout(2500);
  await shot('tutorial');

  await enter('?intro=0');
  await id('campaign').click();
  await id('play-ideal').click();
  await id('talk').waitFor();
  await page.waitForTimeout(800);
  await shot('briefing');
  await id('talk-skip').click();
  await id('launch').click();
  await id('mission').waitFor();
  await page.waitForTimeout(2500);
  check(await flat(), 'campaign mission 1 runs without scroll bars');
  await shot('mission');

  // The switches for tests are open to everybody, and only they can end a match in seconds.
  await enter('?debug&seed=4');
  await id('versus').click();
  const answer = mp3('tactical-ready-1'), track = mp3('numerics');
  await id('faction-numerics').click();
  check(await answer, 'the chosen side answers with its recording');
  await page.waitForTimeout(2500);
  await shot('versus');
  await id('start').click();
  check(await track, 'battle music arrives');
  await page.waitForFunction(() => window.__AW__.sim.tick > 48);
  await page.waitForTimeout(3000);
  await shot('battle');

  // Every side on the stage, and both of its endings.
  await enter('?debug&seed=4');
  await id('versus').click();
  for (const f of SIDES) { await id(`faction-${f}`).click(); await page.waitForTimeout(1500); await shot(`stage-${f}`); }
  if (process.env.AW_GPU) check(await id('stage').getAttribute('data-live') === 'true', 'the stage is live');
  for (const f of SIDES) for (const [end, loser] of [['won', 1], ['lost', 0]]) {
    await enter(`?debug&seed=4&faction=${f}&opponent=${f === 'numerics' ? 'analyticals' : 'numerics'}`);
    await page.waitForFunction(() => window.__AW__);
    await page.evaluate((who) => { const g = window.__AW__; g.fastForward(24 * 150); g.sim.issue({ c: 'resign', player: who }); g.fastForward(48); }, loser);
    await id('ending').waitFor();
    const plate = page.locator('.ending-plate');
    await plate.evaluate((i) => i.decode()).catch(() => {});
    const label = await id('water').textContent();
    check((await plate.getAttribute('src'))?.includes(`result-${f}-${end}`) && await plate.evaluate((i) => i.naturalWidth) === 1920 && label.includes('含水層總抽水量（雙方合計）') && label.includes('Total Aquifer Extraction (Combined)'), `result of ${f}, ${end}: its picture and the water of both sides`);
    await page.waitForTimeout(1300);
    await shot(`result-${f}-${end}`);
  }
  // Without a graphics card nobody asks for the maps of the leaders or for the script that names them, so every script named by another is read too.
  const names = new Set();
  for (const url of scripts) for (const [name, kind] of (await (await page.request.get(url)).text()).matchAll(/[\w-]+\.(webp|js)(?=["'`?])/g)) (kind === 'js' ? scripts : names).add(new URL(`assets/${name}`, address).href);
  for (const f of SIDES) {
    for (const part of ['', '-back', '-maps']) {
      const url = [...names].find((n) => new RegExp(`/${f}${part}-[\\w-]{8}\\.webp$`).test(n)), answer = url ? await page.request.get(url) : null, size = answer?.ok() ? (await answer.body()).length : 0;
      check(size > 5e3, `leader of ${f}${part}: ${Math.round(size / 1024)} KB`);
    }
  }
} catch (e) { bad.push(`walk: ${e.message}`); await shot('stopped'); }
await browser.close();
await server?.close();
console.log(`answers: ${[...got].map(([k, n]) => `${k.length > 6 ? 'page' : k} ${n}`).join(', ')}`);
console.log(bad.length ? `${bad.length} faults\n${bad.join('\n')}` : `no fault at ${address}`);
process.exit(bad.length ? 1 : 0);
