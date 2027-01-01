import { expect, type Page } from '@playwright/test';
import { layoutIsSound, open, shot, test, toVersus } from './helpers';

/** The two buildings that the choice takes, and money. */
const ready = (page: Page) => page.evaluate(() => {
  const { sim } = window.__AW__, hall = [...sim.buildings.values()].find((b) => b.owner === 0)!;
  sim.spawnBuilding(0, 'darcy', hall.tx + 6, hall.ty, true);
  sim.spawnBuilding(0, 'analyticExtractor', hall.tx + 6, hall.ty + 5, true);
  Object.assign(sim.players[0], { data: 900, compute: 600 });
});
const stage = (page: Page, p: 0 | 1 = 0) => page.evaluate((i) => { const s = window.__AW__.sim.traits!.stages[i]; return { branch: s.branch, ready: s.ready, powerAt: s.powerAt }; }, p);

test('a classic match has neither the slot nor the rules of the branches', async ({ page }) => {
  await open(page, 'debug&seed=1&faction=analyticals');
  await expect(page.getByTestId('branch-slot')).toHaveCount(0);
  await page.keyboard.press('i');
  await expect(page.getByTestId('branch-picker')).toHaveCount(0);
  expect(await page.evaluate(() => window.__AW__.sim.traits)).toBeNull();
});

test('the choice: locked at first, then two cards of which one can be had, then a power to aim', async ({ page }) => {
  await open(page, 'debug&seed=1&faction=analyticals&opponent=numerics&branches=1');
  await layoutIsSound(page);
  await expect(page.getByTestId('branch-slot')).toHaveAttribute('data-step', 'locked');
  await page.getByTestId('branch-button').click();
  await expect(page.getByTestId('branch-why')).toBeVisible();
  await page.getByTestId('take-lagging').click({ force: true });
  expect((await stage(page)).branch).toBeNull();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('branch-picker')).toHaveCount(0);

  await ready(page);
  await expect(page.getByTestId('branch-slot')).toHaveAttribute('data-step', 'open');
  await page.keyboard.press('i');
  const picker = page.getByTestId('branch-picker');
  for (const word of ['規則改寫', '單位質變', '階段王牌', '核心弱點']) await expect(picker.getByText(word)).toHaveCount(2);
  for (const id of ['lagging', 'metamaterial']) { const b = (await page.getByTestId(`take-${id}`).boundingBox())!; expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44); }
  await shot(page, 'branch-picker');
  // Nothing behind the gate can be reached, and nothing of it shows through; a text leaves the name of its branch in sight.
  expect(await page.evaluate(() => ['.field', '.console'].map((s) => document.querySelector<HTMLElement>(s)!.inert))).toEqual([true, true]);
  await expect(page.getByTestId('guide')).toHaveCount(0);
  await page.getByTestId('part-lagging-unit').hover();
  const text = (await page.locator('.leaf.lagging .whole').boundingBox())!, name = (await page.locator('.leaf.lagging h3').boundingBox())!;
  expect(text.y + text.height).toBeLessThanOrEqual(name.y + 2);
  await page.getByTestId('take-metamaterial').click();
  await expect.poll(async () => (await stage(page)).branch).toBe('metamaterial');
  await expect(page.getByTestId('branch-slot')).toHaveAttribute('data-step', 'building');
  await expect(picker).toHaveCount(0);
  expect(await page.evaluate(() => document.querySelector<HTMLElement>('.field')!.inert)).toBe(false);
  await page.keyboard.press('i');
  await expect(page.getByTestId('take-lagging')).toBeDisabled();
  await expect(page.getByTestId('take-lagging')).toContainText('已鎖定');
  await page.keyboard.press('Escape');

  await page.evaluate(() => window.__AW__.fastForward(24 * 31));
  await expect(page.getByTestId('branch-slot')).toHaveAttribute('data-step', 'ready');
  await page.keyboard.press('i');
  await expect(page.getByTestId('branch-label')).toHaveText('選擇落點');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('branch-label')).not.toHaveText('選擇落點');
  expect((await stage(page)).powerAt).toBe(0);
  await page.getByTestId('branch-button').click();
  await page.mouse.click(420, 330);
  await expect.poll(async () => (await stage(page)).powerAt).toBeGreaterThan(0);
  await expect(page.getByTestId('branch-slot')).not.toHaveAttribute('data-step', 'ready');
  await layoutIsSound(page);
});

test('both sides hear of a choice at once, with what beats it', async ({ page }) => {
  await open(page, 'debug&seed=1&faction=analyticals&opponent=numerics&branches=1');
  await page.evaluate(() => {
    const { sim } = window.__AW__, hall = [...sim.buildings.values()].find((b) => b.owner === 1)!;
    sim.spawnBuilding(1, 'fvm', hall.tx - 8, hall.ty, true); sim.spawnBuilding(1, 'refinery', hall.tx - 8, hall.ty + 5, true);
    Object.assign(sim.players[1], { data: 900, compute: 600 });
    sim.issue({ c: 'branch', player: 1, branch: 'fdm' });
  });
  await expect(page.getByText(/敵方選定有限差分。弱點：/).first()).toBeVisible();
  await page.keyboard.press('i');
  await expect(page.getByTestId('branch-picker')).toContainText('對手已選有限差分');
});

