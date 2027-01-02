import { expect, type Page } from '@playwright/test';
import { shot, test, toVersus } from './helpers';

/** Everything on the setup screen stays inside the window, is high enough for a finger, and keeps to one line. */
const faults = (page: Page): Promise<string[]> => page.evaluate(() => {
  const out: string[] = [], d = document.documentElement;
  if (d.scrollWidth > innerWidth || d.scrollHeight > innerHeight) out.push(`page ${d.scrollWidth}x${d.scrollHeight}`);
  for (const e of document.querySelectorAll<HTMLElement>('.versus *')) {
    const r = e.getBoundingClientRect(), says = e.textContent!.slice(0, 24);
    if (!r.width || e.closest('.unseen')) continue;
    if (!e.childElementCount && e.textContent && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 1) out.push(`cut ${says}`);
    if (!e.matches('.pick, button, .switch label')) continue;
    if (r.width < 44 || r.height < 43.5) out.push(`small ${Math.round(r.width)}x${Math.round(r.height)} ${says}`);
    if (r.left < 0 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1) out.push(`outside ${says}`);
    const b = e.querySelector('b'); if (b && e.matches('.pick') && b.getClientRects().length && b.offsetHeight > parseFloat(getComputedStyle(b).lineHeight || '20') * 1.6) out.push(`two lines ${says}`);
  }
  return out;
});
const begin = async (page: Page, query: string): Promise<void> => {
  await page.goto(`/?debug&seed=7&${query}`);
  await page.waitForFunction(() => !!window.__AW__);
  await toVersus(page);
  await page.getByTestId('start').click();
  await page.waitForFunction(() => { const s = window.__AW__.getSnapshot(); return s.phase === 'playing' && !s.loading; }, undefined, { timeout: 60_000 });
};
const later = (page: Page, seconds: number): Promise<void> => page.evaluate((s) => window.__AW__.fastForward(s * 24), seconds);

for (const [w, h] of [[1440, 900], [1180, 820], [844, 390], [1280, 720], [1366, 768]]) for (const lang of ['zh', 'en']) test(`the setup fits ${w}x${h} in ${lang}, with every preset`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(`/?debug&seed=1&lang=${lang}`);
  await page.waitForFunction(() => !!window.__AW__);
  await toVersus(page);
  for (const id of ['standard', 'ceasefire', 'turbo', 'teams', 'ffa']) {
    await page.getByTestId(`preset-${id}`).click();
    await expect(page.getByTestId(`preset-${id}`).locator('input')).toBeChecked();
    expect(await faults(page)).toEqual([]);
  }
  const tune = page.getByTestId('tune');
  if (await tune.isVisible()) { await tune.click(); await expect(page.getByTestId('format-teams')).toBeVisible(); expect(await faults(page)).toEqual([]); }
  // A mixture is nobody's preset.
  await page.getByTestId('ceasefire-8').click();
  await expect(page.locator('.preset input:checked')).toHaveCount(0);
  await page.getByTestId('map-river').click();
  await expect(page.getByTestId('format-duel').locator('input')).toBeChecked();
});

test('a ceasefire counts down, refuses to attack, and ends', async ({ page }) => {
  await begin(page, 'ceasefire=5&branches=1');
  await expect(page.getByTestId('truce')).toContainText('停火協議剩餘');
  await expect(page.getByTestId('truce').locator('b')).toHaveText(/0[45]:\d\d/);
  // The note stays for two seconds only, so the order is given again until it is read.
  await expect.poll(() => page.evaluate(async () => {
    const g = window.__AW__, u = [...g.sim.units.values()].find((x) => x.owner === 0)!;
    g.sim.issue({ c: 'move', player: 0, units: [u.id], x: 60 * 32, y: 40 * 32 });
    await new Promise((done) => setTimeout(done, 400));
    return document.querySelector('[data-testid=notice]')?.textContent ?? '';
  }), { timeout: 20_000 }).toContain('無法越過屏障');
  await later(page, 291);
  await expect(page.locator('.truce.late')).toBeVisible();
  await shot(page, 'modes-truce');
  await later(page, 10);
  await expect(page.getByTestId('truce')).toHaveCount(0);
  await expect(page.locator('.messages')).toContainText('停火協議解除');
});

test('four players: everybody in the bar, one falls, and the allied side wins', async ({ page }) => {
  await begin(page, 'format=teams&ally=agents&turbo=1');
  const bar = page.getByTestId('crowd');
  await expect(bar.locator('li[data-slot]')).toHaveCount(4);
  await expect(bar.locator('li').nth(1)).toHaveAttribute('data-side', 'ally');
  await page.evaluate(() => window.__AW__.sim.issue({ c: 'resign', player: 1 }));
  await expect(page.getByTestId('crowd-1')).toHaveAttribute('data-out', 'true');
  expect(await page.evaluate(() => window.__AW__.getSnapshot().winner)).toBeNull();
  await page.evaluate(() => window.__AW__.sim.issue({ c: 'resign', player: 2 }));
  await expect(page.getByTestId('result')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('result')).toContainText('勝利');
  await expect(page.getByTestId('result').locator('thead th')).toHaveCount(5);
  await shot(page, 'modes-result');
});

test('the ally is called to a place, and the order is over after one click', async ({ page }) => {
  await begin(page, 'format=teams&ally=agents');
  await page.getByTestId('call-ally').click();
  expect(await page.evaluate(() => window.__AW__.getSnapshot().calling)).toBe(true);
  await page.mouse.click(700, 400);
  await expect.poll(() => page.evaluate(() => window.__AW__.getSnapshot().calling)).toBe(false);
});

test('the menu says what the chosen rules mean', async ({ page }) => {
  await page.goto('/?debug');
  await page.getByTestId('versus').click();
  await expect(page.getByTestId('digest')).toBeVisible();
  const plain = await page.getByTestId('digest').innerText();
  await page.getByTestId('preset-ffa').click();
  await expect(page.getByTestId('digest')).not.toHaveText(plain);
  await expect(page.getByTestId('digest')).toContainText('90');
});

test('whoever gives up among four gets the result at once', async ({ page }) => {
  await begin(page, 'format=ffa');
  await later(page, 5);
  await page.evaluate(() => window.__AW__.resign());
  await expect(page.getByTestId('result')).toContainText('退出戰局', { timeout: 20_000 });
});
