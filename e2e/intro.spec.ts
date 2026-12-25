import { expect, test as plain, type Page } from '@playwright/test';
import { layoutIsSound, shot, test } from './helpers';

const KEY = 'aquifer_wars_intro_seen_v1';
/** Everything the page asks for that is film. */
const films = (page: Page): string[] => { const asked: string[] = []; page.on('request', (r) => { if (/\.(mp4|webm)(\?|$)/.test(r.url())) asked.push(r.url()); }); return asked; };
const intro = (page: Page) => page.getByTestId('intro');
const film = (page: Page) => page.getByTestId('intro-film').evaluate((e) => { const v = e as HTMLVideoElement; return { t: v.currentTime, muted: v.muted, paused: v.paused, w: v.videoWidth, d: v.duration }; });
const seen = (page: Page) => page.evaluate((k) => localStorage.getItem(k), KEY);
const running = (page: Page, beyond = 0.3) => expect.poll(async () => (await film(page)).t, { timeout: 15_000 }).toBeGreaterThan(beyond);
const visited = (page: Page) => page.addInitScript((k) => localStorage.setItem(k, '1'), KEY);
/** Measures from the key or the click that stops the film until it is off the page, and looks at what the player still holds then. */
const timed = (page: Page) => page.evaluate(() => {
  const v = document.querySelector('video')!, out = { ms: -1, stopped: false, empty: false };
  Object.assign(window, { __OUT__: out });
  const pause = v.pause.bind(v);
  v.pause = () => {
    const from = window.event!.timeStamp;
    pause();
    out.stopped = v.paused;
    new MutationObserver((_, o) => { if (document.querySelector('.intro')) return; out.ms = performance.now() - from; out.empty = v.networkState === v.NETWORK_EMPTY && v.readyState === 0 && v.buffered.length === 0; o.disconnect(); }).observe(document.body, { childList: true, subtree: true });
  };
});
const left = async (page: Page) => {
  await expect(intro(page)).toHaveCount(0);
  await expect(page.getByTestId('title')).toBeVisible();
  const out = await page.evaluate(() => (window as unknown as { __OUT__: { ms: number; stopped: boolean; empty: boolean } }).__OUT__);
  expect(out.ms).toBeGreaterThan(0);
  expect(out.ms).toBeLessThan(250);
  expect(out).toMatchObject({ stopped: true, empty: true });
  expect(await seen(page)).toBe('1');
};

test('first visit: the cover stands first, the film plays without sound, sound and skipping answer at once', async ({ page }) => {
  const asked = films(page);
  // What was on the page when the film was first asked for.
  await page.addInitScript(() => {
    const born = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'muted')!, order: Record<string, unknown> = {};
    Object.assign(window, { __ORDER__: order });
    Object.defineProperty(HTMLMediaElement.prototype, 'muted', { ...born, set(v) { if (order.cover === undefined) { order.cover = (document.querySelector('.title-plate') as HTMLImageElement | null)?.naturalWidth ?? 0; order.painted = performance.getEntriesByName('first-contentful-paint').length; } born.set!.call(this, v); } });
  });
  await page.goto('/');
  await expect(intro(page)).toBeVisible();
  await expect(page.getByTestId('intro-skip')).toBeVisible();
  await running(page);
  expect(await page.evaluate(() => (window as unknown as { __ORDER__: object }).__ORDER__)).toEqual({ cover: 1920, painted: 1 });
  expect(asked.length).toBeGreaterThan(0);
  expect(await film(page)).toMatchObject({ muted: true, paused: false });
  expect((await film(page)).d).toBeCloseTo(36, 0);
  await expect(page.getByTestId('intro-sound')).toContainText('開啟音效');
  await page.getByTestId('intro-sound').click();
  expect(await film(page)).toMatchObject({ muted: false, paused: false });
  await expect(page.getByTestId('intro-sound')).toContainText('靜音');
  await page.getByTestId('intro-sound').click();
  expect((await film(page)).muted).toBe(true);
  expect(await seen(page)).toBeNull();
  await timed(page);
  await page.getByTestId('intro-skip').click();
  await left(page);
  const before = asked.length;
  await page.waitForTimeout(800);
  expect(asked.length).toBe(before);
});

for (const key of ['Escape', 'Space']) test(`${key} skips, the button in focus included`, async ({ page }) => {
  await page.goto('/');
  await running(page);
  await page.getByTestId('intro-sound').focus();
  await timed(page);
  await page.keyboard.press(key);
  await left(page);
});

