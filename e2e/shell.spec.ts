import { expect, type Page } from '@playwright/test';
import { layoutIsSound, open, shot, test, toVersus, raised } from './helpers';

const GPU = !!process.env.AW_GPU;
const SIDES = ['analyticals', 'numerics', 'agents', 'stochastics'] as const;
/** Who stands on the stage for each side. */
const GROUP: Record<(typeof SIDES)[number], string> = { analyticals: 'Theis 尖兵', numerics: '重裝鑽機組', agents: '黑盒代理機', stochastics: '克利金潛伏者' };
const stage = (page: Page) => page.getByTestId('stage');
/** Plays on until one side gives up. */
const end = (page: Page, loser: 0 | 1, seconds = 90) => page.evaluate(([who, ticks]) => { const g = window.__AW__; g.fastForward(ticks); g.sim.issue({ c: 'resign', player: who as 0 | 1 }); g.fastForward(48); }, [loser, seconds * 24]);

test('cover: three ways in, the keys, the way back, and the story knows how far it has come', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('title')).toBeVisible();
  // Where there is no graphics card the painted plate stands still.
  await expect(page.getByTestId('title')).toHaveAttribute('data-moving', String(GPU), { timeout: 10_000 });
  await layoutIsSound(page);
  await page.waitForTimeout(900);
  await shot(page, 'l1-cover');
  await page.getByTestId('controls').click();
  await expect(page.getByTestId('keys')).toContainText('框選；雙擊選取同類單位');
  await layoutIsSound(page);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('keys')).toBeHidden();
  await toVersus(page);
  await expect(page.getByTestId('start')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('title')).toBeVisible();
  await page.getByTestId('campaign').click();
  await expect(page.getByTestId('campaign-menu')).toBeVisible();
  await page.evaluate(() => localStorage.setItem('aquifer-wars/campaign/1', JSON.stringify({ won: ['ideal', 'shield'], turned: [], level: 'standard', choices: {} })));
  await page.reload();
  await expect(page.getByTestId('campaign')).toContainText('繼續第 3 關');
});

for (const [w, h] of [[1280, 800], [1024, 640], [1920, 1080]]) test(`cover, choice of sides and result fit into ${w} x ${h} without scrolling`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await open(page);
  await layoutIsSound(page);
  await toVersus(page);
  for (const f of SIDES) {
    await page.getByTestId(`faction-${f}`).click();
    await expect(page.getByTestId('telemetry')).toBeVisible();
    await layoutIsSound(page);
    // Every control lies inside the window, and none covers another.
    const bad = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll('.pick, .go, .versus-head .plate')].map((e) => ({ e, r: e.getBoundingClientRect() }));
      return boxes.filter(({ r }) => r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight || r.width < 40 || r.height < 24).length
        + boxes.filter(({ e, r }) => { const hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); return !hit || !(e.contains(hit)); }).length;
    });
    expect(bad).toBe(0);
  }
  await page.getByTestId('start').click();
  await raised(page);
  await end(page, 0, 10);
  await expect(page.getByTestId('result')).toBeVisible();
  await layoutIsSound(page);
  const cut = await page.getByTestId('result').evaluate((e) => e.scrollHeight - e.clientHeight);
  if (h >= 800) expect(cut).toBeLessThanOrEqual(0);
});

test('stage: the four sides by mouse and by keyboard, and nothing stays on the card in the battle', async ({ page }) => {
  await open(page);
  await toVersus(page);
  await expect(stage(page)).toHaveAttribute('data-live', String(GPU), { timeout: 20_000 });
  for (const [f, group] of Object.entries(GROUP) as [(typeof SIDES)[number], string][]) {
    await page.getByTestId(`faction-${f}`).click();
    await expect(page.getByTestId('telemetry')).toContainText(group);
    await page.waitForTimeout(1800);
    // Its instrument draws, and goes on drawing.
    const drawn = () => page.locator('.telemetry-mesh').evaluate((c) => (c as HTMLCanvasElement).toDataURL()), before = await drawn();
    await expect.poll(drawn).not.toBe(before);
    await shot(page, `l2-stage-${f}`);
    if (!GPU) continue;
    const m = await page.evaluate((id) => { const s = window.__STAGE__!; return { mb: s.memory / 1e6, at: s.place(id), chosen: s.chosen }; }, f);
    expect(m.mb).toBeGreaterThan(20);
    expect(m.mb).toBeLessThan(80);
    expect(m.chosen).toBe(f);
    // The ring on the picture is where its name stands on the page.
    const name = (await page.getByTestId(`faction-${f}`).boundingBox())!, box = (await stage(page).boundingBox())!;
    expect(Math.abs(name.x + name.width / 2 - (box.x + m.at.x * box.width))).toBeLessThan(12);
  }
  await page.getByTestId('faction-numerics').click();
  // On the stage the arrows go from one to the next; the button for the start keeps the focus.
  await page.getByTestId('start').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('faction-agents').locator('input')).toBeChecked();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('faction-analyticals').locator('input')).toBeChecked();
  const lost = GPU ? await page.evaluateHandle(() => { const seen = { gone: false }; document.querySelector('.stage-live')!.addEventListener('webglcontextlost', () => { seen.gone = true; }); return seen; }) : null;
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('start')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => [window.__AW__.phase, window.__STAGE__ ?? null])).toEqual(['playing', null]);
  await expect(page.locator('.stage-live')).toHaveCount(0);
  if (lost) await expect.poll(() => lost.evaluate((s) => s.gone)).toBe(true);
});

