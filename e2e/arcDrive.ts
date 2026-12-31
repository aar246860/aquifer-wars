import type { Page } from '@playwright/test';
import './helpers';

type Driven = Window & { until(what: string, most: number): string };
/** The players of tests/arcPlay.ts take the mouse and give their orders through the running game, once a second of the battle. */
export async function takeOver(page: Page, plan: string): Promise<void> {
  await page.evaluate(async (src) => {
    const from = (p: string): Promise<Record<string, unknown>> => import(/* @vite-ignore */ p), plans = await from('/tests/arcPlay.ts');
    const { Hands } = await from('/tests/campaignPlay.ts') as { Hands: new (s: unknown) => unknown }, g = window.__AW__, d = () => g.campaign!.director!;
    const act = new Function(...Object.keys(plans), `return ${src}`)(...Object.values(plans)) as (turn: unknown) => void, { sim } = g, h = new Hands(sim), step = sim.step.bind(sim);
    sim.step = () => {
      const q = d(), s = (q.play as unknown as { stage: { own(): { type: string }[] } }).stage;
      if (sim.tick % 24 === 12 && q.outcome === 'running' && !q.shot) { const own = s.own(); act({ d: q, s, play: q.play, h, troops: own.filter((u) => u.type !== 'probe' && u.type !== 'mirror'), workers: own.filter((u) => u.type === 'probe'), cars: own.filter((u) => u.type === 'mirror') }); }
      step();
    };
    // `what`: an expression of s (the stage), d (the director) and v (the panels). The battle runs on, tick by tick, until it is true.
    (window as unknown as Driven).until = (what, most) => {
      const q = d(), test = new Function('s', 'd', 'v', `return ${what}`);
      while (q.outcome === 'running' && q.now < most && !test((q.play as unknown as { stage: unknown }).stage, q, (g.campaign!.view() as unknown as { arc: unknown }).arc)) { if (q.shot) q.skipShots(); g.fastForward(1); }
      return `${q.outcome} ${q.now.toFixed(1)}`;
    };
  }, plan);
}
export const until = (page: Page, what: string, most = 900): Promise<string> => page.evaluate(([w, m]) => (window as unknown as Driven).until(w, m), [what, most] as const);
