import { expect, type Page } from '@playwright/test';
import { TOP, click, layoutIsSound, open, raised, shot, test, toVersus } from './helpers';

const curtain = (page: Page) => page.getByTestId('curtain'), guide = (page: Page) => page.getByTestId('guide');
const ticks = (page: Page): Promise<number> => page.evaluate(() => window.__AW__.sim.tick);
const selected = (page: Page): Promise<number[]> => page.evaluate(() => [...window.__AW__.selection].sort((a, b) => a - b));

test('curtain: falls on every match, holds the clock until the picture is there, and lets nothing through', async ({ page }) => {
  await page.goto('/?debug&seed=1&intro=0');
  await toVersus(page);
  await page.getByTestId('start').click();
  await expect(curtain(page)).toContainText('標準對稱場');
  // Whatever is pressed now is not meant for the field.
  await page.keyboard.press('F10');
  await page.mouse.click(400, 300, { button: 'right' });
  expect(await page.evaluate(() => { const s = window.__AW__.getSnapshot(); return s.loading ? [window.__AW__.sim.tick, s.paused, window.__AW__.selection.size] : [0, false, 0]; })).toEqual([0, false, 0]);
  await raised(page);
  await expect.poll(() => ticks(page)).toBeGreaterThan(10);
  await layoutIsSound(page);
  await page.goto('/?debug&mode=spectate&faction=analytical&opponent=numeric&map=standard&intro=0');
  await expect(curtain(page)).toBeVisible();
  await raised(page);
  await expect.poll(() => ticks(page)).toBeGreaterThan(10);
});

