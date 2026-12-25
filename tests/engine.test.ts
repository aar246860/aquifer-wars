import { describe, expect, it } from 'vitest';
import { ECONOMY, UNITS } from '../src/data';
import { MAP_H, MAP_W, TILE, Terrain } from '../src/engine/constants';
import { Sim } from '../src/engine/sim';
import type { Command, Unit } from '../src/engine/types';
import { createLayout } from '../src/map/mapData';
import { NavGrid } from '../src/map/navGrid';
import { findPath, FlowField } from '../src/map/pathfinding';
import { arena, at, run, runUntil, tightestPair } from './helpers';

const ids = (us: Unit[]) => us.map((u) => u.id);
const mine = (sim: Sim, p: number) => [...sim.units.values()].filter((u) => u.owner === p);

describe('map', () => {
  it('is symmetric under point reflection, terrain and resources alike', () => {
    const { terrain, resources } = createLayout();
    expect(new Set(terrain)).toEqual(new Set([Terrain.GRAVEL, Terrain.CLAY, Terrain.FAULT, Terrain.ROCK]));
    for (let i = 0; i < terrain.length; i++) expect(terrain[terrain.length - 1 - i]).toBe(terrain[i]);
    const key = (x: number, y: number, r: string) => `${x},${y},${r}`;
    const all = new Set(resources.map((r) => key(r.tx, r.ty, r.res)));
    expect(all.size).toBe(resources.length);
    for (const r of resources) expect(all.has(key(MAP_W - r.tx - r.w, MAP_H - r.ty - r.h, r.res))).toBe(true);
  });

  it('connects both bases and both naturals', () => {
    const { terrain, naturals, starts } = createLayout();
    const nav = new NavGrid(terrain);
    for (const goal of [starts[1], ...naturals]) {
      const p = findPath(nav, starts[0].tx, starts[0].ty, { x0: goal.tx, y0: goal.ty, x1: goal.tx, y1: goal.ty }, false);
      expect(p.reached).toBe(true);
      expect(p.tiles.length).toBeGreaterThan(20);
    }
  });

  it('A* and the flow field agree on the shortest distance', () => {
    const { terrain } = createLayout();
    const nav = new NavGrid(terrain);
    const cost = (tiles: number[]) => tiles.slice(1).reduce((s, t, i) => {
      const dx = Math.abs((t % MAP_W) - (tiles[i] % MAP_W)), dy = Math.abs(Math.floor(t / MAP_W) - Math.floor(tiles[i] / MAP_W));
      return s + (dx && dy ? Math.SQRT2 : 1);
    }, 0);
    const field = new FlowField(nav, 59, 43);
    const path = findPath(nav, 4, 3, { x0: 59, y0: 43, x1: 59, y1: 43 }, false);
    expect(cost(path.tiles)).toBeCloseTo(field.dist[3 * MAP_W + 4], 6);
    expect(cost(field.trace(nav, 4, 3)!)).toBeCloseTo(cost(path.tiles), 6);
    expect(path.tiles.some((t) => nav.blocked[t] > 0)).toBe(false);
  });
});

