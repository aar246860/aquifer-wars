import { expect, type Page } from '@playwright/test';
import type { BuildingType, FactionId, UnitType } from '../src/data';
import { existsSync } from 'node:fs';
import { LAUNCH, SCRIPTS, STANDBY, inTurn, paged, type Script } from '../src/comms/lines';
import type { Rank } from '../src/comms/machine';
import { TOP, click, layoutIsSound, open as plain, shot, test } from './helpers';

/** The drawn portrait: it stands wherever there is no sculpted one, and here its dots are counted. The sculpted ones have bust.spec.ts. */
const open = (page: Page, query = 'debug&seed=1'): Promise<void> => plain(page, `${query}&portraits=drawn`);

interface Cast { foe: FactionId; name: string; barracks: BuildingType; supply: BuildingType; worker: UnitType; line: UnitType; tactical: UnitType; trouble: string }
const SIDES: Record<FactionId, Cast> = {
  analyticals: { foe: 'numerics', name: '鏡像井召喚師', barracks: 'darcy', supply: 'boundary', worker: 'probe', line: 'theis', tactical: 'mirror', trouble: 'fracture' },
  numerics: { foe: 'agents', name: '加密網格攻城車', barracks: 'fvm', supply: 'server', worker: 'rover', line: 'upwind', tactical: 'mesh', trouble: 'heat' },
  agents: { foe: 'stochastics', name: '物理守恆守衛', barracks: 'proxyPrinter', supply: 'tokenCache', worker: 'crawler', line: 'blackbox', tactical: 'pinn', trouble: 'ood' },
  stochastics: { foe: 'analyticals', name: '克利金潛伏者', barracks: 'spawner', supply: 'variogram', worker: 'seed', line: 'swarm', tactical: 'lurker', trouble: 'exposed' },
};
const ALL = Object.keys(SIDES) as FactionId[];
const EDGE = { hurt: [255, 74, 58], other: [255, 176, 32] };

const comms = (page: Page) => page.getByTestId('comms');
const caption = (page: Page) => page.getByTestId('caption');
/** First pages of all lines of that kind. */
const firsts = (f: FactionId, r: Rank, part: keyof Script): RegExp =>
  new RegExp(`^(${SCRIPTS[f][r][part].map((l) => paged(l).pages[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`);
const picture = (page: Page): Promise<number[]> => page.getByTestId('portrait').evaluate((c: HTMLCanvasElement) => [...c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data]);
/** Share of the dots that differ clearly. */
const differs = (a: number[], b: number[]): number => {
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) n++;
  return n / (a.length / 4);
};
/** The warning border flashes: waits for a moment in which it is on. */
const edgeIs = (page: Page, color: number[]) => page.waitForFunction((want) => {
  const c = document.querySelector<HTMLCanvasElement>('[data-testid=portrait]')!, d = c.getContext('2d')!.getImageData(1, 60, 1, 1).data;
  return want.every((v, i) => Math.abs(d[i] - v) < 4);
}, color, { polling: 'raf', timeout: 5000 });

/** One tactical unit of ours on open ground, one enemy in sight but out of its range, and no computer that moves it. */
async function duel(page: Page, f: FactionId): Promise<{ own: number; foe: number }> {
  await open(page, `debug&seed=1&faction=${f}&opponent=${SIDES[f].foe}`);
  return page.evaluate(([type, foeType]) => {
    const g = window.__AW__, s = g.sim;
    s.nav.terrain.fill(0); s.nav.blocked.fill(0);
    const own = s.spawnUnit(0, type, 24 * 32, 26 * 32), foe = s.spawnUnit(1, foeType, 30.2 * 32, 26 * 32);
    (g as unknown as { ai: null }).ai = null;
    s.issue({ c: 'hold', player: 0, units: [own.id] });
    foe.hp = foe.maxHp = 5000;
    g.centerOn(27 * 32, 26 * 32);
    g.fastForward(6);
    if (!s.canSee(0, foe)) throw new Error('the enemy has to be in sight');
    return { own: own.id, foe: foe.id };
  }, [SIDES[f].tactical, SIDES[SIDES[f].foe].worker] as const);
}

