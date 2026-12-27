import { writeFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import type { BuildingType, UnitType } from '../src/data';
import { TOP, click, layoutIsSound, open, shot, test, toVersus, raised } from './helpers';

async function begin(page: Page): Promise<void> {
  await open(page);
  await toVersus(page);
  await page.getByTestId('start').click();
  await raised(page);
  await expect(page.getByTestId('start')).toHaveCount(0);
}
const data = async (page: Page): Promise<number> => Number(await page.getByTestId('data').textContent());

/** What the player owns, in screen coordinates. */
const mine = (page: Page) => page.evaluate((top) => {
  const g = window.__AW__, s = g.sim;
  const at = (e: { x: number; y: number }) => ({ x: e.x - g.camX, y: e.y - g.camY + top });
  return {
    tick: s.tick, cam: { x: g.camX, y: g.camY }, selected: [...g.selection],
    workers: [...s.units.values()].filter((u) => u.owner === 0 && u.type === 'probe').map((u) => ({ id: u.id, wx: u.x, wy: u.y, order: u.orders[0]?.t, ...at(u) })),
    buildings: [...s.buildings.values()].filter((b) => b.owner === 0).map((b) => ({ id: b.id, type: b.type, done: b.done, ...at(b) })),
    wells: [...s.resources.values()].filter((r) => r.res === 'data').map((r) => ({ id: r.id, ...at(r) })).filter((r) => r.x > 20 && r.x < 1260 && r.y > 60 && r.y < 600),
  };
}, TOP);

/** Drags a box with the real mouse around all workers. */
async function boxWorkers(page: Page): Promise<void> {
  const { workers } = await mine(page);
  expect(workers.length).toBe(5);
  const xs = workers.map((w) => w.x), ys = workers.map((w) => w.y);
  await page.mouse.move(Math.min(...xs) - 26, Math.min(...ys) - 26);
  await page.mouse.down();
  await page.mouse.move(Math.max(...xs) + 26, Math.max(...ys) + 26, { steps: 6 });
  await page.mouse.up();
  const after = await mine(page);
  expect(after.selected.sort()).toEqual(workers.map((w) => w.id).sort());
}

test('loads, starts a match and fits the viewport', async ({ page }) => {
  await open(page);
  await layoutIsSound(page);
  await shot(page, '00-menu');
  await toVersus(page);
  await layoutIsSound(page);
  await page.getByTestId('start').click();
  await raised(page);
  await expect(page.getByTestId('clock')).toHaveText('00:02', { timeout: 10_000 });
  const s = await mine(page);
  expect(s.tick).toBeGreaterThanOrEqual(48);
  await layoutIsSound(page);
  await shot(page, '01-opening-base-fog');
});

test('box-selected workers mine and Data really rises', async ({ page }) => {
  await begin(page);
  await boxWorkers(page);
  await expect(page.getByTestId('multi').locator('button')).toHaveCount(5);
  const before = await data(page);
  const { wells } = await mine(page);
  expect(wells.length).toBeGreaterThan(0);
  await page.mouse.click(wells[0].x, wells[0].y, { button: 'right' });
  await expect.poll(async () => (await mine(page)).workers.every((w) => w.order === 'gather')).toBe(true);
  // At least one full trip per worker: five loads of 8.
  await expect.poll(() => data(page), { timeout: 40_000 }).toBeGreaterThanOrEqual(before + 40);
  await layoutIsSound(page);
});

test('builds a boundary tower: Data is deducted, one more building, and it finishes', async ({ page }) => {
  await begin(page);
  const start = await mine(page);
  expect(start.buildings.length).toBe(1);
  await page.mouse.click(start.workers[0].x, start.workers[0].y - 4);
  await expect(page.getByTestId('cmd-build')).toBeVisible();
  await page.getByTestId('cmd-build').hover();
  await expect(page.getByTestId('tooltip')).toBeVisible();
  await page.getByTestId('cmd-build').click();
  await expect(page.getByTestId('cmd-build-darcy')).toHaveAttribute('aria-disabled', 'true');
  await page.getByTestId('cmd-build-boundary').click();

  const site = await page.evaluate((top) => {
    const g = window.__AW__, hall = [...g.sim.buildings.values()].find((b) => b.owner === 0)!;
    for (let r = 3; r < 9; r++) for (let dy = -r; dy <= r; dy++) for (let dx = r; dx >= -r; dx--) {
      const tx = hall.tx + dx, ty = hall.ty + dy;
      if (dx < 4 || g.sim.siteProblem(0, 'boundary', tx, ty)) continue;
      return { x: (tx + 1) * 32 - g.camX, y: (ty + 1) * 32 - g.camY + top };
    }
    return null;
  }, TOP);
  expect(site).not.toBeNull();
  await page.mouse.move(site!.x, site!.y, { steps: 4 });
  await page.waitForTimeout(150);
  await shot(page, '02-selection-and-field-preview');
  const before = await data(page);
  expect(before).toBe(150);
  await page.mouse.click(site!.x, site!.y);
  await expect.poll(async () => (await mine(page)).buildings.length, { timeout: 15_000 }).toBe(2);
  await expect.poll(() => data(page)).toBe(before - 100);
  await expect.poll(async () => (await mine(page)).buildings.find((b) => b.type === 'boundary')?.done, { timeout: 60_000 }).toBe(true);
  // The tower raises the bandwidth cap from 10 to 18.
  await expect(page.getByTestId('bandwidth')).toHaveText('5/18');
});

test('minimap moves the view, and an A-Move is carried out', async ({ page }) => {
  await begin(page);
  await boxWorkers(page);
  await page.keyboard.press('a');
  const before = await mine(page);
  const hall = before.buildings[0];
  await page.mouse.click(hall.x + 230, hall.y + 60);
  await expect.poll(async () => (await mine(page)).workers.some((w) => w.order === 'amove')).toBe(true);
  await expect.poll(async () => {
    const now = await mine(page);
    return Math.min(...now.workers.map((w, i) => Math.hypot(w.wx - before.workers[i].wx, w.wy - before.workers[i].wy)));
  }, { timeout: 15_000 }).toBeGreaterThan(60);

  const box = (await page.getByTestId('minimap').boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.5);
  const cam = (await mine(page)).cam;
  // The clicked spot becomes the centre of the 1280x576 view, within one minimap pixel (about 10 px).
  expect(Math.abs(cam.x - (0.6 * 64 * 32 - 640))).toBeLessThan(12);
  expect(Math.abs(cam.y - (0.5 * 48 * 32 - 288))).toBeLessThan(12);
  expect(cam.x).not.toBe(before.cam.x);
});

test('firefight: A-Move kills enemies, the wall goes up, siege guns stand on their mesh', async ({ page }) => {
  await open(page, 'debug&scenario=skirmish');
  const army = await page.evaluate(() => {
    const g = window.__AW__;
    g.select([...g.sim.units.values()].filter((u) => u.owner === 0 && u.type !== 'probe').map((u) => u.id));
    return { mine: g.selection.size, foes: [...g.sim.units.values()].filter((u) => u.owner === 1 && u.type === 'upwind').length };
  });
  expect(army).toEqual({ mine: 10, foes: 9 });
  await page.keyboard.press('a');
  await page.mouse.click(700, 330);
  await page.keyboard.press('f');
  await page.mouse.click(590, 330);
  await expect.poll(() => page.evaluate(() => window.__AW__.sim.walls.length), { timeout: 10_000 }).toBeGreaterThan(0);
  // Let the flow net spread out, then catch both ground projections and a siege pulse in flight at the same moment.
  await page.waitForTimeout(700);
  await page.waitForFunction(() => window.__AW__.sim.walls.length > 0 && window.__AW__.sim.projectiles.some((p) => p.kind === 'arty' && p.age > 5)
    && (window.__AW__.fx as unknown as { beams: { life: number }[] }).beams.some((b) => b.life > 0.2), undefined, { timeout: 10_000, polling: 'raf' });
  expect(await page.evaluate(() => [...window.__AW__.sim.units.values()].filter((u) => u.mode === 'siege').length)).toBe(3);
  await shot(page, '03-firefight-siege-mesh');
  await layoutIsSound(page);
  await expect.poll(() => page.evaluate(() => window.__AW__.sim.players[0].stats.unitsKilled), { timeout: 20_000 }).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => window.__AW__.sim.players[1].stats.damage), { timeout: 20_000 }).toBeGreaterThan(0);
});

/** Aims with U and the real mouse, at a spot given in tiles. Returns where the click went. */
async function launch(page: Page, tx: number, ty: number): Promise<{ x: number; y: number }> {
  const at = await page.evaluate(([x, y, top]) => { const g = window.__AW__; return { x: x * 32 - g.camX, y: y * 32 - g.camY + top }; }, [tx, ty, TOP]);
  await page.mouse.move(at.x, at.y);
  await page.keyboard.press('u');
  // The filter covers the whole map: there is nothing to aim.
  if (await page.evaluate(() => window.__AW__.sim.players[0].faction !== 'stochastics')) {
    await expect(page.getByTestId('ace-label')).toHaveText('選擇落點');
    await page.mouse.click(at.x, at.y);
  }
  await expect.poll(() => page.evaluate(() => window.__AW__.sim.players[0].stats.ultimates)).toBe(1);
  return at;
}
/** Seconds of simulated time since the launch. */
const sinceLaunch = (page: Page, seconds: number, at: number) => page.waitForFunction(([s, t]) => window.__AW__.sim.tick >= t + s * 24, [seconds, at] as const, { polling: 'raf' });

/** Effects of an ultimate in full swing: faction, target, seconds after the launch. */
const CASTS: Record<string, [number, number, number]> = {
  'ultimates&faction=analyticals': [18.5, 25, 2], 'ultimates&faction=analyticals&wave': [18.5, 25, 5.3],
  'ultimates&faction=numerics': [23, 24, 3], 'ultimates&faction=agents': [22.6, 25, 0.8], 'ultimates&faction=stochastics': [18, 25, 0.6],
};

