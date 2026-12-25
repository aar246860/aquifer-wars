import { expect, type Page } from '@playwright/test';
import type { Mood } from '../src/comms/machine';
import { BUST_OF, CAST, type BustId } from '../src/comms/bust/cast';
import { layoutIsSound, open, shot, test } from './helpers';

interface Stage { shelf: { want(unit: string): Promise<void> }; busts: { lost: boolean; canvas: HTMLCanvasElement } | null; problem: string; feel(who: readonly unknown[], mood: Mood): void; actors: readonly unknown[]; pose(unit: string, mood: Mood, age: number, g: CanvasRenderingContext2D, o?: object): boolean; release(): void }
const UNITS = ['theis', 'upwind', 'blackbox', 'swarm'] as const, MOODS: Mood[] = ['IDLE', 'SELECT', 'MOVE', 'ATTACK', 'ANNOYED', 'WARNING', 'ULTIMATE'];
/** Everybody there is; without a graphics card a picture takes a second, so there the four of the line have to do. */
const ALL = process.env.AW_GPU ? Object.keys(CAST) as BustId[] : [...UNITS];
const preview = async (page: Page, more = ''): Promise<void> => {
  await page.goto(`/?debug&scenario=portraits-preview${more}`);
  await page.waitForFunction(() => { const s = (window as unknown as { __BUSTS__?: { busts: unknown; problem: string } }).__BUSTS__; return s && (s.busts || s.problem); }, null, { timeout: 60_000 });
};
const col = (page: Page, u: string) => page.getByTestId(`bust-${u}`);
/** Takes the context away or gives it back, as a driver would. */
const context = (page: Page, which: 'bust' | 'battle', what: 'loseContext' | 'restoreContext') => page.evaluate(([w, f]) => {
  const c = w === 'bust' ? (window as unknown as { __BUSTS__: Stage }).__BUSTS__.busts!.canvas : (window.__AW__ as unknown as { stage: { canvas: HTMLCanvasElement } }).stage.canvas, held = c as HTMLCanvasElement & { lose?: WEBGL_lose_context };
  held.lose ??= c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
  held.lose[f as 'loseContext']();
}, [which, what] as const);

test('the preview shows four sculpted figures, and every button brings its mood about', async ({ page }) => {
  await preview(page);
  for (const u of UNITS) await expect(col(page, u)).toHaveAttribute('data-look', 'sculpted');
  // Drawn by software the eight pictures of this page take seconds each; that every mood is one of its own is shown by the next test.
  for (const m of process.env.AW_GPU ? MOODS : MOODS.slice(0, 2)) {
    await page.getByTestId(`all-${m}`).click();
    for (const u of UNITS) await expect(col(page, u)).toHaveAttribute('data-mood', m);
  }
  await page.getByTestId('trouble').selectOption('own');
  await page.getByTestId('all-WARNING').click();
  for (const [u, text] of [['theis', '護盾崩解'], ['upwind', 'CFL 過熱'], ['blackbox', 'OOD 幻覺'], ['swarm', '伏擊曝光']]) await expect(col(page, u)).toContainText(text);
});

test('every figure looks different in every mood', async ({ page }) => {
  await preview(page);
  const far = await page.evaluate(async ([units, moods]) => {
    const s = (window as unknown as { __BUSTS__: Stage }).__BUSTS__, g = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!, out: string[] = [];
    g.canvas.width = 116; g.canvas.height = 124;
    for (const u of units) {
      await s.shelf.want(u);
      const seen = moods.map((m) => { if (!s.pose(u, m, 0.6, g)) out.push(`${u} ${m} was not sculpted`); return g.getImageData(0, 0, 116, 124).data; });
      for (let a = 0; a < seen.length; a++) for (let b = 0; b < a; b++) {
        let n = 0;
        for (let i = 0; i < seen[a].length; i += 4) if (Math.abs(seen[a][i] - seen[b][i]) + Math.abs(seen[a][i + 1] - seen[b][i + 1]) + Math.abs(seen[a][i + 2] - seen[b][i + 2]) > 60) n++;
        if (n / (116 * 124) < 0.05) out.push(`${u}: ${moods[a]} and ${moods[b]} look alike`);
      }
    }
    s.release();
    return out;
  }, [ALL, MOODS] as const);
  expect(far).toEqual([]);
});