for (const f of ALL) test(`the face of the ${f} answers clicks, orders, trouble and a launch`, async ({ page }) => {
  const s = SIDES[f];
  const { own, foe } = await duel(page, f);
  await expect(caption(page)).toHaveText(STANDBY);
  await expect(comms(page)).toHaveAttribute('data-mood', 'IDLE');
  const standby = await picture(page);

  // Selected with the real mouse: it nods, says it is ready, and falls quiet again.
  await click(page, own);
  await expect(comms(page)).toHaveAttribute('data-mood', 'SELECT');
  await expect(caption(page)).toHaveText(firsts(f, 'tactical', 'ready'));
  await expect(comms(page)).toHaveAttribute('data-mood', 'IDLE');
  await expect(caption(page)).toHaveText(s.name);
  const idle = await picture(page);
  expect(differs(standby, idle)).toBeGreaterThan(0.2);

  // Right click on the ground, then on the enemy.
  const at = await page.evaluate((top) => { const g = window.__AW__; return { x: 26 * 32 - g.camX, y: 30 * 32 - g.camY + top }; }, TOP);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await expect(comms(page)).toHaveAttribute('data-mood', 'MOVE');
  await expect(caption(page)).toHaveText(firsts(f, 'tactical', 'move'));
  // The word changes at once, the portrait with its next picture.
  await expect.poll(async () => differs(idle, await picture(page))).toBeGreaterThan(0.1);
  await click(page, foe, 'right');
  await expect(comms(page)).toHaveAttribute('data-mood', 'ATTACK');
  await expect(caption(page)).toHaveText(firsts(f, 'tactical', 'attack'));
  await page.keyboard.press('s');
  // The enemy is within reach of a ram, which would go on firing by itself until it is too hot.
  await page.evaluate((i) => { const u = window.__AW__.sim.units.get(i)!; u.holdFire = true; u.heat = 0; }, own);

  // Four clicks on the same unit are one too many; the lines take turns.
  await expect(comms(page)).toHaveAttribute('data-mood', 'IDLE');
  const complaints: string[] = [];
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < 4; i++) {
      await click(page, own);
      if (i < 3) await expect(comms(page)).toHaveAttribute('data-mood', 'SELECT');
      await page.waitForTimeout(380);
    }
    await expect(comms(page)).toHaveAttribute('data-mood', 'ANNOYED');
    await expect(caption(page)).toHaveText(firsts(f, 'tactical', 'annoyed'));
    complaints.push((await comms(page).getAttribute('title'))!);
    if (round === 0) await shot(page, `${ALL.indexOf(f) + 38}-comms-${f}-annoyed`);
    await expect(comms(page)).toHaveAttribute('data-mood', 'IDLE', { timeout: 8000 });
    // Two quiet seconds, and it has forgotten.
    await page.waitForTimeout(2100);
  }
  expect(complaints).toEqual(inTurn(f, 'tactical', 'annoyed', (id) => existsSync(`assets/voice/${f}/${id}.mp3`)).slice(0, 2).map((l) => `${s.name}：${paged(l.text).line}`));

  // Something hits it. The next blow is not worth a warning of its own.
  await page.evaluate((i) => {
    const g = window.__AW__, u = g.sim.units.get(i)!, gun = g.sim.spawnUnit(1, g.sim.players[1].faction === 'numerics' ? 'upwind' : g.sim.players[1].faction === 'agents' ? 'blackbox' : g.sim.players[1].faction === 'stochastics' ? 'swarm' : 'theis', u.x + 60, u.y);
    // It does not fire back, or a ram would soon be too hot as well.
    u.holdFire = true;
    u.hp = u.maxHp = 4000; gun.hp = gun.maxHp = 4000;
    g.sim.issue({ c: 'attack', player: 1, units: [gun.id], target: i, queued: false });
  }, own);
  await expect(comms(page)).toHaveAttribute('data-trouble', 'hurt');
  await expect(comms(page)).toHaveAttribute('data-mood', 'WARNING');
  await edgeIs(page, EDGE.hurt);
  await expect(comms(page)).toHaveAttribute('data-mood', 'IDLE');

  // Trouble of its own kind, which lasts. The state is held up here; that it comes about in play is tested elsewhere.
  await page.evaluate(([i, kind]) => {
    const g = window.__AW__, s = g.sim, u = s.units.get(i)!;
    for (const k of [...s.units.values()]) if (k.owner === 1 && k.id !== i) s.units.delete(k.id);
    const step = s.step.bind(s);
    s.step = () => { step(); if (kind === 'heat') u.heat = 80; if (kind === 'ood') u.ood = 80; if (kind === 'exposed') { u.mode = 'burrowed'; u.exposed = true; } if (kind === 'fracture') u.shield = 0; };
    if (kind === 'fracture') s.onFault = () => true;
  }, [own, s.trouble] as const);
  await expect(comms(page)).toHaveAttribute('data-trouble', s.trouble);
  await edgeIs(page, s.trouble === 'fracture' ? EDGE.hurt : EDGE.other);
  await page.waitForTimeout(1500);
  await expect(comms(page)).toHaveAttribute('data-mood', 'WARNING');
  await shot(page, `${ALL.indexOf(f) + 42}-comms-${f}-warning`);
  // The picture stays, the answer still comes.
  await page.mouse.click(at.x + 40, at.y, { button: 'right' });
  await expect(caption(page)).toHaveText(firsts(f, 'tactical', 'move'));
  await expect(comms(page)).toHaveAttribute('data-mood', 'WARNING');

  // The launch goes over everything, for two and a half seconds.
  await page.evaluate(() => { const g = window.__AW__; g.sim.events.push({ e: 'ultimate', owner: 0, faction: g.sim.players[0].faction, x: 0, y: 0 }); const inner = g as unknown as { comms: import('../src/comms/machine').Comms; selected(): never[] }; inner.comms.observe(g.sim, inner.selected(), g.sim.events); });
  await expect(comms(page)).toHaveAttribute('data-mood', 'ULTIMATE');
  await expect(caption(page)).toHaveText(paged(LAUNCH[f]).pages[0]);
  await layoutIsSound(page);
  await expect(comms(page)).toHaveAttribute('data-mood', 'WARNING');
});