for (const scenario of ['skirmish', 'agents', 'stochastics', ...Object.keys(CASTS)]) test(`ground effects never cover a unit or a bar, and thin out around units: ${scenario}`, async ({ page }) => {
  // Of the drawn picture. In the lit one the ground has a canvas of its own, below everything else.
  await open(page, `debug&stage2=off&scenario=${scenario}`);
  if (scenario === 'skirmish') await page.evaluate(() => {
    const s = window.__AW__.sim, ids = [...s.units.values()].filter((u) => u.type === 'mirror').map((u) => u.id);
    s.issue({ c: 'cast', player: 0, units: ids, x: 620, y: 810 });
  });
  if (scenario === 'skirmish') await page.waitForFunction(() => window.__AW__.sim.walls.length > 0);
  if (scenario in CASTS) {
    const [tx, ty, after] = CASTS[scenario];
    await launch(page, tx, ty);
    const began = await page.evaluate(() => window.__AW__.sim.ultimates[0].at);
    await sinceLaunch(page, after, began);
  } else await page.waitForTimeout(900);
  // A graphics card does not draw the same picture the same way twice: a few pixels differ by up to 7 of 255 steps. Without one they are equal.
  const m = await page.evaluate((noise) => {
    const game = window.__AW__;
    game.togglePause();
    const { renderer: r, fx } = game as unknown as { renderer: import('../src/render/worldRenderer').WorldRenderer; fx: { shake: number } };
    fx.shake = 0;
    const view = (game as unknown as { view(): import('../src/render/worldRenderer').View }).view();
    const { w, h } = view;
    const ground = r.terrain, real = Math.random;
    // The fog fades by the clock, even in a pause. A step between two of the pictures would pass for an effect on the units at its edge.
    const { fog } = r as unknown as { fog: { last: number } }, faded = fog.last;
    fog.last = Infinity;
    Math.random = () => 0.5;
    const frame = (fields: boolean, terrain: string | null): Uint8ClampedArray => {
      const g = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d')!;
      let t = ground;
      if (terrain) {
        t = Object.assign(document.createElement('canvas'), { width: ground.width, height: ground.height });
        const tg = t.getContext('2d')!;
        tg.fillStyle = terrain;
        tg.fillRect(0, 0, t.width, t.height);
      }
      (r as { terrain: HTMLCanvasElement }).terrain = t;
      r.showFields = fields;
      r.render(g, game.sim, view, game.fx, 1, 0);
      return g.getImageData(0, 0, w, h).data;
    };
    // Whatever looks the same on black and on white ground is solid: sprites, bars, rings.
    const black = frame(false, '#000000'), white = frame(false, '#FFFFFF');
    const off = frame(false, null), on = frame(true, null);
    const sheet = r.fields.sheet.getImageData(0, 0, w, h).data;
    (r as { terrain: HTMLCanvasElement }).terrain = ground;
    r.showFields = true;
    Math.random = real;
    fog.last = faded;
    const same = (a: Uint8ClampedArray, b: Uint8ClampedArray, i: number): boolean => a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2];
    const near = new Uint8Array(w * h);
    const out = { effects: game.sim.ultimates.length, units: 0, solid: 0, spoiled: 0, groundLit: 0, under: 0, open: 0 };
    for (const u of game.sim.units.values()) {
      const x = Math.round(u.x - view.camX), y = Math.round(u.y - view.camY);
      // Fields do not thin out around what the player cannot see: that would give it away.
      if (!game.sim.canSee(0, u) || x < 60 || y < 70 || x > w - 60 || y > h - 60) continue;
      out.units++;
      for (let j = y - 60; j < y + 40; j++) for (let i = x - 34; i < x + 34; i++) near[j * w + i] = 1;
      // Where the unit stands: its own footprint.
      for (let j = y - 14; j <= y + 2; j++) for (let i = x - 8; i <= x + 8; i++) out.under = Math.max(out.under, sheet[(j * w + i) * 4 + 3] / 255);
    }
    for (let q = 0; q < w * h; q++) {
      out.open = Math.max(out.open, sheet[q * 4 + 3] / 255);
      if (!near[q]) continue;
      if (same(black, white, q * 4)) { out.solid++; if ([0, 1, 2].some((c) => Math.abs(off[q * 4 + c] - on[q * 4 + c]) > noise)) out.spoiled++; }
      else if (!same(off, on, q * 4)) out.groundLit++;
    }
    return out;
  }, process.env.AW_GPU ? 8 : 0);
  // The comparison only means something if there are units, solid pixels and effects around them.
  expect(m.effects).toBe(scenario in CASTS ? 1 : 0);
  expect(m.units).toBeGreaterThanOrEqual(10);
  expect(m.solid).toBeGreaterThan(8000);
  expect(m.groundLit).toBeGreaterThan(3000);
  expect(m.spoiled).toBe(0);
  // The correlated ground alone: pale enough to lie under everybody without thinning out.
  if (scenario === 'stochastics') return;
  expect(m.under).toBeGreaterThanOrEqual(0.45);
  expect(m.under).toBeLessThanOrEqual(0.61);
  expect(m.open).toBeGreaterThan(0.8);
});

test('defeat: the computer beats an idle player, and a rematch starts clean', async ({ page }) => {
  await begin(page);
  await page.evaluate(async () => {
    for (let i = 0; i < 100 && window.__AW__.sim.winner === null; i++) {
      window.__AW__.fastForward(600);
      await new Promise((r) => setTimeout(r));
    }
  });
  await expect(page.getByTestId('result')).toContainText('數值解收斂');
  await expect(page.getByTestId('result')).toContainText('戰敗');
  const end = await page.evaluate(() => ({ w: window.__AW__.sim.winner, left: [...window.__AW__.sim.buildings.values()].filter((b) => b.owner === 0).length, razed: window.__AW__.sim.players[1].stats.buildingsRazed }));
  expect(end).toEqual({ w: 1, left: 0, razed: 1 });
  await layoutIsSound(page);
  await shot(page, '05-defeat');
  // The report: by the clipboard, by the old way where a frame forbids it, and by hand as the last resort.
  const [seed, version] = await page.evaluate(async () => { const p = '/package.json'; return [window.__AW__.seed, (await (await fetch(p)).json()).version as string] as const; });
  await expect(page.getByTestId('build')).toContainText(`版本 ${version}　種子 ${seed}`);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const button = page.getByTestId('report'), clip = () => page.evaluate(() => navigator.clipboard.readText().then((t) => t.replaceAll('\r', '')));
  await button.click();
  await expect(button).toHaveText('已複製戰報');
  expect(await clip()).toBe(await page.evaluate(() => window.__AW__.report()));
  expect(await clip()).toContain(`seed=${seed}`);
  await page.evaluate(async () => { await navigator.clipboard.writeText('old'); navigator.clipboard.writeText = () => Promise.reject(new Error('blocked')); });
  await button.click();
  await expect.poll(clip).toContain('結果：戰敗');
  await page.evaluate(() => { document.execCommand = () => false; });
  await button.click();
  await expect(page.getByTestId('report-text')).toHaveValue(/結果：戰敗/);
  await layoutIsSound(page);

  await page.getByTestId('again').click();
  await expect(page.getByTestId('result')).toHaveCount(0);
  const s = await mine(page);
  expect(s.tick).toBeLessThan(48);
  expect(s.selected).toEqual([]);
  expect(s.workers.length).toBe(5);
  expect(s.buildings.map((b) => b.type)).toEqual(['axiom']);
  expect(await data(page)).toBe(150);
  // The new match runs, it is not a frozen screen.
  await expect(page.getByTestId('clock')).toHaveText('00:01', { timeout: 10_000 });

  // The other way out of a finished match: back to the menu for another faction.
  await page.keyboard.press('F10');
  await page.getByTestId('resign').click();
  await page.getByTestId('change').click();
  await expect(page.getByTestId('faction-analyticals').locator('input')).toBeChecked();
  await page.getByTestId('faction-agents').click();
  await page.getByTestId('start').click();
  await raised(page);
  await expect.poll(async () => page.evaluate(() => window.__AW__.sim.players.map((p) => p.faction))).toEqual(['agents', 'numerics']);
  expect((await page.evaluate(() => window.__AW__.sim.tick))).toBeLessThan(48);
});

test('victory: a scripted commander wins a full match against the in-game opponent', async ({ page }) => {
  await begin(page);
  await page.evaluate(async () => {
    const path = '/src/ai/index.ts';
    const { createAi } = (await import(/* @vite-ignore */ path)) as typeof import('../src/ai');
    const g = window.__AW__;
    const me = createAi('analyticals', 0, 1, { firstWave: 420, massBefore: 14 });
    for (let i = 0; i < 24 * 60 * 45 && g.sim.winner === null; i++) {
      me.update(g.sim);
      g.fastForward(1);
      if (i % 400 === 0) await new Promise((r) => setTimeout(r));
    }
  });
  await expect(page.getByTestId('result')).toContainText('解析解成立');
  const end = await page.evaluate(() => ({ w: window.__AW__.sim.winner, left: [...window.__AW__.sim.buildings.values()].filter((b) => b.owner === 1).length }));
  expect(end).toEqual({ w: 0, left: 0 });
  await layoutIsSound(page);
  await shot(page, '04-victory');
});

