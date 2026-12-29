import { expect, type CDPSession, type Page } from '@playwright/test';
import { open, test } from './helpers';

type P = [number, number];
const SKILLED = 'tide';
/** Fingers as the browser gets them from the glass: with everything it makes of them itself. */
class Hand {
  private constructor(private readonly page: Page, private readonly cdp: CDPSession) {}
  static async on(page: Page): Promise<Hand> { return new Hand(page, await page.context().newCDPSession(page)); }
  private send(type: 'touchStart' | 'touchMove' | 'touchEnd', ...p: P[]) { return this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y], id) => ({ x, y, id })) }); }
  async tap(x: number, y: number): Promise<void> { await this.send('touchStart', [x, y]); await this.send('touchEnd'); }
  async down(...p: P[]): Promise<void> { await this.send('touchStart', ...p); }
  async move(...p: P[]): Promise<void> { await this.send('touchMove', ...p); }
  async up(): Promise<void> { await this.send('touchEnd'); }
  async drag(from: P, to: P, steps = 8, between?: (i: number) => Promise<void>): Promise<void> {
    await this.down(from);
    for (let i = 1; i <= steps; i++) { await this.move([from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]); await between?.(i); }
    // Rests before it goes, so that nothing is thrown.
    await this.page.waitForTimeout(120);
    await this.move(to);
    await this.up();
  }
}
const phone = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const snap = (page: Page) => page.evaluate(() => { const s = window.__AW__.getSnapshot(); return { layout: s.layout, tempo: s.tempo, lasso: s.lasso, site: s.site, waiting: s.waiting, army: s.army, idle: s.idle, light: s.light, hint: s.hint, phase: s.phase, selected: s.selected.map((e) => ({ id: e.id, type: e.type })) }; });
/** Where a place of the world is on the screen now. */
const place = (page: Page, x: number, y: number): Promise<P> => page.evaluate(([wx, wy]) => {
  const g = window.__AW__ as unknown as { camera: { left: number; top: number; zoom: number } }, f = document.querySelector('[data-testid=field]')!.getBoundingClientRect(), { left, top, zoom } = g.camera;
  return [f.left + (wx - left) * zoom, f.top + (wy - top) * zoom] as [number, number];
}, [x, y] as const);
const entity = async (page: Page, id: number): Promise<P> => { const e = await page.evaluate((i) => { const g = window.__AW__, u = g.sim.entity(i) ?? g.sim.resources.get(i)!; return [u.x, u.y] as const; }, id); return place(page, ...e); };
const view = (page: Page) => page.evaluate(() => { const { left, top, zoom } = (window.__AW__ as unknown as { camera: { left: number; top: number; zoom: number } }).camera; return { left, top, zoom }; });
const orders = (page: Page, id: number) => page.evaluate((i) => window.__AW__.sim.units.get(i)!.orders.map((o) => o.t as string), id);
/** Soldiers of both sides beside the base, in sight. */
const squads = (page: Page) => page.evaluate(() => {
  const g = window.__AW__, hall = [...g.sim.buildings.values()].find((b) => b.owner === 0)!;
  const mine = [0, 1, 2, 3].map((i) => g.sim.spawnUnit(0, 'theis', hall.x + 100 + i * 34, hall.y + 80).id);
  const enemy = g.sim.spawnUnit(1, 'upwind', hall.x + 330, hall.y - 20), foe = enemy.id;
  // Lasts as long as the test.
  enemy.hp = enemy.maxHp = 1e6;
  g.sim.issue({ c: 'hold', player: 1, units: [foe] }); g.sim.issue({ c: 'holdFire', player: 1, units: [foe], on: true });
  g.sim.fog[0].reveal(hall.x + 330, hall.y - 20, 8);
  return { mine, foe };
});
const rich = (page: Page) => page.evaluate(() => Object.assign(window.__AW__.sim.players[0], { data: 900, compute: 400 }));
/** Buttons that a finger cannot hit, that lie over each other or outside, and how much of the field is left. */
const measure = (page: Page) => page.evaluate(() => {
  const all = [...document.querySelectorAll<HTMLElement>('button, summary, input')].filter((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && s.visibility !== 'hidden' && !(e as HTMLButtonElement).closest('[inert]'); });
  const name = (e: HTMLElement): string => e.dataset.testid ?? e.className ?? e.tagName;
  const small = all.filter((e) => { const r = e.getBoundingClientRect(); return e.tagName === 'BUTTON' && (r.width < 43.5 || r.height < 43.5); }).map((e) => `${name(e)} ${e.offsetWidth}x${e.offsetHeight}`);
  const out = all.filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5; }).map(name);
  const over: string[] = [];
  for (const a of all) for (const b of all) {
    if (a === b || a.contains(b) || b.contains(a) || all.indexOf(a) > all.indexOf(b)) continue;
    const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
    if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1.5 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1.5) over.push(`${name(a)} / ${name(b)}`);
  }
  // What the eye loses, whether a finger would go through it or not.
  const cover = [...document.querySelectorAll('.t-purse, .t-key, .t-card .cmd:not(.blank), .ace-button, .t-info, .t-map, .topbar, .console, .water-panel, .guide, .t-site p')].map((e) => e.getBoundingClientRect());
  let free = 0, n = 0;
  for (let x = 4; x < innerWidth; x += 8) for (let y = 4; y < innerHeight; y += 8) { n++; if (!cover.some((c) => x >= c.left && x < c.right && y >= c.top && y < c.bottom)) free++; }
  const d = document.documentElement;
  return { small, out, over, free: free / n, wide: d.scrollWidth > innerWidth, high: d.scrollHeight > innerHeight };
});