test('a recorded line is heard once, holds its caption, is not chopped up by clicks, and can be switched off', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __said: number[] };
    w.__said = [];
    const start = AudioBufferSourceNode.prototype.start;
    // Synthesised noise lies in a buffer of one second, the recordings are longer.
    AudioBufferSourceNode.prototype.start = function (...a) { if (!this.loop && this.buffer!.duration > 2) w.__said.push(this.buffer!.duration); return start.apply(this, a); };
  });
  const own = (await duel(page, 'stochastics')).own;
  // The first click opens the sound; from then on the lines are being loaded.
  await click(page, own);
  await page.waitForFunction(() => (window.__AW__ as unknown as { audio: import('../src/audio/audio').GameAudio }).audio.voiceBook('stochastics').seconds('tactical-ready-1') > 0);
  const quiet = async () => { await expect(caption(page)).toHaveText(SIDES.stochastics.name, { timeout: 8000 }); await page.waitForTimeout(2100); return page.evaluate(() => (window as unknown as { __said: number[] }).__said.splice(0)); };
  await quiet();
  const line = paged(SCRIPTS.stochastics.tactical.ready[0]).pages[0];
  // Lines take turns; two clicks at most until it is the turn of the recorded one.
  for (let i = 0; i < 3 && (await caption(page).textContent()) !== line; i++) { await quiet(); await click(page, own); await page.waitForTimeout(150); }
  await expect(caption(page)).toHaveText(line);
  await click(page, own);
  await page.waitForTimeout(1800);
  // Longer than a caption without a recording.
  await expect(caption(page)).toHaveText(line);
  expect(await quiet()).toEqual([expect.closeTo(3.8, 0)]);

  await layoutIsSound(page);
  await page.getByTestId('voice').click();
  await expect(page.getByTestId('voice')).toHaveText('開啟語音');
  await layoutIsSound(page);
  await shot(page, '72-voice-off');
  for (let i = 0; i < 3; i++) { await click(page, own); await page.waitForTimeout(1500); await expect(caption(page)).toHaveText(SIDES.stochastics.name); await page.waitForTimeout(1000); }
  expect(await quiet()).toEqual([]);
});