test('the rules are chosen beside the map, and the match has them', async ({ page }) => {
  await page.goto('/?debug');
  await toVersus(page);
  await expect(page.getByTestId('rules-classic').locator('input')).toBeChecked();
  await page.getByTestId('rules-branches').click();
  await expect(page.getByTestId('rules-branches').locator('input')).toBeChecked();
  const m = await page.evaluate(() => { const d = document.documentElement; return [d.scrollWidth - innerWidth, d.scrollHeight - innerHeight]; });
  expect(Math.max(...m)).toBeLessThanOrEqual(0);
});

test('every hall wears the sign of its branch, on both sides, without a fault', async ({ page }) => {
  const pairs = [['analyticals', 'numerics', 'lagging', 'fdm'], ['numerics', 'agents', 'meshless', 'attention'], ['agents', 'stochastics', 'pinn', 'kriging'], ['stochastics', 'analyticals', 'ensemble', 'metamaterial']] as const;
  for (const [f, o, a, b] of pairs) {
    await open(page, `debug&seed=1&faction=${f}&opponent=${o}&branches=1`);
    await page.evaluate(([x, y]) => { const { traits } = window.__AW__.sim; traits!.grant(0, x); traits!.grant(1, y); }, [a, b] as const);
    await page.waitForTimeout(400);
    await expect(page.getByTestId('branch-slot')).toHaveAttribute('data-step', /ready|waiting/);
  }
});

test('the changed unit has its two stances on E, and the cards can be read again later', async ({ page }) => {
  await open(page, 'debug&seed=1&faction=analyticals&opponent=numerics&branches=1');
  const id = await page.evaluate(() => {
    const g = window.__AW__, { sim } = g;
    sim.traits!.grant(0, 'lagging'); sim.traits!.grant(1, 'fdm');
    const hall = sim.traits!.hall(0)!, u = sim.spawnUnit(0, 'tide', hall.x + 200, hall.y);
    g.selection.clear(); g.selection.add(u.id);
    return u.id;
  });
  const second = () => page.evaluate((i) => { const { sim } = window.__AW__; return sim.traits!.second(sim.units.get(i)!); }, id);
  await expect(page.getByRole('button', { name: /連射/ })).toBeVisible();
  await page.keyboard.press('e');
  await expect.poll(second).toBe(true);
  await expect(page.getByRole('button', { name: /蓄能/ })).toBeVisible();

  await page.keyboard.press('Shift+I');
  const picker = page.getByTestId('branch-picker');
  await expect(picker).toContainText('我方分支');
  await expect(picker).toContainText('對手已選有限差分');
  await expect(picker.getByText('水文原理')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(picker).toHaveCount(0);
  await page.getByTestId('branch-button').hover();
  await expect(page.getByTestId('branch-slot')).toContainText('對手有限差分的弱點');
});

test('a gate that is shut on the heels of the click takes nothing back', async ({ page }) => {
  await open(page, 'debug&seed=1&faction=numerics&opponent=agents&branches=1');
  await page.evaluate(() => {
    const { sim } = window.__AW__, hall = [...sim.buildings.values()].find((b) => b.owner === 0)!;
    sim.spawnBuilding(0, 'fvm', hall.tx + 6, hall.ty, true); sim.spawnBuilding(0, 'refinery', hall.tx + 6, hall.ty + 5, true); Object.assign(sim.players[0], { data: 900, compute: 600 });
  });
  await expect(page.getByTestId('branch-slot')).toHaveAttribute('data-step', 'open');
  await page.keyboard.press('i');
  await page.evaluate(() => { document.querySelector<HTMLElement>('[data-testid="take-fdm"]')!.click(); document.querySelector<HTMLElement>('[data-testid="branch-close"]')!.click(); });
  await expect.poll(async () => (await stage(page)).branch).toBe('fdm');
});

test('the gate is drawn once under the curtain, in full size, and is gone with it', async ({ page }) => {
  // Without this the first opening in a match stands still for a third of a second: the graphics card meets the gate for the first time.
  await page.addInitScript(() => {
    const seen: number[] = []; Object.assign(window, { FAINT: seen });
    const look = (): void => { const e = document.querySelector('.rite.faint'); if (e) seen.push(e.getBoundingClientRect().width, Number(getComputedStyle(e).opacity)); requestAnimationFrame(look); };
    requestAnimationFrame(look);
  });
  await page.goto('/?debug&seed=3&faction=numerics&opponent=stochastics&branches=1');
  await page.waitForFunction(() => window.__AW__ && !window.__AW__.getSnapshot().loading, undefined, { timeout: 60_000 });
  const [width, opacity] = await page.evaluate(() => (window as unknown as { FAINT: number[] }).FAINT);
  expect(width).toBeGreaterThan(1000); expect(opacity).toBeLessThan(0.02);
  await expect(page.locator('.rite')).toHaveCount(0);
});