test.describe('phone on its side', () => {
  test.use(phone);

  test('a whole round by finger: select, build in two steps, box, move, attack, look around, ask, slow down, pause', async ({ page }) => {
    await open(page, 'debug&seed=1&faction=analyticals');
    const hand = await Hand.on(page);
    expect(await snap(page)).toMatchObject({ layout: 'phone', tempo: 1, light: true, idle: 5 });
    await rich(page);

    // A worker, by touching it.
    const worker = await page.evaluate(() => [...window.__AW__.sim.units.values()].find((u) => u.owner === 0)!.id);
    await hand.tap(...await entity(page, worker));
    await expect.poll(async () => (await snap(page)).selected.map((e) => e.id)).toEqual([worker]);

    // A building: chosen, carried, and built only by the yes.
    await page.getByTestId('cmd-build').tap();
    await page.getByTestId('cmd-build-boundary').tap();
    await expect(page.getByTestId('t-site')).toBeVisible();
    const count = () => page.evaluate(() => [...window.__AW__.sim.buildings.values()].filter((b) => b.owner === 0).length + [...window.__AW__.sim.units.values()].filter((u) => u.owner === 0 && u.orders.some((o) => o.t === 'build')).length);
    expect(await count()).toBe(1);
    const at = () => page.evaluate(() => (window.__AW__ as unknown as { at: { x: number; y: number } }).at);
    const before = await at(), looked = await view(page), from = await place(page, before.x, before.y);
    await hand.drag(from, [from[0] + 90, from[1] + 30]);
    const after = await at();
    expect(after.x - before.x).toBeCloseTo(90 / looked.zoom, 0);
    expect(await view(page)).toEqual(looked);
    expect(await count()).toBe(1);
    await expect(page.getByTestId('t-site')).toHaveAttribute('data-ok', 'true');
    await page.getByTestId('site-yes').tap();
    await expect.poll(count).toBe(2);
    await expect(page.getByTestId('t-site')).toHaveCount(0);
    await page.waitForTimeout(800);
    // The touch on the button is not an order on the ground below it.
    expect((await orders(page, worker)).filter((o) => o === 'move')).toEqual([]);

    // No leaves nothing behind.
    await page.evaluate((id) => window.__AW__.select([id]), worker);
    await page.getByTestId('cmd-build').tap();
    await page.getByTestId('cmd-build-boundary').tap();
    await page.getByTestId('site-no').tap();
    await expect(page.getByTestId('t-site')).toHaveCount(0);
    expect(await count()).toBe(2);

    // A box around the soldiers, after which the finger moves the ground again.
    const { mine, foe } = await squads(page);
    await page.getByTestId('t-lasso').tap();
    expect((await snap(page)).lasso).toBe('once');
    const a = await entity(page, mine[0]), b = await entity(page, mine[3]);
    await hand.drag([a[0] - 26, a[1] - 30], [b[0] + 26, b[1] + 30]);
    await expect.poll(async () => (await snap(page)).selected.map((e) => e.id).sort()).toEqual([...mine].sort());
    expect((await snap(page)).lasso).toBe('off');

    // Ground is a way to go, an enemy one to attack.
    await hand.tap(b[0] + 30, b[1] + 50);
    await expect.poll(() => orders(page, mine[0])).toEqual(['move']);
    await page.waitForTimeout(400);
    await hand.tap(...await entity(page, foe));
    await expect.poll(() => orders(page, mine[0])).toEqual(['attack']);

    // One finger moves the ground, two zoom around their middle.
    const was = await view(page);
    await hand.drag([500, 220], [400, 180]);
    const moved = await view(page);
    expect(moved.left - was.left).toBeCloseTo(100 / was.zoom, -1);
    const middle = { x: moved.left + 400 / moved.zoom, y: moved.top + 200 / moved.zoom };
    await hand.down([370, 200], [430, 200]);
    for (let d = 32; d <= 60; d += 4) await hand.move([400 - d, 200], [400 + d, 200]);
    await hand.up();
    const near = await view(page);
    expect(near.zoom).toBeGreaterThan(moved.zoom * 1.5);
    expect(Math.abs(near.left + 400 / near.zoom - middle.x)).toBeLessThan(6);
    expect(Math.abs(near.top + 200 / near.zoom - middle.y)).toBeLessThan(6);
    expect((await snap(page)).selected).toHaveLength(4);

    // A finger that rests on a command asks, and does not give it.
    const key = (await page.getByTestId('cmd-stop').boundingBox())!;
    await hand.down([key.x + 20, key.y + 20]);
    await page.waitForTimeout(500);
    const tip = page.locator('.t-tip');
    await expect(tip).toBeVisible();
    const box = (await tip.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(key.x);
    await hand.up();
    await expect(tip).toHaveCount(0);
    expect(await orders(page, mine[0])).toEqual(['attack']);

    // Half speed.
    const ticks = async (ms: number) => { const t = await page.evaluate(() => [window.__AW__.sim.tick, performance.now()]); await page.waitForTimeout(ms); const u = await page.evaluate(() => [window.__AW__.sim.tick, performance.now()]); return ((u[0] - t[0]) / (u[1] - t[1])) * 1000; };
    const full = await ticks(1500);
    await page.getByTestId('tempo-05').tap();
    const half = await ticks(1500);
    expect(half / full).toBeGreaterThan(0.4); expect(half / full).toBeLessThan(0.6);

    // The pause takes orders, holds them, and lets them go.
    await page.getByTestId('tempo-0').tap();
    await expect(page.getByTestId('t-frozen')).toBeVisible();
    expect(await ticks(400)).toBe(0);
    await hand.tap(360, 250);
    await expect.poll(async () => (await snap(page)).waiting).toBe(1);
    expect(await orders(page, mine[0])).toEqual(['attack']);
    await page.getByTestId('tempo-1').tap();
    await expect.poll(() => orders(page, mine[0])).toEqual(['move']);
    expect((await snap(page)).waiting).toBe(0);
  });

  test('the shadow mouse of a touch gives no second order, and nothing is thrown at a second finger', async ({ page }) => {
    await open(page, 'debug&seed=1&faction=analyticals');
    const { mine } = await squads(page), hand = await Hand.on(page);
    await page.evaluate((ids) => {
      window.__AW__.select(ids);
      const g = window.__AW__ as unknown as { sim: { issue(c: unknown): void }; seen: unknown[] }, real = g.sim.issue.bind(g.sim), seen: unknown[] = [];
      (window as unknown as { seen: unknown[] }).seen = seen;
      g.sim.issue = (c: unknown) => { if ((c as { player: number }).player === 0) seen.push(c); real(c); };
    }, mine);
    const issued = () => page.evaluate(() => (window as unknown as { seen: unknown[] }).seen.length);
    await page.touchscreen.tap(430, 190);
    await page.waitForTimeout(900);
    expect(await issued()).toBe(1);
    // Two fingers that come and go without a movement are no tap.
    await hand.down([400, 180], [470, 200]); await hand.up();
    // A box that a second finger breaks off selects nothing.
    await page.getByTestId('t-lasso').tap();
    await hand.down([300, 120]); await hand.move([420, 200]); await hand.down([420, 200], [500, 210]); await hand.move([410, 200], [510, 210]); await hand.up();
    await page.waitForTimeout(300);
    expect(await issued()).toBe(1);
    expect((await snap(page)).selected).toHaveLength(4);
  });

  test('lock of the box, all of a kind, army and idle workers', async ({ page }) => {
    await open(page, 'debug&seed=1&faction=analyticals');
    const { mine } = await squads(page), hand = await Hand.on(page), lasso = (await page.getByTestId('t-lasso').boundingBox())!;
    await hand.down([lasso.x + 20, lasso.y + 20]); await page.waitForTimeout(500); await hand.up();
    expect((await snap(page)).lasso).toBe('lock');
    const a = await entity(page, mine[0]), b = await entity(page, mine[1]);
    await hand.drag([a[0] - 20, a[1] - 30], [b[0] - 6, b[1] + 25]);
    expect((await snap(page)).lasso).toBe('lock');
    expect((await snap(page)).selected).toHaveLength(2);
    await page.getByTestId('t-lasso').tap();
    expect((await snap(page)).lasso).toBe('off');
    await page.getByTestId('t-off').tap();
    expect((await snap(page)).selected).toHaveLength(0);
    const c = await entity(page, mine[2]);
    await hand.tap(...c); await hand.tap(...c);
    await expect.poll(async () => (await snap(page)).selected.length).toBe(4);
    await page.getByTestId('t-idle').tap();
    await expect.poll(async () => (await snap(page)).selected.map((e) => e.type)).toEqual(['probe']);
    await page.getByTestId('t-army').tap();
    await expect.poll(async () => (await snap(page)).selected.length).toBe(4);
  });

  test('map, menu, quality and the ultimate', async ({ page }) => {
    await open(page, 'debug&seed=1&faction=analyticals');
    await expect(page.getByTestId('t-map')).toHaveAttribute('data-open', 'false');
    await page.getByTestId('t-fold').tap();
    const map = (await page.getByTestId('minimap').boundingBox())!, before = await view(page);
    expect(map.width).toBeGreaterThan(180);
    await page.touchscreen.tap(map.x + map.width * 0.6, map.y + map.height * 0.6);
    await expect.poll(async () => (await view(page)).left).toBeGreaterThan(before.left + 300);
    // One look, and the map makes room again.
    await expect(page.getByTestId('t-map')).toHaveAttribute('data-open', 'false');
    await page.getByTestId('pause').tap();
    for (const k of ['t-mute', 't-music', 't-voice']) await expect(page.getByTestId(k)).toBeVisible();
    await page.getByTestId('quality').tap();
    expect((await snap(page)).light).toBe(false);
    await page.getByTestId('quality').tap();
    expect((await snap(page)).light).toBe(true);
  });
});

/** Everything the player's hand has ordered since. */
const listen = (page: Page) => page.evaluate(() => {
  const g = window.__AW__ as unknown as { sim: { issue(c: unknown): void } }, real = g.sim.issue.bind(g.sim), seen: string[] = [];
  (window as unknown as { seen: string[] }).seen = seen;
  g.sim.issue = (c: unknown) => { const { player, c: kind } = c as { player: number; c: string }; if (player === 0) seen.push(kind); real(c); };
});
const heard = (page: Page) => page.evaluate(() => (window as unknown as { seen: string[] }).seen);
const centre = async (page: Page, id: string): Promise<P> => { const b = (await page.getByTestId(id).boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2]; };

test.describe('a hurried or careless hand', () => {
  test.use(phone);

  test('a second tap on yes or no, or one right beside it, is not for the ground', async ({ page }) => {
    await open(page, 'debug&seed=1&faction=analyticals');
    const hand = await Hand.on(page);
    await rich(page); await listen(page);
    const site = async (): Promise<void> => {
      await page.evaluate(() => { const g = window.__AW__; g.select([[...g.sim.units.values()].find((u) => u.owner === 0)!.id]); });
      await page.getByTestId('cmd-build').tap(); await page.getByTestId('cmd-build-boundary').tap();
      await expect(page.getByTestId('t-site')).toHaveAttribute('data-ok', 'true');
    };
    await site();
    const at = () => page.evaluate(() => (window.__AW__ as unknown as { at: { x: number; y: number } | null }).at), was = await at(), yes = (await page.getByTestId('site-yes').boundingBox())!;
    await hand.tap(yes.x + yes.width + 8, yes.y + 20);
    expect(await at()).toEqual(was);
    const [x, y] = await centre(page, 'site-yes');
    await hand.tap(x, y); await page.waitForTimeout(60); await hand.tap(x, y);
    await page.waitForTimeout(700);
    expect(await heard(page)).toEqual(['build']);
    await site();
    const no = await centre(page, 'site-no');
    await hand.tap(...no); await page.waitForTimeout(60); await hand.tap(...no);
    await page.waitForTimeout(700);
    expect(await heard(page)).toEqual(['build']);
    // Out of sight there is no yes, only a way back.
    await site();
    await hand.drag([560, 330], [200, 120]); await hand.drag([560, 330], [200, 120]);
    await expect(page.getByTestId('t-site')).toHaveClass(/away/);
    await page.getByTestId('site-yes').tap();
    await expect(page.getByTestId('t-site')).not.toHaveClass(/away/);
    expect(await heard(page)).toEqual(['build']);
  });

  test('both thumbs at once, and a hand at the rim', async ({ page }) => {
    await open(page, 'debug&seed=1&faction=analyticals');
    const { mine } = await squads(page), cdp = await page.context().newCDPSession(page);
    await page.evaluate((ids) => window.__AW__.select(ids), mine);
    await listen(page);
    const touch = (type: string, ...p: [number, number, number][]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: p.map(([x, y, id]) => ({ x, y, id })) });
    const [sx, sy] = await centre(page, 'tempo-05');
    await touch('touchStart', [480, 200, 0]); await touch('touchStart', [480, 200, 0], [sx, sy, 1]); await page.waitForTimeout(50); await touch('touchEnd', [sx, sy, 1]);
    await expect.poll(async () => (await snap(page)).tempo).toBe(0.5);
    await touch('touchEnd', [480, 200, 0]);
    await page.waitForTimeout(400);
    const hand = await Hand.on(page), before = await heard(page);
    for (const [x, y] of [[3, 200], [841, 300], [30, 388], [40, 22], [200, 22]] as P[]) { await hand.tap(x, y); await page.waitForTimeout(350); }
    expect(await heard(page)).toEqual(before);
  });

  test('a crowd stays chosen, groups come back, the army is found, and a paused order counts once', async ({ page }) => {
    await open(page, 'debug&seed=1&faction=analyticals');
    const { mine } = await squads(page), hand = await Hand.on(page);
    await page.evaluate((ids) => window.__AW__.select(ids), mine);
    await hand.tap(...await entity(page, mine[1]));
    await page.waitForTimeout(400);
    expect((await snap(page)).selected).toHaveLength(4);
    await page.getByTestId('t-squad-1').tap();
    await page.getByTestId('t-off').tap();
    expect((await snap(page)).selected).toHaveLength(0);
    await page.getByTestId('t-squad-1').tap();
    expect((await snap(page)).selected).toHaveLength(4);
    await hand.drag([560, 330], [200, 120]); await hand.drag([560, 330], [200, 120]);
    await page.getByTestId('t-army').tap(); await page.waitForTimeout(350);
    const [x] = await entity(page, mine[1]);
    expect(x).toBeGreaterThan(80); expect(x).toBeLessThan(680);
    await page.getByTestId('tempo-0').tap();
    for (const p of [[330, 300], [380, 320], [430, 300]] as P[]) { await hand.tap(...p); await page.waitForTimeout(350); }
    expect((await snap(page)).waiting).toBe(1);
  });

  test('a skill and an ultimate without a place wait for a yes; leaving is asked twice', async ({ page }) => {
    await open(page, 'debug&seed=1&faction=stochastics');
    const hand = await Hand.on(page);
    await page.evaluate(() => { const g = window.__AW__, h = [...g.sim.buildings.values()].find((b) => b.owner === 0)!; g.sim.spawnBuilding(0, 'assimilator', h.tx + 8, h.ty + 6, true); Object.assign(g.sim.players[0], { data: 900, compute: 400 }); });
    await listen(page);
    await expect(page.getByTestId('ace-button')).toHaveAttribute('data-stage', 'ready');
    await page.getByTestId('ace-button').tap();
    await expect(page.getByTestId('t-site')).toBeVisible();
    await page.waitForTimeout(400);
    expect(await heard(page)).toEqual([]);
    await page.getByTestId('site-yes').tap();
    await expect.poll(() => heard(page)).toEqual(['ultimate']);
    await page.waitForTimeout(500);
    await page.getByTestId('pause').tap();
    const out = await centre(page, 'resign');
    await hand.tap(...out); await page.waitForTimeout(80); await hand.tap(...out);
    await page.waitForTimeout(300);
    expect((await snap(page)).phase).toBe('playing');
    await hand.tap(...out);
    await expect.poll(async () => (await snap(page)).phase).toBe('over');
  });

  test('in a fight: an aim keeps to its enemy, a crowd survives quick taps, and nothing is armed for the dead', async ({ page }) => {
    await open(page, 'debug&seed=1&faction=analyticals');
    const { mine, foe } = await squads(page), hand = await Hand.on(page);
    const tide = await page.evaluate(([type, ids]) => { const g = window.__AW__, u = g.sim.units.get((ids as number[])[3])!, t = g.sim.spawnUnit(0, type as 'theis', u.x + 40, u.y); g.select([...(ids as number[]), t.id]); return t.id; }, [SKILLED, mine] as const);
    // Quick taps on one of the many, as in a retreat.
    const a = await entity(page, mine[1]);
    for (let i = 0; i < 4; i++) { await hand.tap(...a); await page.waitForTimeout(150); }
    await hand.down(a); await page.waitForTimeout(500); await hand.up();
    expect((await snap(page)).selected).toHaveLength(5);
    // The marker is on the enemy, goes with it, and the yes is a yes although the place lies beside the card.
    await page.evaluate(([f, t]) => { const g = window.__AW__, u = g.sim.units.get(f)!, w = g.sim.units.get(t)!; u.x = w.x + 150; u.y = w.y - 40; }, [foe, tide]);
    await listen(page);
    await page.getByTestId('cmd-skill').tap();
    await expect(page.getByTestId('t-site')).not.toHaveClass(/away/);
    await page.evaluate((f) => { const u = window.__AW__.sim.units.get(f)!; u.x += 40; u.y -= 30; }, foe);
    await page.waitForTimeout(150);
    const apart = await page.evaluate((f) => { const g = window.__AW__ as unknown as { at: { x: number; y: number }; sim: { units: Map<number, { x: number; y: number }> } }, u = g.sim.units.get(f)!; return Math.hypot(g.at.x - u.x, g.at.y - u.y); }, foe);
    expect(apart).toBeLessThan(8);
    await page.getByTestId('site-yes').tap();
    await expect.poll(() => heard(page)).toEqual(['skill']);
    // Its bearer falls while the next one is armed.
    await page.getByTestId('cmd-skill').tap();
    await expect(page.getByTestId('t-site')).toHaveClass(/barred/);
    await page.evaluate((t) => window.__AW__.sim.units.delete(t), tide);
    await expect(page.getByTestId('t-site')).toHaveCount(0);
  });

  test('a finger that came down for a building gives no order once the other thumb has said yes; gaps of the card are ground', async ({ page }) => {
    await open(page, 'debug&seed=1&faction=analyticals');
    await rich(page); await listen(page);
    const cdp = await page.context().newCDPSession(page), touch = (type: string, ...p: [number, number, number][]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: p.map(([x, y, id]) => ({ x, y, id })) });
    await page.evaluate(() => { const g = window.__AW__; g.setGuide(false); g.select([[...g.sim.units.values()].find((u) => u.owner === 0)!.id]); });
    await page.getByTestId('cmd-build').tap(); await page.getByTestId('cmd-build-boundary').tap();
    await page.waitForTimeout(300);
    const [x, y] = await centre(page, 'site-yes');
    await touch('touchStart', [120, 340, 0]); await touch('touchStart', [120, 340, 0], [x, y, 1]); await page.waitForTimeout(50); await touch('touchEnd', [x, y, 1]); await page.waitForTimeout(50); await touch('touchEnd', [120, 340, 0]);
    await page.waitForTimeout(500);
    expect(await heard(page)).toEqual(['build']);
    // A drag that begins in an empty place of the card moves the ground.
    const { mine } = await squads(page), hand = await Hand.on(page);
    await page.evaluate((ids) => window.__AW__.select(ids), mine);
    await page.waitForTimeout(500);
    const was = await view(page);
    await hand.drag([800, 356], [700, 356]);
    expect((await view(page)).left).toBeGreaterThan(was.left + 40);
  });

  test('a skill is aimed first', async ({ page }) => {
    await open(page, 'debug&seed=1&faction=analyticals');
    await page.evaluate((type) => { const g = window.__AW__, h = [...g.sim.buildings.values()].find((b) => b.owner === 0)!; g.select([g.sim.spawnUnit(0, type as 'theis', h.x + 110, h.y + 60).id]); }, SKILLED);
    await listen(page);
    const hand = await Hand.on(page);
    await page.getByTestId('cmd-skill').tap();
    await expect(page.getByTestId('t-site')).toBeVisible();
    await hand.drag([560, 330], [500, 300]);
    expect(await heard(page)).toEqual([]);
    await page.getByTestId('site-yes').tap();
    await expect.poll(() => heard(page)).toEqual(['skill']);
  });
});