test('a real launch lights up the face, with nobody selected; the filter holds the points for its whole time', async ({ page }) => {
  for (const f of ALL) {
    await open(page, `debug&scenario=ultimates&faction=${f}`);
    const at = await page.evaluate((top) => { const g = window.__AW__; return { x: 20 * 32 - g.camX, y: 25 * 32 - g.camY + top }; }, TOP);
    await page.mouse.move(at.x, at.y);
    await page.keyboard.press('u');
    if (f !== 'stochastics') await page.mouse.click(at.x, at.y);
    await expect(comms(page)).toHaveAttribute('data-mood', 'ULTIMATE');
    await expect(comms(page)).toHaveAttribute('data-rank', 'command');
    await expect(caption(page)).toHaveText(paged(LAUNCH[f]).pages[0]);
    await page.waitForTimeout(700);
    await shot(page, `${ALL.indexOf(f) + 46}-comms-${f}-launch`);
    await expect(comms(page)).toHaveAttribute('data-mood', 'IDLE', { timeout: 4000 });
    const converged = () => page.evaluate(() => window.__AW__.getSnapshot().comms.converged);
    expect(await converged()).toBe(f === 'stochastics');
    if (f === 'stochastics') await expect.poll(converged, { timeout: 12_000 }).toBe(false);
  }
});