describe('determinism', () => {
  const play = (seed: number): Sim => {
    const sim = new Sim({ seed });
    const a = mine(sim, 0), b = mine(sim, 1);
    for (let i = 0; i < 4; i++) {
      sim.spawnUnit(0, 'theis', at(28) + i * 30, at(33));
      sim.spawnUnit(1, 'upwind', at(36) + i * 24, at(35));
    }
    sim.spawnUnit(0, 'mirror', at(27), at(34));
    const mesh = sim.spawnUnit(1, 'mesh', at(42), at(35));
    const army0 = mine(sim, 0).filter((u) => u.type !== 'probe'), army1 = mine(sim, 1).filter((u) => u.type !== 'rover');
    const wells = [...sim.resources.values()].filter((r) => r.res === 'data');
    const script: Record<number, Command[]> = {
      1: [
        { c: 'gather', player: 0, units: ids(a), target: wells[0].id },
        { c: 'gather', player: 1, units: ids(b), target: wells[1].id },
        { c: 'toggleMode', player: 1, units: [mesh.id] },
      ],
      40: [{ c: 'amove', player: 0, units: ids(army0), x: at(40), y: at(35) }],
      60: [{ c: 'cast', player: 0, units: ids(army0), x: at(33), y: at(35) }],
      90: [{ c: 'amove', player: 1, units: ids(army1), x: at(26), y: at(33) }],
      150: [{ c: 'train', player: 0, building: [...sim.buildings.values()][0].id, type: 'probe' }],
      200: [{ c: 'move', player: 0, units: ids(army0), x: at(24), y: at(36), queued: true }],
    };
    for (let t = 1; t <= 500; t++) {
      for (const c of script[t] ?? []) sim.issue(c);
      sim.step();
    }
    return sim;
  };

  it('same seed and same commands give a bit-identical state after 500 ticks', () => {
    const first = play(7), second = play(7);
    expect(first.tick).toBe(500);
    // The script must really have produced a fight and an economy, or identical states prove nothing.
    expect(first.players[0].stats.damage).toBeGreaterThan(100);
    expect(first.players[1].stats.damage).toBeGreaterThan(100);
    expect(first.players[0].stats.mined).toBeGreaterThan(0);
    expect(second.fingerprint()).toBe(first.fingerprint());
  });

  it('a different command changes the outcome', () => {
    const base = play(7);
    const other = new Sim({ seed: 7 });
    run(other, 500);
    expect(other.fingerprint()).not.toBe(base.fingerprint());
  });
});

describe('pathfinding and avoidance', () => {
  it('takes 12 units from the top-left to the bottom-right corner in 500 ticks without piling up', () => {
    const sim = arena();
    const squad = Array.from({ length: 12 }, (_, i) => sim.spawnUnit(0, 'theis', at(4) + (i % 4) * 30, at(5) + Math.floor(i / 4) * 30));
    const goal = { x: at(57), y: at(42) };
    // Really behind obstacles: the straight line is blocked.
    expect(sim.nav.clearLine(squad[0].x, squad[0].y, goal.x, goal.y, 12)).toBe(false);
    sim.issue({ c: 'move', player: 0, units: ids(squad), ...goal });
    let tightest = Infinity;
    let inRock = 0;
    run(sim, 500, () => {
      tightest = Math.min(tightest, tightestPair(squad));
      inRock += squad.filter((u) => sim.nav.isBlockedAt(u.x, u.y)).length;
    });
    const far = squad.map((u) => Math.hypot(u.x - goal.x, u.y - goal.y));
    expect(Math.max(...far)).toBeLessThan(3 * TILE);
    expect(tightest).toBeGreaterThanOrEqual(0.7);
    expect(inRock).toBe(0);
    // Everyone settles into a slot and stops, rather than milling about.
    run(sim, 24);
    expect(squad.map((u) => u.orders.length)).toEqual(new Array(12).fill(0));
  });

  it('two columns pass through each other in a choke', () => {
    const sim = arena();
    const a = Array.from({ length: 6 }, (_, i) => sim.spawnUnit(0, 'theis', at(12) + (i % 2) * 28, at(10) + Math.floor(i / 2) * 28));
    const b = Array.from({ length: 6 }, (_, i) => sim.spawnUnit(0, 'mirror', at(28) + (i % 2) * 28, at(10) + Math.floor(i / 2) * 28));
    sim.issue({ c: 'move', player: 0, units: ids(a), x: at(29), y: at(10) });
    sim.issue({ c: 'move', player: 0, units: ids(b), x: at(12), y: at(10) });
    run(sim, 360);
    for (const u of a) expect(Math.hypot(u.x - at(29), u.y - at(10))).toBeLessThan(4 * TILE);
    for (const u of b) expect(Math.hypot(u.x - at(12), u.y - at(10))).toBeLessThan(4 * TILE);
  });

  it('routes around a building placed in the way after the order was given', () => {
    const sim = arena();
    const u = sim.spawnUnit(0, 'theis', at(24), at(40));
    sim.issue({ c: 'move', player: 0, units: [u.id], x: at(40), y: at(40) });
    run(sim, 10);
    sim.spawnBuilding(0, 'axiom', 28, 39, true);
    runUntil(sim, () => u.orders.length === 0, 300, 'detour');
    expect(Math.hypot(u.x - at(40), u.y - at(40))).toBeLessThan(8);
  });

  it('clay slows heavy units to 0.7 and leaves light ones alone', () => {
    const sim = arena();
    const mesh = sim.spawnUnit(1, 'mesh', at(28), at(10));
    const theis = sim.spawnUnit(0, 'theis', at(29), at(10));
    expect(sim.nav.terrainAt(mesh.x, mesh.y)).toBe(Terrain.CLAY);
    const onClay = [sim.speed(mesh), sim.speed(theis)];
    mesh.x = theis.x = at(24); mesh.y = theis.y = at(40);
    expect(sim.nav.terrainAt(mesh.x, mesh.y)).toBe(Terrain.GRAVEL);
    expect(onClay[0]).toBeCloseTo(sim.speed(mesh) * 0.7, 9);
    expect(onClay[1]).toBe(sim.speed(theis));
  });

  it('shift queues waypoints and patrol goes back and forth', () => {
    const sim = arena();
    const u = sim.spawnUnit(0, 'theis', at(24), at(40));
    sim.issue({ c: 'move', player: 0, units: [u.id], x: at(28), y: at(40) });
    sim.issue({ c: 'move', player: 0, units: [u.id], x: at(28), y: at(44), queued: true });
    let nearFirst = Infinity;
    runUntil(sim, () => { nearFirst = Math.min(nearFirst, Math.hypot(u.x - at(28), u.y - at(40))); return u.orders.length === 0 && sim.tick > 1; }, 300, 'queue');
    expect(nearFirst).toBeLessThan(8);
    expect(Math.hypot(u.x - at(28), u.y - at(44))).toBeLessThan(8);
    sim.issue({ c: 'patrol', player: 0, units: [u.id], x: at(34), y: at(44) });
    const reach = (x: number) => runUntil(sim, () => Math.abs(u.x - at(x)) < 12, 200, `patrol to ${x}`);
    reach(34); reach(28); reach(34);
    expect(u.orders[0].t).toBe('patrol');
  });
});