test('stage: a broken figure leaves the still pictures, and the match starts all the same', async ({ page }) => {
  await page.route('**/numerics.hero*', (r) => (r.request().resourceType() === 'fetch' ? r.fulfill({ status: 200, body: 'nothing' }) : r.continue()));
  await open(page);
  await toVersus(page);
  await page.getByTestId('faction-numerics').click();
  await page.waitForTimeout(2500);
  await expect(stage(page)).toHaveAttribute('data-live', 'false');
  await expect(page.locator('.stage-live')).toHaveCount(0);
  const seen = await page.locator('.stand img').evaluateAll((all) => all.map((i) => (i as HTMLImageElement).naturalWidth));
  expect(seen).toEqual([504, 504, 504, 504]);
  await shot(page, 'l1-stage-still');
  await page.getByTestId('start').click();
  await raised(page);
  await expect.poll(() => page.evaluate(() => window.__AW__.sim.tick)).toBeGreaterThan(10);
});

test('whoever is chosen answers with one recording, and only that one is fetched', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => { const m = /assets\/voice\/(\w+\/[\w-]+)\.mp3/.exec(r.url()); if (m && r.resourceType() === 'fetch') asked.push(m[1]); });
  await open(page);
  await toVersus(page);
  const said = page.evaluate(() => new Promise<number>((done) => { const { start } = AudioBufferSourceNode.prototype; AudioBufferSourceNode.prototype.start = function (...a) { const s = this.buffer!.duration; if (s > 1 && s < 8) done(s); return start.apply(this, a); }; }));
  await page.getByTestId('faction-stochastics').hover();
  await page.waitForTimeout(300);
  expect(asked).toEqual([]);
  await page.getByTestId('faction-numerics').click();
  expect(await said).toBeGreaterThan(1);
  expect(asked).toEqual(['numerics/tactical-ready-1']);
});

