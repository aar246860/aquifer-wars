import { expect, type Page } from '@playwright/test';
import { TOP, click, layoutIsSound, open, raised, shot, test, toVersus } from './helpers';

const lesson = (page: Page) => page.getByTestId('lesson');
/** Steps of the chapter that are behind the player. */
const passed = (page: Page, n: number, timeout = 15_000) => expect(lesson(page).locator('li.done')).toHaveCount(n, { timeout });

/** Where on the page something of the battlefield is. */
const spots = (page: Page, type: string): Promise<{ id: number; x: number; y: number }[]> => page.evaluate(([t, top]) => {
  const g = window.__AW__;
  return [...g.sim.units.values()].filter((u) => u.owner === 0 && u.type === t).map((u) => ({ id: u.id, x: u.x - g.camX, y: u.y - g.camY + top }));
}, [type, TOP] as const);
const mark = (page: Page) => page.evaluate((top) => {
  const g = window.__AW__, m = (g as unknown as { lesson: { mark(): { x: number; y: number } | null } }).lesson.mark()!;
  return { x: m.x - g.camX, y: m.y - g.camY + top };
}, TOP);
/** Drags a box around these, with the mouse. */
async function box(page: Page, at: { x: number; y: number }[]): Promise<void> {
  const xs = at.map((p) => p.x), ys = at.map((p) => p.y);
  await page.mouse.move(Math.min(...xs) - 14, Math.min(...ys) - 18);
  await page.mouse.down();
  await page.mouse.move(Math.max(...xs) + 14, Math.max(...ys) + 14, { steps: 4 });
  await page.mouse.up();
}
/** The panel hides neither what the step points at nor any unit in view. */
async function nothingBehindThePanel(page: Page): Promise<void> {
  const hidden = await page.evaluate((top) => {
    const g = window.__AW__, r = document.querySelector('.lesson')!.getBoundingClientRect();
    const m = (g as unknown as { lesson: { mark(): { x: number; y: number; r: number } | null } }).lesson.mark();
    const things = [...[...g.sim.units.values()].filter((u) => g.sim.canSee(0, u)).map((u) => ({ n: u.type as string, x: u.x, y: u.y, r: u.r })), ...(m ? [{ n: 'mark', ...m }] : [])];
    const console_ = document.querySelector('.console')!.getBoundingClientRect();
    return [...things.filter((t) => t.x + t.r - g.camX > r.left && t.x - t.r - g.camX < r.right && t.y + t.r - g.camY + top > r.top && t.y - t.r - g.camY + top < r.bottom).map((t) => t.n), ...(r.bottom > console_.top ? ['console'] : [])];
  }, TOP);
  expect(hidden).toEqual([]);
  const cut = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.lesson, .lesson *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.textContent));
  expect(cut).toEqual([]);
}

