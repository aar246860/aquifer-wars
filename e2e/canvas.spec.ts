import { expect, type Page } from '@playwright/test';
import { open, test, toVersus } from './helpers';

/** With AW_GPU=1 the browser of the tests has a real card. */
const GPU = !!process.env.AW_GPU;
interface Probe { blank: string[]; same: number; writes: number }
type Held = Window & { __PROBE__: Probe };

/** Notes every canvas that has been given a size and is still empty when its frame reaches the screen, and every size that was written again. */
const watch = (page: Page) => page.addInitScript(() => {
  const seen: Probe = { blank: [], same: 0, writes: 0 }, drawn = new Map<HTMLCanvasElement, boolean>(), channel = new MessageChannel();
  (window as unknown as Held).__PROBE__ = seen;
  for (const k of ['width', 'height'] as const) {
    const own = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, k)!;
    Object.defineProperty(HTMLCanvasElement.prototype, k, { ...own, set(this: HTMLCanvasElement, v: number) { if (this.isConnected) { seen.writes++; if (own.get!.call(this) === v) seen.same++; drawn.set(this, false); } own.set!.call(this, v); } });
  }
  const follow = (of: object, names: string[]): void => { for (const n of names) { const all = of as Record<string, (...a: unknown[]) => unknown>, real = all[n]; all[n] = function (this: { canvas: HTMLCanvasElement }, ...a) { if (drawn.has(this.canvas)) drawn.set(this.canvas, true); return real.apply(this, a); }; } };
  follow(CanvasRenderingContext2D.prototype, ['fillRect', 'drawImage', 'fill', 'stroke']);
  follow(WebGL2RenderingContext.prototype, ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']);
  // A message sent in a frame arrives after that frame has been painted.
  channel.port1.onmessage = () => { for (const [c, done] of drawn) { if (done || !c.isConnected) drawn.delete(c); else seen.blank.push(c.dataset.testid ?? c.className); } };
  const loop = (): void => { channel.port2.postMessage(0); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
});
const clear = (page: Page) => page.evaluate(() => { Object.assign((window as unknown as Held).__PROBE__, { blank: [], same: 0, writes: 0 }); });
const read = (page: Page) => page.evaluate(() => (window as unknown as Held).__PROBE__);
async function resize(page: Page, sizes: [number, number][]): Promise<Probe> {
  await clear(page);
  for (const [width, height] of sizes) { await page.setViewportSize({ width, height }); await page.waitForTimeout(350); }
  return read(page);
}
const WINDOWS: [number, number][] = [[1270, 800], [1260, 790], [1240, 770], [800, 1200], [1280, 800]];
/** The window goes to a display with more pixels: the page keeps its size. */
const denser = async (page: Page, k: number) => { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: k, mobile: false }); };
const wide = (page: Page, css: string) => page.locator(css).evaluate((c) => (c as HTMLCanvasElement).width);

test('the field is never empty after a change of size, and a second picture moves nothing on in the match', async ({ page }) => {
  await watch(page);
  await open(page, 'debug&seed=1&scenario=skirmish');
  await page.waitForTimeout(1000);
  const seen = await resize(page, WINDOWS);
  expect(seen.writes).toBeGreaterThan(5);
  expect(seen.blank).toEqual([]);
  // At once and in between two frames: nothing else can have run.
  const [before, after] = await page.evaluate(() => {
    const g = window.__AW__ as unknown as { sim: { tick: number; rng: { state: number } }; acc: number; freeze: number; last: number; frame: number; canvas: HTMLCanvasElement; fit(): void; renderer: { time: number } };
    const now = (): unknown => [g.sim.tick, g.sim.rng.state, g.acc, g.freeze, g.last, g.frame, g.renderer.time, JSON.stringify(g.sim, (_k, v: unknown) => (v instanceof Map ? [...v] : v instanceof Set ? [...v] : v))];
    const a = now(); g.canvas.width += 1; g.fit(); return [a, now()];
  });
  expect(after).toEqual(before);
  const mini = await wide(page, '[data-testid=minimap]');
  await denser(page, 2);
  await expect.poll(() => wide(page, '[data-testid=field]')).toBe(2560);
  expect([mini, await wide(page, '[data-testid=minimap]')]).toEqual([212, 424]);
});

test('the basin for four is never empty after a change of size, with its barrier up', async ({ page }) => {
  await watch(page);
  await page.goto('/?debug&seed=7&format=ffa&turbo=1&ceasefire=5');
  await page.waitForFunction(() => !!window.__AW__);
  await toVersus(page);
  await page.getByTestId('start').click();
  await page.waitForFunction(() => { const s = window.__AW__.getSnapshot(); return s.phase === 'playing' && !s.loading; }, undefined, { timeout: 60_000 });
  // While the card learns the lit picture, the page stands still and would sleep through every change of size.
  if (GPU) { await page.waitForFunction(() => !!(window.__AW__ as unknown as { renderer: { stage: unknown } }).renderer.stage, undefined, { timeout: 60_000 }); await page.waitForTimeout(9000); }
  await page.evaluate(() => { const g = window.__AW__; g.fastForward(24 * 24); g.centerOn(40 * 32, 30 * 32); });
  const seen = await resize(page, WINDOWS);
  expect(seen.writes).toBeGreaterThan(5);
  expect(seen.blank).toEqual([]);
  await clear(page);
  await denser(page, 2);
  await page.waitForTimeout(1000);
  expect((await read(page)).blank).toEqual([]);
});

test('the corridor is never empty: after a change of size, when it gets coarser, and on a denser display', async ({ page }) => {
  await watch(page);
  await page.goto('/?corridor&debug&picks=eos,zhou,lin,null,pinn,mist');
  await page.waitForFunction(() => ((window as unknown as { __CORRIDOR__?: { frames: number } }).__CORRIDOR__?.frames ?? 0) > 95, null, { timeout: 110_000 });
  // The size is what this is about, not how fast the machine of the test is.
  await page.evaluate(() => { const m = (window as unknown as { __CORRIDOR__: { steady: boolean; quality: number; fit(): void } }).__CORRIDOR__; m.steady = true; m.quality = 1; m.fit(); });
  const seen = await resize(page, WINDOWS);
  expect(seen.writes).toBeGreaterThan(5);
  expect(seen.blank).toEqual([]);
  await denser(page, 2);
  await expect.poll(() => wide(page, '.cw-field canvas'), { timeout: 40_000 }).toBe(2080);
  // Pictures that take longer than a fifth of a second do not count as slow, so without a card it stays as it is.
  if (!GPU) return;
  await clear(page);
  await page.evaluate(() => { Object.assign((window as unknown as { __CORRIDOR__: object }).__CORRIDOR__, { steady: false, sum: 60 * 25, count: 59 }); });
  await expect.poll(() => wide(page, '.cw-field canvas')).toBeLessThan(2080);
  await page.evaluate(() => { Object.assign((window as unknown as { __CORRIDOR__: object }).__CORRIDOR__, { steady: true }); });
  await page.waitForTimeout(300);
  expect((await read(page)).blank).toEqual([]);
});

test('the choice of sides is never empty either, and follows the display', async ({ page }) => {
  test.skip(!GPU, 'without a card there are only the still pictures');
  await watch(page);
  await open(page);
  await toVersus(page);
  await page.waitForFunction(() => window.__STAGE__, null, { timeout: 20_000 });
  await page.waitForTimeout(500);
  expect((await resize(page, WINDOWS)).blank.filter((c) => c === 'stage-live')).toEqual([]);
  await denser(page, 2);
  await expect.poll(() => wide(page, '.stage-live')).toBe(2560);
});
