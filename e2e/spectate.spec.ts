import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { open, shot, test, toVersus, raised } from './helpers';

/** Nothing scrolls, nothing leaves the window (the dark ground under the words of a side does, on purpose; the words do not), no text is cut off, and no control lies on another. */
async function fits(page: Page, root: string): Promise<void> {
  const bad = await page.evaluate((q) => {
    const d = document.documentElement, all = [...document.querySelectorAll<HTMLElement>(`${q} *`)].filter((e) => e.offsetWidth > 1 && !e.closest('dialog, .unseen'));
    const cut = all.filter((e) => e.childElementCount === 0 && e.textContent && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => `cut: ${e.textContent}`);
    const wide = all.filter((e) => { const r = e.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1; }).filter((e) => !e.closest('.stage-hall, .ending-plate, .ring-still') && !e.matches('.telemetry')).map((e) => `outside: ${e.className || e.tagName}`);
    const keys = [...document.querySelectorAll<HTMLElement>(`${q} button`)].filter((e) => e.offsetWidth > 0).map((e) => ({ e, r: e.getBoundingClientRect() }));
    const over = keys.flatMap((a, i) => keys.slice(i + 1).filter((b) => a.r.left < b.r.right - 2 && b.r.left < a.r.right - 2 && a.r.top < b.r.bottom - 2 && b.r.top < a.r.bottom - 2).map((b) => `${a.e.textContent} on ${b.e.textContent}`));
    return [...(d.scrollWidth > innerWidth || d.scrollHeight > innerHeight ? ['page scrolls'] : []), ...cut, ...wide, ...(q === '.shell' ? over : [])];
  }, root);
  expect(bad).toEqual([]);
}

/** The match of `watch` as it was played in Node, so that nothing here has to know who wins. */
const recorded = () => readFileSync('balance/matches.jsonl', 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { map: string; seed: number; factions: string[]; winner: string; seconds: number }).find((r) => r.map === 'standard' && r.seed === 101 && r.factions.join() === 'analyticals,numerics')!;
const victory = () => { const m = recorded(); return `陣營 ${'AB'[m.factions.indexOf(m.winner)]} 勝利`; };

/** From the cover, by the switch, into a match that is watched. */
async function watch(page: Page): Promise<void> {
  await open(page, 'debug&seed=101');
  await toVersus(page);
  await expect(page.getByTestId('versus-screen')).toContainText('電腦對手');
  await page.getByTestId('mode-spectate').click();
  await expect(page.getByTestId('versus-screen')).toContainText('陣營 A（電腦）');
  await expect(page.getByTestId('versus-screen')).toContainText('陣營 B（電腦）');
  await expect(page.getByTestId('versus-screen')).not.toContainText('電腦對手');
  await fits(page, '.versus');
  await page.getByTestId('start').click();
  await raised(page);
  await expect(page.getByTestId('watch-bar')).toBeVisible();
}

/** Share of the picture around the hall of a side that is covered by fog. */
async function fog(page: Page, side: 0 | 1): Promise<number> {
  await page.evaluate((p) => { const g = window.__AW__, h = [...g.sim.buildings.values()].find((b) => b.owner === p)!; g.centerOn(h.x, h.y); }, side);
  await page.waitForTimeout(700);
  const at = await page.evaluate((p) => {
    const g = window.__AW__, h = [...g.sim.buildings.values()].find((b) => b.owner === p)!, { scale } = (g as unknown as { view(): { scale: number } }).view(), box = document.querySelector('[data-testid=field]')!.getBoundingClientRect();
    return { x: box.left + ((h.x - g.camX) * scale) / devicePixelRatio - 20, y: box.top + ((h.y - g.camY) * scale) / devicePixelRatio - 20 };
  }, side);
  // As it is on the screen: the lit picture has a canvas of its own, and its fog lies there.
  const png = (await page.screenshot({ clip: { ...at, width: 40, height: 40 } })).toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image(); img.src = `data:image/png;base64,${data}`; await img.decode();
    const g = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d')!; g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, img.width, img.height).data; let dark = 0;
    for (let k = 0; k < px.length; k += 4) if (px[k] + px[k + 1] + px[k + 2] < 45) dark++;
    return dark / (px.length / 4);
  }, png);
}

/** Ticks of the match in one second of the clock on the wall. */
const pace = (page: Page) => page.evaluate(async () => { const g = window.__AW__, a = g.sim.tick, t = performance.now(); await new Promise((r) => setTimeout(r, 2000)); return (g.sim.tick - a) / ((performance.now() - t) / 1000); });

