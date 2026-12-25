import { Director, alive, within } from '../src/campaign/director';
import { IDEAL } from '../src/campaign/missions/ideal';
import type { Difficulty } from '../src/ai';
import type { Building } from '../src/engine/types';

/** How somebody plays mission 1. */
export interface Habits { pumps: number; keepsPumping?: boolean; relays?: boolean; neverMans?: boolean; idle?: boolean; crowds?: boolean; first?: number }
export interface Course { d: Director; lowest: number; turnedAt: number; seconds: number; trace: string[]; spoken: string[] }

/** Plays the mission through commands only, a decision every second, as a careful but slow human would. */
export function play(level: Difficulty, habits: Habits, fromTurn = false, limit = 900): Course {
  const d = new Director(IDEAL, level, fromTurn), { sim } = d, trace: string[] = [], spoken: string[] = [];
  const car = alive(sim, 0, 'mirror')[0], home = sim.wells.filter((w) => w.tx < 16 && w.ty < 14), wells = habits.crowds ? home.slice(0, 1) : [home[1], home[5], home[4], home[7], home[2]];
  let lowest = 100, turnedAt = 0, heard = 0;
  const rigs = (): Building[] => [...sim.buildings.values()].filter((b) => b.type === 'refinery');
  while (d.outcome === 'running' && d.now < limit) {
    if (sim.tick % 24 === 0 && !habits.idle) {
      const probes = alive(sim, 0, 'probe'), theis = alive(sim, 0, 'theis'), me = sim.players[0];
      if (d.phase === 'restraint' || d.phase === '') {
        probes.slice(0, habits.pumps).forEach((u, i) => { if (u.orders.length === 0) sim.issue({ c: 'gather', player: 0, units: [u.id], target: wells[i % wells.length].id }); });
        const gate = [...sim.buildings.values()].find((b) => b.type === 'darcy' && b.owner === 0)!;
        if (me.data >= 100 && me.compute >= 25 && gate.queue.length < 2 && theis.length + gate.queue.length < 8) sim.issue({ c: 'train', player: 0, building: gate.id, type: 'theis' });
        const goal = rigs()[habits.first ?? 0];
        if (theis.length >= 6 && goal) for (const u of theis) if (u.orders.length === 0 && !u.target) sim.issue(within(u, goal, 5) ? { c: 'attack', player: 0, units: [u.id], target: goal.id } : { c: 'amove', player: 0, units: [u.id], x: goal.x, y: goal.y });
      } else if (d.phase === 'rescue') {
        const up = rigs(), mark = d.play.beacons().find((b) => b.kind === 'go');
        if (!habits.keepsPumping) probes.forEach((u, i) => { const r = up[i % Math.max(1, up.length)]; if (r && !habits.neverMans && !within(u, r, 2.4)) sim.issue({ c: 'move', player: 0, units: [u.id], x: r.x, y: r.y + 60 }); else if (u.orders[0]?.t === 'gather') sim.issue({ c: 'stop', player: 0, units: [u.id] }); });
        const relaying = habits.relays && mark, post = relaying ? mark : up[up.length - 1] ?? car;
        if (relaying && !within(car, mark, 2)) sim.issue({ c: 'move', player: 0, units: [car.id], x: mark.x, y: mark.y + 40 });
        else if (!relaying && !within(car, post, 4)) sim.issue({ c: 'move', player: 0, units: [car.id], x: post.x - 60, y: post.y });
        const foe = alive(sim, 1).find((u) => up.some((r) => within(u, r, 7)));
        for (const u of theis) if (u.orders.length === 0 && !u.target) { const to = foe ?? post; if (!within(u, to, 3)) sim.issue({ c: 'amove', player: 0, units: [u.id], x: to.x, y: to.y }); }
      }
      if (sim.tick % 240 === 0) trace.push(`${d.now.toFixed(0)}s ${d.phase} head ${d.play.gauge()!.value.toFixed(0)} theis ${theis.length} data ${me.data.toFixed(0)} rigs ${rigs().map((r) => r.hp.toFixed(0)).join('/')} foes ${alive(sim, 1).length} left ${d.play.countdown()?.seconds ?? '-'} car ${car.hp.toFixed(0)} goals ${d.play.goals().map((g) => g.state[0]).join('')}`);
    }
    d.sim.step();
    d.observe();
    if (d.shot) d.skipShots();
    d.update(1 / 24);
    const now = d.radio.onAir;
    if (now && now.n !== heard) { heard = now.n; spoken.push(`${d.now.toFixed(0)}s ${now.line.who}: ${now.line.text}`); }
    if (d.turned && !turnedAt) turnedAt = d.now;
    lowest = Math.min(lowest, d.play.gauge()!.value);
  }
  return { d, lowest, turnedAt, seconds: d.now, trace, spoken };
}