test('agents: black boxes hallucinate on the flank while a guard keeps the main squad sane', async ({ page }) => {
  await open(page, 'debug&scenario=agents');
  const squad = () => page.evaluate(() => {
    const g = window.__AW__, s = g.sim;
    const guards = [...s.units.values()].filter((u) => u.type === 'pinn');
    const boxes = [...s.units.values()].filter((u) => u.type === 'blackbox')
      .map((u) => ({ id: u.id, ood: u.ood, lost: u.runaway > 0, fired: s.tick - u.lastShot < 24, held: guards.some((p) => Math.hypot(p.x - u.x, p.y - u.y) <= 5.5 * 32), x: u.x - g.camX, y: u.y - g.camY }));
    return { boxes, guards: guards.length, factions: s.players.map((p) => p.faction), kinds: [...new Set([...s.units.values()].map((u) => u.type))] };
  });
  const first = await squad();
  expect(first.factions).toEqual(['agents', 'numerics']);
  expect(first.kinds).toEqual(expect.arrayContaining(['blackbox', 'pinn', 'crawler', 'theis', 'upwind', 'mesh']));
  const flank = first.boxes.filter((b) => !b.held).map((b) => b.id);
  expect(flank.length).toBe(3);
  await page.evaluate((id) => window.__AW__.select([id]), flank[0]);
  await expect(page.locator('.bar.ood')).toBeVisible();

  // One of them has lost control and shoots at nothing, another one is glitching, the guard still stands.
  await page.waitForFunction((ids) => {
    const g = window.__AW__, us = ids.map((i) => g.sim.units.get(i));
    return us.some((u) => u && u.runaway > 0) && us.some((u) => u && u.runaway === 0 && u.ood > 60)
      && (g.fx as unknown as { lasers: { kind: string; life: number }[] }).lasers.some((l) => l.kind === 'wild' && l.life > 0.25);
  }, flank, { timeout: 15_000, polling: 'raf' });
  await shot(page, '09-agents-ood-and-calibration');
  const now = await squad();
  expect(now.guards).toBe(1);
  const held = now.boxes.filter((b) => b.held && b.fired);
  expect(held.length).toBeGreaterThan(0);
  expect(held.map((b) => b.ood)).toEqual(held.map(() => 0));
  for (const b of now.boxes.filter((q) => flank.includes(q.id))) { expect(b.y).toBeGreaterThan(20); expect(b.y).toBeLessThan(556); }

  const lost = now.boxes.find((b) => b.lost)!;
  await page.evaluate((id) => window.__AW__.select([id]), lost.id);
  await expect(page.locator('.status')).toContainText('幻覺失控');
  await layoutIsSound(page);
  expect(await page.evaluate(() => window.__AW__.sim.players[0].stats.distilled)).toBeGreaterThan(0);
});

/** The commander of the numerics clicks and types; only waiting is cut short, and money is topped up for the later steps. */
/** Places a building with the real mouse on the first free site and lets it finish. */
async function raise(page: Page, key: string, type: BuildingType, worker: UnitType = 'rover'): Promise<number> {
  const rover = await page.evaluate((w) => [...window.__AW__.sim.units.values()].find((u) => u.owner === 0 && u.type === w && !u.cargo)!.id, worker);
  await page.evaluate((id) => { const g = window.__AW__, u = g.sim.units.get(id)!; g.sim.players[0].data = Math.max(g.sim.players[0].data, 200); g.centerOn(u.x, u.y); }, rover);
  await click(page, rover);
  await page.keyboard.press('b');
  await expect(page.getByTestId(`cmd-build-${type}`)).toHaveAttribute('aria-disabled', 'false');
  await page.keyboard.press(key);
  const site = await page.evaluate(([t, top]) => {
    const g = window.__AW__, hall = [...g.sim.buildings.values()].find((b) => b.owner === 0)!;
    const w = t === 'fvm' || t === 'spawner' || t === 'assimilator' ? 3 : 2;
    if (t === 'refinery' || t === 'sampler') { const n = [...g.sim.resources.values()].find((r) => r.res === 'compute' && !g.sim.siteProblem(0, t, r.tx, r.ty))!; g.centerOn(n.x, n.y); return { x: n.x - g.camX, y: n.y - g.camY + top }; }
    for (let r = 5; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = r; dx >= 4; dx--) {
      if (g.sim.siteProblem(0, t, hall.tx + dx, hall.ty + dy)) continue;
      g.centerOn(hall.x, hall.y);
      return { x: (hall.tx + dx + w / 2) * 32 - g.camX, y: (hall.ty + dy + w / 2) * 32 - g.camY + top };
    }
    throw new Error('no site');
  }, [type, TOP] as const);
  await page.mouse.move(site.x, site.y, { steps: 3 });
  await page.mouse.click(site.x, site.y);
  await page.evaluate(async (t) => {
    const g = window.__AW__;
    for (let i = 0; i < 80 && ![...g.sim.buildings.values()].some((b) => b.owner === 0 && b.type === t && b.done); i++) { g.fastForward(24); await new Promise((r) => setTimeout(r)); }
  }, type);
  const id = await page.evaluate((t) => [...window.__AW__.sim.buildings.values()].find((b) => b.owner === 0 && b.type === t && b.done)?.id ?? 0, type);
  expect(id, type).toBeGreaterThan(0);
  return id;
}

test('menu: all four factions can be chosen, against any of the others', async ({ page }) => {
  await open(page);
  await toVersus(page);
  for (const [f, other, hall] of [['numerics', 'agents', 'command'], ['agents', 'analyticals', 'datalake'], ['stochastics', 'agents', 'prior'], ['analyticals', 'numerics', 'axiom']] as const) {
    await page.getByTestId(`faction-${f}`).click();
    // The same faction is never on offer as an opponent.
    await expect(page.getByTestId(`opponent-${f}`).locator('input')).toBeDisabled();
    await expect(page.getByTestId(`opponent-${f}`).locator('input')).not.toBeChecked();
    await page.getByTestId(`opponent-${other}`).click();
    const map = { numerics: 'river', agents: 'fault', stochastics: 'river', analyticals: 'standard' }[f];
    await page.getByTestId(`map-${map}`).click();
    await layoutIsSound(page);
    // Everything at once, without scrolling and with nothing beyond the edge of the sheet.
    const sheet = await page.locator('.versus').evaluate((s) => {
      const r = s.getBoundingClientRect(), out = [...s.querySelectorAll('.versus-head *, .tactics, .tactics *, .ring b')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && (q.left < r.left || q.right > r.right || q.top < r.top || q.bottom > r.bottom); });
      return { over: s.scrollHeight - s.clientHeight, out: out.length, top: r.top, bottom: innerHeight - r.bottom };
    });
    expect(sheet.over).toBeLessThanOrEqual(0);
    expect(sheet.out).toBe(0);
    expect(Math.min(sheet.top, sheet.bottom)).toBeGreaterThanOrEqual(0);
    if (f === 'numerics') await shot(page, '10-setup-menu');
    if (f === 'stochastics') await shot(page, '30-four-factions-menu');
    await page.getByTestId('start').click();
    await raised(page);
    await expect(page.getByTestId('start')).toHaveCount(0);
    const s = await page.evaluate(() => { const g = window.__AW__; return { f: g.sim.players.map((p) => p.faction), map: g.sim.layout.id, b: [...g.sim.buildings.values()].find((b) => b.owner === 0)!.type, tick: g.sim.tick }; });
    expect(s).toMatchObject({ f: [f, other], b: hall, map });
    await expect.poll(() => page.evaluate(() => window.__AW__.sim.tick)).toBeGreaterThan(10);
    await layoutIsSound(page);
    await page.evaluate(() => window.__AW__.changeSetup());
  }
});

test('address: a faction starts the match at once, what is missing falls back with a message', async ({ page }) => {
  await open(page, 'debug&faction=agents&opponent=analyticals&seed=5');
  await expect(page.getByTestId('start')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__AW__.sim.tick)).toBeGreaterThan(24);
  expect(await page.evaluate(() => window.__AW__.sim.players.map((p) => p.faction))).toEqual(['agents', 'analyticals']);
  await expect(page.getByTestId('notice')).toHaveCount(0);
  await layoutIsSound(page);

  await open(page, 'debug&faction=numerics&map=lake&seed=42');
  await expect(page.getByTestId('notice')).toContainText('地圖不存在');
  expect(await page.evaluate(() => window.__AW__.sim.players.map((p) => p.faction))).toEqual(['numerics', 'analyticals']);
  await layoutIsSound(page);

  await open(page, 'debug&faction=nobody');
  await expect(page.getByTestId('setup-note')).toContainText('陣營不存在');
  await expect(page.getByTestId('start')).toBeVisible();
  await layoutIsSound(page);
});

test('address: every pairing of two different factions starts at once', async ({ page }) => {
  const all = ['analyticals', 'numerics', 'agents', 'stochastics'];
  let n = 0;
  for (const a of all) for (const b of all) {
    if (a === b) continue;
    await open(page, `debug&faction=${a}&opponent=${b}&seed=7`);
    await expect.poll(() => page.evaluate(() => window.__AW__.sim.tick)).toBeGreaterThan(6);
    expect(await page.evaluate(() => window.__AW__.sim.players.map((p) => p.faction))).toEqual([a, b]);
    await expect(page.getByTestId('start')).toHaveCount(0);
    await expect(page.getByTestId('notice')).toHaveCount(0);
    n++;
  }
  expect(n).toBe(12);
});

