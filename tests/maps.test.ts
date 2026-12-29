import { describe, expect, it } from 'vitest';
import { MAP_H, MAP_W, TILE, Terrain } from '../src/engine/constants';
import { Sim } from '../src/engine/sim';
import { createLayout, type MapId } from '../src/map/mapData';
import { NavGrid } from '../src/map/navGrid';
import { FlowField } from '../src/map/pathfinding';
import { at, run, runUntil } from './helpers';

const MAPS: MapId[] = ['standard', 'river', 'fault'];
const count = (t: Uint8Array, id: number): number => t.reduce((n, k) => n + (k === id ? 1 : 0), 0);
const sideOf = (sim: Sim, r: { tx: number; ty: number; w: number; h: number }): number[] => {
  const f = sim.field(10, 13), out: number[] = [];
  for (let y = r.ty - 1; y <= r.ty + r.h; y++) for (let x = r.tx - 1; x <= r.tx + r.w; x++) {
    if (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H) out.push(f.dist[y * MAP_W + x]);
  }
  return out;
};

describe.each(MAPS)('map %s', (map) => {
  const layout = createLayout(map);

  it('is its own point reflection, terrain, bridges and resources alike', () => {
    const { terrain: t, resources } = layout;
    for (let i = 0; i < t.length; i++) expect(t[t.length - 1 - i]).toBe(t[i]);
    const key = (x: number, y: number, r: string, rich: boolean) => `${x},${y},${r},${rich}`;
    const all = new Set(resources.map((r) => key(r.tx, r.ty, r.res, r.rich)));
    expect(all.size).toBe(resources.length);
    for (const r of resources) expect(all.has(key(MAP_W - r.tx - r.w, MAP_H - r.ty - r.h, r.res, r.rich))).toBe(true);
  });

  it('keeps wells, nodes and hall sites clear of rock, water, bridges and each other', () => {
    const taken = new Set<number>();
    for (const r of [...layout.resources, ...[...layout.starts, ...layout.naturals].map((s) => ({ ...s, w: 4, h: 3 }))]) {
      for (let y = r.ty; y < r.ty + r.h; y++) for (let x = r.tx; x < r.tx + r.w; x++) {
        const i = y * MAP_W + x;
        expect(layout.terrain[i], `${x},${y}`).toBeLessThan(Terrain.ROCK);
        expect(taken.has(i), `${x},${y} twice`).toBe(false);
        taken.add(i);
      }
    }
  });

  it('every open tile, well and base can be reached, with room for a heavy unit', () => {
    const sim = new Sim({ seed: 1, empty: true, map });
    const f = sim.field(10, 13);
    for (let i = 0; i < f.dist.length; i++) if (sim.nav.blocked[i] === 0) expect(Number.isFinite(f.dist[i]), `${i % MAP_W},${Math.floor(i / MAP_W)}`).toBe(true);
    for (const r of layout.resources) expect(Math.min(...sideOf(sim, r))).toBeLessThan(200);
    const ram = sim.spawnUnit(0, 'mesh', at(10), at(13));
    sim.spawnBuilding(0, 'server', 0, 0, true); sim.spawnBuilding(1, 'boundary', 62, 46, true);
    sim.issue({ c: 'move', player: 0, units: [ram.id], x: at(52), y: at(35) });
    runUntil(sim, () => Math.hypot(ram.x - at(52), ram.y - at(35)) < 40, 24 * 60, 'ram reaches the enemy base');
  });

  it('has wells beside clay, so the ground can give way', () => {
    const n = new Sim({ seed: 1, empty: true, map }).wells.filter((w) => w.clay).length;
    expect(n).toBeGreaterThanOrEqual(4);
    expect(n).toBeLessThan(12);
  });
});