test('at 1280 x 800: chosen on the stage, no fog, three speeds, and only looking', async ({ page }) => {
  await watch(page);
  await expect(page.getByTestId('cmd-build')).toHaveCount(0);
  await expect(page.locator('.console, .topbar, [data-testid=ace], [data-testid=resign]')).toHaveCount(0);
  await expect(page.getByTestId('to-scene')).toBeDisabled();
  await fits(page, '.shell');
  await page.waitForTimeout(900);
  expect(await fog(page, 0)).toBeLessThan(0.2);
  expect(await fog(page, 1)).toBeLessThan(0.2);

  for (const [k, low, high] of [[1, 18, 28], [2, 38, 54], [4, 74, 106]] as const) {
    await page.getByTestId(`speed-${k}`).click();
    await expect(page.getByTestId(`speed-${k}`)).toHaveAttribute('aria-pressed', 'true');
    const p = await pace(page);
    expect(p, `${k}x`).toBeGreaterThan(low);
    expect(p, `${k}x`).toBeLessThan(high);
  }

  // Stopped, the ground still moves and things can still be looked at.
  await page.getByTestId('watch-pause').click();
  await expect(page.getByTestId('watch-pause')).toHaveText('繼續');
  await expect(page.locator('.overlay')).toHaveCount(0);
  const still = await page.evaluate(() => window.__AW__.sim.tick), x = await page.evaluate(() => { const g = window.__AW__; g.centerOn(1024, 768); return g.camera.zoom; });
  await page.mouse.move(640, 300);
  await page.mouse.wheel(0, -100);
  await expect.poll(() => page.evaluate(() => window.__AW__.camera.zoom)).toBeGreaterThan(x);
  await page.waitForTimeout(300);
  const from = await page.evaluate(() => [window.__AW__.camX, window.__AW__.camY]);
  await page.mouse.down(); await page.mouse.move(560, 340, { steps: 5 }); await page.mouse.up();
  const to = await page.evaluate(() => [window.__AW__.camX, window.__AW__.camY]);
  expect(to[0]).toBeGreaterThan(from[0] + 20);
  expect(to[1]).toBeLessThan(from[1] - 10);

  for (const [owner, name] of [[0, '陣營 A・理論解析解派'], [1, '陣營 B・數值解派']] as const) {
    const at = await page.evaluate((o) => { const g = window.__AW__, h = [...g.sim.buildings.values()].find((b) => b.owner === o)!, r = document.querySelector('[data-testid=field]')!.getBoundingClientRect(); g.centerOn(h.x, h.y); return { x: r.left + (h.x - g.camX) * g.camera.zoom, y: r.top + (h.y - g.camY) * g.camera.zoom }; }, owner);
    await page.mouse.click(at.x, at.y);
    await expect(page.getByTestId('info')).toContainText(name);
    await expect(page.getByTestId('info').locator('button')).toHaveCount(0);
    // Neither the right button nor a key gives an order, and nobody can give up for a side.
    await page.mouse.click(at.x + 120, at.y + 60, { button: 'right' });
    for (const k of ['u', 'b', 'a', 's', '1', 'F1']) await page.keyboard.press(k);
  }
  expect(await page.evaluate(() => { const g = window.__AW__; g.resign(); g.aimUltimate(); g.act({ a: 'order', c: 'stop' }); g.act({ a: 'train', type: 'driller' as never }); return [(g.sim as unknown as { queue: { player: number }[] }).queue.length, g.sim.tick]; })).toEqual([0, still]);

  await page.getByTestId('watch-pause').click();
  await page.evaluate(() => { const g = window.__AW__; g.fastForward(24 * 420); });
  await expect(page.getByTestId('to-scene')).toBeEnabled();
  await page.evaluate(() => window.__AW__.centerOn(0, 0));
  await page.getByTestId('to-scene').click();
  expect(await page.evaluate(() => window.__AW__.camX + window.__AW__.camY)).toBeGreaterThan(0);
  await page.waitForTimeout(600);
  await fits(page, '.shell');
  await shot(page, 'watch-1280x800');
});

test('ends as in the 864 matches, names the sides, and can be watched again or changed', async ({ page }) => {
  await open(page, 'debug&mode=spectate&faction=analytical&opponent=numeric&map=standard&seed=101');
  await expect(page.getByTestId('watch-bar')).toBeVisible();
  await page.evaluate(() => window.__AW__.fastForward(24 * 60 * 45));
  const result = page.getByTestId('result');
  // The record was played in Node: the same winner after the same time means that the browser calculates the same.
  const m = recorded();
  await expect(result.locator('h1')).toHaveText(victory());
  expect(await page.evaluate(() => Math.round(window.__AW__.sim.tick / 24))).toBe(m.seconds);
  await expect(result).not.toContainText(/我方|敵方|失守|戰敗/);
  await expect(result).toContainText('陣營 A・解析派');
  expect(await page.evaluate(() => window.__AW__.report())).toContain('mode=spectate&faction=analyticals&opponent=numerics');
  await fits(page, '.ending');
  await shot(page, 'watch-result');
  await page.getByTestId('again').click();
  await expect(page.getByTestId('again')).toHaveCount(0);
  await expect(page.getByTestId('watch-bar')).toContainText('理論解析解派');
  expect(await page.evaluate(() => window.__AW__.sim.tick)).toBeLessThan(200);
  await page.getByTestId('watch-leave').click();
  await expect(page.getByTestId('mode-spectate').locator('input')).toBeChecked();
  // Back in command: fog, the console and an own side.
  await page.getByTestId('mode-play').click();
  await page.getByTestId('start').click();
  await raised(page);
  await expect(page.locator('.console')).toBeVisible();
  await expect(page.getByTestId('watch-bar')).toHaveCount(0);
  await page.waitForTimeout(900);
  expect(await fog(page, 0)).toBeLessThan(0.2);
  expect(await fog(page, 1)).toBeGreaterThan(0.95);
});

