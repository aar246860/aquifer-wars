import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { layoutIsSound, open, raised, shot, test, toVersus } from './helpers';

const WATCH = 'debug&mode=spectate&faction=analytical&opponent=numeric&physics=pde2d&seed=101';
const mode = (page: Page) => page.evaluate(() => window.__AW__.sim.physics.mode);
/** Mean blue less mean red of the ground beside the first hall, as it is on the screen: drawn or lit, the ground may lie on a canvas of its own. */
async function blue(page: Page): Promise<number> {
  const at = await page.evaluate(() => {
    const g = window.__AW__, h = [...g.sim.buildings.values()].find((b) => b.owner === 0)!, { scale } = (g as unknown as { view(): { scale: number } }).view(), box = document.querySelector('[data-testid=field]')!.getBoundingClientRect();
    return { x: box.left + ((h.x - g.camX) * scale) / devicePixelRatio + 70, y: box.top + ((h.y - g.camY) * scale) / devicePixelRatio + 20 };
  });
  await page.waitForTimeout(400);
  const png = (await page.screenshot({ clip: { ...at, width: 16, height: 16 } })).toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image(); img.src = `data:image/png;base64,${data}`; await img.decode();
    const g = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d')!; g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, img.width, img.height).data; let d = 0; for (let k = 0; k < px.length; k += 4) d += px[k + 2] - px[k];
    return d / (px.length / 4);
  }, png);
}

test('chosen on the stage: the match computes its water, and the other one does not', async ({ page }) => {
  await open(page, 'debug&seed=101');
  await toVersus(page);
  await expect(page.getByTestId('physics-legacy').locator('input')).toBeChecked();
  await page.getByTestId('physics-pde2d').click();
  await layoutIsSound(page);
  await shot(page, 'pde-versus');
  await page.getByTestId('start').click();
  await raised(page);
  expect(await mode(page)).toBe('pde2d');
  await expect(page.getByTestId('water-panel')).toBeVisible();
  await layoutIsSound(page);
  await page.evaluate(() => window.__AW__.changeSetup());
  await page.getByTestId('physics-legacy').click();
  await page.getByTestId('start').click();
  await raised(page);
  expect(await mode(page)).toBe('legacy');
  await expect(page.getByTestId('water-panel')).toHaveCount(0);
});

for (const map of ['standard', 'river', 'fault']) {
  test(`a watched match on ${map}: figures in SI units, lines on the ground, and one key takes them away`, async ({ page }) => {
    await open(page, `${WATCH}&map=${map}`);
    expect(await mode(page)).toBe('pde2d');
    await page.evaluate(() => window.__AW__.fastForward(24 * 240));
    const read = async (id: string) => parseFloat((await page.getByTestId(`water-${id}`).innerText()).replace(/[<,\s]/g, ''));
    expect(await read('drawdown')).toBeGreaterThan(5);
    expect(await read('drawdown')).toBeLessThanOrEqual(20);
    expect(await read('rate')).toBeGreaterThan(5000);
    expect(await read('compaction')).toBeGreaterThan(1);
    expect(await read('error')).toBeLessThanOrEqual(0.0001);
    const on = await blue(page);
    await page.waitForTimeout(600);
    await shot(page, `pde-watch-${map}`);
    await page.keyboard.press('n');
    await expect(page.getByTestId('head-lines')).toHaveAttribute('aria-pressed', 'false');
    expect(on - await blue(page)).toBeGreaterThan(8);
    await page.getByTestId('head-lines').click();
    await expect(page.getByTestId('head-lines')).toHaveAttribute('aria-pressed', 'true');
  });
}

test('late in a match the ground has given way for good; the end offers the record as CSV and JSON', async ({ page }) => {
  await open(page, `${WATCH}&map=standard`);
  const sunk = await page.evaluate(() => {
    const g = window.__AW__;
    g.fastForward(24 * 540);
    const { sunk } = g.sim.physics.field!, wells = new Set(g.sim.wells.flatMap((w) => [w.ty * 64 + w.tx, w.ty * 64 + w.tx + 1])), k = sunk.findIndex((v, i) => v === 1 && !wells.has(i));
    if (k >= 0) g.centerOn((k % 64) * 40, Math.floor(k / 64) * 40);
    return sunk.reduce((a, v) => a + v, 0);
  });
  expect(sunk).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  await shot(page, 'pde-sunken');
  await page.evaluate(() => window.__AW__.fastForward(24 * 1500));
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('water')).toContainText('最大井內洩降');
  await expect(page.getByTestId('water')).toContainText('質量平衡誤差');
  await page.waitForTimeout(500);
  await shot(page, 'pde-result');
  const take = async (id: string) => { const [d] = await Promise.all([page.waitForEvent('download'), page.getByTestId(id).click()]); return { name: d.suggestedFilename(), text: readFileSync((await d.path())!, 'utf8') }; };
  const seconds = await page.evaluate(() => Math.floor(window.__AW__.sim.tick / 24)), csv = await take('export-csv'), json = await take('export-json');
  expect(csv.name).toBe('aquifer-wars-pde2d-standard-101.csv');
  expect(csv.text.trim().split('\n')).toHaveLength(seconds + 1);
  expect(csv.text).toContain('river_inflow_m3');
  expect(json.name).toBe('aquifer-wars-pde2d-standard-101.json');
  expect((JSON.parse(json.text) as { rows: unknown[] }).rows).toHaveLength(seconds);
});

test('tutorial and campaign keep the standard rules whatever the address says', async ({ page }) => {
  await open(page, 'debug&tutorial&physics=pde2d');
  expect(await mode(page)).toBe('legacy');
  await expect(page.getByTestId('water-panel')).toHaveCount(0);
  await page.goto('/?debug&campaign=ideal&physics=pde2d');
  await page.waitForFunction(() => !!window.__AW__);
  expect(await mode(page)).toBe('legacy');
});

test('a tick of the solver stays below two milliseconds in the browser', async ({ page }) => {
  await open(page, `${WATCH}&map=fault`);
  const ms = await page.evaluate(() => {
    const g = window.__AW__, solver = g.sim.physics.field!.solver, took: number[] = [], own = solver.step.bind(solver);
    solver.step = () => { const t = performance.now(); own(); took.push(performance.now() - t); };
    g.fastForward(24 * 300);
    took.sort((a, b) => a - b);
    return { mean: took.reduce((a, b) => a + b, 0) / took.length, p99: took[Math.floor(took.length * 0.99)], n: took.length };
  });
  console.log(`solver in Chromium: mean ${ms.mean.toFixed(3)} ms, P99 ${ms.p99.toFixed(3)} ms, ${ms.n} ticks`);
  expect(ms.mean).toBeLessThan(2);
});
