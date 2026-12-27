import { describe, expect, it } from 'vitest';
import { AQUIFER, FISSURE, FLOOD, UNITS } from '../src/data';
import { MAP_H, TILE, secs } from '../src/engine/constants';
import { FLOOD_HALF, acrossRiver, crestAt, flooded, hollow } from '../src/engine/ground';
import { Sim } from '../src/engine/sim';
import type { Unit } from '../src/engine/types';
import { at, run, runUntil } from './helpers';

/** Two bases far off, on land that lives. */
const land = (map: 'standard' | 'river' = 'standard', seed = 1): Sim => {
  const sim = new Sim({ seed, map, factions: ['analyticals', 'numerics'], empty: true, restless: true });
  sim.spawnBuilding(0, 'boundary', 0, 0, true); sim.spawnBuilding(1, 'server', 62, 46, true);
  return sim;
};
const dry = (sim: Sim, n: number): void => { for (const w of sim.gates.find((g) => g.base === 0)!.wells.slice(0, n)) { w.head = 5; w.recharge = 0; } };
/** Enemies marching west through the eastern exit of the upper left base. */
const march = (sim: Sim, n: number): Unit[] => {
  const all = Array.from({ length: n }, (_, i) => sim.spawnUnit(1, 'upwind', at(27) + Math.floor(i / 3) * 26, at(10) + (i % 3) * 26));
  sim.issue({ c: 'move', player: 1, units: all.map((u) => u.id), x: at(12), y: at(11) });
  return all;
};

describe('clay at the gates', () => {
  it('belongs to the bases, the same for both', () => {
    for (const map of ['standard', 'river', 'fault'] as const) {
      const { gates } = new Sim({ seed: 1, map });
      const [a, b] = [0, 1].map((p) => gates.filter((g) => g.base === p));
      expect(a.length).toBeGreaterThanOrEqual(2);
      expect(b).toHaveLength(a.length);
      for (const g of gates) expect(g.wells.length).toBeGreaterThanOrEqual(8);
    }
  });

  it('cracks under a marching crowd only once the wells of the base are down', () => {
    const calm = land(); march(calm, 6); dry(calm, FISSURE.dry - 1);
    expect(calm.gates.some(hollow)).toBe(false);
    run(calm, 24 * 6, () => expect(calm.cracks).toHaveLength(0));
    const sim = land(); march(sim, 6); dry(sim, FISSURE.dry);
    expect(sim.gates.filter(hollow).every((g) => g.base === 0)).toBe(true);
    runUntil(sim, () => sim.cracks.length > 0, 24 * 6, 'crack');
    const few = land(); march(few, FISSURE.tread - 1); dry(few, 8);
    run(few, 24 * 6, () => expect(few.cracks).toHaveLength(0));
  });

  it('swallows whoever marches on, and holds them for a moment', () => {
    const sim = land(), all = march(sim, 9); dry(sim, 8);
    runUntil(sim, () => sim.cracks.length > 0, 24 * 6, 'crack');
    // They stand their ground on the wrong ground.
    sim.issue({ c: 'hold', player: 1, units: all.map((u) => u.id) });
    const hp = all.map((u) => u.hp);
    expect(runUntil(sim, () => sim.events.some((e) => e.e === 'subside'), 24 * 4, 'collapse')).toBe(secs(FISSURE.warn));
    const ev = sim.events.find((e) => e.e === 'subside')!, ids = ev.e === 'subside' ? ev.ids! : [];
    expect(ids.length).toBeGreaterThan(0);
    expect(ev).toMatchObject({ owners: ids.map(() => 1) });
    for (const [i, u] of all.entries()) expect(u.hp).toBeCloseTo(ids.includes(u.id) ? hp[i] - FISSURE.damage : hp[i], 6);
    const u = sim.units.get(ids[0])!;
    expect(sim.speed(u)).toBe(0);
    run(sim, secs(FISSURE.pit) + 1);
    expect(sim.speed(u)).toBeGreaterThan(0);
    // The other side is given the credit.
    expect(sim.players[0].stats.damage).toBeCloseTo(ids.length * FISSURE.damage, 6);
  });

  it('whoever has no orders steps aside in time, whoever holds does not', () => {
    const sim = land(), idle = [0, 1, 2].map((i) => sim.spawnUnit(0, 'theis', at(11) + i * 30, at(28))), holds = sim.spawnUnit(0, 'theis', at(12), at(29));
    sim.issue({ c: 'hold', player: 0, units: [holds.id] });
    run(sim, 24);
    sim.cracks.push({ id: 999, x: at(12), y: at(28), at: sim.tick, due: sim.tick + secs(FISSURE.warn) });
    let fell: number[] = [];
    run(sim, secs(FISSURE.warn) + 1, (ev) => { for (const e of ev) if (e.e === 'subside') fell = e.ids!; });
    expect(fell).toEqual([holds.id]);
    for (const u of idle) expect(u.shield).toBe(u.maxShield);
  });

  it('belongs to the standard rules: where the flow equation is solved, the ground follows the solver alone', () => {
    expect(new Sim({ seed: 3 }).restless).toBe(true);
    const sim = new Sim({ seed: 3, map: 'river', physics: 'pde2d' });
    expect(sim.restless).toBe(false);
    sim.tick = secs(FLOOD.first) - 1;
    run(sim, 48, () => { expect(sim.cracks).toHaveLength(0); expect(sim.flood).toBeNull(); });
  });

  it('never happens in the first minute of a match', () => {
    const sim = new Sim({ seed: 3, map: 'river' });
    run(sim, 24 * 60, () => { expect(sim.cracks).toHaveLength(0); expect(sim.flood).toBeNull(); });
  });
});