test('numerics by hand: mine, server, foundry, deploy with D, repair with R, implicit with E, ceasefire with V', async ({ page }) => {
  await open(page, 'debug&faction=numerics&opponent=analyticals&seed=1');
  // Without a ram in the selection D scrolls the view.
  await page.evaluate(() => window.__AW__.select([]));
  const cam = () => page.evaluate(() => window.__AW__.camX);
  const from = await cam();
  await page.keyboard.down('d'); await page.waitForTimeout(250); await page.keyboard.up('d');
  expect(await cam()).toBeGreaterThan(from + 60);
  await page.keyboard.press('Space');
  // The scroll glides out. Clicks of a machine during that time come down on nearly the same spot of the screen, which is a double click.
  await page.waitForFunction(() => { const w = window as unknown as { last?: number }, x = window.__AW__.camX, still = w.last === x; w.last = x; return still; }, undefined, { polling: 100 });

  const rovers = await page.evaluate(() => [...window.__AW__.sim.units.values()].filter((u) => u.owner === 0).map((u) => u.id));
  expect(rovers.length).toBe(5);
  await click(page, rovers[0]);
  for (const id of rovers.slice(1)) { await page.keyboard.down('Shift'); await click(page, id); await page.keyboard.up('Shift'); }
  const { wells } = await mine(page);
  await page.mouse.click(wells[0].x, wells[0].y, { button: 'right' });
  await expect.poll(() => page.evaluate(() => [...window.__AW__.sim.units.values()].filter((u) => u.owner === 0).every((u) => u.orders[0]?.t === 'gather'))).toBe(true);
  await page.evaluate(() => window.__AW__.fastForward(400));
  expect(await page.evaluate(() => window.__AW__.sim.players[0].stats.mined)).toBeGreaterThanOrEqual(40);

  await raise(page, 't', 'server');
  await raise(page, 'e', 'refinery');
  const fvm = await raise(page, 'g', 'fvm');
  await page.evaluate((id) => { const g = window.__AW__; g.sim.players[0].data = 600; g.sim.players[0].compute = 200; const b = g.sim.entity(id)!; g.centerOn(b.x, b.y); }, fvm);
  await click(page, fvm);
  await page.keyboard.press('c');
  await page.keyboard.press('t');
  await page.waitForTimeout(150);
  await page.evaluate(() => window.__AW__.fastForward(24 * 52));
  const army = await page.evaluate(() => Object.fromEntries([...window.__AW__.sim.units.values()].filter((u) => u.owner === 0 && u.type !== 'rover').map((u) => [u.type, u.id])));
  expect(Object.keys(army).sort()).toEqual(['mesh', 'upwind']);

  // D and E on a mixed selection reach the right unit only, and D no longer scrolls.
  const mode = (id: number) => page.evaluate((i) => window.__AW__.sim.units.get(i)?.mode, id);
  await page.evaluate((ids) => { const g = window.__AW__, u = g.sim.units.get(ids[0])!; g.centerOn(u.x, u.y); g.select(ids); }, [army.mesh, army.upwind]);
  await expect(page.locator('.thumb-heat')).toHaveCount(1);
  const still = await cam();
  await page.keyboard.press('d');
  await expect.poll(() => mode(army.mesh)).toBe('siege');
  expect(await mode(army.upwind)).toBe('normal');
  expect(await cam()).toBe(still);
  await page.keyboard.press('e');
  await expect.poll(() => mode(army.upwind)).toBe('implicit');
  expect(await mode(army.mesh)).toBe('siege');
  await page.keyboard.press('e');
  await expect.poll(() => mode(army.upwind)).toBe('normal');

  // Repair: first the ram, then a building.
  for (const id of [army.mesh, fvm]) {
    const rover = await page.evaluate(([i]) => {
      const g = window.__AW__, t = g.sim.entity(i)!;
      const u = [...g.sim.units.values()].filter((k) => k.owner === 0 && k.type === 'rover').sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0];
      t.hp = t.maxHp * 0.6;
      g.select([u.id]);
      g.centerOn(t.x, t.y);
      return u.id;
    }, [id] as const);
    const hp = () => page.evaluate((i) => window.__AW__.sim.entity(i)!.hp, id);
    const hurt = await hp(), paid = await data(page);
    await page.keyboard.press('r');
    await expect(page.locator('.msg.hint')).toContainText('修復');
    await click(page, id);
    await expect.poll(() => page.evaluate((i) => window.__AW__.sim.units.get(i)!.orders[0]?.t, rover)).toBe('repair');
    await expect.poll(hp, { timeout: 25_000 }).toBeGreaterThan(hurt + 12);
    await expect(page.locator('.info')).toContainText('修復中');
    expect(paid).toBeGreaterThan(0);
    if (id === fvm) await shot(page, '11-numerics-repair');
    // A healthy target is refused with a message.
    await page.evaluate((i) => { const t = window.__AW__.sim.entity(i)!; t.hp = t.maxHp; }, id);
    await page.keyboard.press('r');
    await click(page, id);
    await expect(page.getByTestId('notice')).toContainText('無法修復');
    await page.keyboard.press('Escape');
  }

  // Heat, the gauge, and the ceasefire.
  await page.evaluate((id) => {
    const g = window.__AW__, u = g.sim.units.get(id)!;
    g.sim.spawnBuilding(1, 'boundary', Math.floor(u.x / 32) + 7, Math.floor(u.y / 32), true).shield = 1e6;
    g.select([id]);
    g.centerOn(u.x + 100, u.y);
  }, army.mesh);
  const heat = () => page.evaluate((id) => window.__AW__.sim.units.get(id)!.heat, army.mesh);
  await expect(page.locator('.bar.shield')).toHaveCount(0);
  await expect(page.locator('.bar.heat')).toBeVisible();
  await expect(page.locator('.bar.heat.hot')).toHaveCount(0);
  await expect.poll(heat, { timeout: 30_000 }).toBeGreaterThan(60);
  await expect(page.locator('.bar.heat.hot')).toBeVisible();
  await page.keyboard.press('v');
  await expect(page.locator('.status')).toContainText('停火散熱');
  const top = await heat();
  await page.waitForTimeout(1000);
  expect(await heat()).toBeLessThan(top - 8);
  await expect(page.locator('.bar.heat.hot')).toHaveCount(0, { timeout: 8000 });
  await layoutIsSound(page);
});

