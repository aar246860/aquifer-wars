import { expect, type Page } from '@playwright/test';
import { takeOver, until } from './arcDrive';
import { layoutIsSound, open, raised, test } from './helpers';

/** The campaign of the basin council in the browser: both routes from the first letter to the ending on one save, and the hands of a player. */
const shot = (page: Page, name: string) => page.screenshot({ path: `artifacts/screenshots/arc-${name}.png` });
const memory = (page: Page) => page.evaluate(() => (window.__AW__.campaign!.view() as unknown as { arc: { memory: Record<string, unknown> } }).arc.memory);
const DESK = { width: 1440, height: 900 }, PHONE = { width: 844, height: 390 };

/** The letter is signed, the talk skipped, the mission begun. */
async function launch(page: Page, sign = 0): Promise<void> {
  await page.getByTestId(`sign-${sign}`).click();
  if (sign === 1) await expect(page.getByTestId('letter-reply')).not.toBeEmpty();
  await page.getByTestId('letter-on').click();
  await page.getByTestId('talk-skip').click();
  await page.getByTestId('launch').click();
  await expect(page.getByTestId('mission')).toBeVisible();
  await raised(page);
}
/** After the battle: skips the talk, gives an answer, and stands on the closing page. */
async function evening(page: Page, answer = 0): Promise<void> {
  await expect(page.getByTestId('talk')).toBeVisible({ timeout: 40_000 });
  await page.getByTestId('talk-skip').click();
  for (let i = 0; i < 40 && await page.getByTestId('talk').count(); i++) {
    const asked = page.getByTestId(`answer-${answer}`);
    if (await asked.count()) await asked.click(); else await page.keyboard.press('Space');
  }
  await expect(page.getByTestId('mission-won')).toBeVisible();
}
const look = (page: Page, tx: number, ty: number) => page.evaluate(([x, y]) => window.__AW__.centerOn(x * 32, y * 32), [tx, ty] as const);
const council = (page: Page) => page.getByTestId('council');

test('route B: the post, three recordings, the light sent back, the books opened', async ({ page }) => {
  test.setTimeout(900_000);
  await page.setViewportSize(DESK);
  await open(page);
  const six = '{"won":["ideal"],"level":"easy","turned":[],"choices":{"report":"honest"}}';
  await page.evaluate((s) => localStorage.setItem('aquifer-wars/campaign/1', s), six);
  await page.getByTestId('campaign').click();
  await page.getByTestId('open-arc').click();
  await expect(page.getByTestId('arc-menu')).toBeVisible();
  await expect(page.getByTestId('play-exemption')).toHaveCount(0);
  await layoutIsSound(page);
  await page.getByTestId('play-levy').click();
  await layoutIsSound(page);
  await shot(page, '1-letter');
  await launch(page, 1);
  await takeOver(page, 'levyPlan(true)');
  await until(page, 'd.now > 8');
  // Everybody pays nothing, and one pays.
  await expect(page.getByTestId('station-main')).toContainText('15%');
  for (const id of ['north', 'marsh', 'fan', 'gravel', 'seven']) await expect(page.getByTestId(`station-${id}`)).toContainText('0%');
  await layoutIsSound(page);
  await until(page, "s.chart.in('running.exchange.vacant')");
  await look(page, 12, 36);
  await expect(council(page)).toContainText('負責人已核准離線休假');
  await expect(page.getByTestId('alert')).toContainText('巡檢站沒人');
  await shot(page, '1-vacant');
  expect(await until(page, 'false')).toMatch(/^won/);
  await evening(page);
  expect(await memory(page)).toMatchObject({ registry_access: true, objections: 1 });
  await layoutIsSound(page);
  await page.getByTestId('next-chapter').click();

  await launch(page);
  await takeOver(page, 'exemptionPlan()');
  await until(page, "s.chart.in('running.tap.recording') && d.now > 30");
  await look(page, 44, 10);
  await expect(page.getByTestId('station-seven')).toContainText('籌備中');
  await layoutIsSound(page);
  await shot(page, '2-tap');
  expect(await until(page, 'false')).toMatch(/^won/);
  await evening(page);
  expect(await memory(page)).toMatchObject({ audit_logs_collected: 3 });
  await page.getByTestId('next-chapter').click();

  await launch(page);
  await takeOver(page, 'boomerangPlan()');
  await until(page, 'v.marks.length > 0');
  await look(page, 24, 12);
  await expect(page.getByTestId('council-marks').locator('li').first()).toBeVisible();
  await shot(page, '3-sweep');
  await until(page, "s.chart.in('running.audit.halted')");
  await look(page, 28, 20);
  await expect(council(page)).toContainText('[系統仲裁：既往不咎，異常已自動歸檔]');
  await expect(council(page)).toHaveAttribute('data-tone', 'ruling');
  await layoutIsSound(page);
  await shot(page, '3-ruling');
  expect(await until(page, 'false')).toMatch(/^won/);
  await evening(page);
  expect(await memory(page)).toMatchObject({ boomerang_triggered: true });
  await page.getByTestId('next-chapter').click();

  // The save is what counts: the page is loaded again before the last chapter.
  await open(page, 'debug&arc=backbone');
  await launch(page);
  await takeOver(page, 'backbonePlan({ publish: true })');
  await until(page, "s.chart.in('running.story.courtesy') && d.now > 26");
  await expect(council(page)).toHaveAttribute('data-tone', 'green');
  await shot(page, '4-green');
  await until(page, "s.chart.in('running.story.redline') && d.now > 36");
  await look(page, 24, 24);
  await expect(council(page)).toHaveAttribute('data-tone', 'red');
  await expect(page.getByTestId('station-main')).toContainText('300%');
  await expect(page.getByTestId('station-seven')).toHaveText(/0$/);
  await layoutIsSound(page);
  await shot(page, '4-red');
  await until(page, "s.chart.in('running.story.recast')");
  await expect(council(page)).toHaveAttribute('data-tone', 'cut');
  await expect(page.getByTestId('station-seven')).not.toHaveText(/\D0%?$/);
  expect(await until(page, 'false')).toMatch(/^won/);
  await expect(page.getByTestId('mission-won')).toHaveAttribute('data-ending', 'b', { timeout: 40_000 });
  await page.waitForTimeout(4500);
  await layoutIsSound(page);
  await shot(page, '4-ending-b');
  await page.getByTestId('campaign-on').click();
  await expect(page.getByTestId('ending-b')).toHaveClass(/got/);
  await page.getByTestId('arc-six').click();
  expect(await page.evaluate(() => localStorage.getItem('aquifer-wars/campaign/1'))).toBe(six);
});

