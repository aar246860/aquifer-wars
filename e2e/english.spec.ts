import { expect, type Page } from '@playwright/test';
import { LINES } from '../src/i18n/en.lines';
import { PLANS, advance, drive, ideal } from './drive';
import { layoutIsSound, open, raised, shot, test } from './helpers';

const FACTIONS = ['analyticals', 'numerics', 'agents', 'stochastics'] as const;

/** No Chinese anywhere, hidden windows, tooltips and labels included, but for the button that leads back to it; and no word is cut off. */
async function english(page: Page, name: string): Promise<void> {
  // A page in Chinese is marked so as a whole, and would pass unread.
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  const found = await page.evaluate(() => {
    const han = /[　-〿㐀-鿿＀-＊，．-￯]/, bad: string[] = [], cut: string[] = [];
    for (const e of document.body.querySelectorAll<HTMLElement>('*')) {
      if (e.closest('[lang="zh-Hant"], script')) continue;
      for (const n of e.childNodes) if (n.nodeType === 3 && han.test(n.textContent!)) bad.push(n.textContent!);
      for (const a of ['title', 'aria-label', 'placeholder', 'alt']) if (han.test(e.getAttribute(a) ?? '')) bad.push(`${a}: ${e.getAttribute(a)}`);
      const s = getComputedStyle(e);
      if (!e.textContent || e.clientWidth < 2 || s.display === 'inline' || s.visibility === 'hidden' || /auto|scroll/.test(s.overflowY) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
      if (e.scrollWidth > e.clientWidth + 1 || (s.overflowY !== 'visible' && e.scrollHeight > e.clientHeight + 1)) cut.push(`${e.className || e.tagName}: ${e.textContent}`);
    }
    // A frame that clips the words of its children.
    for (const e of document.querySelectorAll<HTMLElement>('.room-screen p, .route li, .mission, .radio')) if (e.scrollWidth > e.clientWidth + 1) cut.push(`${e.className || e.tagName}: ${e.textContent}`);
    return { bad, cut };
  });
  await shot(page, `en-${name}`);
  expect.soft(found, name).toEqual({ bad: [], cut: [] });
}

test('english: cover, controls, about and the choice of sides', async ({ page }) => {
  await open(page, 'debug&lang=zh');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant');
  await page.getByTestId('language').click();
  await page.waitForURL(/lang=en/);
  await page.waitForFunction(() => !!window.__AW__);
  await raised(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await english(page, '01-cover');
  // The choice is kept without the address.
  await open(page, 'debug');
  await expect(page.getByTestId('language')).toHaveText('中文');
  await page.getByTestId('controls').click();
  await english(page, '02-controls');
  await page.keyboard.press('Escape');
  await page.getByTestId('about').click();
  await english(page, '03-about');
  await page.keyboard.press('Escape');
  await page.getByTestId('versus').click();
  await english(page, '04-versus');
  await layoutIsSound(page);
});

for (const f of FACTIONS) test(`english: everything ${f} can select`, async ({ page }) => {
  await open(page, `debug&lang=en&seed=1&faction=${f}&opponent=${f === 'numerics' ? 'analyticals' : 'numerics'}`);
  await english(page, `10-${f}-start`);
  await page.evaluate(() => { const g = window.__AW__, p = g.sim.players[0]; p.data = 5000; p.compute = 5000; });
  const ids = await page.evaluate(() => { const g = window.__AW__; return { worker: [...g.sim.units.values()].find((u) => u.owner === 0)!.id, hall: [...g.sim.buildings.values()].find((b) => b.owner === 0)!.id, foe: [...g.sim.buildings.values()].find((b) => b.owner === 1)!.id, wells: [...g.sim.resources.keys()] }; });
  const select = (id: number) => page.evaluate((i) => (window.__AW__ as unknown as { select(ids: number[]): void }).select([i]), id);
  await select(ids.hall);
  await english(page, `11-${f}-hall`);
  await select(ids.worker);
  await english(page, `12-${f}-worker`);
  await page.keyboard.press('b');
  await english(page, `13-${f}-build`);
  for (const b of await page.locator('.card-grid button:visible').all()) { await b.hover({ force: true }); await english(page, `14-${f}-tip`); }
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__AW__.togglePause());
  await english(page, `15-${f}-pause`);
});

test('english: the four chapters of the tutorial open', async ({ page }) => {
  for (const n of [1, 2, 3, 4]) { await open(page, `debug&lang=en&tutorial=${n}`); await english(page, `20-lesson-${n}`); }
});

test('english: battles, ultimates, watching and the result', async ({ page }) => {
  test.setTimeout(240_000);
  for (const f of FACTIONS) {
    await open(page, `debug&lang=en&scenario=ultimates&faction=${f}`);
    await page.evaluate(() => { const g = window.__AW__; (g as unknown as { select(ids: number[]): void }).select([...g.sim.units.values()].filter((u) => u.owner === 0).map((u) => u.id)); });
    await english(page, `30-${f}-group`);
    await page.keyboard.press('u');
    await page.waitForTimeout(400);
    await english(page, `31-${f}-ultimate`);
  }
  await open(page, 'debug&lang=en&mode=spectate&faction=agents&opponent=stochastics&seed=1');
  await page.waitForTimeout(3000);
  await english(page, '40-watch');
  for (const f of FACTIONS) {
    await open(page, `debug&lang=en&seed=1&faction=${f}&opponent=${f === 'numerics' ? 'analyticals' : 'numerics'}`);
    await page.waitForTimeout(500);
    await page.evaluate(() => window.__AW__.resign());
    const ending = page.locator('.ending');
    if (await ending.waitFor({ timeout: 8000 }).then(() => true, () => false)) await english(page, `50-${f}-result`); else expect.soft(f, 'no result screen').toBe('');
  }
});

test('english: every caption fits below the portrait', async ({ page }) => {
  await open(page, 'debug&lang=en&seed=1&faction=numerics&opponent=analyticals');
  const wide = await page.evaluate((lines) => {
    const c = document.querySelector<HTMLElement>('.caption')!.cloneNode() as HTMLElement;
    document.querySelector('.comms')!.append(c);
    const out = lines.filter((l) => { c.textContent = l; return c.scrollWidth > c.clientWidth; });
    c.remove();
    return out;
  }, Object.values(LINES));
  expect(wide).toEqual([]);
});

test('english: the four on the stage, and watching on a phone', async ({ page }) => {
  for (const f of FACTIONS) {
    await open(page, `debug&lang=en`);
    await page.getByTestId('versus').click();
    await page.getByTestId(`faction-${f}`).click();
    await page.waitForTimeout(3500);
    await english(page, `60-stage-${f}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'debug&lang=en&mode=spectate&faction=agents&opponent=stochastics&seed=1');
  await english(page, '61-phone');
  await page.setViewportSize({ width: 844, height: 390 });
  await english(page, '62-phone-wide');
  const [left, water, right] = await Promise.all(['.watch-side[data-side="0"] dl', '.watch-water', '.watch-side[data-side="1"] dl'].map((q) => page.locator(q).boundingBox()));
  expect(left!.x + left!.width).toBeLessThanOrEqual(water!.x);
  expect(water!.x + water!.width).toBeLessThanOrEqual(right!.x);
});

const STORY = Object.keys(PLANS);
/** Every line of a talk, one after the other, each complete. */
async function listen(page: Page, name: string): Promise<void> {
  const talk = page.getByTestId('talk'), text = page.getByTestId('talk-text');
  for (let i = 0; i < 80 && await talk.count(); i++) {
    // The letters come in by themselves; the space bar would do it sooner, or go on to the next line.
    await expect(page.getByRole('button', { name: 'Show all' })).toHaveCount(0);
    await expect(text.locator('i')).toHaveText('');
    await english(page, `${name}-${String(i).padStart(2, '0')}`);
    const asked = page.locator('[data-testid^=answer-]');
    if (await asked.count()) await asked.first().click(); else await page.keyboard.press('Space');
  }
}

for (const id of STORY) test(`english: mission ${id} from the briefing to the evening`, async ({ page }) => {
  test.setTimeout(600_000);
  await open(page, `debug&lang=en&campaign=${id}`);
  await listen(page, `70-${id}-briefing`);
  await expect(page.getByTestId('orders')).toBeVisible();
  await english(page, `71-${id}-orders`);
  await page.getByTestId('launch').click();
  await expect(page.getByTestId('mission')).toBeVisible();
  await raised(page);
  await english(page, `72-${id}-battle-00`);
  const plan = PLANS[id as keyof typeof PLANS];
  if (plan) {
    await drive(page, plan);
    for (let s = 12, end = 'running'; end === 'running' && s < 1500; s += 12) { end = await advance(page, s); await page.waitForTimeout(120); await english(page, `72-${id}-battle-${String(s).padStart(4, '0')}`); }
  } else expect(await ideal(page)).toBe('won');
  await expect(page.getByTestId('talk')).toBeVisible({ timeout: 60_000 });
  await listen(page, `73-${id}-evening`);
  await expect(page.getByTestId('mission-won')).toBeVisible();
  await english(page, `74-${id}-result`);
  await layoutIsSound(page);
});

test('english: the campaign menu, a pause, a lost mission, and all of it on a small window', async ({ page }) => {
  await open(page, 'debug&lang=en');
  await page.evaluate((won) => localStorage.setItem('aquifer-wars/campaign/1', JSON.stringify({ won, turned: won, level: 'standard', choices: { report: 'honest', losses: 2, relay: true, station: 'saved', wells: 4, anvil: true, dry: false, spared: true, signed: true } })), STORY);
  await open(page, 'debug&lang=en');
  await page.getByTestId('campaign').click();
  await expect(page.getByTestId('campaign-menu')).toBeVisible();
  await english(page, '75-menu');
  await layoutIsSound(page);
  await page.setViewportSize({ width: 1024, height: 640 });
  await english(page, '75-menu-small');
  for (const id of STORY) {
    await open(page, `debug&lang=en&campaign=${id}`);
    await page.getByTestId('talk-skip').click();
    await expect(page.getByTestId('launch')).toBeInViewport();
    await english(page, `76-${id}-orders-small`);
    await page.getByTestId('launch').click();
    await raised(page);
    await expect(page.getByTestId('mission')).toBeInViewport();
    await english(page, `76-${id}-battle-small`);
    await layoutIsSound(page);
  }
  await page.keyboard.press('F10');
  await expect(page.getByTestId('mission-leave')).toBeVisible();
  await english(page, '77-pause');
  await page.keyboard.press('F10');
  await page.evaluate(() => window.__AW__.campaign!.director!.lose('Well\'s collapsing!'));
  await expect(page.getByTestId('mission-lost')).toBeVisible({ timeout: 40_000 });
  await english(page, '78-lost');
});