for (const [name, width, height, free] of [['phone', 844, 390, 0.7], ['phone', 915, 412, 0.7], ['phone', 667, 375, 0.6], ['tablet', 1180, 820, 0.6], ['tablet', 1024, 768, 0.55]] as const) {
  test.describe(`${width} x ${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
    test('every button can be hit, none lies over another, and the ground stays free', async ({ page }) => {
      await open(page, 'debug&seed=1&faction=analyticals');
      expect((await snap(page)).layout).toBe(name);
      await page.evaluate(() => window.__AW__.setGuide(false));
      const { mine } = await squads(page);
      const states: [string, () => Promise<unknown>][] = [
        ['nothing', async () => {}],
        ['worker', () => page.evaluate(() => { const g = window.__AW__; g.select([[...g.sim.units.values()].find((u) => u.owner === 0)!.id]); })],
        ['buildings', () => page.getByTestId('cmd-build').tap()],
        ['site', () => page.getByTestId('cmd-build-boundary').tap()],
        ['army', async () => { await page.getByTestId('site-no').tap(); await page.evaluate((ids) => window.__AW__.select(ids), mine); }],
        ['hall', () => page.evaluate(() => { const g = window.__AW__; g.select([[...g.sim.buildings.values()].find((b) => b.owner === 0)!.id]); })],
      ];
      for (const [state, go] of states) {
        await go();
        await page.waitForTimeout(250);
        const m = await measure(page);
        expect({ state, small: m.small, out: m.out, over: m.over, wide: m.wide, high: m.high }).toEqual({ state, small: [], out: [], over: [], wide: false, high: false });
        console.log(`${width}x${height} ${state}: ${(m.free * 100).toFixed(0)}% free`);
        expect(m.free, state).toBeGreaterThan(free);
      }
    });
  });
}

test.describe('phone upright', () => {
  test.use({ ...phone, viewport: { width: 390, height: 844 } });
  test('asks to be turned, holds the match, and leads on to watching or the menu', async ({ page }) => {
    await open(page, 'debug&seed=1&faction=analyticals');
    await expect(page.getByTestId('t-turn')).toBeVisible();
    const tick = () => page.evaluate(() => window.__AW__.sim.tick);
    const t = await tick(); await page.waitForTimeout(500); expect(await tick()).toBe(t);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.getByTestId('t-turn')).toHaveCount(0);
    await expect.poll(tick).toBeGreaterThan(t);
    await page.waitForTimeout(1200);
    // Turned away and back in the middle of a match, time waits for the player.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByTestId('t-turn')).toBeVisible();
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.getByTestId('t-frozen')).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('turn-watch').tap();
    await expect.poll(async () => page.evaluate(() => !!window.__AW__.getSnapshot().watch)).toBe(true);
    await expect(page.getByTestId('t-turn')).toHaveCount(0);
  });
  test('back to the menu', async ({ page }) => {
    await open(page, 'debug&seed=1&faction=analyticals');
    await page.getByTestId('turn-menu').tap();
    await expect(page.getByTestId('versus')).toBeVisible();
  });
});

test('a desk with a mouse keeps everything as it was', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, 'debug&seed=1&faction=analyticals');
  expect(await snap(page)).toMatchObject({ layout: 'desk', light: false, tempo: 1, site: null });
  await expect(page.locator('[data-layout], .t-rail, .t-card, .t-clear')).toHaveCount(0);
});
