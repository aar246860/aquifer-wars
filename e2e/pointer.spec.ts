import { expect, type Page } from '@playwright/test';
import { TOP, open, test } from './helpers';

const field = (page: Page) => page.getByTestId('field');
const shape = (page: Page) => field(page).getAttribute('data-cursor');
const drawn = (page: Page) => field(page).evaluate((e) => getComputedStyle(e).cursor);
/** Moves the pointer onto something without a click. */
async function over(page: Page, id: number): Promise<void> {
  const p = await page.evaluate(([i, top]) => { const g = window.__AW__, e = g.sim.entity(i) ?? g.sim.resources.get(i)!; return { x: e.x - g.camX, y: e.y - g.camY + top }; }, [id, TOP] as const);
  await page.mouse.move(p.x, p.y);
}
async function scene(page: Page) {
  await open(page, 'debug&seed=1&faction=analyticals&opponent=numerics');
  return page.evaluate(() => {
    const g = window.__AW__, { sim } = g, hall = [...sim.buildings.values()].find((b) => b.owner === 0)!, worker = [...sim.units.values()].find((u) => u.owner === 0)!;
    const foe = sim.spawnUnit(1, 'upwind', hall.x + 200, hall.y + 60);
    foe.holdFire = true;
    const well = [...sim.resources.values()].sort((a, b) => Math.hypot(a.x - hall.x, a.y - hall.y) - Math.hypot(b.x - hall.x, b.y - hall.y))[0];
    sim.players[0].data = 5000;
    g.centerOn(hall.x, hall.y);
    return { hall: hall.id, worker: worker.id, foe: foe.id, well: well.id };
  });
}

test('the pointer shows what a click would do, and a drag still boxes units', async ({ page }) => {
  const s = await scene(page);
  await page.mouse.move(900, 560);
  await expect.poll(() => shape(page)).toBe('default');
  await over(page, s.hall);
  await expect.poll(() => shape(page)).toBe('ally');
  expect(await drawn(page)).toMatch(/image-set\(.*ally.*\) 1 1, pointer|ally[^)]*"?\) 1 1, pointer/);
  await page.evaluate((id) => window.__AW__.select([id]), s.worker);
  await over(page, s.well);
  await expect.poll(() => shape(page)).toBe('move');
  await over(page, s.foe);
  await expect.poll(() => shape(page)).toBe('attack');
  expect(await drawn(page)).toMatch(/16 16, crosshair$/);
  await page.mouse.move(900, 560);
  await page.keyboard.press('a');
  await expect.poll(() => shape(page)).toBe('attack');
  await page.keyboard.press('Escape');
  await page.keyboard.press('m');
  await expect.poll(() => shape(page)).toBe('move');
  await page.keyboard.press('Escape');
  // Building: free ground, then the hall itself.
  await page.evaluate(() => window.__AW__.act({ a: 'place', type: 'boundary' }));
  await over(page, s.hall);
  await expect.poll(() => shape(page)).toBe('invalid');
  await page.evaluate((id) => { const g = window.__AW__, h = g.sim.entity(id)!; g.centerOn(h.x, h.y); }, s.hall);
  const free = await page.evaluate(([id, top]) => { const g = window.__AW__, h = g.sim.entity(id)!; return { x: h.x - g.camX, y: h.y - g.camY + top + 128 }; }, [s.hall, TOP] as const);
  await page.mouse.move(free.x, free.y);
  await expect.poll(() => shape(page)).toBe('ability');
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__AW__.select([]));
  const box = await page.evaluate((top) => { const g = window.__AW__, u = [...g.sim.units.values()].filter((v) => v.owner === 0); return { x0: Math.min(...u.map((v) => v.x)) - g.camX - 16, x1: Math.max(...u.map((v) => v.x)) - g.camX + 16, y0: Math.min(...u.map((v) => v.y)) - g.camY + top - 20, y1: Math.max(...u.map((v) => v.y)) - g.camY + top + 12 }; }, TOP);
  await page.mouse.move(box.x0, box.y0);
  await page.mouse.down();
  await page.mouse.move(box.x1, box.y1, { steps: 6 });
  await page.mouse.up();
  expect(await page.evaluate(() => window.__AW__.selection.size)).toBe(5);
});

test('whoever wants less motion keeps the pointers of the system', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const s = await scene(page);
  await over(page, s.hall);
  await expect.poll(() => shape(page)).toBe('ally');
  expect(await drawn(page)).toBe('pointer');
  expect(await page.evaluate(() => getComputedStyle(document.body).cursor)).toBe('auto');
});

test('the further files of the letters are fetched only when the two campaigns speak', async ({ page }) => {
  const fonts: string[] = [];
  page.on('request', (r) => { if (r.resourceType() === 'font') fonts.push(r.url().replace(/.*\/|\?.*/g, '')); });
  await open(page, 'debug&seed=1');
  await page.getByTestId('versus').click();
  await page.waitForTimeout(500);
  expect(fonts).toContain('aquifer-serif.woff2');
  expect(fonts).not.toContain('aquifer-sans-story.woff2');
  await open(page, 'debug&campaign=ideal');
  await expect.poll(() => fonts.includes('aquifer-sans-story.woff2')).toBe(true);
  expect(fonts).not.toContain('aquifer-serif-arc.woff2');
  await open(page, 'debug&arc=');
  await expect.poll(() => fonts.includes('aquifer-serif-arc.woff2')).toBe(true);
});
