import { expect, type Page } from '@playwright/test';
import { TOP, layoutIsSound, open, shot, test, toVersus, raised } from './helpers';

/** A match without an opponent, looking at the middle of the map. */
async function look(page: Page, x = 1000, y = 750, query = 'debug&faction=numerics&seed=3'): Promise<void> {
  await open(page, query);
  await page.evaluate(([x, y]) => { const g = window.__AW__; (g as unknown as { ai: null }).ai = null; g.centerOn(x, y); }, [x, y]);
}
/** What lies under a point of the window, and the zoom. */
const under = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => { const c = window.__AW__.camera; return { ...c.toWorld(x, y), zoom: c.zoom }; }, [x, y - TOP]);
const settled = (page: Page) => page.waitForTimeout(350);

test('the wheel zooms around the pointer, and clicks, boxes, buildings and the minimap follow', async ({ page }) => {
  await look(page);
  await page.mouse.move(900, 250);
  const before = await under(page, 900, 250);
  await page.mouse.wheel(0, -300);
  await settled(page);
  const close = await under(page, 900, 250);
  expect(close.zoom).toBeGreaterThan(before.zoom * 1.1);
  expect(Math.hypot(close.x - before.x, close.y - before.y)).toBeLessThan(0.5);

  // The same at both ends of the range, where one world px is no longer one screen px.
  for (const [notches, name] of [[-12, 'close'], [24, 'far']] as const) {
    for (let i = 0; i < Math.abs(notches); i++) await page.mouse.wheel(0, Math.sign(notches) * 100);
    await settled(page);
    const at = await page.evaluate((top) => {
      const g = window.__AW__, us = [...g.sim.units.values()].filter((u) => u.owner === 0);
      for (const u of us) u.orders.length = 0;
      g.centerOn(us[2].x, us[2].y);
      const s = (x: number, y: number) => ({ x: (x - g.camX) * g.camera.zoom, y: (y - g.camY) * g.camera.zoom + top });
      const xs = us.map((u) => s(u.x - 20, u.y - 24)), ys = us.map((u) => s(u.x + 20, u.y + 16));
      return { id: us[2].id, n: us.length, one: s(us[2].x, us[2].y - 4), from: { x: Math.min(...xs.map((p) => p.x)), y: Math.min(...xs.map((p) => p.y)) }, to: { x: Math.max(...ys.map((p) => p.x)), y: Math.max(...ys.map((p) => p.y)) }, zoom: g.camera.zoom };
    }, TOP);
    if (name === 'close') expect(at.zoom).toBeCloseTo(2, 2); else expect(at.zoom).toBeLessThan(0.7);
    await page.mouse.click(at.one.x, at.one.y);
    expect(await page.evaluate(() => [...window.__AW__.selection])).toEqual([at.id]);
    await page.mouse.move(at.from.x, at.from.y);
    await page.mouse.down();
    await page.mouse.move(at.to.x, at.to.y, { steps: 4 });
    if (name === 'far') await shot(page, '74-zoomed-out');
    await page.mouse.up();
    expect(await page.evaluate(() => window.__AW__.selection.size)).toBe(at.n);
    await layoutIsSound(page);
  }

  // A building lands where its outline was.
  const site = await page.evaluate((top) => {
    const g = window.__AW__, h = [...g.sim.buildings.values()][0];
    g.sim.players[0].data = 500;
    for (let ty = h.ty + 4; ty < h.ty + 9; ty++) for (let tx = h.tx; tx < h.tx + 8; tx++) if (!g.sim.siteProblem(0, 'server', tx, ty)) return { tx, ty, x: ((tx + 1) * 32 - g.camX) * g.camera.zoom, y: ((ty + 1) * 32 - g.camY) * g.camera.zoom + top };
    return null;
  }, TOP);
  expect(site).not.toBeNull();
  await page.evaluate(() => window.__AW__.act({ a: 'place', type: 'server' }));
  await page.mouse.click(site!.x, site!.y);
  await expect.poll(() => page.evaluate(() => { const o = [...window.__AW__.sim.units.values()].flatMap((u) => u.orders.map((k) => (k.t === 'build' ? [k.tx, k.ty] : null))).filter(Boolean)[0], b = [...window.__AW__.sim.buildings.values()].find((k) => k.type === 'server'); return b ? [b.tx, b.ty] : o; })).toEqual([site!.tx, site!.ty]);

  // On the minimap a click moves the view there, and the frame encloses what the view shows.
  const map = (await page.getByTestId('minimap').boundingBox())!;
  await page.mouse.click(map.x + map.width * 0.55, map.y + map.height * 0.5);
  await page.mouse.move(700, 300);
  await page.waitForTimeout(150);
  const frame = await page.evaluate(() => {
    const g = window.__AW__, c = g.camera, m = document.querySelector<HTMLCanvasElement>('[data-testid=minimap]')!, k = m.getContext('2d')!;
    const white = (x: number, y: number): boolean => { const [r, gr, b] = k.getImageData(Math.round(x), Math.round(y), 1, 1).data; return r > 220 && gr > 220 && b > 210; };
    const sx = m.width / 2048, sy = m.height / 1536, midX = (c.left + c.w / 2) * sx, midY = (c.top + c.h / 2) * sy, x0 = Math.round(c.left * sx), y0 = Math.round(c.top * sy);
    return { x: c.left + c.w / 2, y: c.top + c.h / 2, edges: [white(x0, midY + 7), white(x0 + Math.round(c.w * sx) - 1, midY + 7), white(midX + 7, y0), white(midX + 7, y0 + Math.round(c.h * sy) - 1)] };
  });
  expect(frame.y).toBeCloseTo(768, -1);
  expect(frame.edges).toEqual([true, true, true, true]);
});

