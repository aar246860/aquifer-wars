import type { Difficulty } from '../src/ai';
import { Arc } from '../src/campaign/bureaucracy/arc';
import { ArcBook } from '../src/campaign/bureaucracy/book';
import type { ArcPlay, Stage } from '../src/campaign/bureaucracy/stage';
import { alive, at, within, type Director } from '../src/campaign/director';
import type { Unit } from '../src/engine/types';
import { Hands } from './campaignPlay';

/** Players for the arc: they give commands only, once a second, as a careful but slow human would. */
export interface Turn { d: Director; s: Stage; play: ArcPlay; h: Hands; troops: Unit[]; workers: Unit[]; cars: Unit[] }
export type ArcPlan = (turn: Turn) => void;
export interface Played { arc: Arc; d: Director; play: ArcPlay; seconds: number; trace: string[]; said: string[]; notices: string[] }

export const memoryStore = (): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }; };

export function playArc(id: string, level: Difficulty, plan: ArcPlan, { records = new ArcBook(memoryStore()), sign = 0, limit = 900, each }: { records?: ArcBook; sign?: number; limit?: number; each?: (d: Director) => void } = {}): Played {
  records.setLevel(level);
  const arc = new Arc(undefined, records), d = arc.prepare(id)!, play = d.play as ArcPlay, s = play.stage, { sim } = d, h = new Hands(sim), trace: string[] = [], said: string[] = [], notices: string[] = [];
  arc.sign(sign); arc.file();
  arc.screen = 'field';
  let heard = 0, read = 0;
  while (d.outcome === 'running' && d.now < limit) {
    if (sim.tick % 24 === 12) { const own = s.own(); plan({ d, s, play, h, troops: own.filter((u) => u.type !== 'probe' && u.type !== 'mirror'), workers: own.filter((u) => u.type === 'probe'), cars: own.filter((u) => u.type === 'mirror') }); }
    if (sim.tick % 240 === 0) trace.push(`${d.now.toFixed(0)}s ours ${s.troops().length} foes ${alive(sim, 1).length} data ${sim.players[0].data.toFixed(0)} gauge ${play.gauge()?.value.toFixed(0) ?? '-'} left ${play.countdown()?.seconds ?? '-'} ${play.goals().map((g) => `${g.id}:${g.state[0]}${g.live ? `(${g.live})` : ''}`).join(' ')}`);
    sim.step();
    arc.observe();
    each?.(d);
    if (d.shot) d.skipShots();
    d.update(1 / 24);
    const now = d.radio.onAir, notice = arc.view().arc.notice;
    if (now && now.n !== heard) { heard = now.n; said.push(`${d.now.toFixed(0)}s ${now.line.who}: ${now.line.text}`); }
    if (notice && notice.n !== read) { read = notice.n; notices.push(`${d.now.toFixed(0)}s ${notice.by}: ${notice.text}`); }
  }
  arc.close();
  return { arc, d, play, seconds: d.now, trace, said, notices };
}

const spot = (tx: number, ty: number): { x: number; y: number } => ({ x: at(tx), y: at(ty) });
const GAP = spot(20, 11);
/** Two workers to the wells beside a hall that is not the first one. */
const pumpAt = ({ d, workers }: Turn, p: { x: number; y: number }, n: number): void => {
  const wells = [...d.sim.resources.values()].filter((w) => w.res === 'data' && within(w, p, 9)), there = workers.filter((u) => within(u, p, 14) || wells.some((w) => (u.orders[0] as { target?: number } | undefined)?.target === w.id));
  const more = workers.filter((u) => !there.includes(u) && d.sim.resources.get((u.orders[0] as { target?: number } | undefined)?.target ?? 0)?.res !== 'compute').slice(0, Math.max(0, n - there.length));
  for (const u of [...more, ...there.filter((k) => k.orders.length === 0)]) d.sim.issue({ c: 'gather', player: 0, units: [u.id], target: wells[u.id % wells.length].id });
};

/** Chapter 1. `take`: sends people to the post when its keepers have gone. */
export const levyPlan = (take: boolean, size = 4): ArcPlan => (g) => {
  const { d, h, troops, play } = g, post = play.beacons()[0];
  h.pump(8); h.train(16);
  if (take && post.kind !== 'go') {
    pumpAt(g, post, 3);
    const near = [...troops].sort((a, b) => Math.hypot(a.x - post.x, a.y - post.y) - Math.hypot(b.x - post.x, b.y - post.y)).slice(0, size);
    h.attack(near, { x: post.x + 120, y: post.y }, 2.5);
    h.attack(troops.filter((u) => !near.includes(u)), GAP, 4);
  } else h.attack(troops, GAP, 4);
  void d;
};