test('route A: everything is carried, and the medal comes', async ({ page }) => {
  test.setTimeout(900_000);
  await page.setViewportSize(DESK);
  await open(page, 'debug&arc=levy');
  for (const [id, plan] of [['levy', 'levyPlan(true)'], ['exemption', 'exemptionPlan({ tap: false })'], ['boomerang', 'boomerangPlan({ dodge: true })']]) {
    await launch(page);
    await takeOver(page, plan);
    expect(await until(page, 'false'), id).toMatch(/^won/);
    await evening(page, 1);
    await page.getByTestId('next-chapter').click();
  }
  expect(await memory(page)).toMatchObject({ audit_logs_collected: 0, boomerang_triggered: false });
  await launch(page);
  await takeOver(page, 'backbonePlan({ publish: true })');
  await until(page, "s.chart.in('running.story.redline') && d.now > 60");
  // Nothing to publish: the lever is not there, and the clock says how long it lasts.
  await expect(page.locator('[data-testid^=lever-]')).toHaveCount(0);
  await expect(page.getByTestId('countdown')).toContainText('警報解除');
  expect(await until(page, 'false')).toMatch(/^won/);
  await expect(page.getByTestId('mission-won')).toHaveAttribute('data-ending', 'a', { timeout: 40_000 });
  await expect(page.getByTestId('medal')).toBeVisible();
  await page.waitForTimeout(4500);
  await layoutIsSound(page);
  await shot(page, '4-ending-a');
});