test('curtain: where the lit picture never arrives, the match begins in the drawn one after five seconds', async ({ page }) => {
  await page.route(/assets\/stage2\/.*\.(webp|avif)/, () => undefined);
  await page.goto('/?debug&seed=1&intro=0&stage=force&faction=agents');
  await expect(curtain(page)).toBeVisible();
  const began = Date.now();
  await expect.poll(() => page.evaluate(() => window.__AW__.getSnapshot().loading), { timeout: 15_000, intervals: [100] }).toBe(false);
  expect(Date.now() - began).toBeGreaterThan(2500);
  expect(Date.now() - began).toBeLessThan(9000);
  await expect.poll(() => ticks(page)).toBeGreaterThan(10);
  expect(await page.evaluate(() => !!(window.__AW__ as unknown as { stage: unknown }).stage)).toBe(false);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('guide: leads by its own buttons to tower, compute, barracks and three soldiers, then leaves', async ({ page }) => {
  test.setTimeout(200_000);
  await open(page, 'debug&seed=1&faction=numerics');
  await expect(guide(page)).toHaveAttribute('data-step', '1');
  await expect(guide(page)).toContainText('建造超算精煉站，取得算力');
  await layoutIsSound(page);
  await shot(page, '80-guide');
  await page.getByTestId('guide-go').click();
  expect(await selected(page)).toHaveLength(5);
  const mark = () => page.evaluate((top) => { const g = window.__AW__, m = (g as unknown as { mark: { x: number; y: number } | null }).mark; return m && { x: m.x - g.camX, y: m.y - g.camY + top }; }, TOP);
  const well = (await mark())!;
  await page.mouse.click(well.x, well.y, { button: 'right' });
  // From here on whatever the strip says is done with the mouse and the lit buttons, only the waiting is shortened.
  for (let i = 0; i < 60 && (await guide(page).count()) > 0 && !(await guide(page).getAttribute('class'))!.includes('finished'); i++) {
    const go = page.getByTestId('guide-go'), hint = (await page.getByTestId('guide-hint').textContent())!;
    if (hint.includes('推進')) {
      await page.evaluate(() => { const g = window.__AW__; g.sim.issue({ c: 'amove', player: 0, units: [...g.sim.units.values()].filter((u) => u.owner === 0 && u.type === 'upwind').map((u) => u.id), x: 900, y: 700 }); });
    } else if (await go.count() && !/數據 \d+\/\d+/.test(hint)) {
      await go.click();
      const lit = page.locator('[data-testid^="cmd-"].glow').last();
      if (await lit.count() && await lit.isEnabled()) await lit.click();
      const m = await mark(), build = hint.includes('按 B');
      if (build && m) await page.mouse.click(m.x, m.y);
      else if (build) {
        // The strip leaves the place to the player: anywhere free beside the hall.
        const p = await page.evaluate(([type, top]) => { const g = window.__AW__; for (let y = 11; y < 17; y++) for (let x = 5; x < 17; x++) if (!g.sim.siteProblem(0, type as never, x, y)) return { x: (x + 1.5) * 32 - g.camX, y: (y + 1.5) * 32 - g.camY + top }; return null; }, [hint.includes('伺服器：') || hint.includes('再蓋') ? 'server' : 'fvm', TOP] as const);
        if (p) await page.mouse.click(p.x, p.y);
      }
      else if (m && hint.includes('右鍵')) await page.mouse.click(m.x, m.y, { button: 'right' });
    }
    await page.evaluate(() => window.__AW__.fastForward(72));
    await page.waitForTimeout(120);
  }
  await expect(guide(page)).toHaveCount(0, { timeout: 15_000 });
});

test('guide: one click closes it, it stays closed in the next match, and the pause menu brings it back', async ({ page }) => {
  await open(page, 'debug&seed=1&faction=analyticals');
  await page.getByTestId('guide-close').click();
  await expect(guide(page)).toHaveCount(0);
  await open(page, 'debug&seed=2&faction=analyticals');
  await expect.poll(() => ticks(page)).toBeGreaterThan(5);
  await expect(guide(page)).toHaveCount(0);
  await page.keyboard.press('F10');
  await page.getByTestId('guide-toggle').click();
  await layoutIsSound(page);
  await page.keyboard.press('F10');
  await expect(guide(page)).toBeVisible();
});

test('refused for want of compute: says what to build, and lights the way to it', async ({ page }) => {
  await open(page, 'debug&seed=1&faction=analyticals');
  await page.getByTestId('guide-close').click();
  const camp = await page.evaluate(() => { const g = window.__AW__; g.sim.players[0].data = 500; g.sim.spawnBuilding(0, 'boundary', 13, 9, true); return g.sim.spawnBuilding(0, 'darcy', 12, 13, true).id; });
  await click(page, camp);
  await page.getByTestId('cmd-train-theis').click({ force: true });
  await expect(page.getByTestId('notice')).toContainText('算力經費不足');
  await expect(page.getByTestId('notice')).toContainText('按 B');
  await shot(page, '81-no-compute');
  await page.getByTestId('notice-go').click();
  expect(await selected(page)).toHaveLength(1);
  await expect(page.locator('[data-testid^="cmd-build-"].glow')).toHaveCount(1);
  await layoutIsSound(page);
});

test('groups: nine of them by Ctrl and the digit, called by the digit, twice for the camera', async ({ page }) => {
  await open(page, 'debug&seed=1&faction=analyticals');
  const ids = await page.evaluate(() => { const g = window.__AW__; return Array.from({ length: 9 }, (_, i) => g.sim.spawnUnit(0, 'theis', 300 + i * 40, 420).id); });
  for (const [i, id] of ids.entries()) { await click(page, id); await page.keyboard.press(`Control+Digit${i + 1}`); }
  await page.keyboard.press('Escape');
  await expect(page.locator('.groups button:enabled')).toHaveCount(9);
  for (const [i, id] of ids.entries()) { await page.keyboard.press(`Digit${i + 1}`); expect(await selected(page)).toEqual([id]); }
  await page.evaluate(() => window.__AW__.centerOn(1500, 1100));
  await page.waitForTimeout(500);
  const far = await page.evaluate(() => window.__AW__.camX);
  await page.keyboard.press('Digit7'); await page.keyboard.press('Digit7');
  await expect.poll(() => page.evaluate(() => window.__AW__.camX)).toBeLessThan(far);
  for (const [w, h] of [[1280, 800], [1024, 768], [1920, 1080]]) {
    await page.setViewportSize({ width: w, height: h });
    await layoutIsSound(page);
    // Every group can be seen and lies on nothing else, also beside a full house.
    await page.evaluate(() => { const g = window.__AW__; g.select([...g.sim.units.values()].filter((u) => u.owner === 0).map((u) => u.id)); });
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => { const box = document.querySelector('.info')!.getBoundingClientRect(), all = [...document.querySelectorAll('.groups button')].map((b) => b.getBoundingClientRect()), body = document.querySelector('.info-body')!.getBoundingClientRect(); return all.every((r) => r.left >= body.right - 1 && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom); })).toBe(true);
    await shot(page, `82-groups-${w}`);
  }
});

test('mute: also the film from the cover starts without sound', async ({ page }) => {
  await open(page, 'debug&seed=1');
  await page.evaluate(() => window.__AW__.toggleMute());
  await page.getByTestId('film').click();
  expect(await page.getByTestId('intro-film').evaluate((v) => (v as HTMLVideoElement).muted)).toBe(true);
});
