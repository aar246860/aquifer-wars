import { expect, type Page } from '@playwright/test';
import { layoutIsSound, open, shot, test, raised } from './helpers';

type Driven = Window & { advance(until: number): string };
/** The players of the unit tests (tests/plans.ts) take the mouse: they give their orders through the running game, once a second of the battle. */
const PLANS = {
  ideal: null,
  shield: 'shield(true)',
  unmapped: 'unmapped(4)',
  confidence: 'confidence([3, 6, 4, 9, 5, 12, 3.5, 7])',
  axiom: 'axioms(true)',
  unsteady: 'unsteady()',
} as const;
async function drive(page: Page, plan: string): Promise<void> {
  await page.evaluate(async (src) => {
    const from = (p: string): Promise<Record<string, unknown>> => import(/* @vite-ignore */ p), plans = await from('/tests/plans.ts');
    const { Hands } = await from('/tests/campaignPlay.ts') as { Hands: new (s: unknown) => unknown }, g = window.__AW__, d = () => g.campaign?.director;
    const act = new Function(...Object.keys(plans), `return ${src}`)(...Object.values(plans)) as (d: unknown, s: unknown, h: unknown) => void, { sim } = g, hands = new Hands(sim), step = sim.step.bind(sim);
    sim.step = () => { const q = d(); if (sim.tick % 24 === 12 && q?.outcome === 'running' && !q.shot) act(q, sim, hands); step(); };
    (window as unknown as Driven).advance = (until) => { const q = d()!; while (q.outcome === 'running' && q.now < until) g.fastForward(1); return q.outcome; };
  }, plan);
}
const advance = (page: Page, until: number) => page.evaluate((n) => (window as unknown as Driven).advance(n), until);
/** Skips the talk, answers whatever is asked, and stands on the closing page. */
async function evening(page: Page, answer?: string): Promise<void> {
  await expect(page.getByTestId('talk')).toBeVisible({ timeout: 40_000 });
  await page.getByTestId('talk-skip').click();
  const asked = page.locator('[data-testid^=answer-]');
  for (let i = 0; i < 40 && await page.getByTestId('talk').count(); i++) {
    if (await asked.count()) await (answer ? page.getByTestId(`answer-${answer}`) : asked.first()).click();
    else await page.keyboard.press('Space');
  }
  await expect(page.getByTestId('mission-won')).toBeVisible();
}
async function launch(page: Page): Promise<void> {
  await page.getByTestId('talk-skip').click();
  await page.getByTestId('launch').click();
  await expect(page.getByTestId('mission')).toBeVisible();
  await raised(page);
}
/** The first mission is won by hand, as in campaign.spec.ts. */
const ideal = (page: Page) => page.evaluate(() => {
  const g = window.__AW__, { sim } = g, d = g.campaign!.director!;
  sim.destroyBuilding([...sim.buildings.values()].find((b) => b.type === 'refinery')!);
  g.fastForward(24 * 6);
  const up = [...sim.buildings.values()].filter((b) => b.type === 'refinery'), mast = d.play.beacons().find((b) => b.kind === 'go')!;
  let i = 0;
  for (const u of sim.units.values()) {
    if (u.owner !== 0) continue;
    if (u.type === 'probe') { u.x = up[i % 2].x; u.y = up[i++ % 2].y + 64; }
    if (u.type === 'mirror') { u.x = mast.x; u.y = mast.y + 40; }
    if (u.type === 'theis') { u.x = mast.x + 70; u.y = mast.y + 24 * (i++ % 3); u.hp = u.maxHp = 2000; }
  }
  for (let k = 0; k < 600 && d.outcome === 'running'; k++) g.fastForward(24);
  return d.outcome;
});

test('the whole campaign, from the menu to the signature, on one save', async ({ page }) => {
  test.setTimeout(900_000);
  await open(page);
  await page.getByTestId('campaign').click();
  for (const [id, plan] of Object.entries(PLANS)) {
    // Only what has been reached is open, and it is open because the one before was won.
    await page.getByTestId(`play-${id}`).click();
    await layoutIsSound(page);
    await launch(page);
    if (plan) { await drive(page, plan); expect(await advance(page, 1500), id).toBe('won'); } else expect(await ideal(page)).toBe('won');
    await evening(page);
    await layoutIsSound(page);
    await page.getByTestId('campaign-on').click();
    await expect(page.getByTestId(`mission-${id}`)).toHaveClass(/won/);
  }
  await layoutIsSound(page);
  await shot(page, 'k2-campaign-done');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('aquifer-wars/campaign/1')!));
  expect(saved.won).toEqual(Object.keys(PLANS));
  expect(saved.choices).toMatchObject({ signed: true });
});

