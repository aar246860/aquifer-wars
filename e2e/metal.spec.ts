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
  await page.keyboard.press('Escape');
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
  await expect.poll(() => page.evaluate(() => (window.__AW__ as unknown as { stage: { compositor: { bytes: number } } }).stage.compositor.bytes)).toBeLessThan(held);
});

test('metal: when the extra pictures cannot be had, the match goes on with the simpler finish', async ({ page }) => {
  await page.route((url) => masks.test(url.pathname) && !url.searchParams.has('url'), (r) => r.fulfill({ status: 200, contentType: 'text/plain', body: 'no picture' }));
  await open(page, fight);
  await expect(page.getByTestId('stage2')).toBeAttached({ timeout: 60_000 });
  expect(await page.evaluate(level)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__AW__.sim.tick)).toBeGreaterThan(10);
});

test('metal: a machine that cannot keep up steps down by itself, once, without another picture size', async ({ page }) => {
  await open(page, fight);
  await expect(page.getByTestId('stage2')).toBeAttached({ timeout: 60_000 });
  await expect.poll(() => page.evaluate(level)).toBe(2);
  const sizes = await page.evaluate(() => {
    const g = window.__AW__ as unknown as { spare(ms: number): void; canvas: HTMLCanvasElement }, was = [g.canvas.width, g.canvas.height];
    for (let i = 0; i < 400; i++) g.spare(40);
    return [was, [g.canvas.width, g.canvas.height]];
  });
  expect(sizes[1]).toEqual(sizes[0]);
  expect(await page.evaluate(level)).toBe(1);
});