test('tight console: a full queue and 12, 32, 33 and 120 units, with every faction', async ({ page }) => {
  const inside = () => page.evaluate(() => {
    const box = (e: Element): DOMRect => e.getBoundingClientRect(), panels = ['.mini', '.comms', '.info', '.ace', '.card'].map((q) => document.querySelector(q)!);
    const bad: string[] = [];
    for (const p of panels) for (const e of p.querySelectorAll('*')) {
      const r = box(e), o = box(p);
      if (r.width && (r.left < o.left - 0.5 || r.right > o.right + 0.5 || r.top < o.top - 0.5 || r.bottom > o.bottom + 0.5)) bad.push(`${p.className} > ${e.className || e.tagName}`);
    }
    // Neighbours inside the info panel do not touch each other.
    const parts = [...document.querySelectorAll('.info-body > *, .groups')].map(box);
    for (let i = 1; i < parts.length; i++) if (parts[i].left < parts[i - 1].right + 4) bad.push(`part ${i} overlaps`);
    const rows = document.querySelector('.grid');
    if (rows) for (const e of rows.children) if (box(e).bottom > box(rows).bottom + 0.5) bad.push('a thumbnail is cut');
    return { bad, gaps: panels.slice(1).map((p, i) => box(p).left - box(panels[i]).right), frame: [box(panels[1]).width, box(panels[1]).height], inner: ['.card-grid', '.queue', '.queue-slots', '.multi', '.grid', '.facts', '.groups', '.ace'].map((q) => document.querySelector(q)).filter((e) => e).map((e) => getComputedStyle(e!).rowGap) };
  });
  for (const f of ALL) {
    const s = SIDES[f];
    await open(page, `debug&seed=1&faction=${f}&opponent=${s.foe}`);
    const id = await page.evaluate(([bar, supply, line]) => {
      const g = window.__AW__, sim = g.sim, b = sim.spawnBuilding(0, bar, 14, 20, true);
      for (let i = 0; i < 4; i++) sim.spawnBuilding(0, supply, 2 + i * 3, 36, true);
      Object.assign(sim.players[0], { data: 5000, compute: 5000 });
      g.centerOn(b.x, b.y);
      for (let i = 0; i < 5; i++) sim.issue({ c: 'train', player: 0, building: b.id, type: line });
      return b.id;
    }, [s.barracks, s.supply, s.line] as const);
    await click(page, id);
    await expect(page.locator('.queue-slots button')).toHaveCount(5);
    await expect(comms(page)).toHaveAttribute('data-rank', 'command');
    await layoutIsSound(page);
    const tight = await inside();
    expect(tight.bad).toEqual([]);
    expect(tight.gaps).toEqual([8, 8, 8, 8].map((v) => expect.closeTo(v, 0)));
    expect(tight.frame).toEqual([120, 148]);
    expect(new Set(tight.inner)).toEqual(new Set(['4px']));
    await shot(page, `${ALL.indexOf(f) + 50}-console-${f}-barracks`);
    for (const n of [12, 32, 33, 120]) {
      await page.evaluate(([count, worker, line, tactical]) => {
        const g = window.__AW__, sim = g.sim;
        for (const u of [...sim.units.values()]) if (u.owner === 0) sim.units.delete(u.id);
        const ids = Array.from({ length: count }, (_, i) => sim.spawnUnit(0, [line, tactical, line, worker][i % 4], (10 + (i % 15)) * 32, (24 + Math.floor(i / 15)) * 32).id);
        g.select(ids);
      }, [n, s.worker, s.line, s.tactical] as const);
      await expect(page.locator('.multi-head b')).toHaveText(`${n} 個單位`);
      await expect(page.getByTestId('multi').locator('button')).toHaveCount(Math.min(n, 32));
      if (n > 32) await expect(page.getByTestId('more')).toHaveText(`+${n - 32}`); else await expect(page.getByTestId('more')).toHaveCount(0);
      // The head line hides what does not fit, so ask it directly.
      expect(await page.locator('.multi-head').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
      await layoutIsSound(page);
      const m = await inside();
      expect(m.bad).toEqual([]);
      expect(new Set(m.inner)).toEqual(new Set(['4px']));
      if (n === 12 || n === 120) await shot(page, `${ALL.indexOf(f) + 54 + (n === 120 ? 4 : 0)}-console-${f}-${n}-units`);
    }
  }
});

test('every page of every line fits into the caption, measured with the real font', async ({ page }) => {
  await open(page);
  const texts = [...ALL.flatMap((f) => [...(Object.values(SCRIPTS[f]).flatMap((s) => Object.values(s).flat()) as string[]), LAUNCH[f]]).flatMap((l) => paged(l).pages), STANDBY];
  const cut = await page.evaluate((list) => {
    const p = document.querySelector<HTMLElement>('[data-testid=caption]')!, probe = p.cloneNode() as HTMLElement, out: string[] = [];
    p.parentElement!.append(probe);
    for (const t of list) { probe.textContent = t; const r = document.createRange(); r.selectNodeContents(probe); if (r.getBoundingClientRect().width > 114) out.push(t); }
    probe.remove();
    return out;
  }, texts);
  expect(texts.length).toBeGreaterThan(200);
  expect(cut).toEqual([]);
});

test('an enemy that is lost from sight leaves the panel; one in sight stays', async ({ page }) => {
  await open(page, 'debug&faction=numerics&opponent=stochastics&seed=1');
  const { lurker, hall } = await page.evaluate(() => {
    const g = window.__AW__, s = g.sim;
    s.nav.terrain.fill(0); s.nav.blocked.fill(0);
    (g as unknown as { ai: null }).ai = null;
    const u = s.spawnUnit(1, 'lurker', 18.5 * 32, 25.5 * 32), eye = s.spawnUnit(0, 'upwind', 18.5 * 32, 29.5 * 32);
    u.holdFire = eye.holdFire = true;
    s.issue({ c: 'hold', player: 0, units: [eye.id] });
    s.issue({ c: 'hold', player: 1, units: [u.id] });
    g.centerOn(u.x, u.y);
    g.fastForward(30);
    return { lurker: u.id, hall: s.spawnBuilding(1, 'variogram', 20, 24, true).id };
  });
  const names = page.locator('.info h2');
  await click(page, lurker);
  await expect(names).toContainText('克利金潛伏者');
  await expect(comms(page)).toHaveAttribute('data-foe', 'true');
  await expect(caption(page)).toHaveText('克利金潛伏者');
  await page.waitForTimeout(500);
  await expect(names).toHaveCount(1);
  // It digs in right before the eyes of the player.
  await page.evaluate((id) => window.__AW__.sim.issue({ c: 'toggleMode', player: 1, units: [id] }), lurker);
  await expect.poll(() => page.evaluate((id) => window.__AW__.sim.units.get(id)!.mode, lurker)).toBe('burrowed');
  await expect(names).toHaveCount(0);
  await expect(caption(page)).toHaveText(STANDBY);
  expect(await page.evaluate(() => window.__AW__.selection.size)).toBe(0);
  // A building that disappears in the fog goes the same way.
  await click(page, hall);
  await expect(names).toContainText('變異圖');
  await page.evaluate(() => { const s = window.__AW__.sim; for (const u of [...s.units.values()]) if (u.type === 'upwind') s.units.delete(u.id); });
  await expect(names).toHaveCount(0);
});

test('while paused the portrait stands still, afterwards it moves again', async ({ page }) => {
  const { own } = await duel(page, 'stochastics');
  await click(page, own);
  await page.keyboard.press('F10');
  await page.waitForTimeout(120);
  const a = await picture(page);
  await page.waitForTimeout(700);
  expect(differs(a, await picture(page))).toBe(0);
  await expect(comms(page)).toHaveAttribute('data-mood', 'SELECT');
  await page.keyboard.press('F10');
  await page.waitForTimeout(700);
  expect(differs(a, await picture(page))).toBeGreaterThan(0.01);
});

test('less motion: no shaking and no flashing border, the warning stays visible', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { own } = await duel(page, 'numerics');
  await click(page, own);
  await page.evaluate((i) => { const s = window.__AW__.sim, u = s.units.get(i)!, step = s.step.bind(s); s.step = () => { step(); u.heat = 80; }; }, own);
  await expect(comms(page)).toHaveAttribute('data-trouble', 'heat');
  await page.waitForTimeout(100);
  const always = await page.evaluate(async () => {
    const c = document.querySelector<HTMLCanvasElement>('[data-testid=portrait]')!;
    let off = 0;
    for (let i = 0; i < 90; i++) { await new Promise(requestAnimationFrame); if (c.getContext('2d')!.getImageData(1, 60, 1, 1).data[0] < 240) off++; }
    return off;
  });
  expect(always).toBe(0);
});

