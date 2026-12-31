import { expect, type Page } from '@playwright/test';
import { layoutIsSound, open, shot, test, toVersus, raised } from './helpers';

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('aquifer-wars/campaign/1') ?? '{}'));
const forward = (page: Page, seconds: number) => page.evaluate((n) => window.__AW__.fastForward(24 * n), seconds);
/** Through the briefing by its skip button, into the battle. */
async function launch(page: Page): Promise<void> {
  await open(page, 'debug&campaign=ideal');
  await page.getByTestId('talk-skip').click();
  await page.getByTestId('launch').click();
  await expect(page.getByTestId('mission')).toBeVisible();
  await raised(page);
}
const fell = (page: Page) => page.evaluate(() => { const g = window.__AW__; g.sim.destroyBuilding([...g.sim.buildings.values()].find((b) => b.type === 'refinery')!); });
/** Probes to the rigs, the survey car to the mast, and an escort that lasts. */
const rescue = (page: Page) => page.evaluate(() => {
  const g = window.__AW__, { sim } = g, up = [...sim.buildings.values()].filter((b) => b.type === 'refinery'), mast = g.campaign!.director!.play.beacons().find((b) => b.kind === 'go')!;
  let i = 0;
  for (const u of sim.units.values()) {
    if (u.owner !== 0) continue;
    if (u.type === 'probe') { u.x = up[i % 2].x; u.y = up[i++ % 2].y + 64; }
    if (u.type === 'mirror') { u.x = mast.x; u.y = mast.y + 40; }
    if (u.type === 'theis') { u.x = mast.x + 70; u.y = mast.y + 24 * (i++ % 3); u.hp = u.maxHp = 2000; }
  }
});

test('the briefing goes line by line with the space bar, and can be skipped', async ({ page }) => {
  await open(page);
  await page.getByTestId('campaign').click();
  await expect(page.getByTestId('campaign-menu')).toBeVisible();
  await layoutIsSound(page);
  await shot(page, 'k1-campaign');
  await page.getByTestId('play-ideal').click();
  const text = page.getByTestId('talk-text'), talk = page.getByTestId('talk');
  await expect(page.getByTestId('screen-eos')).toHaveAttribute('data-on', 'true');
  await expect(page.getByTestId('screen-mist')).toHaveAttribute('data-on', 'false');
  // The first press completes the line, the second goes on.
  await page.keyboard.press('Space');
  await expect(text.locator('i')).toHaveText('');
  await expect(talk).toHaveAttribute('data-line', '0');
  await page.keyboard.press('Space');
  await expect(talk).toHaveAttribute('data-line', '1');
  await shot(page, 'k1-briefing');
  for (let i = 0; i < 60 && await talk.count(); i++) await page.keyboard.press('Space');
  await expect(page.getByTestId('orders')).toBeVisible();
  await layoutIsSound(page);
  await page.getByTestId('launch').click();
  await expect(page.getByTestId('radio')).toContainText('基準一就定位');
  await expect(page.getByTestId('goal-troops')).toContainText('3／5');
  // No ultimate in this mission, and its building is not on offer.
  await page.keyboard.press('F1'); await page.keyboard.press('b');
  await expect(page.getByTestId('cmd-build-darcy')).toBeVisible();
  await expect(page.getByTestId('cmd-build-sanctum')).toHaveCount(0);
  await layoutIsSound(page);
});

