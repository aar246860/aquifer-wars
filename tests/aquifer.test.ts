import { describe, expect, it } from 'vitest';
import { AQUIFER, FISSURE, SUBSIDENCE, yieldAt } from '../src/data';
import { DT, TILE, secs } from '../src/engine/constants';
import { Sim } from '../src/engine/sim';
import type { Resource, Unit } from '../src/engine/types';
import type { MapId } from '../src/map/mapData';
import { at, run, runUntil } from './helpers';

/** Empty map; a hall per side near the main wells keeps the match open. */
function field(map: MapId = 'standard'): Sim {
  const sim = new Sim({ seed: 1, empty: true, map, factions: ['analyticals', 'numerics'] });
  sim.spawnBuilding(0, 'axiom', 8, 8, true);
  sim.spawnBuilding(1, 'command', 52, 37, true);
  return sim;
}
const well = (sim: Sim, tx: number, ty: number): Resource => sim.wells.find((w) => w.tx === tx && w.ty === ty)!;
/** A worker of either side that is pumping at this well right now and keeps on doing so. */
function pump(sim: Sim, owner: 0 | 1, w: Resource): Unit {
  const u = sim.spawnUnit(owner, owner ? 'rover' : 'probe', w.x + 48, w.y);
  u.orders = [{ t: 'gather', target: w.id, phase: 'mine', timer: 100000 }];
  w.user = u.id;
  return u;
}
const pumping = (u: Unit): boolean => u.orders[0]?.t === 'gather' && u.orders[0].phase === 'mine';

describe('head and interference', () => {
  it('follows the superposition formula: one worker, then three of each side on the same field', () => {
    const spots: [number, number][] = [[3, 4], [2, 6], [2, 8], [2, 10], [3, 12], [6, 3]];
    for (const n of [1, 6]) {
      const sim = field();
      const wells = spots.map(([x, y]) => well(sim, x, y));
      const crew = wells.slice(0, n).map((w, i) => pump(sim, (i % 2) as 0 | 1, w));
      if (n === 6) expect(crew.filter((u) => u.owner === 1)).toHaveLength(3);
      for (const w of sim.wells) w.head = 60;
      const rate = (i: Resource): number => {
        let r = 2;
        for (const j of wells.slice(0, n)) {
          const d = Math.hypot(i.x - j.x, i.y - j.y) / 32;
          if (d <= 6) r -= 1.4 / (1 + d / 2.5);
        }
        return r;
      };
      const want = new Map(sim.wells.map((w) => [w.id, 60]));
      for (let t = 0; t < 72; t++) {
        sim.step();
        expect(crew.every(pumping)).toBe(true);
        for (const w of sim.wells) {
          want.set(w.id, want.get(w.id)! + rate(w) / 24);
          expect(w.head).toBeCloseTo(want.get(w.id)!, 9);
        }
      }
      const middle = well(sim, 2, 8);
      // A lone worker draws less than the recharge; six on one field overdraw it.
      if (n === 1) expect(well(sim, 3, 4).head).toBeGreaterThan(60);
      else expect(middle.head).toBeLessThan(57);
    }
  });

  it('does not reach wells further than six tiles away', () => {
    const sim = field();
    for (const w of sim.wells) w.head = 60;
    const a = well(sim, 3, 4), near = well(sim, 2, 8), far = well(sim, 3, 12);
    pump(sim, 0, a);
    run(sim, 24);
    expect(Math.hypot(near.x - a.x, near.y - a.y) / TILE).toBeLessThan(6);
    expect(Math.hypot(far.x - a.x, far.y - a.y) / TILE).toBeGreaterThan(6);
    expect(far.head).toBeCloseTo(62, 9);
    expect(near.head).toBeLessThan(61.7);
  });

  it('only pumping counts, walking there and back does not', () => {
    const sim = field();
    const w = well(sim, 2, 8), u = pump(sim, 0, w);
    w.head = 60;
    u.orders = [{ t: 'gather', target: w.id, phase: 'return', timer: 0 }];
    u.cargo = { res: 'data', amount: 8 };
    sim.step();
    expect(w.head).toBeCloseTo(60 + 2 * DT, 9);
  });

  it('stays between 0 and 100', () => {
    const sim = field();
    const all = [[3, 4], [2, 6], [2, 8], [2, 10], [3, 12]].map(([x, y]) => well(sim, x, y));
    for (const w of all) { w.head = 1; pump(sim, 0, w); }
    run(sim, 24 * 5);
    expect(well(sim, 2, 8).head).toBe(0);
    expect(well(sim, 12, 3).head).toBe(100);
  });

  it('riverside wells recharge exactly 2.5 times as fast as distant ones', () => {
    const sim = field('river');
    const bank = well(sim, 26, 20), away = well(sim, 2, 36);
    bank.head = away.head = 40;
    run(sim, 48);
    expect(away.head - 40).toBeCloseTo(4, 9);
    expect((bank.head - 40) / (away.head - 40)).toBeCloseTo(2.5, 9);
    const fast = sim.wells.filter((w) => w.recharge > AQUIFER.recharge);
    expect(fast.length).toBeGreaterThanOrEqual(6);
    expect(fast.length).toBeLessThan(sim.wells.length / 2);
    for (const map of ['standard', 'fault'] as const) expect(field(map).wells.every((w) => w.recharge === 2)).toBe(true);
  });
});