test('without the sculpture the drawn portrait takes over, and gives way again', async ({ page }) => {
  await preview(page);
  await page.getByTestId('sculpted').click();
  for (const u of UNITS) await expect(col(page, u)).toHaveAttribute('data-look', 'drawn');
  await page.getByTestId('sculpted').click();
  await expect(col(page, 'theis')).toHaveAttribute('data-look', 'sculpted');
  await context(page, 'bust', 'loseContext');
  for (const u of UNITS) await expect(col(page, u)).toHaveAttribute('data-look', 'drawn');
  await page.waitForTimeout(300);
  await context(page, 'bust', 'restoreContext');
  for (const u of UNITS) await expect(col(page, u)).toHaveAttribute('data-look', 'sculpted');
});

test('a file that does not come leaves the drawn portrait to that one alone', async ({ page }) => {
  // Answered with something that is no bust, so that the page has no failed request to complain about.
  await page.route('**/swarm.bust*', (r) => (r.request().resourceType() === 'fetch' ? r.fulfill({ status: 200, body: 'nothing' }) : r.continue()));
  await preview(page);
  await expect(page.getByTestId('bust-facts')).toContainText('改用原頭像');
  for (const u of UNITS) await expect(col(page, u)).toHaveAttribute('data-look', u === 'swarm' ? 'drawn' : 'sculpted');
});

const portrait = (page: Page) => page.getByTestId('portrait');
const held = (page: Page) => page.evaluate(() => (window as unknown as { __SHELF__: { held: readonly string[]; renderer: { memory: number; canvas: HTMLCanvasElement } } }).__SHELF__.held);

test('a match fetches the four of its own side and nobody else; without a graphics card, or by wish, nothing at all', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => { if (/\.bust|comms\/bust\/renderer/.test(r.url()) && r.resourceType() === 'fetch') asked.push(r.url().match(/(\w+)\.bust/)![1]); });
  await open(page, 'debug&seed=1&faction=analyticals&opponent=numerics&portraits=drawn');
  await page.waitForTimeout(1500);
  expect(asked).toEqual([]);
  await expect(portrait(page)).toHaveAttribute('data-look', 'drawn');
  await open(page, 'debug&seed=1&faction=analyticals&opponent=numerics');
  await expect(portrait(page)).toHaveAttribute('data-look', process.env.AW_GPU ? 'sculpted' : 'drawn', { timeout: 20_000 });
  await page.waitForTimeout(1500);
  expect(asked.sort()).toEqual(process.env.AW_GPU ? Object.values(BUST_OF.analyticals).sort() : []);
});

test('the console shows whoever is selected, friend or foe, and never keeps more than four figures', async ({ page }) => {
  test.skip(!process.env.AW_GPU, 'sculpted portraits need a graphics card');
  test.setTimeout(240_000);
  for (const [f, foe] of [['analyticals', 'numerics'], ['stochastics', 'agents']] as const) {
    await open(page, `debug&seed=1&faction=${f}&opponent=${foe}`);
    await expect(portrait(page)).toHaveAttribute('data-look', 'sculpted', { timeout: 20_000 });
    for (const [owner, side] of [[0, f], [1, foe]] as const) for (const rank of ['worker', 'line', 'tactical'] as const) {
      const id = BUST_OF[side][rank];
      await page.evaluate(([type, o]) => {
        const g = window.__AW__, s = g.sim, hall = [...s.buildings.values()].find((b) => b.owner === 0)!;
        (g as unknown as { ai: null }).ai = null;
        const u = s.spawnUnit(o as 0 | 1, type as Parameters<typeof s.spawnUnit>[1], hall.x + 130, hall.y + 130);
        u.hp = u.maxHp = 9000;
        g.fastForward(2); g.selection.clear(); g.selection.add(u.id);
      }, [id, owner] as const);
      await expect.poll(async () => (await held(page)).at(-1)).toBe(id);
      await expect(portrait(page)).toHaveAttribute('data-look', 'sculpted');
      expect((await held(page)).length).toBeLessThanOrEqual(6);
    }
    await page.waitForTimeout(1800);
    expect((await held(page)).length).toBe(4);
    await layoutIsSound(page);
    await shot(page, `p2-hud-${f}`);
  }
});

