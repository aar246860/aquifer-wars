import { describe, expect, it } from 'vitest';
import { createAi } from '../src/ai';
import { yieldAt } from '../src/data';
import { HYDRO } from '../src/data/hydrogeology';
import { MAP_W, TILE } from '../src/engine/constants';
import { PHYSICS_MODES } from '../src/engine/physics';
import { Sim } from '../src/engine/sim';
import type { Resource, Unit } from '../src/engine/types';
import type { MapId } from '../src/map/mapData';
import { run } from './helpers';

function field(physics?: 'legacy' | 'pde2d', map: MapId = 'standard'): Sim {
  const sim = new Sim({ seed: 1, empty: true, map, physics });
  sim.spawnBuilding(0, 'axiom', 8, 8, true);
  sim.spawnBuilding(1, 'command', 52, 37, true);
  return sim;
}
const well = (sim: Sim, tx: number, ty: number): Resource => sim.wells.find((w) => w.tx === tx && w.ty === ty)!;
function pump(sim: Sim, w: Resource, owner: 0 | 1 = 0): Unit {
  const u = sim.spawnUnit(owner, owner ? 'rover' : 'probe', w.x + 48, w.y);
  u.orders = [{ t: 'gather', target: w.id, phase: 'mine', timer: 1e6 }];
  w.user = u.id;
  return u;
}

describe('which physics', () => {
  it('a match has the rules it always had, unless the other physics is asked for', () => {
    expect(PHYSICS_MODES).toEqual(['legacy', 'pde2d']);
    const plain = field(), named = field('legacy'), pde = field('pde2d');
    expect([plain, named, pde].map((s) => s.physics.mode)).toEqual(['legacy', 'legacy', 'pde2d']);
    expect(plain.physics.field).toBeNull();
    for (const s of [plain, named, pde]) { pump(s, well(s, 2, 8)); run(s, 48); }
    expect(plain.fingerprint()).toBe(named.fingerprint());
    // Nothing new in the fingerprint of the old mode: recorded matches stay comparable.
    expect(Object.keys(JSON.parse(plain.fingerprint()))).not.toContain('physics');
    expect(Object.keys(JSON.parse(pde.fingerprint()))).toContain('physics');
  });
});

describe('pde2d in a match', () => {
  it('a worker lowers its own well at once and the neighbours after a while; the load follows the level', () => {
    const sim = field('pde2d'), own = well(sim, 2, 8), next = well(sim, 2, 10), far = well(sim, 34, 21);
    for (const w of sim.wells) expect(w.head).toBe(100);
    const u = pump(sim, own);
    sim.step();
    expect(own.head).toBeLessThan(97);
    expect(next.head).toBeGreaterThan(99.9);
    run(sim, 24 * 60);
    expect(next.head).toBeLessThan(97);
    expect(next.head).toBeGreaterThan(own.head);
    expect(far.head).toBeGreaterThan(99.9);
    for (const [x, y] of [[2, 6], [2, 10], [3, 4], [3, 12], [6, 3], [9, 2]]) pump(sim, well(sim, x, y));
    run(sim, 24 * 240);
    expect(own.head).toBeLessThan(50);
    const o = u.orders[0];
    if (o.t !== 'gather') throw new Error('no gather order');
    o.timer = 1;
    const head = own.head;
    sim.step();
    expect(u.cargo).toEqual({ res: 'data', amount: Math.round(8 * yieldAt(head)) });
    // Whoever stops gets the level back.
    for (const k of sim.units.values()) k.orders = [];
    run(sim, 24 * 300);
    expect(own.head).toBeGreaterThan(90);
  });

  it('overpumped clay gives way for good, tells it once, and slows both sides down', () => {
    const sim = field('pde2d'), w = well(sim, 3, 42), k = w.ty * MAP_W + w.tx + 1, x = (w.tx + 1.5) * TILE, y = (w.ty + 0.5) * TILE;
    const crew = [w, well(sim, 2, 40), well(sim, 6, 43)].map((r) => pump(sim, r)), { field: ground } = sim.physics;
    let alarms = 0;
    const count = (n: number): void => run(sim, n, (ev) => { alarms += ev.filter((e) => e.e === 'subside').length; });
    count(24 * 5);
    const both = [sim.spawnUnit(0, 'theis', x, y), sim.spawnUnit(1, 'upwind', x, y)], before = both.map((u) => sim.speed(u));
    for (const u of both) u.orders = [{ t: 'hold' }];
    expect(ground!.sunk[k]).toBe(0);
    count(24 * 400);
    expect(ground!.sunk[k]).toBe(1);
    expect(alarms).toBeGreaterThan(0);
    expect(alarms).toBeLessThan(4);
    both.forEach((u, i) => { u.x = x; u.y = y; expect(sim.speed(u)).toBeCloseTo(before[i] * 0.6, 9); });
    const lost = ground!.compaction(k), sunk = ground!.sunk.reduce((a, b) => a + b, 0);
    expect(lost).toBeGreaterThan(HYDRO.sunken);
    for (const u of crew) u.orders = [];
    run(sim, 24 * 300);
    expect(w.head).toBeGreaterThan(90);
    expect(ground!.compaction(k)).toBeGreaterThanOrEqual(lost);
    expect(ground!.sunk.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(sunk);
    expect(sim.sinks).toEqual([]);
  });

  it.each(['standard', 'river', 'fault'] as const)('computer against computer on %s, twice the same bit by bit, and the water adds up', (map) => {
    const play = (): Sim => {
      const sim = new Sim({ seed: 5, map, factions: ['analyticals', 'numerics'], physics: 'pde2d', tauQ: map === 'fault' ? 0.05 : 0 }), bots = [createAi('analyticals', 0, 5), createAi('numerics', 1, 1005)];
      for (let t = 0; t < 24 * 150 && sim.winner === null; t++) { for (const b of bots) b.update(sim); sim.step(); }
      return sim;
    };
    const one = play(), two = play(), { solver } = one.physics.field!;
    expect(two.fingerprint()).toBe(one.fingerprint());
    expect(solver.steps).toBe(one.tick);
    expect(solver.budget.pumped).toBeGreaterThan(1000);
    expect(solver.balanceError).toBeLessThan(1e-6);
    expect(solver.failures).toBe(0);
  });
});