test('lesson: all four chapters by hand, in real time', async ({ page }) => {
  test.setTimeout(420_000);
  await open(page);
  await page.getByTestId('tutorial').click();
  await expect(lesson(page)).toHaveAttribute('data-chapter', '1');
  await raised(page);
  await expect(lesson(page)).toContainText('初始水位預先調為 60');
  await layoutIsSound(page);
  await nothingBehindThePanel(page);
  const began = Date.now();

  const workers = await spots(page, 'probe');
  expect(workers).toHaveLength(5);
  await box(page, workers);
  await passed(page, 1);
  const well = await mark(page);
  await page.mouse.click(well.x, well.y, { button: 'right' });
  await passed(page, 2);
  await page.waitForTimeout(1500);
  await nothingBehindThePanel(page);
  await shot(page, '64-lesson-1-drawdown');
  await passed(page, 3, 70_000);
  await expect(page.getByTestId('lesson-live')).toContainText('每趟 7 數據');
  await layoutIsSound(page);
  await nothingBehindThePanel(page);
  await shot(page, '65-lesson-1-spread-out');
  // Workers walk back and forth, so two of them are picked one by one.
  const two = await spots(page, 'probe');
  await click(page, two[0].id);
  await page.keyboard.down('Shift');
  await click(page, two[1].id);
  await page.keyboard.up('Shift');
  const other = await mark(page);
  await page.mouse.click(other.x, other.y, { button: 'right' });
  await expect(lesson(page)).toHaveAttribute('data-state', 'passed', { timeout: 40_000 });
  await page.getByTestId('lesson-next').click();

  // The way to the first soldier: tower, barracks, compute, and only then can anybody be produced.
  await expect(lesson(page)).toHaveAttribute('data-chapter', '2');
  await raised(page);
  await expect(lesson(page)).toContainText('建造、生產與算力');
  await layoutIsSound(page);
  await nothingBehindThePanel(page);
  const idle = await page.evaluate(() => [...window.__AW__.sim.units.values()].filter((u) => u.owner === 0 && u.orders.length === 0).map((u) => u.id));
  expect(idle).toHaveLength(2);
  await click(page, idle[0]);
  await expect(page.getByTestId('cmd-build')).toHaveClass(/glow/);
  await page.keyboard.press('b');
  await expect(page.getByTestId('cmd-build-analyticExtractor')).toHaveClass(/glow/);
  await shot(page, '66a-lesson-2-tower');
  await page.keyboard.press('e');
  const node = await mark(page);
  await page.mouse.click(node.x, node.y);
  await passed(page, 1);
  await click(page, idle[1]);
  await page.keyboard.press('b');
  await page.keyboard.press('g');
  const place = await mark(page);
  await page.mouse.click(place.x, place.y);
  await passed(page, 2);
  await nothingBehindThePanel(page);
  await expect(page.getByTestId('lesson-live')).toHaveText(/^算力 0/, { timeout: 40_000 });
  await click(page, idle[0]);
  await page.keyboard.down('Shift');
  await click(page, idle[1]);
  await page.keyboard.up('Shift');
  const tower = await mark(page);
  await page.mouse.click(tower.x, tower.y, { button: 'right' });
  await passed(page, 3, 60_000);
  await expect(page.getByTestId('lesson-live')).toContainText('已完工', { timeout: 60_000 });
  const camp = await mark(page);
  await page.mouse.click(camp.x, camp.y);
  await page.getByTestId('cmd-train-theis').click();
  await expect(page.getByTestId('lesson-live')).toContainText('生產');
  await shot(page, '66b-lesson-2-soldier');
  await expect(lesson(page)).toHaveAttribute('data-state', 'passed', { timeout: 40_000 });
  await page.getByTestId('lesson-next').click();

  await expect(lesson(page)).toHaveAttribute('data-chapter', '3');
  await raised(page);
  await box(page, await spots(page, 'theis'));
  const rock = await mark(page);
  await page.mouse.click(rock.x, rock.y, { button: 'right' });
  await passed(page, 1);
  await expect(page.getByTestId('lesson-live')).toHaveText('護盾 42，上限 42');
  await layoutIsSound(page);
  await nothingBehindThePanel(page);
  await shot(page, '66-lesson-3-fault');
  const back = await mark(page);
  await page.mouse.click(back.x, back.y, { button: 'right' });
  await passed(page, 2);
  const rams = await page.evaluate(() => [...window.__AW__.sim.units.values()].filter((u) => u.type === 'mesh').map((u) => ({ id: u.id, dug: u.mode === 'siege' })));
  await click(page, rams.find((r) => !r.dug)!.id);
  await page.waitForTimeout(300);
  await passed(page, 2);
  await click(page, rams.find((r) => r.dug)!.id);
  await passed(page, 3);
  await nothingBehindThePanel(page);
  await shot(page, '67-lesson-3-mesh');
  await box(page, await spots(page, 'theis'));
  await page.keyboard.press('a');
  await click(page, rams.find((r) => r.dug)!.id);
  await expect(lesson(page)).toHaveAttribute('data-state', 'passed', { timeout: 40_000 });
  await page.getByTestId('lesson-next').click();

  await expect(lesson(page)).toHaveAttribute('data-chapter', '4');
  await raised(page);
  await layoutIsSound(page);
  await nothingBehindThePanel(page);
  await page.keyboard.press('u');
  await passed(page, 1);
  await shot(page, '68-lesson-4-aim');
  await page.waitForTimeout(800);
  const own = await mark(page);
  await page.mouse.click(own.x, own.y);
  await passed(page, 2);
  await page.waitForTimeout(1500);
  await nothingBehindThePanel(page);
  await shot(page, '69-lesson-4-field');
  await expect(lesson(page)).toHaveAttribute('data-state', 'finished', { timeout: 40_000 });
  await layoutIsSound(page);
  await shot(page, '70-lesson-finished');
  console.log(`lesson by hand: ${Math.round((Date.now() - began) / 1000)} s`);
  await page.getByTestId('lesson-menu').click();
  await expect(page.getByTestId('title')).toBeVisible();
});

test('lesson: without the ultimate the position falls, and the chapter starts afresh', async ({ page }) => {
  await open(page, 'debug&tutorial=4');
  await page.keyboard.press('u');
  await passed(page, 1);
  await page.keyboard.press('Escape');
  await expect(lesson(page)).toHaveAttribute('data-state', 'failed', { timeout: 40_000 });
  await expect(lesson(page)).toContainText('陣地失守');
  await layoutIsSound(page);
  await shot(page, '71-lesson-failed');
  await page.getByTestId('lesson-again').click();
  await expect(lesson(page)).toHaveAttribute('data-state', 'running');
  expect(await spots(page, 'theis')).toHaveLength(8);
  await passed(page, 0);
});