/** Chapter 2. `tasks`: answers the calls; `tap`: sends the car round; `lend`: lets the friend do that many. */
export const exemptionPlan = ({ tasks = true, tap = true, lend = 0, reckless = false }: { tasks?: boolean; tap?: boolean; lend?: number; reckless?: boolean } = {}): ArcPlan => {
  let lent = 0;
  return ({ d, s, h, play, troops, cars }) => {
    const marks = play.beacons(), node = marks.find((b) => b.kind === 'strike'), points = marks.filter((b) => b.kind === 'go'), car = cars[0];
    h.pump(8); h.train(16);
    if (node && lent < lend && play.levers!()[0].ready) { play.levers!()[0].run(); lent++; }
    const team = troops.slice(0, 6), rest = troops.slice(6);
    if (node && tasks && s.chart.in('running.task.open')) h.attack(team, { x: node.x, y: node.y + 60 }, 2.5); else h.attack(team, spot(16, 17), 4);
    h.attack(rest, spot(22, 12), 4);
    if (!car && tap) { const gate = [...d.sim.buildings.values()].find((b) => b.type === 'darcy')!; if (gate.queue.length < 2 && !gate.queue.some((q) => q.type === 'mirror')) d.sim.issue({ c: 'train', player: 0, building: gate.id, type: 'mirror' }); }
    if (!tap || !car || points.length === 0) return;
    // South about, over the other bridge, and up behind the station.
    const way = [spot(16, 20), spot(27, 33), spot(38, 35), spot(47, 24), spot(48, 18)], foe = alive(d.sim, 1).filter((u) => within(u, car, 7.5));
    if (car.x < at(40) || (car.y > at(18.5) && car.x < at(60))) { const i = way.findIndex((p) => car.x < p.x - 40 || (p === way[3] && car.y > p.y + 60)); h.move([car], way[i < 0 ? 4 : i], 1); return; }
    // In behind the patrol: the point that is farthest from it, and away again when it comes round.
    const walk = alive(d.sim, 1).filter((u) => u.x > at(40) && u.y < at(24)), far = (p: { x: number; y: number }): number => Math.min(999, ...walk.map((u) => Math.hypot(u.x - p.x, u.y - p.y)));
    const best = points.reduce((a, b) => (far(b) > far(a) ? b : a)), here = points.find((p) => within(car, p, 1.8)), to = here && far(here) > 32 * 6 ? here : best;
    if (foe.length > 0 && !reckless && far(car) < 32 * 6.5) { const f = foe[0], k = Math.hypot(car.x - f.x, car.y - f.y) || 1; d.sim.issue({ c: 'move', player: 0, units: [car.id], x: Math.min(at(60), Math.max(at(41), car.x + (170 * (car.x - f.x)) / k)), y: Math.min(at(18), Math.max(at(2), car.y + (170 * (car.y - f.y)) / k)) }); return; }
    h.move([car], to, 1.8);
  };
};

/** Chapter 3. `bend`: turns the towers; `lever`: with the lever instead of the mouse; `dodge`: turns the light away and no further. */
export const boomerangPlan = ({ bend = true, lever = false, dodge = false, after = 0 }: { bend?: boolean; lever?: boolean; dodge?: boolean; after?: number } = {}): ArcPlan => ({ d, s, h, play, troops }) => {
  const stands = play.beacons().filter((b) => b.kind === 'go'), over = s.chart.in('running.audit.halted'), seven = [...d.sim.buildings.values()].find((b) => b.type === 'thmFoundry')!;
  h.pump(8); h.train(18);
  if (!bend || over || d.now < after) { h.attack(troops, GAP, 4); return; }
  if (stands.length > 0 && !(dodge && stands[0].x < at(27))) h.attack(troops, stands[0], 1.5); else h.attack(troops, spot(22, 11), 4);
  const on = [...d.play.names].filter(([, v]) => /接光塔|中繼塔|tower/i.test(v.name)).map(([id]) => d.sim.units.get(id)!), a = on.find((u) => u.x > at(27)), b = on.find((u) => u.x > at(24) && u.x < at(27)), c = on.find((u) => u.x < at(24));
  if (dodge) return;
  if (lever) { if (play.levers!()[0].ready && d.sim.tick % 72 === 12 && d.play.gauge()) play.levers!()[0].run(); return; }
  const aim = (u: Unit | undefined, to: { x: number; y: number } | undefined): void => { if (u && to) d.sim.issue({ c: 'move', player: 0, units: [u.id], x: to.x, y: to.y }); };
  aim(b, seven); aim(c, seven); aim(a, b ?? c);
};

/** Chapter 4. `publish`: opens the books as soon as it is possible. */
export const backbonePlan = ({ publish = false, idle = false }: { publish?: boolean; idle?: boolean } = {}): ArcPlan => {
  /** Everybody keeps to one line, and only leaves it for one that is short. */
  const kept = new Map<number, number>();
  return (g) => {
    const { h, play, troops, cars, s } = g, marks = play.beacons().filter((b) => b.kind !== 'go');
    h.pump(9); if (idle) return; h.train(26);
    h.move(cars, spot(12, 12), 1);
    if (publish) { const l = play.levers!()[0]; if (l?.ready) l.run(); }
    if (s.chart.in('running.story.recast')) { h.attack(troops.slice(0, 5), spot(15, 13), 5); const goal = marks[0]; if (goal && troops.length > 10) h.attack(troops.slice(5), goal, 4); return; }
    if (marks.length < 3) return;
    const at3 = (i: number): Unit[] => troops.filter((u) => kept.get(u.id) === i), counts = (): number[] => [0, 1, 2].map((i) => at3(i).length);
    for (const u of troops) if (!kept.has(u.id)) { const n = counts(); kept.set(u.id, n.indexOf(Math.min(...n))); }
    const n = counts(), low = n.indexOf(Math.min(...n)), high = n.indexOf(Math.max(...n));
    if (n[high] - n[low] > 2) kept.set(at3(high)[0].id, low);
    [0, 1, 2].forEach((i) => h.attack(at3(i), marks[i], 2.5));
  };
};
