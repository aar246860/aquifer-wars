import { expect, type Page } from '@playwright/test';
import { open, shot, test } from './helpers';

interface Inner { feel: { picks: Map<number, number>; strikes: Map<number, number>; pings: { x: number; y: number; kind: string; t: number }[] }; view(): { boxed?: Set<number>; hover: number }; step(): void; freeze: number }

/** Six fighters and one enemy beside the hall, and a match that stands still so that everything can be aimed at. */
async function field(page: Page) {
  await open(page, 'debug&seed=5&faction=numerics&opponent=analyticals&map=standard');
  await page.waitForTimeout(500);
  return page.evaluate(async () => {
    const g = window.__AW__, s = g.sim, hall = [...s.buildings.values()].find((b) => b.owner === 0)!;
    for (const u of s.units.values()) if (u.owner === 0) { u.orders.length = 0; u.y = u.py = hall.y + 260; }
    const own = [0, 1, 2, 3, 4, 5].map((i) => s.spawnUnit(0, 'upwind', hall.x + 110 + (i % 3) * 56, hall.y - 20 + Math.floor(i / 3) * 60)), foe = s.spawnUnit(1, 'theis', hall.x + 250, hall.y + 10);
    s.step(); s.step();
    (g as unknown as Inner).step = () => {};
    g.centerOn(hall.x + 170, hall.y + 30);
    const taps: string[] = [], tap = g.audio.tap.bind(g.audio);
    g.audio.tap = (w) => { taps.push(w); tap(w); };
    Object.assign(window, { taps });
    await new Promise((r) => setTimeout(r, 200));
    const at = (e: { x: number; y: number }) => { const r = document.querySelector('[data-testid=field]')!.getBoundingClientRect(); return { x: r.left + (e.x - g.camX) * g.camera.zoom, y: r.top + (e.y - g.camY) * g.camera.zoom }; };
    const well = [...s.resources.values()].filter((k) => k.res === 'data').sort((a, b) => Math.hypot(a.x - hall.x, a.y - hall.y) - Math.hypot(b.x - hall.x, b.y - hall.y)).find((k) => at(k).x > 30 && at(k).y > 60 && at(k).y < 560)!;
    return { own: own.map((u) => ({ id: u.id, ...at(u) })), foe: { id: foe.id, ...at(foe) }, hall: { id: hall.id, ...at(hall) }, well: { id: well.id, ...at(well) } };
  });
}
const inner = <T>(page: Page, read: (g: Inner) => T): Promise<T> => page.evaluate(`(${read.toString()})(window.__AW__)`) as Promise<T>;
const hover = (page: Page) => inner(page, (g) => g.view().hover);
const taps = (page: Page) => page.evaluate(() => (window as unknown as { taps: string[] }).taps.splice(0));

test('units, buildings and wells answer the pointer before the click', async ({ page }) => {
  const f = await field(page);
  for (const e of [f.own[1], f.foe, f.hall, f.well]) {
    await page.mouse.move(e.x, e.y);
    await expect.poll(() => hover(page)).toBe(e.id);
  }
  await page.mouse.move(f.foe.x + 60, f.foe.y - 90);
  await expect.poll(() => hover(page)).toBe(0);
});

test('a box shows whom it will take while the button is still down, and takes just those', async ({ page }) => {
  const f = await field(page), boxed = () => inner(page, (g) => [...(g.view().boxed ?? [])]);
  await page.mouse.move(f.own[0].x - 26, f.own[0].y - 40);
  await page.mouse.down();
  await page.mouse.move(f.own[0].x - 23, f.own[0].y - 38);
  expect(await boxed()).toEqual([]);
  await page.mouse.move(f.own[1].x + 20, f.own[1].y + 20, { steps: 3 });
  expect(await boxed()).toEqual([f.own[0].id, f.own[1].id]);
  await page.mouse.move(f.foe.x + 40, f.own[5].y + 20, { steps: 3 });
  const all = await boxed();
  expect(all).toEqual(f.own.map((u) => u.id));
  expect(await page.evaluate(() => window.__AW__.selection.size)).toBe(0);
  expect(await taps(page)).toEqual([]);
  await shot(page, 'feel-box');
  await page.mouse.up();
  expect(await page.evaluate(() => [...window.__AW__.selection])).toEqual(all);
  expect(await boxed()).toEqual([]);
  expect(await taps(page)).toEqual(['pick']);
});