test('the address without a side opens the choice with the switch set', async ({ page }) => {
  await open(page, 'debug&mode=spectate');
  await expect(page.getByTestId('mode-spectate').locator('input')).toBeChecked();
  await page.getByTestId('controls').click();
  await expect(page.getByTestId('keys')).toContainText('跳至最新交戰或警報點');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

  test('upright: from the choice to the match by touch, one finger, two fingers, a tap', async ({ page }) => {
    await watch(page);
    await fits(page, '.shell');
    await page.waitForTimeout(900);
    const touch = await page.context().newCDPSession(page), send = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...p: [number, number][]) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y], id) => ({ x, y, id })) });
    const look = () => page.evaluate(() => { const g = window.__AW__; return { x: g.camX, y: g.camY, zoom: g.camera.zoom, selected: g.selection.size }; });
    // One finger moves the ground.
    const a = await look();
    await send('touchStart', [300, 400]);
    for (let x = 290; x >= 150; x -= 20) await send('touchMove', [x, 400]);
    await send('touchEnd');
    const b = await look();
    expect(b.x - a.x).toBeGreaterThan(200);
    expect(b.zoom).toBeCloseTo(a.zoom, 3);
    // Two fingers bring it closer.
    await send('touchStart', [170, 400], [220, 400]);
    for (let d = 5; d <= 60; d += 5) await send('touchMove', [170 - d, 400], [220 + d, 400]);
    await send('touchEnd');
    await expect.poll(async () => (await look()).zoom).toBeGreaterThan(a.zoom * 1.8);
    const zoom = (await look()).zoom;
    await page.getByTestId('zoom-out').tap();
    await expect.poll(async () => (await look()).zoom).toBeLessThan(zoom * 0.9);
    expect((await look()).selected).toBe(0);
    // Afterwards the view stays where it is: no edge scrolls under a finger that is gone.
    await page.waitForTimeout(600);
    const c = await look();
    await page.waitForTimeout(500);
    expect((await look()).x).toBeCloseTo(c.x, 0);

    const at = await page.evaluate(() => { const g = window.__AW__, h = [...g.sim.buildings.values()].find((k) => k.owner === 1)!, r = document.querySelector('[data-testid=field]')!.getBoundingClientRect(); g.centerOn(h.x, h.y); return { x: r.left + (h.x - g.camX) * g.camera.zoom, y: r.top + (h.y - g.camY) * g.camera.zoom }; });
    await page.touchscreen.tap(at.x, at.y);
    await expect(page.getByTestId('info')).toContainText('陣營 B・數值解派');
    await fits(page, '.shell');
    const before = await look(), mini = (await page.getByTestId('minimap').boundingBox())!;
    await page.touchscreen.tap(mini.x + 20, mini.y + 20);
    await expect.poll(async () => (await look()).x).toBeLessThan(before.x);

    for (const [k, low] of [[2, 36], [4, 66]] as const) { await page.getByTestId(`speed-${k}`).tap(); expect(await pace(page), `${k}x`).toBeGreaterThan(low); }
    await page.evaluate(() => { const g = window.__AW__; g.select([]); g.fastForward(24 * 420); });
    await page.getByTestId('to-scene').tap();
    await page.waitForTimeout(500);
    await fits(page, '.shell');
    await shot(page, 'watch-390x844');
    await page.evaluate(() => window.__AW__.fastForward(24 * 60 * 45));
    await expect(page.getByTestId('result').locator('h1')).toHaveText(victory());
    await fits(page, '.ending');
    await shot(page, 'watch-result-390x844');
  });
});

for (const [w, h] of [[1024, 640], [844, 390], [360, 640], [768, 1024], [1920, 1080]] as const) test(`everything has its place at ${w} x ${h}`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await watch(page);
  await fits(page, '.shell');
  await page.evaluate(() => { const g = window.__AW__; g.fastForward(24 * 420); g.toScene(); const b = [...g.sim.buildings.values()].find((k) => k.owner === 1 && k.queue.length) ?? [...g.sim.buildings.values()][0]; g.select([b.id]); });
  await page.waitForTimeout(500);
  await fits(page, '.shell');
  await page.evaluate(() => { const g = window.__AW__, u = [...g.sim.units.values()]; g.select([(u.find((k) => k.type === 'mesh') ?? u[0]).id]); });
  await page.waitForTimeout(300);
  await fits(page, '.shell');
  await shot(page, `watch-${w}x${h}`);
});