test('mission 4: the pump answers its key and its button, and the panel says what the model makes of it', async ({ page }) => {
  await open(page, 'debug&campaign=confidence');
  await launch(page);
  const lever = page.locator('[data-testid^=lever-]'), first = await lever.textContent();
  await page.keyboard.press('v');
  await expect(lever).not.toHaveText(first!);
  await page.evaluate(() => window.__AW__.fastForward(24 * 4));
  const second = await lever.textContent();
  await lever.click();
  await expect(lever).not.toHaveText(second!);
  await expect(page.getByTestId('gauge')).toContainText('模型信心');
  await layoutIsSound(page);
  await shot(page, 'k2-pump');
});

test('mission 5: two armies of one faction carry different marks', async ({ page }) => {
  await open(page, 'debug&campaign=axiom');
  await launch(page);
  // One of each side alone on open ground, in view.
  const at = await page.evaluate(() => {
    const g = window.__AW__, s = g.sim, own = [...s.units.values()].find((u) => u.owner === 0 && u.type === 'theis')!;
    s.nav.terrain.fill(0); s.nav.blocked.fill(0);
    for (const u of [...s.units.values()]) if (u !== own && Math.hypot(u.x - own.x, u.y - own.y) < 500 && u.type === 'theis') { u.hp = 0; u.dead = true; s.units.delete(u.id); }
    const foe = s.spawnUnit(1, 'theis', own.x + 96, own.y);
    g.centerOn(own.x, own.y); g.fastForward(3); g.togglePause();
    return [own, foe].map((u) => ({ x: u.x - g.camX, y: u.y - g.camY, r: u.r + 5, k: devicePixelRatio, seen: s.canSee(0, u) }));
  });
  expect(at.every((q) => q.seen)).toBe(true);
  await page.waitForTimeout(400);
  const ink = await page.getByTestId('field').evaluate((c: HTMLCanvasElement, spots) => spots.map(({ x, y, r, k }) => {
    const n = Math.round((r + 6) * 2 * k), d = c.getContext('2d')!.getImageData(Math.round((x - r - 6) * k), Math.round((y - r - 6) * k), n, n).data;
    let cyan = 0, orange = 0;
    for (let i = 0; i < d.length; i += 4) { if (Math.abs(d[i] - 0x5B) + Math.abs(d[i + 1] - 0xF0) + Math.abs(d[i + 2] - 0xE2) < 60) cyan++; if (Math.abs(d[i] - 0xFF) + Math.abs(d[i + 1] - 0x8A) + Math.abs(d[i + 2] - 0x4A) < 60) orange++; }
    return { cyan, orange };
  }), at);
  expect(ink[0].orange).toBeLessThan(5);
  expect(ink[1].orange).toBeGreaterThan(40);
  expect(ink[0].cyan).toBeGreaterThan(60);
  await page.evaluate(() => window.__AW__.togglePause());
  await shot(page, 'k2-sides');
});

test('mission 6: without the core the well breaks, and it begins again at the turning point', async ({ page }) => {
  test.setTimeout(300_000);
  await open(page, 'debug&campaign=unsteady');
  await launch(page);
  await drive(page, 'unsteady(false)');
  expect(await advance(page, 1500)).toBe('lost');
  await expect(page.getByTestId('mission-lost')).toContainText('井壁', { timeout: 40_000 });
  await page.getByTestId('retry-turn').click();
  await expect(page.getByTestId('mission')).toBeVisible();
  // The shot comes first, and Escape leaves it.
  await page.waitForFunction(() => window.__AW__.campaign!.director!.shot);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('countdown')).toContainText('下一波衝擊');
  await layoutIsSound(page);
});

for (const id of Object.keys(PLANS).slice(1)) test(`everything of ${id} fits on a small window`, async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await open(page, `debug&campaign=${id}`);
  await expect(page.getByTestId('talk-next')).toBeInViewport();
  await layoutIsSound(page);
  await page.getByTestId('talk-skip').click();
  await expect(page.getByTestId('launch')).toBeInViewport();
  await layoutIsSound(page);
  await page.getByTestId('launch').click();
  await expect(page.getByTestId('mission')).toBeInViewport();
  await layoutIsSound(page);
  await shot(page, `k2-small-${id}`);
});