describe('yield', () => {
  it('is full down to head 50, then falls linearly to one half', () => {
    expect([100, 50, 25, 0].map(yieldAt)).toEqual([1, 1, 0.75, 0.5]);
  });

  it.each([[100, 8, 12], [50, 8, 12], [25, 6, 9], [0, 4, 6]])('at head %i a trip brings %i, from a rich well %i', (head, plain, rich) => {
    for (const [tx, ty, want] of [[2, 8, plain], [28, 21, rich]]) {
      const sim = field();
      const w = well(sim, tx, ty), u = pump(sim, 0, w);
      const o = u.orders[0];
      if (o.t !== 'gather') throw new Error('no gather order');
      o.timer = 1;
      w.head = head;
      const left = w.amount;
      sim.step();
      expect(u.cargo).toEqual({ res: 'data', amount: want });
      expect(left - w.amount).toBe(want);
    }
  });

  it('compute nodes have no head to lose', () => {
    const sim = field();
    const node = [...sim.resources.values()].find((r) => r.res === 'compute')!;
    expect(sim.wells).not.toContain(node);
    expect(sim.interference.has(node.id)).toBe(false);
  });
});

describe('subsidence', () => {
  /** Empties the clay-side wells of the lower-left natural. */
  const drain = (sim: Sim): Resource => { const w = well(sim, 3, 42); w.head = 30.01; for (const [x, y] of [[3, 42], [2, 40], [6, 43]]) pump(sim, 0, well(sim, x, y)); return w; };

  it('cracks below 30 beside clay, gives way three seconds later, lasts eight seconds, and slows both sides to 0.6', () => {
    const sim = field();
    const w = drain(sim);
    // Inside of the area that slows, outside of the hole itself.
    const u = sim.spawnUnit(0, 'theis', w.x + 62, w.y - 62), foe = sim.spawnUnit(1, 'upwind', w.x + 40, w.y - 74), out = sim.spawnUnit(0, 'theis', w.x + 3.2 * TILE, w.y);
    const before = [u, foe, out].map((k) => sim.speed(k));
    runUntil(sim, () => sim.events.some((e) => e.e === 'crack'), 24, 'cracks');
    expect(w.head).toBeLessThan(SUBSIDENCE.below);
    expect(sim.speed(u)).toBeCloseTo(before[0], 9);
    const cracked = sim.tick;
    runUntil(sim, () => sim.events.some((e) => e.e === 'subside'), secs(FISSURE.warn) + 1, 'subsidence');
    expect(sim.tick - cracked).toBe(secs(FISSURE.warn));
    const start = sim.tick;
    expect(sim.speed(u)).toBeCloseTo(before[0] * 0.6, 9);
    expect(sim.speed(foe)).toBeCloseTo(before[1] * 0.6, 9);
    expect(sim.speed(out)).toBeCloseTo(before[2], 9);
    runUntil(sim, () => !sim.sinks.some((s) => s.id === w.id), 24 * 9, 'end');
    expect(sim.tick - start).toBe(secs(8));
  });

  it('several areas on one spot count once, and clay still slows heavy units on top', () => {
    const sim = field();
    const w = well(sim, 3, 42), ram = sim.spawnUnit(1, 'mesh', at(4), at(41));
    const clay = sim.speed(ram);
    sim.sinks.push({ id: w.id, x: w.x, y: w.y, until: 1000 });
    expect(sim.speed(ram)).toBeCloseTo(clay * 0.6, 9);
    sim.sinks.push({ id: 1, x: w.x + 10, y: w.y, until: 1000 });
    expect(sim.speed(ram)).toBeCloseTo(clay * 0.6, 9);
    ram.x = at(20); ram.y = at(26);
    expect(clay / sim.speed(ram)).toBeCloseTo(0.7, 9);
  });

  it('does not happen on gravel', () => {
    const sim = field();
    for (const [x, y] of [[2, 6], [2, 8], [2, 10]]) { const w = well(sim, x, y); w.head = 31; expect(w.clay).toBe(false); pump(sim, 0, w); }
    run(sim, 24 * 6);
    expect(well(sim, 2, 8).head).toBeLessThan(28);
    expect(sim.sinks).toEqual([]);
  });

  it('comes back only after the head has recovered to 35', () => {
    const sim = field();
    const w = well(sim, 3, 42);
    let n = 0;
    const set = (h: number): void => { w.head = h; sim.step(); n += sim.events.filter((e) => e.e === 'crack').length; };
    set(29); expect(n).toBe(1);
    set(31); set(29); set(34); set(29); expect(n).toBe(1);
    set(35); set(29); expect(n).toBe(2);
  });
});