describe('backwater of the river', () => {
  const wait = (sim: Sim): void => { sim.tick = secs(FLOOD.first) - 1; };

  it('is announced, runs through the whole map, and comes again', () => {
    const sim = land('river'), seen: [string, number][] = [];
    wait(sim); const from = sim.tick + 1;
    run(sim, secs(FLOOD.every) + 2, (ev) => { for (const e of ev) if (e.e === 'flood') seen.push([e.phase, sim.tick - from]); });
    expect(seen).toEqual([['warn', 0], ['crest', secs(FLOOD.warn)], ['warn', secs(FLOOD.every)]]);
    expect(land().layout.id).toBe('standard');
    const dryLand = land(); wait(dryLand); run(dryLand, 48); expect(dryLand.flood).toBeNull();
  });

  it('clears the bridge, once per flood with damage, and spares whoever stands back', () => {
    const sim = land('river'), [bx, by, bw, bh] = sim.layout.bridges[0];
    const on = [2.2, 4.6].map((k) => sim.spawnUnit(0, 'theis', (bx + k) * TILE, (by + bh / 2) * TILE)), off = sim.spawnUnit(0, 'theis', (bx - 2) * TILE, (by + bh / 2) * TILE);
    sim.issue({ c: 'hold', player: 0, units: on.map((u) => u.id) });
    wait(sim); run(sim, 2);
    expect(on.every((u) => Math.abs(acrossRiver(u.x, u.y)) < FLOOD_HALF)).toBe(true);
    let hits = 0;
    run(sim, secs(FLOOD.warn) + secs((MAP_H + FLOOD.length) / FLOOD.speed), (ev) => { for (const e of ev) if (e.e === 'swept') hits += e.ids.length; });
    expect(hits).toBe(2);
    expect(Math.sign(acrossRiver(on[0].x, on[0].y))).toBe(-1); expect(Math.sign(acrossRiver(on[1].x, on[1].y))).toBe(1);
    for (const u of on) { expect(Math.abs(acrossRiver(u.x, u.y))).toBeGreaterThanOrEqual(FLOOD_HALF - 0.1); expect(sim.nav.isBlockedAt(u.x, u.y)).toBe(false); }
    expect(off.lastCombat).toBeLessThan(0);
    expect(UNITS.theis.shield).toBeGreaterThan(FLOOD.damage);
    expect(bw).toBe(7);
  });

  it('fills the wells on the bank and no others', () => {
    const sim = land('river'); wait(sim);
    for (const w of sim.wells) w.head = 20;
    run(sim, 1);
    const before = new Map(sim.wells.map((w) => [w.id, w.head])), filled = new Set<number>();
    run(sim, secs(FLOOD.warn + (MAP_H + FLOOD.length) / FLOOD.speed), (ev) => { for (const e of ev) if (e.e === 'refill') filled.add(e.id); });
    const bank = sim.wells.filter((w) => w.recharge > AQUIFER.recharge);
    expect([...filled].sort()).toEqual(bank.map((w) => w.id).sort());
    for (const w of bank) expect(w.head).toBeGreaterThan(before.get(w.id)! + FLOOD.refill);
  });

  it('runs down from one edge, or up from the other', () => {
    const down = { dir: 1 as const, at: 100, hit: [], wells: [] }, up = { ...down, dir: -1 as const }, t = 100 + secs(1);
    expect(crestAt(down, 99)).toBeLessThan(0);
    expect(flooded(down, t, 5)).toBe(true); expect(flooded(down, t, 30)).toBe(false);
    expect(flooded(up, t, MAP_H - 5)).toBe(true); expect(flooded(up, t, 5)).toBe(false);
  });

  it('two matches with the same orders are the same, bit by bit', () => {
    const play = (): string => { const sim = new Sim({ seed: 5, map: 'river' }); for (const p of [0, 1] as const) { const us = Array.from({ length: 8 }, (_, i) => sim.spawnUnit(p, p ? 'upwind' : 'theis', at(p ? 40 : 22) + i * 4, at(11) + i * 6)); sim.issue({ c: 'patrol', player: p, units: us.map((u) => u.id), x: at(p ? 20 : 42), y: at(12) }); } sim.tick = secs(FLOOD.first) - 20; run(sim, 400); return sim.fingerprint(); };
    expect(play()).toBe(play());
  });
});