test('the first rig falls, the water drops and the mission turns round', async ({ page }) => {
  await launch(page);
  await fell(page);
  await expect(page.getByTestId('radio')).toContainText('第一座');
  await expect(page.getByTestId('goal-rigs')).toBeVisible();
  await expect(page.getByTestId('shot')).toBeVisible({ timeout: 40_000 });
  await expect(page.getByTestId('radio')).toContainText('還在掉');
  // The battle waits, whatever is clicked.
  const tick = await page.evaluate(() => window.__AW__.sim.tick);
  await expect(page.getByTestId('goal-water')).toHaveCount(0);
  await shot(page, 'k1-turn');
  await page.keyboard.press('Space');
  await expect(page.getByTestId('radio')).toContainText('抽水的塔都拆了');
  expect(await page.evaluate(() => window.__AW__.sim.tick)).toBe(tick);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('shot')).toHaveCount(0);
  await expect(page.getByTestId('goal-order')).toHaveAttribute('data-state', 'failed');
  await expect(page.getByTestId('goal-keep')).toContainText('2／2');
  await expect(page.getByTestId('countdown')).toContainText('備援管接通');
  expect((await saved(page)).turned).toEqual(['ideal']);
  await layoutIsSound(page);
});

test('from the ceasefire to the evening: a choice, the open debts, and all of it saved', async ({ page }) => {
  await launch(page);
  await fell(page);
  await forward(page, 6);
  await rescue(page);
  await forward(page, 50);
  await expect(page.getByTestId('goal-relay')).toHaveAttribute('data-state', 'done');
  await page.evaluate(() => { const g = window.__AW__, d = g.campaign!.director!; for (let i = 0; i < 400 && d.phase === 'rescue' && d.outcome === 'running'; i++) g.fastForward(24); });
  await expect(page.getByTestId('radio')).toContainText('塔可以還我了', { timeout: 40_000 });
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('talk')).toBeVisible({ timeout: 40_000 });
  await expect(page.getByTestId('talk-text')).toHaveAttribute('data-full', /七號井/);
  await page.getByTestId('talk-skip').click();
  await page.keyboard.press('Space');
  await page.getByTestId('answer-partial').click();
  for (let i = 0; i < 20 && await page.getByTestId('talk').count(); i++) await page.keyboard.press('Space');
  await expect(page.getByTestId('mission-won')).toBeVisible();
  await expect(page.getByTestId('debts')).toContainText('三次通報');
  await layoutIsSound(page);
  await shot(page, 'k1-debts');
  expect(await saved(page)).toMatchObject({ won: ['ideal'], choices: { report: 'partial', relay: true, rigs: 2, losses: 0 } });
  await page.reload();
  await page.waitForFunction(() => !!window.__AW__);
  await page.evaluate(() => window.__AW__.openCampaign());
  await expect(page.getByTestId('choices')).toContainText('只向議長回報水位');
  await page.getByTestId('campaign-back').click();
  await expect(page.getByTestId('title')).toBeVisible();
  await expect(page.getByTestId('campaign')).toContainText('繼續第 2 關');
});

test('a lost mission begins again from its turning point, and leaving it brings the match back', async ({ page }) => {
  await launch(page);
  await fell(page);
  await forward(page, 6);
  await page.evaluate(() => { for (const u of window.__AW__.sim.units.values()) if (u.type === 'mirror') { u.hp = 0; u.dead = true; } });
  await expect(page.getByTestId('mission-lost')).toContainText('基準觀測車損毀', { timeout: 40_000 });
  await layoutIsSound(page);
  await page.getByTestId('retry-turn').click();
  await raised(page);
  await expect(page.getByTestId('mission')).toBeVisible();
  await page.keyboard.press('F10');
  await page.getByTestId('mission-leave').click();
  await page.getByTestId('campaign-back').click();
  await toVersus(page);
  await page.getByTestId('start').click();
  await raised(page);
  expect(await page.evaluate(() => { const g = window.__AW__; return [g.campaign, g.sim.players[1].faction, g.phase]; })).toEqual([null, 'numerics', 'playing']);
  await expect(page.getByTestId('mission')).toHaveCount(0);
});

test('everything fits on a small window', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await open(page, 'debug&campaign=ideal');
  await expect(page.getByTestId('talk-next')).toBeInViewport();
  await layoutIsSound(page);
  await page.getByTestId('talk-skip').click();
  await page.getByTestId('launch').click();
  await fell(page);
  await expect(page.getByTestId('shot')).toBeVisible({ timeout: 40_000 });
  await layoutIsSound(page);
  await shot(page, 'k1-small');
});
