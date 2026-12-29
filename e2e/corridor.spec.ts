import { expect, type Page } from '@playwright/test';
import type { Match } from '../src/modes/corridor/match';
import { open, shot, test } from './helpers';

type Held = Window & { __CORRIDOR__?: Match };
const PICKS = 'picks=eos,zhou,lin,null,pinn,mist';
const running = (page: Page) => page.waitForFunction(() => ((window as Held).__CORRIDOR__?.frames ?? 0) > 5, null, { timeout: 90_000 });
const enter = async (page: Page, more = ''): Promise<void> => { await page.goto(`/?corridor&debug&${PICKS}${more}`); await running(page); };
const me = (page: Page) => page.evaluate(() => { const m = (window as Held).__CORRIDOR__!, u = m.world.units[m.me]; return { x: u.x, y: u.y, cd: [...u.cd], level: u.level, slot: m.view.aim.slot, t: m.world.t }; });
/** Runs the match ahead with a computer player in the hero's place. */
const ahead = (page: Page, to: number) => page.evaluate((until) => { const m = (window as Held).__CORRIDOR__!, minds = m.minds as unknown as { human: number; step(): void }, own = minds.human; minds.human = -1; while (m.world.winner < 0 && m.world.t < until) { minds.step(); m.world.step(); } minds.human = own; }, to);

test('from the cover through a random draw into a match and back', async ({ page }) => {
  const away: string[] = []; page.on('request', (r) => { const u = new URL(r.url()); if (/^https?:$/.test(u.protocol) && u.hostname !== 'localhost') away.push(r.url()); });
  await open(page, 'debug'); await page.getByTestId('corridor').click();
  await expect(page.getByTestId('corridor-choose')).toBeVisible();
  const first = await page.getByTestId('corridor-hero').innerText();
  await page.getByTestId('redraw').click(); await expect(page.getByTestId('corridor-hero')).not.toHaveText(first);
  await page.getByTestId('redraw').click(); await expect(page.getByTestId('redraw')).toBeDisabled();
  const mate = await page.getByTestId('slot-1').locator('b').innerText(); await page.getByTestId('slot-1').click(); await expect(page.getByTestId('corridor-hero')).toHaveText(mate);
  await page.getByTestId('corridor-start').click(); await expect(page.getByTestId('corridor-play')).toHaveAttribute('data-ready', 'true', { timeout: 90_000 }); await expect(page.getByTestId('corridor-curtain')).toHaveCount(0);
  await shot(page, 'corridor-match');
  await page.keyboard.press('Escape'); await expect(page.getByTestId('corridor-paused')).toBeVisible();
  await page.getByTestId('corridor-resume').click(); await expect(page.getByTestId('corridor-paused')).toHaveCount(0);
  expect(away).toEqual([]);
});

test('free choice sets three heroes and keeps the secret of the campaign', async ({ page }) => {
  await page.goto('/?corridor&debug'); await page.getByTestId('way-free').click();
  for (const [slot, id] of [[0, 'mesh'], [1, 'tide'], [2, 'zhou']] as const) { await page.getByTestId(`slot-${slot}`).click(); await page.getByTestId(`hero-${id}`).click(); }
  await expect(page.getByTestId('slot-0')).toContainText('網格');
  await expect(page.getByTestId('hero-shen')).toBeDisabled(); expect(await page.locator('body').innerHTML()).not.toMatch(/沈知微|faces\/shen/);
  await page.goto('/?corridor&debug&unlock'); await page.getByTestId('way-free').click(); await expect(page.getByTestId('hero-shen')).toBeEnabled();
});

test('keys and mouse: walk, aim, call off, cast, take an upgrade', async ({ page }) => {
  await enter(page); const a = await me(page);
  await page.keyboard.down('d'); await expect.poll(async () => (await me(page)).x, { timeout: 20_000 }).toBeGreaterThan(a.x + 40); await page.keyboard.up('d');
  await page.mouse.move(900, 380); await page.keyboard.down('q'); await expect.poll(async () => (await me(page)).slot).toBe(0);
  await page.mouse.click(900, 380, { button: 'right' }); await expect.poll(async () => (await me(page)).slot).toBe(-1); await page.keyboard.up('q'); expect((await me(page)).cd[0]).toBe(0);
  await page.keyboard.down('q'); await expect.poll(async () => (await me(page)).slot).toBe(0); await page.keyboard.up('q'); await expect.poll(async () => (await me(page)).cd[0], { timeout: 10_000 }).toBeGreaterThan(0);
  // The third level brings the first cards.
  await page.evaluate(() => { const m = (window as Held).__CORRIDOR__!, u = m.world.units[m.me]; while (u.level < 3) m.world.learn(u, 40); });
  await expect(page.getByTestId('cards').locator('button')).toHaveCount(3); await page.waitForTimeout(400); await page.keyboard.press('2'); await expect(page.getByTestId('cards')).toHaveCount(0);
  expect(await page.evaluate(() => { const m = (window as Held).__CORRIDOR__!; return m.stage.error; })).toBe(0);
});

