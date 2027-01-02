import { expect } from '@playwright/test';
import { open, test } from './helpers';

const fight = 'debug&seed=7&faction=analyticals&opponent=numerics&stage2=force', masks = /_mask(-[\w-]+)?\.avif/;
const level = (): number => (window.__AW__ as unknown as { stage: { compositor: { level: number } } }).stage.compositor.level;
/** The same moment again, as a picture of 96 by 60. */
const look = (): number[] => {
  const g = window.__AW__ as unknown as { renderer: { render: (...a: unknown[]) => void }; g: unknown; sim: unknown; view: () => unknown; fx: unknown; stage: { canvas: HTMLCanvasElement } };
  g.renderer.render(g.g, g.sim, g.view(), g.fx, 1, 0);
  const c = Object.assign(document.createElement('canvas'), { width: 96, height: 60 }), q = c.getContext('2d')!; q.drawImage(g.stage.canvas, 0, 0, 96, 60); return [...q.getImageData(0, 0, 96, 60).data];
};
const apart = (a: number[], b: number[]): number => a.reduce((n, v, i) => n + (Math.abs(v - b[i]) > 2 ? 1 : 0), 0);

test('metal: one press in the pause menu brings the finish from before and back, and the next match remembers it', async ({ page }) => {
  await open(page, fight);
  await expect(page.getByTestId('stage2')).toBeAttached({ timeout: 60_000 });
  await expect.poll(() => page.evaluate(level)).toBe(2);
  await page.keyboard.press('F10');
  const button = page.getByTestId('metal');
  await expect(button).toHaveText('金屬材質：精細');
  const worn = await page.evaluate(look), again = await page.evaluate(look);
  await button.click();
  await expect(button).toHaveText('金屬材質：原版');
  expect(await page.evaluate(level)).toBe(0);
  const plain = await page.evaluate(look);
  expect(apart(worn, again)).toBe(0);
  expect(apart(worn, plain)).toBeGreaterThan(40);
  await button.click();
  expect(await page.evaluate(level)).toBe(2);
  expect(apart(worn, await page.evaluate(look))).toBe(0);
  await button.click();
  await open(page, fight);
  await expect(page.getByTestId('stage2')).toBeAttached({ timeout: 60_000 });
  expect(await page.evaluate(level)).toBe(0);
});

test('metal: a light device goes without the extra pictures, and gets them when it asks for more', async ({ page }) => {
  const asked: string[] = []; page.on('request', (r) => { if (masks.test(r.url()) && !/[?&]url/.test(r.url())) asked.push(r.url()); });
  await page.addInitScript(() => { if (!sessionStorage.getItem('set')) { sessionStorage.setItem('set', '1'); localStorage.setItem('aquifer_wars_quality_v1', 'light'); } });
  await open(page, fight);
  await expect(page.getByTestId('stage2')).toBeAttached({ timeout: 60_000 });
  expect(await page.evaluate(level)).toBe(1);
  expect(asked).toEqual([]);
  await page.evaluate(() => window.__AW__.toggleQuality());
  await expect.poll(() => page.evaluate(level), { timeout: 30_000 }).toBe(2);
  expect(asked).toHaveLength(3);
  const held = await page.evaluate(() => (window.__AW__ as unknown as { stage: { compositor: { bytes: number } } }).stage.compositor.bytes);
  await page.evaluate(() => window.__AW__.toggleQuality());
  await expect.poll(() => page.evaluate(level)).toBe(1);
  await expect.poll(() => page.evaluate(() => (window.__AW__ as unknown as { stage: { compositor: { bytes: number } } }).stage.compositor.bytes), { timeout: 30_000 }).toBeLessThan(held);
});

test('metal: when the extra pictures cannot be had, the match goes on with the simpler finish', async ({ page }) => {
  await page.route((url) => masks.test(url.pathname) && !url.searchParams.has('url'), (r) => r.fulfill({ status: 200, contentType: 'text/plain', body: 'no picture' }));
  await open(page, fight);
  await expect(page.getByTestId('stage2')).toBeAttached({ timeout: 60_000 });
  expect(await page.evaluate(level)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__AW__.sim.tick)).toBeGreaterThan(10);
});

type Inner = { spare(ms: number): void; canvas: HTMLCanvasElement; getSnapshot(): { metal: string } };
const run = (ms: number[], times: number) => { const g = window.__AW__ as unknown as Inner; for (let i = 0; i < times; i++) g.spare(ms[i % ms.length]); return g.getSnapshot().metal; };
/** Only the pictures of the test count: the real ones, which a busy machine delays, stand still meanwhile. */
const still = (page: import('@playwright/test').Page, on: boolean) => page.evaluate((v) => { const g = window.__AW__ as unknown as { tickFrame?: () => void }; if (v) g.tickFrame = () => undefined; else delete g.tickFrame; }, on);
const feed = (page: import('@playwright/test').Page, ms: number[], times: number) => page.evaluate(([a, b, f]) => (new Function(`return (${f})`)() as typeof run)(a as number[], b as number), [ms, times, run.toString()] as const);