test('another visit, a watched match, a lesson and whoever wants less motion load nothing of it', async ({ page }) => {
  const asked = films(page);
  for (const q of ['?mode=spectate', '?mode=spectate&faction=analytical&opponent=numeric&map=standard', '?intro=0', '?tutorial=1', '?faction=numerics']) {
    await page.goto(`/${q}`);
    await expect(page.locator('.shell')).toBeVisible();
    await page.waitForTimeout(1200);
    await expect(intro(page)).toHaveCount(0);
    expect(await seen(page)).toBeNull();
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByTestId('film')).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(intro(page)).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate((k) => localStorage.setItem(k, '1'), KEY);
  await page.goto('/');
  await expect(page.getByTestId('film')).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(intro(page)).toHaveCount(0);
  expect(asked).toEqual([]);
  await layoutIsSound(page);
  await shot(page, 'intro-cover');
  // Asked for by the address, it plays all the same.
  await page.goto('/?intro=1');
  await running(page);
});

test('from the cover: plays with sound, the menu music makes room, and it ends by itself', async ({ page }) => {
  await visited(page);
  await page.goto('/');
  for (const key of ['Escape', 'Space']) {
    await page.getByTestId('film').click();
    await running(page);
    expect(await film(page)).toMatchObject({ muted: false, paused: false });
    await expect(page.getByTestId('intro-sound')).toContainText('靜音');
    await timed(page);
    await page.keyboard.press(key);
    await left(page);
  }
  await page.getByTestId('film').click();
  await running(page);
  await page.getByTestId('intro-film').evaluate((v) => { (v as HTMLVideoElement).currentTime = 35.3; });
  await expect(intro(page)).toHaveCount(0, { timeout: 8000 });
  await page.getByTestId('versus').click();
  await expect(page.getByTestId('start')).toBeVisible();
});

// Here requests fail on purpose, and the browser reports them.
const errors = (page: Page): string[] => { const bad: string[] = []; page.on('pageerror', (e) => bad.push(e.message)); return bad; };
plain('a film that is missing or cut off leaves the cover', async ({ page }) => {
  const bad = errors(page);
  for (const how of ['404', 'cut'] as const) {
    await page.unrouteAll();
    await page.route(/\.(mp4|webm)$/, (r) => (how === '404' ? r.fulfill({ status: 404, body: 'no' }) : r.abort('internetdisconnected')));
    await page.goto('/?intro=1');
    await expect(page.getByTestId('title')).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(intro(page)).toHaveCount(0);
    await page.getByTestId('film').click();
    await expect(intro(page)).toHaveCount(0, { timeout: 2000 });
    await page.getByTestId('versus').click();
    await expect(page.getByTestId('start')).toBeVisible();
  }
  expect(bad).toEqual([]);
});
plain('a line that brings nothing is given four seconds', async ({ page }) => {
  const bad = errors(page);
  await page.route(/\.(mp4|webm)$/, () => new Promise(() => undefined));
  await page.goto('/');
  await expect(intro(page)).toBeVisible();
  const from = Date.now();
  await expect(page.getByTestId('intro-skip')).toBeVisible();
  await expect(intro(page)).toHaveCount(0, { timeout: 8000 });
  expect(Date.now() - from).toBeGreaterThan(3000);
  expect(Date.now() - from).toBeLessThan(5500);
  await expect(page.getByTestId('title')).toBeVisible();
  expect(bad).toEqual([]);
});

for (const [name, width, height] of [['desktop', 1280, 800], ['phone', 390, 844], ['phone-wide', 844, 390], ['small', 320, 568]] as const) test(`the whole picture and every button fit: ${name}`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await page.goto('/');
  await running(page, 1);
  // A picture with everybody in it, for the eye.
  await page.getByTestId('intro-film').evaluate((v) => { (v as HTMLVideoElement).currentTime = 25.6; });
  await running(page, 25.7);
  const m = await page.evaluate(() => {
    const v = document.querySelector('video')!, r = v.getBoundingClientRect(), k = Math.min(r.width / v.videoWidth, r.height / v.videoHeight);
    const boxes = [...document.querySelectorAll('.intro button')].map((b) => b.getBoundingClientRect());
    return { fit: getComputedStyle(v).objectFit, w: v.videoWidth * k, h: v.videoHeight * k, ratio: v.videoWidth / v.videoHeight, over: document.documentElement.scrollWidth > innerWidth,
      in: boxes.every((b) => b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight && b.height >= 44), apart: boxes[0].right < boxes[1].left };
  });
  expect(m).toMatchObject({ fit: 'contain', over: false, in: true, apart: true });
  expect(m.ratio).toBeCloseTo(16 / 9, 2);
  expect(m.w).toBeLessThanOrEqual(width + 0.5);
  expect(m.h).toBeLessThanOrEqual(height + 0.5);
  await shot(page, `intro-playing-${name}`);
  await page.keyboard.press('Escape');
  await expect(intro(page)).toHaveCount(0);
  await expect(page.getByTestId('film')).toBeInViewport();
  await shot(page, `intro-cover-${name}`);
});