test('the picture comes back when the graphics card has let go of it', async ({ page }) => {
  await enter(page); const at = await page.evaluate(() => { const m = window.__CORRIDOR__!; m.stage.canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext(); return m.world.t; });
  await expect(page.getByTestId('corridor-paused')).toBeVisible(); await expect(page.getByRole('alert')).toHaveCount(0, { timeout: 60_000 });
  await page.getByTestId('corridor-resume').click(); await expect.poll(() => page.evaluate(() => window.__CORRIDOR__!.world.t), { timeout: 30_000 }).toBeGreaterThan(at + 0.3);
  expect(await page.evaluate(() => window.__CORRIDOR__!.stage.canvas.getContext('webgl2')!.isContextLost())).toBe(false);
});

test('a finished match shows its sums and starts again with the same teams', async ({ page }) => {
  await enter(page); await ahead(page, 1000);
  await expect(page.getByTestId('corridor-result')).toBeVisible({ timeout: 60_000 }); await expect(page.getByTestId('corridor-result').locator('tbody tr')).toHaveCount(6); await shot(page, 'corridor-result');
  await page.getByTestId('corridor-rematch').click(); await page.waitForFunction(() => { const m = (window as Held).__CORRIDOR__; return !!m && m.world.winner < 0 && m.frames > 5; }, null, { timeout: 90_000 });
});

test.describe('two thumbs', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  test('stick and skills work at the same time, every button is large enough, the field stays free', async ({ page }) => {
    await enter(page); const cdp = await page.context().newCDPSession(page), touch = (type: string, touchPoints: { id: number; x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints });
    const mid = async (id: string) => { const b = (await page.getByTestId(id).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const a = await me(page), left = { id: 1, x: 210, y: 250 };
    await touch('touchStart', [{ id: 1, x: 150, y: 250 }]); await touch('touchMove', [left]); await expect.poll(async () => (await me(page)).x, { timeout: 20_000 }).toBeGreaterThan(a.x + 30);
    const w = await mid('touch-W'); await touch('touchStart', [left, { id: 2, ...w }]); await touch('touchMove', [left, { id: 2, x: w.x - 30, y: w.y - 30 }]); await expect(page.getByTestId('cancel')).toBeVisible();
    const c = await mid('cancel'); await touch('touchMove', [left, { id: 2, ...c }]); await page.waitForTimeout(100); await touch('touchEnd', [{ id: 2, ...c }]); await page.waitForTimeout(400); expect((await me(page)).cd[1]).toBe(0);
    const q = await mid('touch-Q'); await touch('touchStart', [left, { id: 3, ...q }]); await touch('touchMove', [left, { id: 3, x: q.x - 40, y: q.y - 20 }]); await page.waitForTimeout(100); await touch('touchEnd', [{ id: 3, x: q.x - 40, y: q.y - 20 }]); await expect.poll(async () => (await me(page)).cd[0], { timeout: 10_000 }).toBeGreaterThan(0);
    await touch('touchEnd', [left]);
    for (const id of ['touch-attack', 'touch-Q', 'touch-W', 'touch-E', 'touch-R', 'corridor-pause']) { const b = (await page.getByTestId(id).boundingBox())!; expect(Math.min(b.width, b.height), id).toBeGreaterThanOrEqual(48); expect(b.x + b.width, id).toBeLessThanOrEqual(844); expect(b.y + b.height, id).toBeLessThanOrEqual(390); }
    const free = await page.evaluate(() => { const boxes = [...document.querySelectorAll('[data-testid^=touch-], [data-testid=corridor-pause], .cw-deck, .cw-top, .cw-score, .cw-side')].map((e) => e.getBoundingClientRect()); let n = 0, all = 0; for (let x = 2; x < innerWidth; x += 4) for (let y = 2; y < innerHeight; y += 4) { all++; if (!boxes.some((b) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom)) n++; } return n / all; });
    expect(free).toBeGreaterThan(0.7); await shot(page, 'corridor-thumbs');
  });
});