describe('economy and atomic spending', () => {
  it('queues exactly 2 of 5 rapid train orders when only 2 are affordable', () => {
    const sim = new Sim({ seed: 3 });
    const hall = [...sim.buildings.values()].find((b) => b.owner === 0)!;
    const cost = UNITS.probe.data;
    sim.players[0].data = cost * 2 + 20;
    for (let i = 0; i < 5; i++) sim.issue({ c: 'train', player: 0, building: hall.id, type: 'probe' });
    sim.step();
    expect(hall.queue.length).toBe(2);
    expect(sim.players[0].data).toBe(20);
    expect(sim.events.filter((e) => e.e === 'notice' && e.code === 'noData').length).toBe(3);
    const before = mine(sim, 0).length;
    run(sim, 2 * UNITS.probe.buildTime * 24 + 2);
    expect(mine(sim, 0).length).toBe(before + 2);
  });

  it('cancelling refunds once; a repeated cancel gives nothing', () => {
    const sim = new Sim({ seed: 3 });
    const hall = [...sim.buildings.values()].find((b) => b.owner === 0)!;
    sim.issue({ c: 'train', player: 0, building: hall.id, type: 'probe' });
    for (let i = 0; i < 3; i++) sim.issue({ c: 'cancelTrain', player: 0, building: hall.id, index: 0 });
    sim.step();
    expect(sim.players[0].data).toBe(ECONOMY.startData);
  });

  it('refuses units beyond the bandwidth cap', () => {
    const sim = new Sim({ seed: 3 });
    const hall = [...sim.buildings.values()].find((b) => b.owner === 0)!;
    sim.players[0].data = 5000;
    for (let i = 0; i < 5; i++) sim.issue({ c: 'train', player: 0, building: hall.id, type: 'probe' });
    sim.step();
    expect(sim.bandwidthUsed(0)).toBe(10);
    run(sim, 12 * 24 + 2);
    sim.issue({ c: 'train', player: 0, building: hall.id, type: 'probe' });
    sim.step();
    expect(sim.bandwidthUsed(0)).toBe(10);
    expect(sim.events).toContainEqual({ e: 'notice', owner: 0, code: 'noBandwidth' });
  });

  it('ignores commands for units of the other player', () => {
    const sim = new Sim({ seed: 3 });
    const foe = mine(sim, 1)[0];
    sim.issue({ c: 'move', player: 0, units: [foe.id], x: 100, y: 100 });
    sim.step();
    expect(foe.orders).toEqual([]);
  });

  it('workers bring home data in loads of 8 and drain the wells by the same amount', () => {
    const sim = new Sim({ seed: 3 });
    const wells = [...sim.resources.values()].filter((r) => r.res === 'data');
    const total = () => wells.reduce((s, r) => s + r.amount, 0);
    const before = total();
    sim.issue({ c: 'gather', player: 0, units: ids(mine(sim, 0)), target: wells[0].id });
    run(sim, 24 * 30);
    const gained = sim.players[0].data - ECONOMY.startData;
    expect(gained).toBeGreaterThanOrEqual(5 * 8 * 3);
    expect(gained % 8).toBe(0);
    const carried = mine(sim, 0).reduce((s, u) => s + (u.cargo?.amount ?? 0), 0);
    expect(before - total()).toBe(gained + carried);
  });

  it('analytic builder needs a field, places the projection, pays once and goes back to work', () => {
    const sim = new Sim({ seed: 3 });
    sim.players[0].data = 1000;
    const probe = mine(sim, 0)[0];
    const well = [...sim.resources.values()].find((r) => r.res === 'data')!;
    sim.issue({ c: 'gather', player: 0, units: [probe.id], target: well.id });
    run(sim, 20);
    sim.issue({ c: 'build', player: 0, units: [probe.id], type: 'darcy', tx: 13, ty: 12 });
    sim.step();
    expect(sim.events).toContainEqual({ e: 'notice', owner: 0, code: 'needTech' });
    sim.issue({ c: 'build', player: 0, units: [probe.id], type: 'boundary', tx: 13, ty: 12 });
    runUntil(sim, () => [...sim.buildings.values()].some((b) => b.type === 'boundary'), 200, 'tower placed');
    expect(sim.players[0].data).toBe(900 + sim.players[0].stats.mined);
    sim.step();
    expect(probe.orders[0]?.t).toBe('gather');
    const tower = [...sim.buildings.values()].find((b) => b.type === 'boundary')!;
    runUntil(sim, () => tower.done, 24 * 20, 'tower completes on its own');
    expect(tower.hp).toBeCloseTo(200, 6);
    expect(sim.bandwidthCap(0)).toBe(18);
    expect(sim.siteProblem(0, 'darcy', 14, 14)).toBeNull();
    sim.fog[0].state.fill(2);
    expect(sim.siteProblem(0, 'darcy', 22, 22)).toBe('needField');
  });

  it('numeric construction stops while the rover is away', () => {
    const sim = new Sim({ seed: 3 });
    const rover = mine(sim, 1)[0];
    sim.issue({ c: 'build', player: 1, units: [rover.id], type: 'server', tx: 48, ty: 35 });
    runUntil(sim, () => [...sim.buildings.values()].some((b) => b.type === 'server'), 200, 'site');
    const site = [...sim.buildings.values()].find((b) => b.type === 'server')!;
    run(sim, 48);
    const p = site.progress;
    expect(p).toBeGreaterThan(0.05);
    sim.issue({ c: 'move', player: 1, units: [rover.id], x: at(44), y: at(30) });
    sim.step();
    const left = site.progress;
    run(sim, 48);
    expect(site.progress).toBe(left);
    sim.issue({ c: 'construct', player: 1, units: [rover.id], target: site.id });
    runUntil(sim, () => site.done, 24 * 25, 'resumed construction');
  });

  it('ushers friendly units off a building site within the grace window', () => {
    const sim = new Sim({ seed: 3 });
    const probe = mine(sim, 0)[0];
    const block = [sim.spawnUnit(0, 'theis', 14 * 32 + 30, 13 * 32), sim.spawnUnit(0, 'theis', 14 * 32 + 5, 13 * 32 + 20)];
    probe.x = 12.5 * 32; probe.y = 12.5 * 32;
    sim.issue({ c: 'build', player: 0, units: [probe.id], type: 'boundary', tx: 13, ty: 12 });
    const took = runUntil(sim, () => [...sim.buildings.values()].some((b) => b.type === 'boundary'), 60, 'placed');
    expect(took).toBeLessThanOrEqual(14);
    run(sim, 24);
    for (const u of block) expect(sim.nav.isBlockedAt(u.x, u.y)).toBe(false);
  });
});
