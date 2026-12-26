import { expect, test as base, type Page } from '@playwright/test';
import type { Game } from '../src/ui/game';

declare global { interface Window { __AW__: Game } }

/** Every test fails on any console error, page error, failed request or HTTP error. */
export const test = base.extend<{ clean: void }>({
  clean: [async ({ page }, use) => {
    const bad: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') bad.push(`console: ${m.text()}`); });
    page.on('pageerror', (e) => bad.push(`page: ${e.message}`));
    // Pictures and voices are fetched while the match runs already: leaving the page breaks that off, which is no fault. A missing file answers 404.
    page.on('requestfailed', (r) => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') bad.push(`request: ${r.url()} ${r.failure()?.errorText}`); });
    page.on('response', (r) => { if (r.status() >= 400) bad.push(`http ${r.status()}: ${r.url()}`); });
    await use();
    expect(bad).toEqual([]);
  }, { auto: true }],
});

export const shot = (page: Page, name: string) => page.screenshot({ path: `artifacts/screenshots/${name}.png` });
export const TOP = 40;

export async function open(page: Page, query = 'debug&seed=1'): Promise<void> {
  await page.goto(`/?${query}`);
  await page.waitForFunction(() => !!window.__AW__);
  await raised(page);
}
/** The curtain is up. Bare mouse clicks do not wait for that by themselves. The match stands still while it rises, so that a test finds what it was opened with. */
export async function raised(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const g = window.__AW__ as unknown as { freeze: number; getSnapshot(): { loading: boolean } };
    if (g.getSnapshot().loading) return false;
    g.freeze = 1e9;
    return true;
  }, undefined, { timeout: 15_000 });
  await expect(page.getByTestId('curtain')).toHaveCount(0);
  await page.evaluate(() => { (window.__AW__ as unknown as { freeze: number }).freeze = 0; });
}
/** From the cover to the choice of sides. */
export const toVersus = (page: Page): Promise<void> => page.getByTestId('versus').click();
/** No page overflow, fixed bar heights, and no HUD text cut off. */
export async function layoutIsSound(page: Page): Promise<void> {
  const m = await page.evaluate(() => {
    const d = document.documentElement;
    const h = (q: string) => document.querySelector(q)!.getBoundingClientRect().height;
    const cut = [...document.querySelectorAll<HTMLElement>('.topbar *, .console *, .sheet, .sheet *, .messages *, .title-block *, .versus *, .ending .result *')]
      .filter((e) => e.childElementCount === 0 && e.textContent && e.clientWidth > 1 && e.scrollWidth > e.clientWidth + 1)
      .map((e) => `${e.className || e.tagName}: ${e.textContent}`);
    return { sw: d.scrollWidth, iw: innerWidth, sh: d.scrollHeight, ih: innerHeight, top: h('.topbar'), con: h('.console'), cut };
  });
  expect(m.sw).toBeLessThanOrEqual(m.iw);
  expect(m.sh).toBeLessThanOrEqual(m.ih);
  expect(m.top).toBe(40);
  expect(m.con).toBe(184);
  expect(m.cut).toEqual([]);
}

/** A real click on a unit, a building or a resource. */
export const click = async (page: Page, id: number, button: 'left' | 'right' = 'left'): Promise<void> => {
  const p = await page.evaluate(([i, top]) => {
    const g = window.__AW__, e = g.sim.entity(i) ?? g.sim.resources.get(i)!;
    return { x: e.x - g.camX, y: e.y - g.camY + top - ('kind' in e && e.kind === 'unit' ? 4 : 0) };
  }, [id, TOP] as const);
  await page.mouse.click(p.x, p.y, { button });
};