test('sound files that cannot be decoded change nothing: no error, and the synthesis still plays', async ({ page }) => {
  await open(page);
  const heard = await page.evaluate(async () => {
    const { GameAudio } = await import('/src/audio/audio.ts' as string) as typeof import('../src/audio/audio');
    const { Clips } = await import('/src/audio/clips.ts' as string) as typeof import('../src/audio/clips');
    const starts: string[] = [];
    for (const [k, C] of [['tone', OscillatorNode], ['clip', AudioBufferSourceNode]] as const) { const s = C.prototype.start; C.prototype.start = function (this: AudioScheduledSourceNode, ...a: number[]) { starts.push(k); s.apply(this, a as [number]); }; }
    const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
    const audio = new GameAudio(new Clips(new Map([['victory', 'data:audio/mpeg;base64,AAAA'], ['ambience', 'data:audio/mpeg;base64,AAAA'], ['opening', 'data:audio/mpeg;base64,AAAA']])));
    audio.unlock(); audio.opening(); audio.ambience(true);
    await pause(600);
    const before = [...starts];
    audio.result(true);
    return { before, after: starts };
  });
  expect(heard.before).toEqual([]);
  expect(heard.after).toEqual(['tone', 'tone', 'tone', 'tone']);
  await toVersus(page);
  await page.getByTestId('start').click();
  await raised(page);
  await expect.poll(() => page.evaluate(() => window.__AW__.sim.tick)).toBeGreaterThan(24);
});

test('music: the theme in the menu, the own track in the match, silence at the end, and a switch in both places', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => { const m = /assets\/music\/(\w+)\.mp3/.exec(r.url()); if (m && r.resourceType() === 'fetch') asked.push(m[1]); });
  await page.addInitScript(() => {
    const w = window as unknown as { __music: string[] }, { start, stop } = AudioBufferSourceNode.prototype;
    w.__music = [];
    // The tracks are the only recordings longer than 42 seconds.
    AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer!.duration > 42) w.__music.push(`start ${Math.round(this.buffer!.duration)}`); return start.apply(this, a); };
    AudioBufferSourceNode.prototype.stop = function (...a) { if (this.buffer!.duration > 42) w.__music.push('stop'); return stop.apply(this, a); };
  });
  const heard = () => page.evaluate(() => (window as unknown as { __music: string[] }).__music);
  await open(page, 'debug&seed=1');
  await layoutIsSound(page);
  expect(asked).toEqual([]);
  await toVersus(page);
  await page.getByTestId('faction-stochastics').click();
  await expect.poll(heard).toEqual(['start 43']);
  await page.getByTestId('menu-music').click();
  await expect(page.getByTestId('menu-music')).toHaveText('開啟音樂');
  await expect.poll(heard).toEqual(['start 43', 'stop']);
  await page.getByTestId('menu-music').click();
  await expect.poll(heard).toEqual(['start 43', 'stop', 'start 43']);
  await page.getByTestId('start').click();
  await raised(page);
  // The theme goes; after the opening sound comes the track of the stochastics, which also knows when it has to end.
  await expect.poll(heard, { timeout: 9000 }).toEqual(['start 43', 'stop', 'start 43', 'stop', 'start 79', 'stop']);
  expect(asked).toEqual(['theme', 'stochastics']);
  await layoutIsSound(page);
  await shot(page, '73-music-switch');
  await page.getByTestId('music').click();
  await expect(page.getByTestId('music')).toHaveText('開啟音樂');
  await expect.poll(async () => (await heard()).length).toBe(7);
});

test('lesson: leaving it brings back the menu, and the match behind it is untouched', async ({ page }) => {
  /** Fingerprint of the ground on the minimap. */
  const ground = async (): Promise<number> => {
    await page.waitForFunction(() => !!(window.__AW__ as unknown as { miniTerrain: unknown }).miniTerrain);
    return page.evaluate(() => {
      const c = (window.__AW__ as unknown as { miniTerrain: HTMLCanvasElement }).miniTerrain;
      return c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.reduce((h, v) => (h * 31 + v) | 0, 0);
    });
  };
  await open(page, 'debug&seed=77&faction=agents&map=river');
  const river = await ground();
  await open(page, 'debug&seed=77');
  await toVersus(page);
  await page.getByTestId('faction-agents').click();
  await page.getByTestId('map-river').click();
  await page.getByTestId('to-title').click();
  await page.getByTestId('tutorial').click();
  await raised(page);
  await page.keyboard.press('F10');
  await layoutIsSound(page);
  await page.getByTestId('leave-lesson').click();
  await expect(lesson(page)).toHaveCount(0);
  await toVersus(page);
  await expect(page.getByTestId('faction-agents').locator('input')).toBeChecked();
  await page.getByTestId('start').click();
  await raised(page);
  await expect.poll(() => page.evaluate(() => window.__AW__.sim.tick)).toBeGreaterThan(24);
  await expect(lesson(page)).toHaveCount(0);
  const s = await page.evaluate(() => { const g = window.__AW__; return { f: g.sim.players.map((p) => p.faction), map: g.sim.layout.id, seed: g.seed, report: g.report() }; });
  expect(s).toMatchObject({ f: ['agents', 'numerics'], map: 'river', seed: 77 });
  expect(s.report).toContain('seed=77');
  // Once the minimap kept the ground of the map that was shown first.
  expect(await ground()).toBe(river);
});