test('metal: a machine that cannot keep up steps down by itself, says so, and the next match begins whole', async ({ page }) => {
  await open(page, fight);
  await expect(page.getByTestId('stage2')).toBeAttached({ timeout: 60_000 });
  await expect.poll(() => page.evaluate(level)).toBe(2);
  const before = await page.evaluate(() => { const { canvas: c } = window.__AW__ as unknown as Inner; return [c.width, c.height]; });
  await expect.poll(() => page.evaluate(() => (window.__AW__ as unknown as Inner).getSnapshot().metal)).toBe('whole');
  await still(page, true);
  // One bad moment is not enough.
  expect(await feed(page, [14, 40], 120)).toBe('whole'); await feed(page, [16.7], 200);
  expect(await page.evaluate(level)).toBe(2);
  expect(await feed(page, [14, 40], 320)).toBe('eased');
  expect(await page.evaluate(level)).toBe(1);
  await feed(page, [14, 40], 400);
  expect(await page.evaluate(level)).toBe(0);
  expect(await page.evaluate(() => { const { canvas: c } = window.__AW__ as unknown as Inner; return [c.width, c.height]; })).toEqual(before);
  await still(page, false);
  await page.keyboard.press('F10');
  await expect(page.getByTestId('metal')).toHaveText('金屬材質：自動精簡');
  await page.evaluate(() => window.__AW__.restart());
  await expect(page.getByTestId('stage2')).toBeAttached({ timeout: 60_000 });
  await expect.poll(() => page.evaluate(level), { timeout: 30_000 }).toBe(2);
});

test('metal: a display held to 30 pictures a second keeps its finish', async ({ page }) => {
  await open(page, fight);
  await expect(page.getByTestId('stage2')).toBeAttached({ timeout: 60_000 });
  await expect.poll(() => page.evaluate(level)).toBe(2);
  await still(page, true);
  await feed(page, [33.3, 33.4], 1200);
  expect(await page.evaluate(level)).toBe(2);
});

test('metal: a card without room for the extra pictures only costs the match these', async ({ page }) => {
  await page.addInitScript(() => {
    const p = WebGL2RenderingContext.prototype, store = p.texStorage3D, ask = p.getError; let full = false;
    p.texStorage3D = function (...a) { if (a[1] === 3 && a[2] === this.RGB565) { full = true; return; } store.apply(this, a); };
    p.getError = function () { if (full) { full = false; return this.OUT_OF_MEMORY; } return ask.call(this); };
  });
  await open(page, fight);
  await expect(page.getByTestId('stage2')).toBeAttached({ timeout: 60_000 });
  expect(await page.evaluate(level)).toBe(1);
});

test('metal: the corridor has the same button, loads its picture only when it is wanted, and keeps the choice', async ({ page }) => {
  test.slow();
  const asked: string[] = []; page.on('request', (r) => { if (/field_mask/.test(r.url()) && !/[?&]url/.test(r.url())) asked.push(r.url()); });
  await page.addInitScript(() => { localStorage.setItem('aquifer_wars_metal_v1', 'plain'); });
  await page.goto('/?corridor&debug&unlock&picks=eos,zhou,mesh,null,pinn,mist');
  type Hall = { __CORRIDOR__?: { frames: number; look: string; stage: { level: number; finest: number } } };
  await page.waitForFunction(() => ((window as unknown as Hall).__CORRIDOR__?.frames ?? 0) > 3, undefined, { timeout: 90_000 });
  const at = () => page.evaluate(() => (window as unknown as Hall).__CORRIDOR__!.stage.level);
  await page.evaluate(() => { (window as unknown as Hall).__CORRIDOR__!.look = 'high'; });
  expect(await at()).toBe(0); expect(asked).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('metal')).toHaveText('金屬材質：原版');
  await page.getByTestId('metal').click();
  await expect(page.getByTestId('metal')).toHaveText('金屬材質：精細');
  await expect.poll(at, { timeout: 30_000 }).toBe(2);
  expect(asked).toHaveLength(1);
  await page.evaluate(() => { (window as unknown as Hall).__CORRIDOR__!.look = 'mid'; });
  await expect.poll(at).toBe(1);
});

test.describe('in the hands', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  test('metal: a phone never loads the extra pictures, not even at high quality', async ({ page }) => {
    const asked: string[] = []; page.on('request', (r) => { if (masks.test(r.url()) && !/[?&]url/.test(r.url())) asked.push(r.url()); });
    await open(page, fight);
    await expect(page.getByTestId('stage2')).toBeAttached({ timeout: 60_000 });
    expect(await page.evaluate(level)).toBe(1);
    await page.evaluate(() => window.__AW__.toggleQuality());
    await page.waitForTimeout(1500);
    expect(await page.evaluate(level)).toBe(1); expect(asked).toEqual([]);
  });
});