test('stochastics by hand: mine, mutate a node inside the field, pool, B digs in, U casts at once', async ({ page }) => {
  await open(page, 'debug&faction=stochastics&opponent=numerics&seed=1');
  const own = (type: UnitType) => page.evaluate((t) => [...window.__AW__.sim.units.values()].filter((u) => u.owner === 0 && u.type === t).map((u) => u.id), type);
  const seeds = await own('seed');
  expect(seeds.length).toBe(5);
  await page.keyboard.press('u');
  await expect(page.getByTestId('notice')).toContainText('需要先建造');

  await click(page, seeds[0]);
  for (const id of seeds.slice(1)) { await page.keyboard.down('Shift'); await click(page, id); await page.keyboard.up('Shift'); }
  const { wells } = await mine(page);
  await page.mouse.click(wells[0].x, wells[0].y, { button: 'right' });
  await expect.poll(() => page.evaluate(() => [...window.__AW__.sim.units.values()].filter((u) => u.owner === 0).every((u) => u.orders[0]?.t === 'gather'))).toBe(true);
  await page.evaluate(() => window.__AW__.fastForward(400));
  expect(await page.evaluate(() => window.__AW__.sim.players[0].stats.mined)).toBeGreaterThanOrEqual(40);

  // Outside every field a node is refused, and nobody mutates.
  await page.evaluate(() => { const g = window.__AW__; g.sim.players[0].data = 500; g.sim.fog[0].reveal(800, 1200, 9); });
  const free = await page.evaluate(() => [...window.__AW__.sim.units.values()].find((u) => u.owner === 0 && !u.cargo)!.id);
  await page.evaluate((id) => window.__AW__.select([id]), free);
  await page.keyboard.press('b');
  await page.getByTestId('cmd-build-spawner').hover();
  await expect(page.getByTestId('tooltip')).toContainText('變異圖節點');
  await page.getByTestId('cmd-build-variogram').hover();
  await expect(page.getByTestId('tooltip')).toContainText('消耗 1 隻隨機種子體');
  await page.keyboard.press('t');
  const outside = await page.evaluate((top) => {
    const g = window.__AW__;
    for (let ty = 8; ty < 44; ty++) for (let tx = 4; tx < 34; tx++) if (g.sim.siteProblem(0, 'variogram', tx, ty) === 'needField') { g.centerOn(tx * 32, ty * 32); return { x: (tx + 1) * 32 - g.camX, y: (ty + 1) * 32 - g.camY + top }; }
    return null;
  }, TOP);
  expect(outside).not.toBeNull();
  await page.mouse.move(outside!.x, outside!.y);
  await page.mouse.click(outside!.x, outside!.y);
  await expect(page.getByTestId('notice')).toHaveText('必須建於空間相關場內');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  expect((await own('seed')).length).toBe(5);

  await raise(page, 't', 'variogram', 'seed');
  expect((await own('seed')).length).toBe(4);
  await raise(page, 'e', 'sampler', 'seed');
  const pool = await raise(page, 'g', 'spawner', 'seed');
  expect((await own('seed')).length).toBe(2);
  await page.evaluate((id) => { const g = window.__AW__; Object.assign(g.sim.players[0], { data: 600, compute: 300 }); const b = g.sim.entity(id)!; g.centerOn(b.x, b.y); }, pool);
  await click(page, pool);
  await page.keyboard.press('t');
  await page.getByTestId('cmd-train-swarm').hover();
  await expect(page.getByTestId('tooltip')).toContainText('一次孵化 2 隻');
  await page.keyboard.press('c');
  await page.waitForTimeout(150);
  await layoutIsSound(page);
  await shot(page, '32-correlation-field-and-pool');
  await page.evaluate(() => window.__AW__.fastForward(24 * 46));
  const [lurkers, swarm] = [await own('lurker'), await own('swarm')];
  expect([lurkers.length, swarm.length]).toEqual([1, 2]);

  // B on a mixed selection digs the lurker in and offers no building.
  const mode = () => page.evaluate((id) => window.__AW__.sim.units.get(id)?.mode, lurkers[0]);
  const seed = (await own('seed'))[0];
  await page.evaluate((ids) => { const g = window.__AW__, u = g.sim.units.get(ids[0])!; g.centerOn(u.x, u.y); g.select(ids); }, [lurkers[0], swarm[0], seed]);
  await expect(page.getByTestId('cmd-burrow')).toBeVisible();
  await expect(page.getByTestId('cmd-build')).toHaveCount(0);
  await page.keyboard.press('b');
  await expect.poll(mode).toBe('burrowed');
  await expect(page.getByTestId('cmd-build-variogram')).toHaveCount(0);
  await page.evaluate((id) => window.__AW__.select([id]), lurkers[0]);
  await expect(page.locator('.status')).toContainText('潛地隱形');
  await page.mouse.click(700, 420, { button: 'right' });
  await expect(page.getByTestId('notice')).toContainText('潛地中');
  await layoutIsSound(page);
  await page.keyboard.press('b');
  await expect.poll(mode).toBe('normal');

  // U: refused without cost first, then at once, wherever the pointer is.
  await page.evaluate(() => {
    const s = window.__AW__.sim, hall = [...s.buildings.values()].find((b) => b.owner === 0)!;
    for (let r = 4; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (!s.has(0, 'assimilator') && !s.siteProblem(0, 'assimilator', hall.tx + dx, hall.ty + dy)) s.spawnBuilding(0, 'assimilator', hall.tx + dx, hall.ty + dy, true);
    s.players[0].compute = 84;
  });
  await page.keyboard.press('u');
  await expect(page.getByTestId('notice')).toContainText('算力經費不足');
  expect(await page.evaluate(() => [window.__AW__.sim.players[0].compute, window.__AW__.sim.players[0].stats.ultimates])).toEqual([84, 0]);
  await page.evaluate(() => { window.__AW__.sim.players[0].compute = 300; });
  await expect(page.getByTestId('ace-label')).toHaveText('可施放');
  await page.keyboard.press('u');
  await expect(page.getByTestId('cast')).toHaveText('我方施放「EnKF 全域資料同化」');
  await expect(page.getByTestId('ace')).not.toHaveClass(/aiming/);
  expect(await page.evaluate(() => [window.__AW__.sim.players[0].stats.ultimates, window.__AW__.mode.m])).toEqual([1, 'none']);
  await expect(page.getByTestId('ace-label')).toHaveText(/^冷卻 7\d 秒$/);
  // The slot itself works like the key.
  await page.evaluate(() => { window.__AW__.fastForward(24 * 76); window.__AW__.sim.players[0].compute = 300; });
  await expect(page.getByTestId('ace-label')).toHaveText('可施放');
  await page.getByTestId('ace-button').click();
  await expect.poll(() => page.evaluate(() => window.__AW__.sim.players[0].stats.ultimates)).toBe(2);
  await page.mouse.move(640, 300);
  await page.getByTestId('ace-button').hover();
  await expect(page.getByTestId('ace').locator('.tooltip')).toContainText('不需指定落點');
  await layoutIsSound(page);
});

test('an enemy lurker in the ground is neither on screen, nor on the minimap, nor under the pointer until it is detected', async ({ page }) => {
  await open(page, 'debug&faction=numerics&opponent=stochastics&seed=1');
  const id = await page.evaluate(() => {
    const g = window.__AW__, s = g.sim;
    s.nav.terrain.fill(0); s.nav.blocked.fill(0);
    const u = s.spawnUnit(1, 'lurker', 18.5 * 32, 25.5 * 32), gun = s.spawnUnit(0, 'upwind', 18.5 * 32, 29.5 * 32);
    gun.hp = gun.maxHp = 1e6; gun.holdFire = true;
    s.issue({ c: 'hold', player: 0, units: [gun.id] });
    s.issue({ c: 'toggleMode', player: 1, units: [u.id] });
    g.centerOn(u.x, u.y);
    g.fastForward(40);
    return u.id;
  });
  /** Pixels that change when the unit is taken out of the world, on the field and on the minimap. */
  const traces = () => page.evaluate((i) => {
    const g = window.__AW__, u = g.sim.units.get(i)!, inner = g as unknown as { view(): import('../src/render/worldRenderer').View; renderer: import('../src/render/worldRenderer').WorldRenderer; minimap: HTMLCanvasElement; drawMinimap(n: number): void };
    if (!g.paused) g.togglePause();
    // The fog moves on by the clock: it has to stand still between two pictures.
    const view = inner.view(), real = Math.random, clock = performance.now, at = clock.call(performance);
    Math.random = () => 0.5; performance.now = () => at;
    const field = (): Uint8ClampedArray => { const c = Object.assign(document.createElement('canvas'), { width: view.w, height: view.h }).getContext('2d')!; inner.renderer.render(c, g.sim, view, g.fx, 1, 0); return c.getImageData(0, 0, view.w, view.h).data; };
    const map = (): Uint8ClampedArray => { inner.drawMinimap(0); return inner.minimap.getContext('2d')!.getImageData(0, 0, inner.minimap.width, inner.minimap.height).data; };
    const diff = (a: Uint8ClampedArray, b: Uint8ClampedArray): number => { let n = 0; for (let k = 0; k < a.length; k += 4) if (a[k] !== b[k] || a[k + 1] !== b[k + 1] || a[k + 2] !== b[k + 2]) n++; return n; };
    const f1 = field(), m1 = map();
    g.sim.units.delete(i);
    const f2 = field(), m2 = map();
    g.sim.units.set(i, u);
    Math.random = real; performance.now = clock;
    const pick = (g as unknown as { pick(x: number, y: number): { id: number } | null }).pick(u.x, u.y);
    g.togglePause();
    return { mode: u.mode, exposed: u.exposed, lit: g.sim.fog[0].visibleAt(u.x, u.y), field: diff(f1, f2), map: diff(m1, m2), picked: pick?.id === i };
  }, id);
  expect(await traces()).toEqual({ mode: 'burrowed', exposed: false, lit: true, field: 0, map: 0, picked: false });
  // It shoots all the while, and that does not change anything.
  await expect.poll(() => page.evaluate(() => { const u = [...window.__AW__.sim.units.values()].find((k) => k.owner === 0 && k.type === 'upwind')!; return u.hp < u.maxHp; })).toBe(true);
  expect((await traces()).picked).toBe(false);
  // The fog on screen clears a little later than the one in the rules.
  await page.waitForTimeout(900);
  await shot(page, '33-ambush-unseen');

  // A ram comes within six tiles.
  await page.evaluate(() => { const s = window.__AW__.sim, u = s.spawnUnit(0, 'mesh', 23 * 32, 28 * 32); u.holdFire = true; s.issue({ c: 'hold', player: 0, units: [u.id] }); });
  await expect.poll(() => page.evaluate((i) => window.__AW__.sim.units.get(i)!.exposed, id)).toBe(true);
  const now = await traces();
  expect(now).toMatchObject({ mode: 'burrowed', exposed: true, picked: true });
  expect(now.field).toBeGreaterThan(300);
  expect(now.map).toBeGreaterThan(3);
  await shot(page, '34-ambush-detected');
});

test('MISS and hot spots cover no unit, bar or label', async ({ page }) => {
  await open(page, 'debug&stage2=off&scenario=stochastics');
  await page.waitForTimeout(700);
  const m = await page.evaluate(() => {
    const g = window.__AW__, s = g.sim, inner = g as unknown as { view(): import('../src/render/worldRenderer').View; renderer: import('../src/render/worldRenderer').WorldRenderer };
    g.togglePause();
    const { renderer: r } = inner, view = inner.view(), { w, h } = view, real = Math.random, terrain = r.terrain;
    Math.random = () => 0.5;
    const frame = (words: boolean, ground: string | null): Uint8ClampedArray => {
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d')!;
      let t = terrain;
      if (ground) { t = Object.assign(document.createElement('canvas'), { width: terrain.width, height: terrain.height }); const tg = t.getContext('2d')!; tg.fillStyle = ground; tg.fillRect(0, 0, t.width, t.height); }
      (r as { terrain: HTMLCanvasElement }).terrain = t;
      const seen = [...s.units.values()].filter((u) => s.canSee(0, u));
      g.fx.labels = words ? seen.filter((_, i) => i % 4 === 0).map((u) => ({ x: u.x, y: u.y - 10, life: 0.6, text: 'MISS / 雜訊', color: '#A7F3D0' })) : [];
      const at = g.fx.labels.map((l) => [l.x, l.y]);
      r.render(c, s, view, g.fx, 1, 0);
      moved = g.fx.labels.filter((l, i) => l.x !== at[i][0] || l.y !== at[i][1]).length;
      return c.getImageData(0, 0, w, h).data;
    };
    let moved = 0;
    r.showFields = false;
    const black = frame(false, '#000000'), white = frame(false, '#FFFFFF'), off = frame(false, null), on = frame(true, null), placed = moved;
    // The hot spots alone: the same picture without anything out of sight.
    const hidden = [...s.units.values()].filter((u) => !s.canSee(0, u));
    for (const u of hidden) s.units.delete(u.id);
    const cold = frame(false, null);
    for (const u of hidden) s.units.set(u.id, u);
    (r as { terrain: HTMLCanvasElement }).terrain = terrain;
    r.showFields = true;
    Math.random = real;
    const same = (a: Uint8ClampedArray, b: Uint8ClampedArray, i: number): boolean => a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2];
    const out = { solid: 0, words: 0, spoiled: 0, hot: 0, hotSpoiled: 0, placed };
    const near = new Uint8Array(w * h);
    for (const u of s.units.values()) {
      if (!s.canSee(0, u)) continue;
      const x = Math.round(u.x - view.camX), y = Math.round(u.y - view.camY);
      for (let j = Math.max(0, y - 40); j < Math.min(h, y + 26); j++) for (let i = Math.max(0, x - 26); i < Math.min(w, x + 26); i++) near[j * w + i] = 1;
    }
    for (let q = 0; q < w * h; q++) {
      const solid = near[q] === 1 && same(black, white, q * 4);
      if (solid) out.solid++;
      if (!same(off, on, q * 4)) { out.words++; if (solid) out.spoiled++; }
      if (!same(off, cold, q * 4)) { out.hot++; if (solid) out.hotSpoiled++; }
    }
    return out;
  });
  expect(m.solid).toBeGreaterThan(8000);
  expect(m.placed).toBeGreaterThan(1);
  expect(m.words).toBeGreaterThan(600);
  expect(m.spoiled).toBe(0);
  expect(m.hot).toBeGreaterThan(300);
  expect(m.hotSpoiled).toBe(0);
  await page.evaluate(() => window.__AW__.togglePause());
  await page.waitForFunction(() => window.__AW__.fx.labels.some((l) => l.text.startsWith('MISS') && l.life < 0.6), undefined, { timeout: 20_000, polling: 'raf' });
  await shot(page, '37-miss-and-hot-spots');
});