test('a click locks the ring at once, during a freeze of the picture too; orders answer on the ground or around the target', async ({ page }) => {
  const f = await field(page);
  // The answer is there when the handler of the click returns, and it runs on while a heavy blow holds the picture.
  await page.evaluate(() => { (window.__AW__ as unknown as Inner).freeze = 5; });
  await page.mouse.click(f.own[2].x, f.own[2].y);
  expect(await page.evaluate(() => [...window.__AW__.selection])).toEqual([f.own[2].id]);
  await expect.poll(() => inner(page, (g) => g.feel.picks.size)).toBe(0);
  expect(await inner(page, (g) => g.freeze)).toBeGreaterThan(2);
  const first = await page.evaluate(({ x, y }) => {
    const c = document.querySelector('[data-testid=field]')!, g = window.__AW__ as unknown as Inner;
    const press = (button: number) => { c.dispatchEvent(new MouseEvent('mousedown', { button, clientX: x, clientY: y, bubbles: true })); window.dispatchEvent(new MouseEvent('mouseup', { button, clientX: x, clientY: y })); };
    press(0);
    return [...g.feel.picks.entries()];
  }, f.own[0]);
  expect(first).toEqual([[f.own[0].id, -1]]);
  await taps(page);

  await page.mouse.click(f.foe.x, f.foe.y - 140, { button: 'right' });
  await page.mouse.click(f.foe.x, f.foe.y - 140, { button: 'right' });
  expect(await taps(page)).toEqual(['order', 'order']);
  await expect.poll(() => inner(page, (g) => g.feel.pings.length)).toBe(0);

  // Read in the same turn as the event: a quarter of a second is short for a test.
  const order = (at: { x: number; y: number }, key = '') => page.evaluate(({ at: { x, y }, key: k }) => {
    const c = document.querySelector('[data-testid=field]')!, g = window.__AW__ as unknown as Inner, to = { clientX: x, clientY: y, bubbles: true };
    g.feel.pings.length = 0; g.feel.strikes.clear();
    if (k) window.dispatchEvent(new KeyboardEvent('keydown', { code: k }));
    c.dispatchEvent(new MouseEvent('mousedown', { button: k ? 0 : 2, ...to }));
    return { pings: g.feel.pings.map((p) => p.kind), strikes: [...g.feel.strikes.keys()] };
  }, { at, key });
  const open_ = { x: f.foe.x, y: f.foe.y - 140 };
  expect(await order(open_)).toEqual({ pings: ['move'], strikes: [] });
  expect(await order(f.foe)).toEqual({ pings: [], strikes: [f.foe.id] });
  expect(await order(f.foe, 'KeyA')).toEqual({ pings: [], strikes: [f.foe.id] });
  expect(await order(open_, 'KeyA')).toEqual({ pings: ['attack'], strikes: [] });
  await page.evaluate(() => { const g = window.__AW__; g.select([[...g.sim.units.values()].find((u) => u.owner === 0 && u.type === 'rover')!.id]); });
  expect(await order(f.well)).toEqual({ pings: ['gather'], strikes: [] });
});

test('a well that is looked at keeps a ring, and everybody selected shows a full bar', async ({ page }) => {
  const f = await field(page);
  await page.mouse.click(f.well.x, f.well.y);
  expect(await page.evaluate(() => (window.__AW__ as unknown as { view(): { resource: number } }).view().resource)).toBe(f.well.id);
  const bars = await page.evaluate((ids) => {
    const g = window.__AW__ as unknown as { renderer: { bars(...a: unknown[]): unknown[] }; sim: { units: Map<number, { x: number; y: number; hp: number; maxHp: number; heat: number }> }; view(): object; select(i: number[]): void }, c = document.createElement('canvas').getContext('2d'), units = ids.map((i) => g.sim.units.get(i)!);
    // A soldier without a scratch only has the thin line of the side. Whoever has been hit or has fired shows a bar without being selected.
    for (const u of units) { u.hp = u.maxHp; u.heat = 0; }
    const count = () => g.renderer.bars(c, g.sim, { ...g.view(), hover: 0 }, units, [], (k: { x: number }) => k.x, (k: { y: number }) => k.y).filter((r) => (r as { h: number }).h > 4).length;
    g.select([]); const none = count(); g.select(ids);
    return [none, count()];
  }, f.own.map((u) => u.id));
  expect(bars).toEqual([0, 6]);
});
