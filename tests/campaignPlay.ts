import type { Difficulty } from '../src/ai';
import { Director, alive, within, type Mission } from '../src/campaign/director';
import type { Choices } from '../src/campaign/progress';
import type { Sim } from '../src/engine/sim';
import type { Unit } from '../src/engine/types';
import { t } from '../src/i18n';

/** Players for missions 2 to 6: they give commands only, once a second, as a careful but slow human would. */
export interface Course { d: Director; seconds: number; turnedAt: number; trace: string[]; spoken: string[] }
export type Plan = (d: Director, sim: Sim, hands: Hands) => void;

type Place = { x: number; y: number };
export class Hands {
  constructor(readonly sim: Sim) {}
  named(d: Director, name: string | RegExp): Unit[] { return [...d.play.names].filter(([, v]) => (typeof name === 'string' ? v.name === name : name.test(v.name))).flatMap(([id]) => { const u = this.sim.units.get(id); return u && !u.dead ? [u] : []; }); }
  /** Whoever is idle goes there, shooting on the way. */
  attack(units: readonly Unit[], to: Place, near = 3): void {
    const idle = units.filter((u) => u.orders.length === 0 && !u.target && !within(u, to, near));
    if (idle.length > 0) this.sim.issue({ c: 'amove', player: 0, units: idle.map((u) => u.id), x: to.x, y: to.y });
  }
  move(units: readonly Unit[], to: Place, near = 2): void {
    const far = units.filter((u) => !within(u, to, near) && u.orders[0]?.t !== 'move');
    if (far.length > 0) this.sim.issue({ c: 'move', player: 0, units: far.map((u) => u.id), x: to.x, y: to.y });
  }
  raze(units: readonly Unit[], id: number): void {
    const b = this.sim.buildings.get(id);
    if (!b) return;
    const close = units.filter((u) => within(u, b, 7) && !u.target);
    if (close.length > 0) this.sim.issue({ c: 'attack', player: 0, units: close.map((u) => u.id), target: id });
    this.attack(units.filter((u) => !within(u, b, 7)), b);
  }
  train(max = 14): void {
    const { sim } = this, me = sim.players[0];
    for (const g of sim.buildings.values()) if (g.type === 'darcy' && g.owner === 0 && g.queue.length < 2 && me.data >= 100 && me.compute >= 25 && alive(sim, 0, 'theis').length < max) sim.issue({ c: 'train', player: 0, building: g.id, type: 'theis' });
  }
  /** So many workers draw water, one at each well around the hall. */
  pump(n: number): void {
    const { sim } = this, hall = [...sim.buildings.values()].find((b) => b.owner === 0 && b.type === 'axiom'), wells = hall ? [...sim.resources.values()].filter((w) => w.res === 'data' && within(w, hall, 10)) : [];
    const free = alive(sim, 0, 'probe').filter((u) => hall && within(u, hall, 14) && sim.resources.get((u.orders[0] as { target?: number } | undefined)?.target ?? 0)?.res !== 'compute');
    free.forEach((u, i) => { if (i < n && u.orders.length === 0 && wells.length > 0) sim.issue({ c: 'gather', player: 0, units: [u.id], target: wells[i % wells.length].id }); else if (i >= n && u.orders[0]?.t === 'gather') sim.issue({ c: 'stop', player: 0, units: [u.id] }); });
  }
}

export function run(mission: Mission, level: Difficulty, plan: Plan, { choices = {}, fromTurn = false, limit = 900 }: { choices?: Choices; fromTurn?: boolean; limit?: number } = {}): Course {
  const d = new Director(mission, level, fromTurn, choices), { sim } = d, hands = new Hands(sim), trace: string[] = [], spoken: string[] = [];
  let heard = 0, turnedAt = 0;
  while (d.outcome === 'running' && d.now < limit) {
    if (sim.tick % 24 === 12) plan(d, sim, hands);
    if (sim.tick % 240 === 0) trace.push(`${d.now.toFixed(0)}s ${d.phase} ours ${alive(sim, 0).map((u) => u.type[0]).join('')} foes ${alive(sim, 1).length} gauge ${d.play.gauge()?.value.toFixed(0) ?? '-'} left ${d.play.countdown()?.seconds ?? '-'} goals ${d.play.goals().map((g) => `${g.id}:${g.state[0]}${g.live ? `(${g.live})` : ''}`).join(' ')}`);
    sim.step();
    d.observe();
    if (sim.winner !== null) d.lose(t('我方建築全數失守。'));
    if (d.shot) d.skipShots();
    d.update(1 / 24);
    const now = d.radio.onAir;
    if (now && now.n !== heard) { heard = now.n; spoken.push(`${d.now.toFixed(0)}s ${now.line.who}: ${now.line.text}`); }
    if (d.turned && !turnedAt) turnedAt = d.now;
  }
  return { d, seconds: d.now, turnedAt, trace, spoken };
}
