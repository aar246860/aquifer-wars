import { expect } from '@playwright/test';
import { open, test } from './helpers';

const stage = 'debug&scenario=stage2-slice';

test('stage 2: the lit picture lies under the canvas, and clicks land where units stand', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await open(page, `${stage}&stage2=force`);
  await expect(page.getByTestId('stage2')).toBeAttached({ timeout: 40_000 });
  const spot = await page.evaluate(() => {
    const g = window.__AW__, c = document.querySelector<HTMLCanvasElement>('[data-testid=field]')!, s = document.querySelector<HTMLCanvasElement>('[data-testid=stage2]')!, r = c.getBoundingClientRect(), q = s.getBoundingClientRect();
    g.sim.step = () => { g.sim.events.length = 0; };
    const u = [...g.sim.units.values()].find((e) => e.type === 'theis')!;
    return { id: u.id, x: r.left + (u.x - g.camX) * g.camera.zoom, y: r.top + (u.y - g.camY) * g.camera.zoom, same: [r.left - q.left, r.top - q.top, r.width - q.width, r.height - q.height], before: s.nextElementSibling === c };
  });
  expect(spot.same).toEqual([0, 0, 0, 0]);
  expect(spot.before).toBe(true);
  await page.mouse.click(spot.x, spot.y);
  await expect.poll(() => page.evaluate(() => [...window.__AW__.selection])).toEqual([spot.id]);
  // Something is drawn, and more than one colour of it.
  const colors = await page.evaluate(() => {
    const g = window.__AW__ as unknown as { renderer: { render: (...a: unknown[]) => void }; g: unknown; sim: unknown; view: () => unknown; fx: unknown; stage: { canvas: HTMLCanvasElement } };
    g.renderer.render(g.g, g.sim, g.view(), g.fx, 1, 0);
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 32 }), q = c.getContext('2d')!; q.drawImage(g.stage.canvas, 0, 0, 64, 32);
    const d = q.getImageData(0, 0, 64, 32).data, seen = new Set<number>(); for (let i = 0; i < d.length; i += 4) seen.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4)); return seen.size;
  });
  expect(colors).toBeGreaterThan(12);
  expect(errors).toEqual([]);
});

test('stage 2: every match opens in the lit picture and loads only the factions that take part', async ({ page }) => {
  const loaded = new Set<string>(), errors: string[] = [];
  page.on('response', (r) => { if (/[?&]url/.test(r.url())) return; const m = r.url().match(/(common|analyticals|numerics|agents|stochastics)_diffuse/); if (m) loaded.add(m[1]); });
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page, 'debug&seed=7&faction=agents&opponent=stochastics&stage2=force');
  await expect(page.getByTestId('stage2')).toBeAttached({ timeout: 60_000 });
  expect([...loaded].sort()).toEqual(['agents', 'common', 'stochastics']);
  // Back to the menu it goes away, and the next match has its own: never two at a time.
  await expect.poll(() => page.evaluate(() => window.__AW__.sim.tick)).toBeGreaterThan(0);
  await page.getByTestId('stage2').evaluate((e) => { e.dataset.old = 'yes'; });
  await page.evaluate(() => window.__AW__.restart());
  await expect(page.locator('[data-old]')).toHaveCount(0);
  expect(await page.getByTestId('stage2').count()).toBeLessThan(2);
  await page.evaluate(() => window.__AW__.loadScenario('stochastics', 'stochastics'));
  await expect(page.getByTestId('stage2')).toHaveCount(1, { timeout: 60_000 });
  expect(errors).toEqual([]);
});

test('stage 2: switched off in the address, nothing of it is loaded', async ({ page }) => {
  let asked = 0; page.on('request', (r) => { if (/assets\/stage2\//.test(r.url())) asked++; });
  await open(page, `${stage}&stage2=off`);
  await expect.poll(() => page.evaluate(() => window.__AW__.sim.tick)).toBeGreaterThan(40);
  await expect(page.getByTestId('stage2')).toHaveCount(0);
  expect(asked).toBe(0);
});

test('stage 2: without WebGL2, or when it is lost, the drawn picture goes on', async ({ page }) => {
  await page.addInitScript(() => { const old = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) { return kind === 'webgl2' ? null : (old as (...a: unknown[]) => unknown).call(this, kind, ...rest); } as typeof old; });
  await open(page, `${stage}&stage2=force`);
  await page.waitForTimeout(2500);
  await expect(page.getByTestId('stage2')).toHaveCount(0);
  const middle = () => page.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>('[data-testid=field]')!; return [...c.getContext('2d')!.getImageData(c.width >> 1, c.height >> 1, 1, 1).data]; });
  expect((await middle())[3]).toBe(255);
  await expect.poll(() => page.evaluate(() => window.__AW__.sim.tick)).toBeGreaterThan(30);
});

test('stage 2: a lost context gives the old picture back', async ({ page }) => {
  await open(page, `${stage}&stage2=force`);
  await expect(page.getByTestId('stage2')).toBeAttached({ timeout: 40_000 });
  await page.evaluate(() => { document.querySelector<HTMLCanvasElement>('[data-testid=stage2]')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext(); });
  await expect(page.getByTestId('stage2')).toHaveCount(0);
  expect(await page.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>('[data-testid=field]')!; return c.getContext('2d')!.getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3]; })).toBe(255);
});

test('stage 2: whoever asks for less motion gets no shaking and no bending', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, `${stage}&stage2=force`);
  await expect(page.getByTestId('stage2')).toBeAttached({ timeout: 40_000 });
  const most = await page.evaluate(async () => {
    const g = window.__AW__ as unknown as { stage: { offset: [number, number] }; sim: { tick: number }; fx: { shake: number } }; let most = 0;
    const until = performance.now() + 4000; while (performance.now() < until) { most = Math.max(most, Math.abs(g.stage.offset[0]), Math.abs(g.stage.offset[1]), g.fx.shake); await new Promise((d) => requestAnimationFrame(d)); }
    return most;
  });
  expect(most).toBe(0);
});