describe('determinism', () => {
  it.each(['standard', 'river', 'fault'] as const)('both sides fight over a sinking field on %s: twice the same, bit by bit', (map) => {
    const play = (): { print: string; sunk: number; damage: number; mined: number } => {
      const sim = new Sim({ seed: 9, map, factions: ['analyticals', 'numerics'] });
      sim.spawnBuilding(0, 'axiom', 8, 37, true);
      sim.spawnBuilding(1, 'command', 8, 33, true);
      const wells = [[2, 38], [2, 40], [3, 42], [6, 43]].map(([x, y]) => well(sim, x, y));
      for (const w of wells) w.head = 31;
      const mine = wells.flatMap((w, i) => [0, 1].map((k) => { const u = sim.spawnUnit(((i + k) % 2) as 0 | 1, (i + k) % 2 ? 'rover' : 'probe', w.x + 60, w.y - 20 + k * 30); sim.issue({ c: 'gather', player: u.owner, units: [u.id], target: w.id }); return u; }));
      const army = [0, 1].map((p) => [0, 1, 2, 3].map((i) => sim.spawnUnit(p as 0 | 1, p ? 'upwind' : 'theis', at(12 + p * 6), at(38 + i))));
      army.forEach((a, p) => sim.issue({ c: 'amove', player: p as 0 | 1, units: a.map((u) => u.id), x: at(p ? 5 : 16), y: at(41) }));
      let sunk = 0;
      run(sim, 1500, (ev) => { sunk += ev.filter((e) => e.e === 'subside').length; });
      expect(mine).toHaveLength(8);
      const [a, b] = sim.players;
      return { print: sim.fingerprint(), sunk, damage: a.stats.damage + b.stats.damage, mined: a.stats.mined + b.stats.mined };
    };
    const one = play(), two = play();
    expect(two).toEqual(one);
    expect(one.sunk).toBeGreaterThan(0);
    expect(one.damage).toBeGreaterThan(100);
    expect(one.mined).toBeGreaterThan(50);
  });
});

describe('what a player knows', () => {
  it('a well out of sight keeps the head last seen', () => {
    const sim = field();
    const w = well(sim, 28, 21), u = sim.spawnUnit(0, 'theis', w.x, w.y + 60);
    expect(sim.knownHead(0, w)).toBe(100);
    w.head = 70;
    run(sim, 8);
    expect(sim.knownHead(0, w)).toBe(w.head);
    u.x = at(10); u.y = at(14);
    run(sim, 8);
    const seen = sim.knownHead(0, w);
    w.head = 10;
    run(sim, 8);
    expect(sim.fog[0].rectVisible(w.tx, w.ty, w.w, w.h)).toBe(false);
    expect(sim.knownHead(0, w)).toBe(seen);
    expect(seen).toBeGreaterThan(69);
    expect(sim.knownHead(1, w)).toBe(100);
  });
});