test('in a running match the drawn portrait takes over when the card fails, and the battle goes on', async ({ page }) => {
  test.skip(!process.env.AW_GPU, 'sculpted portraits need a graphics card');
  await open(page, 'debug&seed=1&faction=agents&opponent=numerics');
  await expect(portrait(page)).toHaveAttribute('data-look', 'sculpted', { timeout: 20_000 });
  const fail = (what: 'loseContext' | 'restoreContext') => page.evaluate((f) => {
    const c = (window as unknown as { __SHELF__: { renderer: { canvas: HTMLCanvasElement & { lose?: WEBGL_lose_context } } } }).__SHELF__.renderer.canvas;
    c.lose ??= c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
    c.lose[f]();
  }, what);
  await fail('loseContext');
  await expect(portrait(page)).toHaveAttribute('data-look', 'drawn');
  const tick = await page.evaluate(() => window.__AW__.sim.tick);
  await expect.poll(() => page.evaluate(() => window.__AW__.sim.tick)).toBeGreaterThan(tick);
  await page.waitForTimeout(300);
  await fail('restoreContext');
  await expect(portrait(page)).toHaveAttribute('data-look', 'sculpted');
});

test('the briefing room and the radio of the campaign show the sculpted faces of their speakers', async ({ page }) => {
  await open(page, 'debug&campaign=confidence');
  const look = process.env.AW_GPU ? 'sculpted' : 'drawn';
  await expect(page.locator('[data-testid=screen-null] canvas')).toHaveAttribute('data-look', look, { timeout: 20_000 });
  await expect(page.locator('[data-testid=screen-lin] canvas')).toHaveAttribute('data-look', look);
  // Nobody is on a dead channel.
  expect(await page.locator('.room-screen.dead canvas').first().getAttribute('data-look')).toBeNull();
  await shot(page, 'p2-room');
  await page.getByTestId('talk-skip').click();
  await page.getByTestId('launch').click();
  await expect(page.locator('[data-testid=radio] canvas')).toHaveAttribute('data-look', look, { timeout: 20_000 });
  await layoutIsSound(page);
  await shot(page, 'p2-radio');
});

test('portraits and battlefield lose their contexts independently', async ({ page }) => {
  test.skip(!process.env.AW_GPU, 'the lit battlefield needs a graphics card');
  await preview(page, '&battle=agents');
  await page.waitForFunction(() => !!(window.__AW__ as unknown as { stage: unknown } | undefined)?.stage, null, { timeout: 60_000 });
  const lit = () => page.evaluate(() => !!(window.__AW__ as unknown as { stage: unknown }).stage), lost = () => page.evaluate(() => (window as unknown as { __BUSTS__: Stage }).__BUSTS__.busts!.lost);
  await context(page, 'bust', 'loseContext');
  await expect.poll(lost).toBe(true);
  expect(await lit()).toBe(true);
  await page.waitForTimeout(300);
  await context(page, 'bust', 'restoreContext');
  await expect.poll(lost).toBe(false);
  await context(page, 'battle', 'loseContext');
  await expect.poll(lit).toBe(false);
  expect(await lost()).toBe(false);
  // The match itself goes on under the drawn picture.
  const tick = await page.evaluate(() => window.__AW__.sim.tick);
  await expect.poll(() => page.evaluate(() => window.__AW__.sim.tick)).toBeGreaterThan(tick);
});