for (const f of SIDES) for (const [name, loser] of [['won', 1], ['lost', 0]] as const) test(`result, ${f} ${name}: its picture, and the water of the whole match`, async ({ page }) => {
  await open(page, `debug&seed=4&faction=${f}&opponent=${f === 'numerics' ? 'analyticals' : 'numerics'}`);
  await end(page, loser, 150);
  await expect(page.getByTestId('ending')).toHaveAttribute('data-picture', 'true');
  const plate = page.locator('.ending-plate');
  await expect.poll(() => plate.evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBe(1920);
  expect(await plate.getAttribute('src')).toContain(`result-${f}-${name}`);
  const water = page.getByTestId('water');
  // The loser had buildings left, and gave up.
  await expect(page.locator('.result header')).toContainText(name === 'won' ? /勝利：.+認輸。/ : '戰敗：我方認輸。');
  await expect(water).toContainText('含水層總抽水量（雙方合計）');
  await expect(water).toContainText('Total Aquifer Extraction (Combined)');
  expect(await page.evaluate(() => window.__AW__.getSnapshot().hydro.drawn)).toBeGreaterThan(50);
  await page.waitForTimeout(1500);
  await layoutIsSound(page);
  await shot(page, `l2-result-${f}-${name}`);
  // A rematch counts from the beginning.
  await page.getByTestId('again').click();
  expect(await page.evaluate(() => window.__AW__.getSnapshot().hydro.drawn)).toBeLessThan(50);
});

test('result: razed to the last building is not a resignation', async ({ page }) => {
  for (const loser of [0, 1] as const) {
    await open(page, 'debug&seed=4&faction=numerics&opponent=analyticals');
    await page.evaluate(async (who) => {
      const { kill } = await import(/* @vite-ignore */ '/src/engine/combat.ts' as string) as typeof import('../src/engine/combat'), { sim } = window.__AW__, step = sim.step.bind(sim);
      window.__AW__.fastForward(48);
      sim.step = () => { for (const b of [...sim.buildings.values()]) if (b.owner === who) kill(sim, b, who === 0 ? 1 : 0); step(); };
      window.__AW__.fastForward(48);
    }, loser);
    await expect(page.locator('.result header')).toContainText(loser ? '數摧毀。' : '戰敗：我方建築已全數失守。');
  }
});

test('cover on a phone: one line says what the game needs; on a computer it is not there', async ({ page }) => {
  for (const [w, h, there] of [[390, 844, true], [844, 390, true], [899, 700, true], [900, 700, false], [1024, 640, false], [1280, 800, false]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await open(page);
    const note = page.getByTestId('wants-mouse');
    if (there) await expect(note).toHaveText('親自指揮需要滑鼠與鍵盤；手機可由「自由對戰」選「電腦觀戰」。');
    await expect(note).toBeVisible({ visible: there });
    // No scroll bars, everything inside the window, and nothing on top of anything else.
    const bad = await page.evaluate(() => {
      const d = document.documentElement, all = [...document.querySelectorAll<HTMLElement>('.title button, .title-block > h1, .title-block > p')].filter((e) => e.offsetWidth > 0).map((e) => ({ what: e.textContent, r: e.getBoundingClientRect(), cut: e.scrollWidth > e.clientWidth + 1 }));
      return [...(d.scrollWidth > innerWidth || d.scrollHeight > innerHeight ? ['scrolls'] : []), ...all.filter(({ r, cut }) => cut || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight).map((a) => a.what),
        ...all.flatMap((a, i) => all.slice(i + 1).filter((b) => a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1).map((b) => `${a.what} / ${b.what}`))];
    });
    expect(bad, `${w} x ${h}`).toEqual([]);
    if (w !== 1280) await shot(page, `l2-cover-${w}x${h}`);
  }
});

test('result whose picture cannot be shown stands on a plain sheet in the colour of the side', async ({ page }) => {
  await page.route('**/result-agents-won*', (r) => (r.request().resourceType() === 'image' ? r.fulfill({ status: 200, contentType: 'image/webp', body: 'nothing' }) : r.continue()));
  await open(page, 'debug&seed=4&faction=agents');
  await end(page, 1, 20);
  await expect(page.getByTestId('ending')).toHaveAttribute('data-picture', 'false');
  await expect(page.locator('.ending-plate')).toHaveCount(0);
  await expect(page.getByTestId('water')).toContainText('Total Aquifer Extraction (Combined)');
  await layoutIsSound(page);
  await shot(page, 'l1-result-plain');
});

test('the voice in the fog is a signal, and a person only once it has given its name', async ({ page }) => {
  await open(page, 'debug&campaign=unsteady');
  // The evening of the last mission, as it is read after a victory.
  await page.evaluate(() => { const g = window.__AW__; g.launchMission(); const c = g.campaign!; c.director!.win(); c.close(); (g as unknown as { phase: string }).phase = 'over'; });
  const mist = page.getByTestId('screen-mist'), text = page.getByTestId('talk-text'), look = () => mist.locator('canvas').getAttribute('data-look');
  const until = async (words: string): Promise<void> => { for (let i = 0; i < 120 && !(await text.getAttribute('data-full'))!.includes(words); i++) await page.keyboard.press('Space'); expect(await text.getAttribute('data-full')).toContain(words); };
  await until('我是第 5 個');
  await expect.poll(look).toBe('signal');
  await expect(mist).toContainText('加密訊號');
  await expect(page.locator('.room-text h2')).toContainText('灰霧');
  await shot(page, 'l1-fog-signal');
  await until('被塗掉的那個名字');
  await expect.poll(look).toBe('person');
  await expect(mist).toContainText('沈知微');
  await expect(page.locator('.room-text h2')).toContainText('沈知微');
  await page.waitForTimeout(400);
  await shot(page, 'l1-fog-person');
  await until('觀測欄');
  expect(await look()).toBe('person');
});

for (const [w, h] of [[1280, 800], [1024, 640]]) test(`about, at ${w} x ${h}: what this is, the way back and the place for feedback`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await open(page);
  await layoutIsSound(page);
  await page.getByTestId('about').click();
  const sheet = page.getByTestId('about-sheet');
  await expect(sheet).toContainText('免費、免安裝');
  await expect(sheet).toContainText("延遲達西定律（Lagging Darcy's Law）");
  for (const [id, href] of [['about-home', 'https://aar246860.github.io/yflin_web/'], ['about-feedback', 'https://github.com/aar246860/aquifer-wars/issues']]) {
    const link = page.getByTestId(id);
    expect([await link.getAttribute('href'), await link.getAttribute('target'), await link.getAttribute('rel')]).toEqual([href, '_blank', 'noopener noreferrer']);
  }
  await layoutIsSound(page);
  expect(await sheet.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0);
  if (w === 1280) await shot(page, 'pages-about');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
});