test('the view keeps its place through a change of window size and is never locked', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 633 });
  await look(page, 1300, 1000);
  const centre = () => page.evaluate(() => { const c = window.__AW__.camera; return [c.left + c.w / 2, c.top + c.h / 2].map(Math.round); });
  expect(await centre()).toEqual([1300, 1000]);
  await page.setViewportSize({ width: 2600, height: 1300 });
  await settled(page);
  const wide = await page.evaluate(() => { const g = window.__AW__, c = g.camera, a = c.left; g.centerOn(0, 1000); const b = c.left; g.centerOn(1300, 1000); return { travel: a - b, right: c.left + c.w }; });
  expect(wide.travel).toBeGreaterThan(300);
  expect(wide.right).toBeLessThanOrEqual(2048.001);
  await page.setViewportSize({ width: 1280, height: 633 });
  await settled(page);
  expect(await centre()).toEqual([1300, 1000]);
});

test('middle button drags the ground, edges push softly, and a pointer that leaves is followed for a moment', async ({ page }) => {
  await look(page);
  const from = await under(page, 700, 300);
  await page.mouse.move(700, 300);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(560, 220, { steps: 5 });
  const held = await under(page, 560, 220);
  expect(Math.hypot(held.x - from.x, held.y - from.y)).toBeLessThan(0.5);
  await page.mouse.up({ button: 'middle' });
  await page.mouse.move(700, 300);
  expect(Math.abs((await under(page, 560, 220)).x - held.x)).toBeLessThan(0.5);
  expect(await page.evaluate(() => window.__AW__.selection.size)).toBe(0);

  const push = async (x: number, ms = 400): Promise<number> => {
    await page.evaluate(() => window.__AW__.centerOn(1000, 750));
    const a = await page.evaluate(() => window.__AW__.camX);
    await page.mouse.move(x, 300);
    await page.waitForTimeout(ms);
    const b = await page.evaluate(() => window.__AW__.camX);
    await page.mouse.move(700, 300);
    await page.waitForTimeout(300);
    return b - a;
  };
  expect(await push(1240)).toBe(0);
  const soft = await push(1262), hard = await push(1279);
  expect(soft).toBeGreaterThan(20);
  expect(hard).toBeGreaterThan(soft * 1.4);

  const out = await page.evaluate(async () => {
    const g = window.__AW__, wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    g.centerOn(700, 750);
    const a = g.camX;
    document.dispatchEvent(new MouseEvent('mouseleave', { clientX: 1300, clientY: 300 }));
    await wait(500);
    const b = g.camX;
    await wait(1400);
    const c = g.camX;
    await wait(300);
    return { gone: b - a, stopped: g.camX - c };
  });
  expect(out.gone).toBeGreaterThan(200);
  expect(out.stopped).toBe(0);
});

test('WASD can be kept for scrolling, and the commands move to Q, X and Z', async ({ page }) => {
  await look(page);
  await page.evaluate(() => { const g = window.__AW__; g.select([[...g.sim.units.values()][0].id]); });
  const scrolls = async (key: string): Promise<boolean> => {
    const at = () => page.evaluate(() => [window.__AW__.camX, window.__AW__.camY].join());
    await page.evaluate(() => window.__AW__.centerOn(1000, 750));
    const a = await at();
    await page.keyboard.down(key); await page.waitForTimeout(150); await page.keyboard.up(key);
    return (await at()) !== a;
  };
  expect(await scrolls('s')).toBe(false);
  expect(await scrolls('a')).toBe(false);
  await page.keyboard.press('Escape');
  await page.getByTestId('pause').click();
  await page.getByTestId('scroll-keys').click();
  await expect(page.getByTestId('scroll-keys')).toHaveAttribute('aria-pressed', 'true');
  await shot(page, '75-scroll-keys');
  await layoutIsSound(page);
  await page.keyboard.press('F10');
  for (const k of ['w', 'a', 's', 'd']) expect(await scrolls(k), k).toBe(true);
  await page.keyboard.press('q');
  expect(await page.evaluate(() => window.__AW__.mode.m)).toBe('amove');
  await expect(page.locator('.cmd kbd', { hasText: /^Q$/ })).toHaveCount(1);
});