test('numerics in a real match: rams fight with the heat gauge on screen', async ({ page }) => {
  // The course of a match depends on how many ticks ran while the page loaded; with this seed the clash comes regardless.
  await open(page, 'debug&faction=numerics&opponent=analyticals&seed=2');
  const found = await page.evaluate(async () => {
    const path = '/src/ai/index.ts';
    const { createAi } = (await import(/* @vite-ignore */ path)) as typeof import('../src/ai');
    const g = window.__AW__, me = createAi('numerics', 0, 1);
    for (let i = 0; i < 20_000 && g.sim.winner === null; i++) {
      me.update(g.sim);
      g.fastForward(1);
      if (i % 300 === 0) await new Promise((r) => setTimeout(r));
      const ram = [...g.sim.units.values()].find((u) => u.owner === 0 && u.mode === 'siege' && u.heat > 60 && u.heat < 90 && u.stun === 0);
      const near = ram && [...g.sim.units.values()].filter((u) => Math.hypot(u.x - ram.x, u.y - ram.y) < 11 * 32);
      if (ram && near!.filter((u) => u.owner === 1 && u.type !== 'probe').length >= 3 && near!.filter((u) => u.owner === 0).length >= 5) {
        const foe = near!.find((u) => u.owner === 1)!;
        g.centerOn((ram.x + foe.x) / 2, (ram.y + foe.y) / 2);
        g.select([ram.id]);
        return g.sim.tick;
      }
    }
    return 0;
  });
  expect(found).toBeGreaterThan(0);
  await expect(page.locator('.bar.heat')).toBeVisible();
  await page.waitForTimeout(300);
  await shot(page, '12-numerics-battle');
  await layoutIsSound(page);
});

test('OOD labels stand above every unit, even in a tight pack', async ({ page }) => {
  await open(page, 'debug&faction=agents&opponent=numerics&seed=3');
  await page.evaluate(() => {
    const g = window.__AW__, h = [...g.sim.buildings.values()].find((b) => b.owner === 0)!;
    const x = h.x + 330, y = h.y + 40;
    for (let i = 0; i < 9; i++) { const u = g.sim.spawnUnit(0, 'blackbox', x + (i % 3) * 27, y + Math.floor(i / 3) * 27); u.ood = 92 - i; if (i % 4 === 0) u.runaway = 60; }
    for (let i = 0; i < 6; i++) g.sim.spawnUnit(0, 'crawler', x - 30 + i * 24, y + 88);
    g.centerOn(x, y);
  });
  await page.waitForTimeout(120);
  const m = await page.evaluate(() => {
    const game = window.__AW__;
    game.togglePause();
    const { renderer: r } = game as unknown as { renderer: import('../src/render/worldRenderer').WorldRenderer };
    const view = (game as unknown as { view(): import('../src/render/worldRenderer').View }).view();
    const g = Object.assign(document.createElement('canvas'), { width: view.w, height: view.h }).getContext('2d')!;
    const tags: { x: number; y: number }[] = [], fill = g.fillRect.bind(g);
    // A label is the only 34 x 14 plate in the game.
    g.fillRect = (x, y, w, h) => { if (w === 34 && h === 14) { const t = g.getTransform(); tags.push({ x: x + t.e, y: y + t.f }); } fill(x, y, w, h); };
    game.fx = Object.assign(game.fx, { shake: 0 });
    r.render(g, game.sim, view, game.fx, 1, 0);
    const lost = [...game.sim.units.values()].filter((u) => u.runaway > 0 || u.ood > 60).length;
    const pixels = g.getImageData(0, 0, view.w, view.h).data;
    let spoiled = 0, seen = 0;
    for (const t of tags) for (let j = 0; j < 14; j++) for (let i = 0; i < 34; i++) {
      const q = ((t.y + j) * view.w + t.x + i) * 4, c = (pixels[q] << 16) | (pixels[q + 1] << 8) | pixels[q + 2];
      seen++;
      if (c !== 0xF59E0B && c !== 0xFF6B1A && c !== 0x0D1013) spoiled++;
    }
    const cut = tags.some((a, i) => tags.some((b, k) => k > i && Math.abs(a.x - b.x) < 34 && Math.abs(a.y - b.y) < 14));
    return { tags: tags.length, lost, seen, spoiled, cut };
  });
  expect(m.lost).toBeGreaterThanOrEqual(8);
  expect(m.tags).toBeGreaterThanOrEqual(5);
  expect(m.seen).toBe(m.tags * 34 * 14);
  expect(m.spoiled).toBe(0);
  expect(m.cut).toBe(false);
  await page.keyboard.press('F10');
  await shot(page, '13-ood-label-layer');
  await layoutIsSound(page);
});

test('the agents as an opponent: they come with black boxes early and move their caches up', async ({ page }) => {
  await open(page, 'debug&faction=analyticals&opponent=agents&seed=2');
  const m = await page.evaluate(async () => {
    const path = '/src/ai/index.ts';
    const { createAi } = (await import(/* @vite-ignore */ path)) as typeof import('../src/ai');
    const g = window.__AW__, me = createAi('analyticals', 0, 2);
    for (let i = 0; i < 12_000 && g.sim.winner === null; i++) {
      me.update(g.sim);
      g.fastForward(1);
      if (i % 300 === 0) await new Promise((r) => setTimeout(r));
      const boxes = [...g.sim.units.values()].filter((u) => u.owner === 1 && u.type === 'blackbox' && g.sim.canSee(0, u) && g.sim.tick - u.lastShot < 20);
      if (boxes.length >= 3) { g.centerOn(boxes[0].x, boxes[0].y); return { tick: g.sim.tick, caches: [...g.sim.buildings.values()].filter((b) => b.owner === 1 && b.type === 'tokenCache').length }; }
    }
    return null;
  });
  expect(m).not.toBeNull();
  expect(m!.tick).toBeLessThan(7200);
  expect(m!.caches).toBeGreaterThanOrEqual(2);
  await page.waitForTimeout(250);
  await shot(page, '14-agents-opponent');
  await layoutIsSound(page);
});