describe('river', () => {
  const { terrain, bridges } = createLayout('river');

  it('two bridges four tiles wide are the only way across', () => {
    expect(bridges).toHaveLength(2);
    for (const b of bridges) expect(b[3]).toBe(4);
    const nav = new NavGrid(terrain);
    const far = (): number => new FlowField(nav, 10, 13).dist[35 * MAP_W + 52];
    expect(far()).toBeLessThan(100);
    const [one, two] = bridges;
    nav.block(...one, 1);
    expect(far()).toBeLessThan(150);
    nav.block(...two, 1);
    expect(far()).toBe(Infinity);
    nav.block(...one, -1);
    expect(far()).toBeLessThan(150);
  });

  it('nothing can be built on the water or on a bridge', () => {
    const sim = new Sim({ seed: 1, map: 'river', factions: ['numerics', 'analyticals'] });
    sim.fog[0].reveal(32 * TILE, 24 * TILE, 60);
    let wet = 0;
    for (let ty = 0; ty < MAP_H - 1; ty++) for (let tx = 0; tx < MAP_W - 1; tx++) {
      const under = [0, 1].flatMap((y) => [0, 1].map((x) => terrain[(ty + y) * MAP_W + tx + x]));
      if (!under.some((t) => t === Terrain.WATER || t === Terrain.BRIDGE)) continue;
      wet++;
      expect(sim.siteProblem(0, 'server', tx, ty), `${tx},${ty}`).toBe('badSite');
    }
    expect(wet).toBeGreaterThan(150);
    // The same order beside the river is fine.
    expect(sim.siteProblem(0, 'server', 23, 7)).toBeNull();
  });

  it('units keep out of the water, but guns reach across it', () => {
    const sim = new Sim({ seed: 1, empty: true, map: 'river', factions: ['numerics', 'analyticals'] });
    sim.spawnBuilding(0, 'server', 0, 0, true); sim.spawnBuilding(1, 'boundary', 62, 46, true);
    const ram = sim.spawnUnit(0, 'mesh', at(27), at(24)), eye = sim.spawnUnit(0, 'upwind', at(28), at(22));
    sim.issue({ c: 'hold', player: 0, units: [eye.id] });
    const post = sim.spawnBuilding(1, 'axiom', 34, 22, true);
    sim.issue({ c: 'toggleMode', player: 0, units: [ram.id] });
    runUntil(sim, () => post.shield + post.hp < post.maxShield + post.maxHp, 24 * 20, 'shot across the river');
    ram.dead = eye.dead = true;
    const walkers = [18, 20, 22, 24, 26, 28].map((y) => sim.spawnUnit(1, 'probe', at(38), at(y)));
    sim.issue({ c: 'move', player: 1, units: walkers.map((u) => u.id), x: at(20), y: at(24) });
    run(sim, 24 * 40, () => { for (const u of walkers) expect(sim.nav.terrainAt(u.x, u.y)).not.toBe(Terrain.WATER); });
    expect(walkers.filter((u) => !u.dead && u.x < at(25))).toHaveLength(6);
  });
});

describe('fault', () => {
  it('covers the centre and the straight way between the bases, while a detour stays on sound ground', () => {
    const { terrain } = createLayout('fault');
    expect(count(terrain, Terrain.FAULT)).toBeGreaterThan(count(createLayout().terrain, Terrain.FAULT) * 1.5);
    const nav = new NavGrid(terrain), path = new FlowField(nav, 52, 35).trace(nav, 10, 13)!;
    const broken = path.filter((i) => terrain[i] === Terrain.FAULT).length;
    expect(broken / path.length).toBeGreaterThan(0.35);
    for (let i = 0; i < terrain.length; i++) if (terrain[i] === Terrain.FAULT) nav.blocked[i]++;
    nav.version++;
    const around = new FlowField(nav, 52, 35).dist[13 * MAP_W + 10];
    expect(around).toBeGreaterThan(path.length * 1.05);
    expect(around).toBeLessThan(path.length * 2.5);
  });

  it('cuts analytic shields to 70 % in the corridor and leaves the numerics alone', () => {
    const sim = new Sim({ seed: 1, empty: true, map: 'fault' });
    sim.spawnBuilding(0, 'boundary', 0, 0, true); sim.spawnBuilding(1, 'server', 62, 46, true);
    const a = sim.spawnUnit(0, 'theis', at(24), at(20)), b = sim.spawnUnit(1, 'upwind', at(44), at(30));
    for (let i = 0; i < 24 * 3 + 1; i++) sim.step();
    expect(a.shield).toBeCloseTo(a.maxShield * 0.7, 6);
    expect(sim.onFault(b)).toBe(false);
  });
});

describe('crowds', () => {
  it('a unit pushes idle friends through a gap one tile wide instead of waiting forever', () => {
    let through = 0;
    for (let k = 0; k < 6; k++) {
      const sim = new Sim({ seed: 1, empty: true });
      sim.spawnBuilding(0, 'boundary', 0, 0, true); sim.spawnBuilding(1, 'server', 62, 46, true);
      for (let x = 0; x < MAP_W; x++) if (x !== 27 && !sim.nav.isBlocked(x, 37)) sim.nav.block(x, 37, 1, 2, 1);
      for (let i = 0; i < 3; i++) sim.spawnUnit(0, 'theis', at(27 + (i > 1 ? 0.9 : 0)), (37.6 + i * 0.75) * TILE);
      const u = sim.spawnUnit(0, 'theis', at(25 + k), 35 * TILE);
      sim.issue({ c: 'move', player: 0, units: [u.id], x: at(24 + k), y: 44 * TILE });
      for (let t = 0; t < 480 && u.y < 42 * TILE; t++) sim.step();
      if (u.y >= 42 * TILE) through++;
    }
    expect(through).toBe(6);
  });
});