test('on a low window the stage gives way, and the choices and the start stay in sight', async ({ page }) => {
  await page.setViewportSize({ width: 1093, height: 520 });
  await open(page);
  await toVersus(page);
  const start = await page.getByTestId('start').boundingBox();
  expect(start!.y + start!.height).toBeLessThanOrEqual(520);
  // The ground is set with the rest of the rules, which open over the stage here.
  await page.getByTestId('tune').click();
  await page.getByTestId('map-fault').scrollIntoViewIfNeeded();
  await page.getByTestId('map-fault').click();
  await page.getByTestId('start').click();
  await raised(page);
  await expect.poll(() => page.evaluate(() => [window.__AW__.phase, window.__AW__.sim.layout.id])).toEqual(['playing', 'fault']);
});

// Browser zoom changes two things a page can see: the window gets fewer CSS px, and each of them more device px.
for (const [width, height] of [[1366, 650], [1920, 950], [2560, 1300]]) for (const zoom of [0.8, 1, 1.25, 1.5]) test.describe(`window ${width} x ${height}, browser at ${zoom * 100}%`, () => {
  test.use({ viewport: { width: Math.round(width / zoom), height: Math.round(height / zoom) }, deviceScaleFactor: zoom });
  test('fills the window, and clicks, boxes and the minimap land where the picture shows them', async ({ page }) => {
    await look(page);
    await layoutIsSound(page);
    const at = await page.evaluate((top) => {
      const g = window.__AW__, k = g.camera, us = [...g.sim.units.values()].filter((u) => u.owner === 0), c = document.querySelector<HTMLCanvasElement>('[data-testid=battlefield], canvas')!, r = c.getBoundingClientRect();
      // Four units near the corners of the view and one in the middle; the corners are where a wrong scale shows first.
      const spots = [[0.12, 0.3], [0.88, 0.3], [0.12, 0.85], [0.88, 0.85], [0.5, 0.5]].map(([x, y]) => k.toWorld(k.w * k.zoom * x, k.h * k.zoom * y));
      us.slice(0, 5).forEach((u, i) => { u.orders.length = 0; u.x = u.px = spots[i].x; u.y = u.py = spots[i].y; });
      // Some of the corners are rock: with the match standing still nobody is pushed off it.
      g.sim.step = () => { g.sim.events.length = 0; };
      return { ids: us.slice(0, 5).map((u) => u.id), at: spots.map((p) => ({ x: (p.x - g.camX) * k.zoom, y: (p.y - 4 - g.camY) * k.zoom + top })), canvas: [r.left, r.top, r.width, c.width / r.width], left: k.left, right: k.left + k.w, zoom: k.zoom };
    }, TOP);
    expect(at.canvas[0]).toBe(0);
    expect(at.canvas[1]).toBe(TOP);
    expect(at.canvas[2]).toBe(Math.round(width / zoom));
    expect(at.canvas[3]).toBeCloseTo(zoom, 1);
    expect(at.left).toBeGreaterThanOrEqual(0);
    expect(at.right).toBeLessThanOrEqual(2048.001);
    const chosen = () => page.evaluate(() => [...window.__AW__.selection]);
    for (const [i, p] of at.at.entries()) { await page.mouse.click(p.x, p.y); expect(await chosen()).toEqual([at.ids[i]]); }
    // A box around the two on the left only.
    await page.mouse.move(at.at[0].x - 40, at.at[0].y - 50);
    await page.mouse.down();
    await page.mouse.move(at.at[2].x + 40, at.at[2].y + 30, { steps: 3 });
    await page.mouse.up();
    expect((await chosen()).sort()).toEqual([at.ids[0], at.ids[2]].sort());
    const map = (await page.getByTestId('minimap').boundingBox())!;
    await page.mouse.click(map.x + map.width * 0.5, map.y + map.height * 0.5);
    const centre = await page.evaluate(() => { const c = window.__AW__.camera; return [c.left + c.w / 2, c.top + c.h / 2]; });
    expect(Math.hypot(centre[0] - 1024, centre[1] - 768)).toBeLessThan(16);
  });
});