/** The whole map in one picture, without fog. */
async function panorama(page: Page, name: string): Promise<void> {
  const url = await page.evaluate(async () => {
    const g = window.__AW__ as unknown as { sim: import('../src/engine/sim').Sim; fx: import('../src/render/effects').Effects; renderer: import('../src/render/worldRenderer').WorldRenderer; view(): import('../src/render/worldRenderer').View };
    g.sim.fog[0].reveal(1024, 768, 90);
    const c = Object.assign(document.createElement('canvas'), { width: 2048, height: 1536 }), k = c.getContext('2d')!;
    for (let i = 0; i < 40; i++) {
      g.sim.fog[0].version++;
      g.renderer.render(k, g.sim, { ...g.view(), camX: 0, camY: 0, w: 2048, h: 1536 }, g.fx, 1, 0.03);
      await new Promise((r) => setTimeout(r, 20));
    }
    return c.toDataURL('image/png');
  });
  writeFileSync(`artifacts/screenshots/${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
}

for (const [map, no] of [['standard', '15'], ['river', '16'], ['fault', '17']] as const) {
  test(`map ${map}: starts from the address, a rematch keeps it`, async ({ page }) => {
    await open(page, `debug&faction=numerics&map=${map}&seed=42`);
    await expect(page.getByTestId('start')).toHaveCount(0);
    await expect(page.getByTestId('notice')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__AW__.sim.tick)).toBeGreaterThan(24);
    expect(await page.evaluate(() => window.__AW__.sim.layout.id)).toBe(map);
    await layoutIsSound(page);
    await page.evaluate(() => window.__AW__.togglePause());
    await panorama(page, `${no}-map-${map}`);
    await page.keyboard.press('F10');
    await page.keyboard.press('F10');
    await page.getByTestId('resign').click();
    await page.getByTestId('again').click();
    await expect.poll(() => page.evaluate(() => window.__AW__.sim.tick)).toBeGreaterThan(2);
    expect(await page.evaluate(() => [window.__AW__.sim.layout.id, window.__AW__.sim.tick < 200])).toEqual([map, true]);
  });
}

test('river by hand: mine, server, foundry, ram; wells lose head; battle on the bank', async ({ page }) => {
  await open(page, 'debug&faction=numerics&map=river&seed=42');
  const rovers = await page.evaluate(() => [...window.__AW__.sim.units.values()].filter((u) => u.owner === 0).map((u) => u.id));
  await click(page, rovers[0]);
  for (const id of rovers.slice(1)) { await page.keyboard.down('Shift'); await click(page, id); await page.keyboard.up('Shift'); }
  const well = await page.evaluate(() => window.__AW__.sim.wells.find((w) => w.tx === 2 && w.ty === 8)!.id);
  await click(page, well, 'right');
  await expect.poll(() => page.evaluate(() => [...window.__AW__.sim.units.values()].filter((u) => u.owner === 0).every((u) => u.orders[0]?.t === 'gather'))).toBe(true);
  await page.evaluate(() => window.__AW__.fastForward(500));
  expect(await page.evaluate(() => window.__AW__.sim.players[0].stats.mined)).toBeGreaterThanOrEqual(40);

  await raise(page, 't', 'server');
  await raise(page, 'e', 'refinery');
  const fvm = await raise(page, 'g', 'fvm');
  await page.evaluate((id) => { const g = window.__AW__; g.sim.players[0].data = 600; g.sim.players[0].compute = 200; const b = g.sim.entity(id)!; g.centerOn(b.x, b.y); }, fvm);
  await click(page, fvm);
  await page.keyboard.press('c');
  await page.waitForTimeout(150);
  await page.evaluate(() => window.__AW__.fastForward(24 * 40));
  const ram = await page.evaluate(() => [...window.__AW__.sim.units.values()].find((u) => u.owner === 0 && u.type === 'mesh')!.id);
  await page.evaluate((id) => { const g = window.__AW__, u = g.sim.units.get(id)!; g.centerOn(u.x, u.y); }, ram);
  await click(page, ram);
  await page.keyboard.press('d');
  await expect.poll(() => page.evaluate((id) => window.__AW__.sim.units.get(id)!.mode, ram)).toBe('siege');
  await layoutIsSound(page);

  // The panel of an overpumped well tells its head and what a trip still brings.
  await page.evaluate((id) => { const g = window.__AW__, w = g.sim.wells.find((k) => k.id === id)!; w.head = 20; g.select([]); g.centerOn(w.x, w.y); }, well);
  await page.waitForTimeout(200);
  await click(page, well);
  await expect(page.locator('.bar.head.low')).toBeVisible();
  await expect(page.locator('.info')).toContainText('水位不足');
  await expect(page.locator('.info')).toContainText('滿載 8');
  await shot(page, '21-well-panel');
  await layoutIsSound(page);

  // A staged clash over the northern bridge, with overpumped wells on the bank below it.
  const clash = await page.evaluate(() => {
    const g = window.__AW__, s = g.sim, T = 32;
    const wells = [[24, 18], [26, 20], [26, 23]].map(([x, y]) => s.wells.find((w) => w.tx === x && w.ty === y)!);
    wells.forEach((w, i) => { w.head = [80, 38, 12][i]; });
    for (const w of wells) { const u = s.spawnUnit(0, 'rover', w.x - 44, w.y); s.issue({ c: 'gather', player: 0, units: [u.id], target: w.id }); }
    const rams = [0, 1].map((i) => s.spawnUnit(0, 'mesh', 23.2 * T, (10.4 + i * 3.4) * T));
    const line = [0, 1, 2, 3, 4, 5].map((i) => s.spawnUnit(0, 'upwind', 26.4 * T, (10.2 + i * 0.75) * T));
    s.issue({ c: 'toggleMode', player: 0, units: rams.map((u) => u.id) });
    s.issue({ c: 'hold', player: 0, units: line.map((u) => u.id) });
    s.fog[0].reveal(31 * T, 16 * T, 14);
    g.fastForward(72);
    for (const u of rams) u.heat = 44;
    const foes = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => s.spawnUnit(1, 'theis', (32.2 + Math.floor(i / 4) * 1.2) * T, (10.6 + (i % 4)) * T));
    const mage = s.spawnUnit(1, 'mirror', 34.6 * T, 12 * T);
    mage.energy = 200;
    s.issue({ c: 'amove', player: 1, units: foes.map((u) => u.id), x: 24 * T, y: 12 * T });
    s.issue({ c: 'cast', player: 1, units: [mage.id], x: 30.4 * T, y: 13 * T });
    const before = s.players.map((p) => p.stats.damage);
    g.fastForward(84);
    g.select([rams[0].id]);
    g.centerOn(28.5 * T, 16.5 * T);
    return { damage: s.players.map((p, i) => p.stats.damage - before[i]), heat: rams[0].heat, seen: foes.filter((u) => !u.dead && s.canSee(0, u)).length };
  });
  expect(clash.damage[0]).toBeGreaterThan(0);
  expect(clash.damage[1]).toBeGreaterThan(0);
  expect(clash.heat).toBeGreaterThan(40);
  expect(clash.seen).toBeGreaterThanOrEqual(3);
  await expect(page.locator('.bar.heat')).toBeVisible();
  await page.waitForTimeout(150);
  await shot(page, '18-river-battle');
  await layoutIsSound(page);
});

test('overpumped clay gives way: cracks, slow ground, a warning', async ({ page }) => {
  await open(page, 'debug&faction=analyticals&opponent=numerics&seed=3');
  await page.evaluate(() => {
    const g = window.__AW__, s = g.sim, wells = [[2, 40], [3, 42], [6, 43]].map(([x, y]) => s.wells.find((w) => w.tx === x && w.ty === y)!);
    s.spawnBuilding(0, 'axiom', 8, 37, true);
    for (const w of wells) { w.head = 31; const u = s.spawnUnit(0, 'probe', w.x + 40, w.y - 26); s.issue({ c: 'gather', player: 0, units: [u.id], target: w.id }); }
    const squad = [0, 1, 2].map((i) => s.spawnUnit(0, 'theis', (5.3 + i) * 32, 41.2 * 32));
    g.select([squad[0].id]);
    g.centerOn(12 * 32, 40 * 32);
  });
  // The warning comes while the ground cracks, three seconds before it gives way: afterwards it would be of no use.
  await expect(page.getByTestId('notice')).toContainText('地面快崩落了', { timeout: 15_000 });
  expect(await page.evaluate(() => window.__AW__.sim.sinks.length)).toBe(0);
  await expect.poll(() => page.evaluate(() => window.__AW__.sim.sinks.length), { timeout: 15_000 }).toBeGreaterThan(0);
  await expect(page.locator('.info')).toContainText('移速 -40%');
  await page.waitForTimeout(700);
  await shot(page, '19-subsidence');
  await layoutIsSound(page);
});

test('fault: a real match reaches the broken corridor', async ({ page }) => {
  await open(page, 'debug&faction=analyticals&opponent=numerics&map=fault&seed=1');
  const tick = await page.evaluate(async () => {
    const path = '/src/ai/index.ts';
    const { createAi } = (await import(/* @vite-ignore */ path)) as typeof import('../src/ai');
    const g = window.__AW__, me = createAi('analyticals', 0, 1);
    for (let i = 0; i < 24_000 && g.sim.winner === null; i++) {
      me.update(g.sim);
      g.fastForward(1);
      if (i % 300 === 0) await new Promise((r) => setTimeout(r));
      const fighting = [...g.sim.units.values()].filter((u) => u.type !== 'probe' && u.type !== 'rover' && g.sim.nav.terrainAt(u.x, u.y) === 2 && g.sim.tick - u.lastShot < 24);
      if (fighting.filter((u) => u.owner === 0).length >= 3 && fighting.some((u) => u.owner === 1)) { g.centerOn(fighting[0].x, fighting[0].y); return g.sim.tick; }
    }
    return 0;
  });
  expect(tick).toBeGreaterThan(0);
  await page.waitForTimeout(300);
  await shot(page, '20-fault-battle');
  await layoutIsSound(page);
});

test('ultimate by hand: every stage of the ace slot, build with B C, aim with U, Esc, field and minimap', async ({ page }) => {
  await open(page, 'debug&faction=analyticals&opponent=numerics&seed=1');
  const slot = page.getByTestId('ace'), label = page.getByTestId('ace-label'), strips: string[] = [];
  const stage = async (name: string, text: RegExp): Promise<void> => {
    await expect(slot).toHaveAttribute('data-stage', name);
    await expect(label).toHaveText(text);
    await layoutIsSound(page);
    strips.push((await slot.screenshot()).toString('base64'));
  };
  const casts = () => page.evaluate(() => window.__AW__.sim.players[0].stats.ultimates);
  await page.evaluate(() => window.__AW__.select([]));

  await stage('barracks', /^需兵營$/);
  await page.keyboard.press('u');
  await expect(page.getByTestId('notice')).toContainText('需要先建造');

  // The way there is not the subject: tower and school stand at once, the money too.
  await page.evaluate(() => {
    const g = window.__AW__, s = g.sim, hall = [...s.buildings.values()].find((b) => b.owner === 0)!;
    const put = (type: BuildingType): void => {
      for (let r = 4; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || s.siteProblem(0, type, hall.tx + dx, hall.ty + dy)) continue;
        s.spawnBuilding(0, type, hall.tx + dx, hall.ty + dy, true);
        return;
      }
    };
    put('boundary'); put('darcy');
    Object.assign(s.players[0], { data: 600, compute: 500 });
  });
  await stage('building', /^需終極建築$/);

  // A worker, B, C, left click.
  const { workers } = await mine(page);
  await page.evaluate((id) => window.__AW__.select([id]), workers[0].id);
  await page.keyboard.press('b');
  await page.getByTestId('cmd-build-sanctum').hover();
  await expect(page.getByTestId('tooltip')).toContainText('200');
  await page.keyboard.press('c');
  const site = await page.evaluate((top) => {
    const g = window.__AW__, hall = [...g.sim.buildings.values()].find((b) => b.owner === 0)!;
    for (let r = 3; r < 14; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const tx = hall.tx + dx, ty = hall.ty + dy, x = (tx + 1.5) * 32 - g.camX, y = (ty + 1.5) * 32 - g.camY + top;
      if (x > 60 && x < 1220 && y > 100 && y < 560 && !g.sim.siteProblem(0, 'sanctum', tx, ty)) return { x, y };
    }
    return null;
  }, TOP);
  expect(site).not.toBeNull();
  await page.mouse.click(site!.x, site!.y);
  await expect(slot).toHaveAttribute('data-stage', 'site', { timeout: 20_000 });
  expect(await page.evaluate(() => window.__AW__.sim.players[0].compute)).toBeLessThanOrEqual(300);
  await page.evaluate(() => { window.__AW__.select([]); window.__AW__.fastForward(24 * 20); });
  await stage('site', /^施工 \d+%$/);
  await page.evaluate(() => window.__AW__.fastForward(24 * 26));
  await stage('ready', /^可施放$/);

  // Esc and the right button put the aim away at no cost; the slot itself works like the key.
  await page.mouse.move(640, 300);
  await page.keyboard.press('u');
  await stage('ready', /^選擇落點$/);
  await page.keyboard.press('Escape');
  await expect(label).toHaveText('可施放');
  await page.getByTestId('ace-button').click();
  await expect(label).toHaveText('選擇落點');
  await page.mouse.click(640, 300, { button: 'right' });
  await expect(label).toHaveText('可施放');
  // Unknown ground is refused, and the aim stays.
  const compute = await page.evaluate(() => window.__AW__.sim.players[0].compute);
  await page.keyboard.press('u');
  const map = (await page.getByTestId('minimap').boundingBox())!;
  await page.mouse.click(map.x + map.width * 0.9, map.y + map.height * 0.9);
  await expect(page.getByTestId('notice')).toContainText('尚未探勘');
  await expect(label).toHaveText('選擇落點');
  expect(await casts()).toBe(0);
  expect(await page.evaluate(() => window.__AW__.sim.players[0].compute)).toBe(compute);

  // Field.
  await page.mouse.click(site!.x, site!.y);
  await expect.poll(casts).toBe(1);
  await expect(page.getByTestId('cast')).toContainText('我方施放「延遲達西共鳴核」');
  await stage('waiting', /^冷卻 7\d 秒$/);
  await page.keyboard.press('u');
  await expect(page.getByTestId('notice')).toContainText('冷卻中');

  // Minimap, once the cooldown is over.
  await page.evaluate(() => { window.__AW__.fastForward(24 * 76); window.__AW__.sim.players[0].compute = 300; });
  await expect(label).toHaveText('可施放');
  await page.keyboard.press('u');
  const cam = await page.evaluate(() => window.__AW__.camX);
  const hall = await page.evaluate(() => { const b = [...window.__AW__.sim.buildings.values()].find((k) => k.owner === 0)!; return { x: b.x, y: b.y }; });
  const spot = { x: map.x + (hall.x / (64 * 32)) * map.width, y: map.y + (hall.y / (48 * 32)) * map.height };
  await page.mouse.click(spot.x, spot.y);
  await expect.poll(casts).toBe(2);
  const hit = await page.evaluate(() => { const f = window.__AW__.sim.ultimates[0]; return { x: f.x, y: f.y, cam: window.__AW__.camX }; });
  expect(Math.hypot(hit.x - hall.x, hit.y - hall.y)).toBeLessThan(32);
  expect(hit.cam).toBe(cam);

  // The charge of the agents.
  await open(page, 'debug&scenario=ultimates&faction=agents');
  await page.evaluate(() => { const s = window.__AW__.sim; for (const u of [...s.units.values()]) if (u.owner === 0 && u.type !== 'crawler') s.units.delete(u.id); s.players[0].charge = 48; });
  await stage('waiting', /^充能 48\/100$/);
  await page.keyboard.press('u');
  await expect(page.getByTestId('notice')).toContainText('充能不足');
  await page.getByTestId('ace-button').hover();
  await expect(slot.locator('.tooltip')).toContainText('神經算子');
  await layoutIsSound(page);
  await shot(page, '29-ace-tooltip');

  const sheet = await page.context().newPage();
  await sheet.setViewportSize({ width: 946, height: 216 });
  await sheet.setContent(`<body style="margin:16px;background:#0D1013;display:flex;gap:20px">${strips.map((b) => `<img src="data:image/png;base64,${b}">`).join('')}</body>`);
  await sheet.screenshot({ path: 'artifacts/screenshots/28-ace-slot-stages.png' });
  await sheet.close();
  expect(strips.length).toBe(7);
});

test('four ultimates in battle: picture, banner, effect on the enemy', async ({ page }) => {
  test.setTimeout(120_000);
  for (const [f, name, tx, ty, shots] of [
    ['analyticals', '延遲達西共鳴核', 18.5, 25, [[2.2, '23-darcy-field'], [5.35, '24-darcy-wave']]],
    ['numerics', '全隱式耦合壓密', 23, 24, [[4, '25-compaction']]],
    ['agents', '神經算子零樣本編排', 22.6, 25, [[0.8, '26-airdrop-telegraph'], [2.2, '27-airdrop-squad']]],
    ['stochastics', 'EnKF 全域資料同化', 18, 25, [[0.9, '35-enkf-launch'], [3.2, '36-enkf-battle']]],
  ] as const) {
    await open(page, `debug&scenario=ultimates&faction=${f}`);
    const foes = () => page.evaluate(() => [...window.__AW__.sim.units.values(), ...window.__AW__.sim.buildings.values()].reduce((m, e) => m + (e.owner === 1 ? e.hp + e.shield : 0), 0));
    const before = await foes();
    await launch(page, tx, ty);
    const began = await page.evaluate(() => window.__AW__.sim.ultimates[0].at);
    await expect(page.getByTestId('cast')).toHaveText(`我方施放「${name}」`);
    for (const [s, file] of shots) { await sinceLaunch(page, s, began); await shot(page, file); }
    await layoutIsSound(page);
    if (f === 'agents') expect(await page.evaluate(() => [...window.__AW__.sim.units.values()].filter((u) => u.squad).length)).toBe(4);
    expect(await foes()).toBeLessThan(before - 100);
  }
});

test('an enemy ultimate is announced, its place only when it is in sight; the freeze is picture only', async ({ page }) => {
  await open(page, 'debug&faction=analyticals&opponent=numerics&seed=1');
  const r = await page.evaluate(() => {
    const g = window.__AW__, s = g.sim, inner = g as unknown as { step(p: boolean): void; freeze: number };
    const home = [...s.buildings.values()].find((b) => b.owner === 0)!, away = [...s.buildings.values()].find((b) => b.owner === 1)!;
    const cast = (at: { x: number; y: number }): { text: string; freeze: number; ticks: number } => {
      s.players[1].compute = 300; s.players[1].ultimateAt = 0; inner.freeze = 0;
      const t = s.tick;
      s.fog[1].reveal(at.x, at.y, 3);
      s.issue({ c: 'ultimate', player: 1, x: at.x, y: at.y });
      inner.step(true);
      return { text: g.getSnapshot().cast!.text, freeze: inner.freeze, ticks: s.tick - t };
    };
    s.spawnBuilding(1, 'thmFoundry', away.tx - 6, away.ty - 5, true);
    return { hidden: cast(away), open: cast(home) };
  });
  expect(r.hidden).toEqual({ text: '敵方施放「全隱式耦合壓密」，落點不明', freeze: 0, ticks: 1 });
  expect(r.open.text).toBe('敵方施放「全隱式耦合壓密」');
  expect(r.open.freeze).toBeCloseTo(0.06, 5);
  expect(r.open.ticks).toBe(1);
  await expect(page.getByTestId('cast')).toBeVisible();
  await layoutIsSound(page);
});

test('sprite sheet: every unit in eight directions, buildings and well levels', async ({ page }) => {
  await page.goto('/gallery.html');
  await page.waitForFunction(() => document.title.startsWith('ready'));
  await page.locator('#c').screenshot({ path: 'artifacts/screenshots/06-sprite-sheet.png' });
  await page.goto('/gallery.html?buildings');
  await page.waitForFunction(() => document.title.startsWith('ready'));
  await page.locator('#c').screenshot({ path: 'artifacts/screenshots/07-buildings.png' });
  await page.goto('/gallery.html?agents');
  await page.waitForFunction(() => document.title.startsWith('ready'));
  await page.locator('#c').screenshot({ path: 'artifacts/screenshots/08-agents-sprite-sheet.png' });
  await page.goto('/gallery.html?stochastics');
  await page.waitForFunction(() => document.title.startsWith('ready'));
  await page.locator('#c').screenshot({ path: 'artifacts/screenshots/31-stochastics-sprite-sheet.png' });
  await page.goto('/gallery.html?ultimates');
  await page.waitForFunction(() => document.title.startsWith('ready'));
  await page.locator('#c').screenshot({ path: 'artifacts/screenshots/22-ultimate-buildings.png' });
});

test('an easy match is chosen in the menu, plays easy and says so in its report', async ({ page }) => {
  await open(page);
  await toVersus(page);
  await expect(page.getByTestId('difficulty-standard').locator('input')).toBeChecked();
  await page.getByTestId('difficulty-easy').click();
  await layoutIsSound(page);
  await shot(page, '76-difficulty');
  await page.getByTestId('start').click();
  await raised(page);
  const easy = await page.evaluate(() => { const g = window.__AW__ as unknown as { ai: { style: { army?: unknown } }; report(): string }; return { army: g.ai.style.army, report: g.report() }; });
  expect(easy.army).toBeTruthy();
  expect(easy.report).toContain('（簡單）');
  await open(page, /\?(\S+)/.exec(easy.report)![1] + '&debug');
  expect(await page.evaluate(() => { const g = window.__AW__ as unknown as { ai: { style: { army?: unknown } }; phase: string }; return [g.phase, !!g.ai.style.army]; })).toEqual(['playing', true]);
});

test('on a narrow window the numbers of a unit stay clear of the group keys', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await open(page, 'debug&seed=1&faction=stochastics&opponent=agents');
  await page.evaluate(() => { const g = window.__AW__, h = [...g.sim.buildings.values()].find((b) => b.owner === 0)!; g.select([g.sim.spawnUnit(0, 'lurker', h.x + 90, h.y + 90).id]); });
  await expect(page.locator('.stats')).toContainText('相剋');
  const m = await page.evaluate(() => {
    const at = [...document.querySelectorAll('.info-body *')].map((e) => e.getBoundingClientRect());
    return { right: Math.max(...at.map((r) => r.right)), bottom: Math.max(...at.map((r) => r.bottom)), keys: document.querySelector('.groups')!.getBoundingClientRect().left };
  });
  expect(m.right).toBeLessThanOrEqual(m.keys);
  expect(m.bottom).toBeLessThanOrEqual(640);
});