test('chapter 3 by hand: a tower is chosen and turned with the mouse, and the light follows', async ({ page }) => {
  await page.setViewportSize(DESK);
  await open(page, 'debug&arc=boomerang');
  await launch(page);
  await takeOver(page, '(() => undefined)');
  // Somebody stands beside the first tower, and it wakes up.
  const tower = await page.evaluate(() => {
    const g = window.__AW__, d = g.campaign!.director!, own = [...g.sim.units.values()].filter((u) => u.owner === 0 && u.type === 'theis'), at = d.play.beacons().filter((b) => b.kind === 'go')[0];
    for (const u of g.sim.units.values()) if (u.owner === 1) { u.x = 60 * 32; u.y = 44 * 32; }
    own.forEach((u, i) => { u.x = at.x + 24 * (i % 2); u.y = at.y + 40; });
    return { x: at.x, y: at.y };
  });
  await until(page, 'd.now > 7');
  await page.evaluate((t) => { const g = window.__AW__; g.centerOn(t.x + 60, t.y + 200); if (!g.getSnapshot().paused) g.togglePause(); }, tower);
  await page.evaluate(() => window.__AW__.togglePause());
  const place = (x: number, y: number) => page.evaluate(([a, b]) => { const g = window.__AW__; return { x: a - g.camX, y: b - g.camY + 40 }; }, [x, y] as const);
  const p = await place(tower.x, tower.y - 4), seven = await page.evaluate(() => { const b = [...window.__AW__.sim.buildings.values()].find((q) => q.type === 'thmFoundry')!; return { x: b.x, y: b.y }; }), q = await place(seven.x, seven.y - 120);
  // A box around everybody takes the people and leaves the tower: an order to them must not turn the light.
  await page.mouse.move(p.x - 70, p.y - 60); await page.mouse.down(); await page.mouse.move(p.x + 90, p.y + 90, { steps: 4 }); await page.mouse.up();
  const taken = await page.evaluate(() => { const g = window.__AW__ as unknown as { selection: Set<number>; sim: { units: Map<number, { type: string }> } }; return [...g.selection].map((id) => g.sim.units.get(id)?.type); });
  expect(taken).toContain('theis'); expect(taken).not.toContain('mirror');
  await page.mouse.click(p.x, p.y);
  await page.mouse.click(q.x, q.y, { button: 'right' });
  await until(page, 'd.now > 9');
  const aim = await page.evaluate(() => { const st = (window.__AW__.campaign!.director!.play as unknown as { stage: { chart: { moves: { event: string }[] } } }).stage; return st.chart.moves.map((m) => m.event); });
  expect(aim).toContain('TOWER_ON');
  expect(await page.evaluate((t) => [...window.__AW__.sim.units.values()].some((u) => u.type === 'mirror' && Math.hypot(u.x - t.x, u.y - t.y) < 6), tower)).toBe(true);
  await shot(page, '3-by-hand');
});

for (const [name, size, lang] of [['a small window', { width: 1024, height: 640 }, ''], ['a phone', PHONE, ''], ['English', { width: 1280, height: 720 }, '&lang=en']] as const) test.describe(name, () => {
  test.use(name === 'a phone' ? { viewport: PHONE, hasTouch: true, isMobile: true } : { viewport: size });
  for (const id of ['levy', 'exemption', 'boomerang', 'backbone']) test(`${id} fits: ${name}`, async ({ page }) => {
    await open(page, `debug&arc=${id}${lang}`);
    const fits = async (): Promise<void> => {
      const m = await page.evaluate(() => ({ w: document.documentElement.scrollWidth - innerWidth, cut: [...document.querySelectorAll<HTMLElement>('.sheet *, .letter *, .council *, .stations *, .mission *')].filter((e) => e.childElementCount === 0 && e.textContent && e.clientWidth > 1 && e.scrollWidth > e.clientWidth + 1).map((e) => `${e.className || e.tagName}: ${e.textContent}`), han: /[㐀-鿿]/.test([...document.querySelectorAll('.sheet, .letter, .council, .stations, .mission-panel, .radio')].map((e) => e.textContent).join('')) }));
      expect(m.w).toBeLessThanOrEqual(0);
      expect(m.cut).toEqual([]);
      if (lang) expect(m.han).toBe(false);
    };
    await expect(page.getByTestId('sign-1')).toBeInViewport();
    await fits();
    await page.getByTestId('sign-1').click();
    await expect(page.getByTestId('letter-on')).toBeInViewport();
    await page.getByTestId('letter-on').click();
    await expect(page.getByTestId('talk-next')).toBeInViewport();
    await fits();
    await page.getByTestId('talk-skip').click();
    await expect(page.getByTestId('launch')).toBeInViewport();
    await fits();
    await page.getByTestId('launch').click();
    await raised(page);
    await takeOver(page, '(() => undefined)');
    await until(page, id === 'backbone' ? "s.chart.in('running.story.redline') && d.now > 36" : 'd.now > 32');
    await expect(council(page)).toBeInViewport();
    await fits();
    await page.waitForTimeout(700);
    await shot(page, `fit-${name.replace(/^an? /, '').replace(' ', '-')}-${id}`);
  });
});
