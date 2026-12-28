import type { Page } from '@playwright/test';
import './helpers';

type Driven = Window & { advance(until: number): string };
/** The players of the unit tests (tests/plans.ts) take the mouse: they give their orders through the running game, once a second of the battle. */
export const PLANS = {
  ideal: null,
  shield: 'shield(true)',
  unmapped: 'unmapped(4)',
  confidence: 'confidence([3, 6, 4, 9, 5, 12, 3.5, 7])',
  axiom: 'axioms(true)',
  unsteady: 'unsteady()',
} as const;
export async function drive(page: Page, plan: string): Promise<void> {
  await page.evaluate(async (src) => {
    const from = (p: string): Promise<Record<string, unknown>> => import(/* @vite-ignore */ p), plans = await from('/tests/plans.ts');
    const { Hands } = await from('/tests/campaignPlay.ts') as { Hands: new (s: unknown) => unknown }, g = window.__AW__, d = () => g.campaign?.director;
    const act = new Function(...Object.keys(plans), `return ${src}`)(...Object.values(plans)) as (d: unknown, s: unknown, h: unknown) => void, { sim } = g, hands = new Hands(sim), step = sim.step.bind(sim);
    sim.step = () => { const q = d(); if (sim.tick % 24 === 12 && q?.outcome === 'running' && !q.shot) act(q, sim, hands); step(); };
    (window as unknown as Driven).advance = (until) => { const q = d()!; while (q.outcome === 'running' && q.now < until) g.fastForward(1); return q.outcome; };
  }, plan);
}
export const advance = (page: Page, until: number) => page.evaluate((n) => (window as unknown as Driven).advance(n), until);

/** The first mission is won by hand, as in campaign.spec.ts. */
export const ideal = (page: Page) => page.evaluate(() => {
  const g = window.__AW__, { sim } = g, d = g.campaign!.director!;
  sim.destroyBuilding([...sim.buildings.values()].find((b) => b.type === 'refinery')!);
  g.fastForward(24 * 6);
  const up = [...sim.buildings.values()].filter((b) => b.type === 'refinery'), mast = d.play.beacons().find((b) => b.kind === 'go')!;
  let i = 0;
  for (const u of sim.units.values()) {
    if (u.owner !== 0) continue;
    if (u.type === 'probe') { u.x = up[i % 2].x; u.y = up[i++ % 2].y + 64; }
    if (u.type === 'mirror') { u.x = mast.x; u.y = mast.y + 40; }
    if (u.type === 'theis') { u.x = mast.x + 70; u.y = mast.y + 24 * (i++ % 3); u.hp = u.maxHp = 2000; }
  }
  for (let k = 0; k < 600 && d.outcome === 'running'; k++) g.fastForward(24);
  return d.outcome;
});