test('swarms carry a bar of 18 by 2, everybody else keeps theirs', async ({ page }) => {
  await open(page, 'debug&scenario=stochastics');
  const sizes = await page.evaluate(() => {
    const g = window.__AW__, inner = g as unknown as { view(): object; renderer: { bars(c: object, s: object, v: object, u: object[], b: object[], x: (u: { x: number }) => number, y: (u: { y: number }) => number): void } }, out: Record<string, string> = {};
    for (const type of ['swarm', 'seed', 'lurker', 'upwind', 'mesh'] as const) {
      const u = [...g.sim.units.values()].find((k) => k.type === type)!, rects: string[] = [];
      Object.assign(u, { hp: u.maxHp, shield: 0, maxShield: 0, heat: 0 });
      u.hp = u.maxHp - 0.001;
      const c = new Proxy({}, { get: (_, k) => (k === 'fillRect' ? (_x: number, _y: number, w: number, h: number) => rects.push(`${w}x${h}`) : k === 'measureText' ? () => ({ width: 1 }) : () => undefined), set: () => true });
      inner.renderer.bars(c, g.sim, inner.view(), [u], [], (k) => k.x, (k) => k.y);
      out[type] = rects[1];
    }
    return out;
  });
  expect(sizes.swarm).toBe('18x2');
  for (const t of ['seed', 'lurker', 'upwind', 'mesh']) { const [w, h] = sizes[t].split('x').map(Number); expect(w).toBeGreaterThanOrEqual(24); expect(h).toBe(3); }
});

test('sheet of all faces', async ({ page }) => {
  for (const [q, name] of [['portraits=2', '62-portraits'], ['portraits', '63-portrait-moods']]) {
    await page.goto(`/gallery.html?${q}`);
    await page.waitForFunction(() => document.title.startsWith('ready'));
    await page.locator('#c').screenshot({ path: `artifacts/screenshots/${name}.png` });
  }
});
