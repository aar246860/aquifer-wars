import { describe, expect, it } from 'vitest';
import { createAi } from '../src/ai';
import { BUILDINGS, CORRELATION, DETECTION, ENKF, NOISE, ULTIMATES, UNITS, VARIANCE, orderBandwidth, type BuildingType, type FactionId, type UnitType } from '../src/data';
import { applyDamage } from '../src/engine/combat';
import { TILE, secs, speedPerTick } from '../src/engine/constants';
import { Sim } from '../src/engine/sim';
import { hotspots } from '../src/engine/stochastics';
import type { SimEvent, Unit } from '../src/engine/types';
import { STOCHASTIC_BUILDING_MODELS, STOCHASTIC_UNIT_MODELS } from '../src/render/stochasticModels';
import { FIELD_ALPHA } from '../src/render/stochasticFx';
import { clearSpot, overlap } from '../src/render/statusTags';
import { aceFor } from '../src/ui/ace';
import { cardFor, withStance } from '../src/ui/commandCard';
import { at, run, runUntil } from './helpers';

type Of<K extends SimEvent['e']> = Extract<SimEvent, { e: K }>;

/** Flat empty ground, player 0 stochastics. No building of theirs carries a field here unless a test asks for one. */
function ground(foe: FactionId = 'numerics', seed = 1): Sim {
  const sim = new Sim({ seed, empty: true, factions: ['stochastics', foe] });
  sim.nav.terrain.fill(0);
  sim.nav.blocked.fill(0);
  sim.spawnBuilding(0, 'sampler', 0, 0, true);
  sim.spawnBuilding(1, { analyticals: 'boundary', numerics: 'server', agents: 'featureWell', stochastics: 'variogram' }[foe] as BuildingType, 62, 46, true);
  sim.fog[0].reveal(at(30), at(24), 70);
  sim.fog[1].reveal(at(30), at(24), 70);
  Object.assign(sim.players[0], { data: 2000, compute: 2000 });
  return sim;
}
/** Stands still, never shoots, and has hit points to spare. */
function dummy(sim: Sim, owner: 0 | 1, type: UnitType, x: number, y: number, hp = 1e6): Unit {
  const u = sim.spawnUnit(owner, type, at(x), at(y));
  u.hp = u.maxHp = hp;
  u.shield = u.maxShield = 0;
  u.holdFire = true;
  sim.issue({ c: 'hold', player: owner, units: [u.id] });
  return u;
}
const of = <K extends SimEvent['e']>(sim: Sim, ticks: number, k: K): Of<K>[] => {
  const out: Of<K>[] = [];
  run(sim, ticks, (evs) => { for (const e of evs) if (e.e === k) out.push(e as Of<K>); });
  return out;
};
const burrow = (sim: Sim, owner: 0 | 1, x: number, y: number, hp = 1e6): Unit => {
  const u = sim.spawnUnit(owner, 'lurker', at(x), at(y));
  u.hp = u.maxHp = hp;
  sim.issue({ c: 'toggleMode', player: owner, units: [u.id] });
  runUntil(sim, () => u.mode === 'burrowed', 30, 'dug in');
  return u;
};
const core = (sim: Sim): void => { sim.spawnBuilding(0, 'assimilator', 2, 40, true); };
const cast = (sim: Sim): void => { sim.issue({ c: 'ultimate', player: 0, x: 0, y: 0 }); sim.step(); };
const notices = (sim: Sim): string[] => sim.events.flatMap((e) => (e.e === 'notice' && e.owner === 0 ? [e.code] : []));

describe('the numbers of the specification', () => {
  it('buildings', () => {
    const row = (id: BuildingType) => { const b = BUILDINGS[id]; return [b.data, b.compute, b.buildTime, b.hp, b.bandwidth, b.field ?? 0, b.needsField]; };
    expect(row('prior')).toEqual([350, 0, 60, 1400, 10, 8, false]);
    expect(row('variogram')).toEqual([75, 0, 16, 260, 8, 6, true]);
    expect(row('sampler')).toEqual([50, 0, 16, 500, 0, 0, false]);
    expect(row('spawner')).toEqual([125, 0, 32, 650, 0, 0, true]);
    expect(row('assimilator')).toEqual([250, 200, 45, 750, 0, 0, true]);
    expect(BUILDINGS.spawner.requires).toEqual(['variogram']);
    for (const b of Object.values(BUILDINGS)) expect(!!b.mutation, b.id).toBe(b.faction === 'stochastics');
  });

  it('units, rules and the ultimate', () => {
    const row = (id: UnitType) => { const u = UNITS[id]; return [u.data, u.compute, u.bandwidth, u.buildTime, u.hp, u.armor, u.weapon.damage, u.weapon.type, u.weapon.range, u.weapon.cooldown, u.speed]; };
    expect(row('seed')).toEqual([50, 0, 1, 12, 35, 'light', 4, 'normal', 1.2, 1, 2.9]);
    expect(row('swarm')).toEqual([70, 0, 0.5, 16, 43, 'light', 8, 'normal', 1.2, 0.75, 3.3]);
    expect(row('lurker')).toEqual([120, 90, 2, 28, 115, 'heavy', 16, 'siege', 5.5, 1.45, 2.4]);
    expect(orderBandwidth(UNITS.swarm)).toBe(1);
    expect([CORRELATION, VARIANCE, NOISE]).toEqual([{ speed: 1.15, dodge: 0.15 }, { min: 0.65, max: 1.35 }, { rate: 0.85, duration: 2 }]);
    expect(ENKF).toMatchObject({ duration: 9, damage: 1.5, speed: 1.2, reveal: 7, splash: 1.3, reset: 2.5, resetSpeed: 0.75 });
    expect(ULTIMATES.stochastics).toMatchObject({ cooldown: 75, compute: 85, charge: 0, radius: 0, building: 'assimilator' });
  });

  it('T2 units of the other three and every hall look 6 tiles deep, other buildings 4, nobody else at all', () => {
    expect(Object.values(UNITS).filter((u) => u.detect).map((u) => [u.id, u.detect])).toEqual([['mirror', 6], ['mesh', 6], ['pinn', 6]]);
    expect(DETECTION).toEqual({ hall: 6, building: 4 });
  });
});

describe('random damage', () => {
  /** Damage of every bite of one swarm on something that never dies. */
  const bites = (seed: number, enkf = false): number[] => {
    const sim = ground('numerics', seed), out: number[] = [];
    if (enkf) core(sim);
    dummy(sim, 1, 'mesh', 21, 20);
    sim.spawnUnit(0, 'swarm', at(20), at(20));
    if (enkf) cast(sim);
    run(sim, enkf ? 24 * 8 : 24 * 400, (evs) => { for (const e of evs) if (e.e === 'hit') out.push(e.amount); });
    return out;
  };

  it('spreads over 0.65 to 1.35 with the mean at 1, and repeats with the seed', () => {
    const a = bites(3).map((d) => d / 8);
    expect(a.length).toBeGreaterThan(400);
    expect(Math.min(...a)).toBeGreaterThanOrEqual(0.65);
    expect(Math.max(...a)).toBeLessThanOrEqual(1.35);
    expect(Math.min(...a)).toBeLessThan(0.68);
    expect(Math.max(...a)).toBeGreaterThan(1.32);
    expect(a.reduce((s, x) => s + x, 0) / a.length).toBeGreaterThan(0.97);
    expect(a.reduce((s, x) => s + x, 0) / a.length).toBeLessThan(1.03);
    expect(bites(3).map((d) => d / 8)).toEqual(a);
    expect(bites(4).slice(0, 20).map((d) => d / 8)).not.toEqual(a.slice(0, 20));
  });

  it('is exactly 1.5 times under the filter', () => {
    const a = bites(3, true);
    expect(a.length).toBeGreaterThan(5);
    for (const d of a) expect(d).toBeCloseTo(12, 9);
  });

  it('workers and the other factions never vary', () => {
    const sim = ground();
    dummy(sim, 0, 'lurker', 24, 20);
    const gun = sim.spawnUnit(1, 'upwind', at(20), at(20));
    const hits = of(sim, 240, 'hit').map((e) => e.amount);
    expect(hits.length).toBeGreaterThan(5);
    expect(new Set(hits.map((d) => d.toFixed(9))).size).toBe(1);
    expect(gun.dead).toBe(false);
  });
});

describe('correlation field', () => {
  /** Distance covered in two seconds of walking, inside or outside a field. */
  const walk = (inside: boolean, type: UnitType = 'swarm', owner: 0 | 1 = 0): number => {
    const sim = ground();
    if (inside) sim.spawnBuilding(0, 'variogram', 20, 23, true);
    const u = sim.spawnUnit(owner, type, at(17), at(20));
    sim.issue({ c: 'move', player: owner, units: [u.id], x: at(40), y: at(20) });
    run(sim, 12);
    const x = u.x;
    run(sim, 24);
    return u.x - x;
  };

  it('makes its own units 15 % faster and nobody else', () => {
    expect(walk(true) / walk(false)).toBeCloseTo(1.15, 3);
    expect(walk(true, 'seed') / walk(false, 'seed')).toBeCloseTo(1.15, 3);
    expect(walk(true, 'upwind', 1)).toBeCloseTo(walk(false, 'upwind', 1), 9);
  });

  /** Share of `shooter`'s shots that missed one standing unit. */
  const missed = (inside: boolean, shooter: UnitType, foe: FactionId, target: UnitType = 'lurker', seconds = 900): { shots: number; share: number } => {
    const sim = ground(foe, 5);
    if (inside) sim.spawnBuilding(0, 'variogram', 20, 16, true);
    dummy(sim, 0, target, 20, 20);
    const gun = dummy(sim, 1, shooter, 20 + UNITS[shooter].weapon.range * 0.7, 20);
    gun.holdFire = false;
    let shots = 0, misses = 0;
    run(sim, 24 * seconds, (evs) => { for (const e of evs) { if (e.e === 'miss') misses++; else if (e.e === 'hit') shots++; } });
    shots += misses;
    return { shots, share: misses / shots };
  };

  it.each([['upwind', 'numerics'], ['theis', 'analyticals'], ['blackbox', 'agents']] as [UnitType, FactionId][])('lets about 15 %% of the shots of %s go astray, and none outside', (gun, foe) => {
    const a = missed(true, gun, foe);
    expect(a.shots).toBeGreaterThan(700);
    expect(a.share).toBeGreaterThan(0.11);
    expect(a.share).toBeLessThan(0.19);
    const b = missed(false, gun, foe, 'lurker', 200);
    expect(b.shots).toBeGreaterThan(100);
    expect(b.share).toBe(0);
  });

  it('does not help against melee or splash', () => {
    const melee = missed(true, 'swarm', 'stochastics', 'lurker', 200);
    expect(melee.shots).toBeGreaterThan(150);
    expect(melee.share).toBe(0);
    const sim = ground();
    sim.spawnBuilding(0, 'variogram', 20, 16, true);
    dummy(sim, 0, 'lurker', 20, 20);
    const ram = sim.spawnUnit(1, 'mesh', at(27), at(20));
    sim.issue({ c: 'toggleMode', player: 1, units: [ram.id] });
    let hits = 0, misses = 0;
    run(sim, 24 * 200, (evs) => { for (const e of evs) { if (e.e === 'miss') misses++; else if (e.e === 'splash') hits++; } ram.heat = 0; });
    expect(hits).toBeGreaterThan(40);
    expect(misses).toBe(0);
  });

  it('only hall and sampling well may stand outside', () => {
    const sim = new Sim({ seed: 1, factions: ['stochastics', 'numerics'] }), h = sim.layout.starts[0];
    const spot = (id: BuildingType, inside: boolean): string | null => {
      const d = BUILDINGS[id];
      for (let ty = 0; ty < 45; ty++) for (let tx = 0; tx < 40; tx++) {
        if (sim.fog[0].at(tx, ty) === 0 || sim.inField(0, tx, ty, d.w, d.h) !== inside) continue;
        const p = sim.siteProblem(0, id, tx, ty);
        if (inside ? p === null : p === null || p === 'needField') return p;
      }
      throw new Error(`no spot for ${id}`);
    };
    sim.fog[0].reveal(at(h.tx), at(h.ty), 25);
    for (const id of ['variogram', 'spawner', 'assimilator'] as const) {
      sim.spawnBuilding(0, id === 'spawner' ? 'variogram' : 'spawner', h.tx + 8, h.ty + (id === 'spawner' ? 0 : 4), true);
      expect(spot(id, true), id).toBeNull();
      expect(spot(id, false), id).toBe('needField');
    }
    expect(spot('prior', false)).toBeNull();
    expect(BUILDINGS.sampler.needsField).toBe(false);
  });
});

describe('mutation', () => {
  const start = (n = 1) => {
    const sim = ground();
    sim.spawnBuilding(0, 'prior', 10, 10, true);
    const seeds = Array.from({ length: n }, (_, i) => sim.spawnUnit(0, 'seed', at(16 + i), at(15)));
    return { sim, seeds };
  };
  const order = (sim: Sim, seeds: Unit[], tx: number, queued = false): void => sim.issue({ c: 'build', player: 0, units: seeds.map((u) => u.id), type: 'variogram', tx, ty: 16, queued });
  const sites = (sim: Sim) => [...sim.buildings.values()].filter((b) => b.type === 'variogram');

  it('uses up the worker and frees its bandwidth; it is not a loss', () => {
    const { sim, seeds: [u] } = start();
    const before = sim.bandwidthUsed(0), data = sim.players[0].data;
    order(sim, [u], 12);
    runUntil(sim, () => sites(sim).length === 1, 200, 'mutated');
    expect(sim.events.filter((e) => e.e === 'mutate')).toHaveLength(1);
    expect(sim.units.has(u.id)).toBe(false);
    expect(sim.bandwidthUsed(0)).toBe(before - 1);
    expect(sim.players[0].data).toBe(data - 75);
    expect(sim.players[0].stats.unitsLost).toBe(0);
    runUntil(sim, () => sites(sim)[0].done, secs(16) + 5, 'grown without a worker');
  });

  it('cancelling gives back the worker and three quarters of the price', () => {
    const { sim, seeds: [u] } = start();
    order(sim, [u], 12);
    runUntil(sim, () => sites(sim).length === 1, 200, 'mutated');
    const data = sim.players[0].data;
    sim.issue({ c: 'cancelBuild', player: 0, building: sites(sim)[0].id });
    sim.step();
    expect(sites(sim)).toHaveLength(0);
    expect(sim.players[0].data).toBe(data + 56);
    const back = [...sim.units.values()];
    expect(back.map((x) => [x.type, x.owner])).toEqual([['seed', 0]]);
    expect(sim.nav.isBlockedAt(back[0].x, back[0].y)).toBe(false);
    expect(sim.bandwidthUsed(0)).toBe(1);
  });

  it('with Shift every site gets a worker of its own; one too many is refused', () => {
    const { sim, seeds } = start(2);
    order(sim, seeds, 12, true); sim.step();
    order(sim, seeds, 15, true); sim.step();
    expect(seeds.map((u) => u.orders.filter((o) => o.t === 'build').length)).toEqual([1, 1]);
    order(sim, seeds, 18, true); sim.step();
    expect(notices(sim)).toEqual(['noSeed']);
    runUntil(sim, () => sites(sim).length === 2, 300, 'both');
    expect(sim.units.size).toBe(0);
  });
});

describe('batches', () => {
  it('hatches two for one Bandwidth and 70 Data, and refunds the pair once', () => {
    const sim = ground();
    sim.spawnBuilding(0, 'prior', 10, 10, true);
    const pool = sim.spawnBuilding(0, 'spawner', 16, 10, true), p = sim.players[0];
    p.data = 200;
    sim.issue({ c: 'train', player: 0, building: pool.id, type: 'swarm' });
    sim.issue({ c: 'train', player: 0, building: pool.id, type: 'swarm' });
    sim.step();
    expect([p.data, sim.bandwidthUsed(0)]).toEqual([60, 2]);
    sim.issue({ c: 'cancelTrain', player: 0, building: pool.id, index: 1 });
    sim.step();
    expect([p.data, sim.bandwidthUsed(0)]).toEqual([130, 1]);
    const born = of(sim, secs(16) + 2, 'trained');
    expect(born).toHaveLength(2);
    expect([...sim.units.values()].map((u) => u.type)).toEqual(['swarm', 'swarm']);
    expect(sim.bandwidthUsed(0)).toBe(1);
    const [a, b] = [...sim.units.values()];
    run(sim, 30);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(8);
  });

  it('bites at 65 % into analytic shields, and at full strength into the hull and into everybody else', () => {
    const bites = (foe: FactionId, type: UnitType, shield: number): number[] => {
      const sim = ground(foe, 5), t = dummy(sim, 1, type, 30, 20), u = sim.spawnUnit(0, 'swarm', at(29.2), at(20));
      t.shield = t.maxShield = shield;
      sim.issue({ c: 'attack', player: 0, units: [u.id], target: t.id });
      return of(sim, 24 * 120, 'hit').filter((e) => e.id === t.id).map((e) => e.amount);
    };
    const plain = bites('numerics', 'upwind', 0), hull = bites('analyticals', 'theis', 0), shield = bites('analyticals', 'theis', 1e6);
    expect(plain.length).toBeGreaterThan(100);
    expect(hull).toEqual(plain);
    expect(shield).toHaveLength(plain.length);
    shield.forEach((d, i) => expect(d / plain[i]).toBeCloseTo(0.55, 9));
  });

  it('takes half of a shell, other units of its faction all of it', () => {
    const shell = (type: UnitType): number => {
      const sim = ground(), t = dummy(sim, 0, type, 20, 20), ram = sim.spawnUnit(1, 'mesh', at(28), at(20));
      sim.issue({ c: 'toggleMode', player: 1, units: [ram.id] });
      return of(sim, 24 * 20, 'hit').filter((e) => e.id === t.id).pop()!.amount;
    };
    const full = UNITS.mesh.siege!.weapon.damage * 0.65;
    expect(shell('seed')).toBeCloseTo(full, 9);
    expect(shell('swarm')).toBeCloseTo(full * 0.5, 9);
    // Direct fire is not splash.
    const sim = ground(), swarm = dummy(sim, 0, 'swarm', 20, 20);
    applyDamage(sim, swarm, 10, 'normal', 0, 1);
    expect(swarm.maxHp - swarm.hp).toBeCloseTo(10, 9);
  });

  it('of twelve around one target at least six bite', () => {
    const sim = ground();
    const target = dummy(sim, 1, 'mesh', 30, 20);
    const swarm = Array.from({ length: 12 }, (_, i) => sim.spawnUnit(0, 'swarm', at(24 + (i % 3) * 0.7), at(18.5 + Math.floor(i / 3) * 0.8)));
    sim.issue({ c: 'attack', player: 0, units: swarm.map((u) => u.id), target: target.id });
    run(sim, 24 * 5);
    const before = new Set(swarm.filter((u) => sim.tick - u.lastShot < 24).map((u) => u.id));
    expect(before.size).toBeGreaterThanOrEqual(6);
  });

  it('resting swarms rise against guns that stand beyond the usual reach of a melee weapon', () => {
    const sim = ground();
    const gun = dummy(sim, 1, 'upwind', 30, 20), u = sim.spawnUnit(0, 'swarm', at(24.8), at(20));
    run(sim, 24 * 3);
    expect(u.lastShot).toBeGreaterThan(0);
    expect(gun.hp).toBeLessThan(gun.maxHp);
  });
});

describe('noise', () => {
  it('slows the fire of the target by 15 % for two seconds and does not add up', () => {
    const rate = (swarms: number): number => {
      const sim = ground();
      const gun = dummy(sim, 1, 'mesh', 20, 20);
      gun.holdFire = false;
      dummy(sim, 0, 'lurker', 24, 20);
      Array.from({ length: swarms }, (_, i) => { const s = sim.spawnUnit(0, 'swarm', at(19.2), at(19.3 + i * 0.7)); s.hp = s.maxHp = 1e6; return s; });
      sim.issue({ c: 'attack', player: 1, units: [gun.id], target: [...sim.units.values()].find((u) => u.type === 'lurker')!.id });
      run(sim, 48);
      return of(sim, 24 * 120, 'shot').filter((e) => e.id === gun.id).length;
    };
    const calm = rate(0), one = rate(1), three = rate(3);
    expect(calm).toBeGreaterThan(50);
    expect(one / calm).toBeGreaterThan(0.82);
    expect(one / calm).toBeLessThan(0.88);
    expect(three).toBe(one);
  });

  it('wears off', () => {
    const sim = ground(), gun = dummy(sim, 1, 'mesh', 21, 20), s = sim.spawnUnit(0, 'swarm', at(20), at(20));
    runUntil(sim, () => gun.noisyUntil > sim.tick, 48, 'noisy');
    expect(gun.noisyUntil - sim.tick).toBe(secs(NOISE.duration));
    // Many bites later it still lasts two seconds from the last one, not longer.
    gun.hp = gun.maxHp = 1e6;
    let bites = 0;
    for (let i = 0, last = gun.noisyUntil; i < 24 * 8; i++) {
      run(sim, 1);
      if (gun.noisyUntil !== last) { bites++; last = gun.noisyUntil; expect(last - sim.tick).toBe(secs(NOISE.duration)); }
    }
    expect(bites).toBeGreaterThan(6);
    s.dead = true;
    run(sim, secs(NOISE.duration) + 1);
    expect(gun.noisyUntil).toBeLessThan(sim.tick);
  });
});

describe('burrowed lurkers', () => {
  it('take a second to dig in, cannot walk, and cannot be seen, shot or ordered at', () => {
    const sim = ground(), l = sim.spawnUnit(0, 'lurker', at(20), at(20));
    sim.issue({ c: 'toggleMode', player: 0, units: [l.id] });
    sim.step();
    expect(l.mode).toBe('burrowing');
    expect(runUntil(sim, () => l.mode === 'burrowed', 40, 'dug in')).toBeGreaterThanOrEqual(22);
    const x = l.x;
    sim.issue({ c: 'move', player: 0, units: [l.id], x: at(30), y: at(20) });
    sim.step();
    expect(notices(sim)).toEqual(['burrowed']);
    const gun = sim.spawnUnit(1, 'upwind', at(20), at(23));
    gun.hp = gun.maxHp = 1e6;
    expect([sim.canSee(1, l), sim.canSee(0, l)]).toEqual([false, true]);
    sim.issue({ c: 'attack', player: 1, units: [gun.id], target: l.id });
    run(sim, 240);
    expect(l.x).toBe(x);
    expect(l.hp).toBe(l.maxHp);
    // Firing does not give it away.
    expect(gun.hp).toBeLessThan(gun.maxHp);
    expect(l.exposed).toBe(false);
  });

  it.each([['mirror', 'analyticals'], ['mesh', 'numerics'], ['pinn', 'agents']] as [UnitType, FactionId][])('%s finds them within six tiles from edge to edge', (type, foe) => {
    const probe = (tiles: number): boolean => {
      const sim = ground(foe), l = burrow(sim, 0, 20, 20);
      const d = dummy(sim, 1, type, 40, 20);
      d.x = l.x + tiles * TILE + l.r + d.r; d.px = d.x;
      run(sim, 8);
      return l.exposed && sim.canSee(1, l);
    };
    expect(probe(5.9)).toBe(true);
    expect(probe(6.1)).toBe(false);
  });

  it.each([['command', 6], ['server', 4], ['fvm', 4]] as [BuildingType, number][])('a finished %s finds them within %i tiles, a building site does not', (type, reach) => {
    const probe = (tiles: number, done = true): boolean => {
      const sim = ground(), l = burrow(sim, 0, 20, 20), b = sim.spawnBuilding(1, type, 30, 19, done);
      l.x = l.px = b.tx * TILE - tiles * TILE - l.r;
      run(sim, 2);
      return l.exposed;
    };
    expect(probe(reach - 0.1)).toBe(true);
    expect(probe(reach + 0.1)).toBe(false);
    expect(probe(reach - 0.1, false)).toBe(false);
  });

  it('a hall sees every lurker that can reach it, line troops see none', () => {
    const sim = ground(), hall = sim.spawnBuilding(1, 'command', 30, 19, true), l = burrow(sim, 0, 20, 20);
    l.x = l.px = hall.tx * TILE - UNITS.lurker.weapon.range * TILE - l.r + 1;
    hall.hp = 1e5;
    expect(of(sim, 48, 'spike').length).toBeGreaterThan(0);
    expect(l.exposed).toBe(true);
    const far = burrow(sim, 0, 10, 30);
    for (const t of ['upwind', 'rover'] as const) dummy(sim, 1, t, 11, 30);
    run(sim, 24);
    expect(far.exposed).toBe(false);
  });

  it('the spike runs through everything on its line, 5.5 tiles far, and stops at a wall', () => {
    const line = (wall: boolean): { hits: number[]; targets: number[]; wallHp: number } => {
      const sim = ground('analyticals'), targets = [22, 23.5, 25, 27.5].map((x) => dummy(sim, 1, 'theis', x, 20).id);
      const beside = dummy(sim, 1, 'theis', 23, 22).id;
      const l = burrow(sim, 0, 20, 20);
      if (wall) sim.walls.push({ id: 9999, owner: 1, tiles: [{ tx: 24, ty: 20 }, { tx: 24, ty: 19 }, { tx: 24, ty: 21 }], hp: 500, maxHp: 500, until: sim.tick + 1000, x: at(24), y: at(20) });
      l.cooldown = 0;
      let spikes: Of<'spike'>[] = [];
      for (let i = 0; i < 60 && !spikes.length; i++) spikes = of(sim, 1, 'spike');
      expect(spikes).toHaveLength(1);
      expect(spikes[0].deep).toBe(true);
      expect(spikes[0].hits).not.toContain(beside);
      return { hits: spikes[0].hits, targets, wallHp: sim.walls[0]?.hp ?? 0 };
    };
    const open = line(false);
    expect(open.hits).toEqual(open.targets.slice(0, 3));
    const shut = line(true);
    expect(shut.hits).toEqual(shut.targets.slice(0, 2));
    expect(shut.wallHp).toBeLessThan(500);
    expect(shut.wallHp).toBeGreaterThan(470);
  });

  it('on the surface it takes its target alone', () => {
    const sim = ground('analyticals');
    dummy(sim, 1, 'theis', 22, 20); dummy(sim, 1, 'theis', 23.5, 20);
    sim.spawnUnit(0, 'lurker', at(20), at(20));
    const s = of(sim, 48, 'spike');
    expect(s.length).toBeGreaterThan(0);
    for (const e of s) { expect(e.deep).toBe(false); expect(e.hits).toHaveLength(1); }
  });
});

describe('EnKF', () => {
  it('needs core and Compute, and takes nothing when it is refused', () => {
    const sim = ground(), p = sim.players[0];
    cast(sim);
    expect(notices(sim)).toEqual(['needUltimate']);
    core(sim);
    p.compute = 84;
    cast(sim);
    expect(notices(sim)).toEqual(['noCompute']);
    expect([p.compute, p.ultimateAt, sim.ultimates.length]).toEqual([84, 0, 0]);
    p.compute = 100;
    cast(sim);
    expect([p.compute, sim.ultimates.length, p.stats.ultimates]).toEqual([15, 1, 1]);
    expect(p.ultimateAt).toBe(sim.tick + secs(75));
    p.compute = 100;
    cast(sim);
    expect(notices(sim)).toEqual(['onCooldown']);
    expect(p.compute).toBe(100);
  });

  it('lasts nine seconds, speeds everybody up by a fifth, then resets the swarm alone for two and a half', () => {
    const sim = ground();
    core(sim);
    const swarm = sim.spawnUnit(0, 'swarm', at(5), at(10)), lurker = sim.spawnUnit(0, 'lurker', at(5), at(12)), seed = sim.spawnUnit(0, 'seed', at(5), at(14));
    sim.issue({ c: 'move', player: 0, units: [swarm.id], x: at(60), y: at(10) });
    sim.issue({ c: 'move', player: 0, units: [lurker.id], x: at(60), y: at(12) });
    sim.issue({ c: 'move', player: 0, units: [seed.id], x: at(60), y: at(14) });
    run(sim, 24);
    const pace = (): number[] => { const x = [swarm, lurker, seed].map((u) => u.x); sim.step(); return [swarm, lurker, seed].map((u, i) => Math.abs(u.x - x[i]) / speedPerTick(UNITS[u.type].speed)); };
    const near = (a: number[], b: number[]): void => a.forEach((x, i) => expect(x).toBeCloseTo(b[i], 2));
    near(pace(), [1, 1, 1]);
    cast(sim);
    const from = sim.tick;
    near(pace(), [1.2, 1.2, 1.2]);
    // Turn round half way, or the map ends first.
    run(sim, 130);
    for (const [u, y] of [[swarm, 10], [lurker, 12], [seed, 14]] as const) sim.issue({ c: 'move', player: 0, units: [u.id], x: at(1), y: at(y) });
    runUntil(sim, () => sim.ultimates.length === 0, 300, 'over');
    expect(sim.tick - from).toBeGreaterThanOrEqual(secs(9) - 1);
    expect(sim.tick - from).toBeLessThanOrEqual(secs(9) + 1);
    near(pace(), [0.75, 1, 1]);
    expect([lurker.resetUntil, seed.resetUntil]).toEqual([0, 0]);
    run(sim, secs(2.5) - 4);
    near(pace(), [0.75, 1, 1]);
    run(sim, 4);
    near(pace(), [1, 1, 1]);
  });

  it('takes exactly 30 % more from splash while it runs, and only from splash', () => {
    const sim = ground();
    core(sim);
    const swarm = dummy(sim, 0, 'swarm', 20, 20);
    const ram = sim.spawnUnit(1, 'mesh', at(28), at(20));
    sim.issue({ c: 'toggleMode', player: 1, units: [ram.id] });
    const shells = (): number[] => {
      const out: number[] = [];
      while (out.length < 2) { ram.heat = 0; sim.step(); for (const e of sim.events) if (e.e === 'splash' && e.hits.includes(swarm.id)) out.push(...sim.events.flatMap((h) => (h.e === 'hit' && h.id === swarm.id ? [h.amount] : []))); }
      return out;
    };
    const [calm] = shells().slice(-1);
    cast(sim);
    const [hot] = shells().slice(-1);
    expect(sim.ultimates).toHaveLength(1);
    expect(hot / calm).toBeCloseTo(1.3, 9);
    const hp = swarm.hp;
    applyDamage(sim, swarm, 10, 'normal', 0, 1);
    expect(hp - swarm.hp).toBeCloseTo(10, 9);
    runUntil(sim, () => sim.ultimates.length === 0, 300, 'over');
    expect(shells().pop()! / calm).toBeCloseTo(1, 9);
  });

  it('looks through the wells that were scouted and hold water, and through no others', () => {
    const sim = new Sim({ seed: 1, factions: ['stochastics', 'numerics'] });
    sim.spawnBuilding(0, 'assimilator', 16, 12, true);
    sim.players[0].compute = 500;
    run(sim, 6);
    const known = sim.wells.filter((w) => sim.fog[0].heads.has(w.id)), foreign = sim.wells.filter((w) => !sim.fog[0].heads.has(w.id));
    expect(known.length).toBeGreaterThan(1);
    const remote = foreign.reduce((a, b) => (b.x > a.x ? b : a)), middle = foreign.filter((w) => w !== remote && Math.hypot(w.x - remote.x, w.y - remote.y) > 16 * TILE)[0];
    // One far well was scouted earlier and has gone dark since, the other never was.
    sim.fog[0].heads.set(middle.id, middle.head);
    known[0].amount = 0;
    expect(sim.fog[0].visibleAt(middle.x, middle.y)).toBe(false);
    cast(sim);
    run(sim, 6);
    const f = sim.ultimates[0];
    expect(f.k === 'enkf' && f.wells).toEqual([...known.slice(1), middle].map((w) => w.id).sort((a, b) => sim.wells.findIndex((w) => w.id === a) - sim.wells.findIndex((w) => w.id === b)));
    expect(sim.fog[0].visibleAt(middle.x, middle.y)).toBe(true);
    expect(sim.fog[0].visibleAt(middle.x + 6.5 * TILE, middle.y) || sim.fog[0].visibleAt(middle.x - 6.5 * TILE, middle.y)).toBe(true);
    expect(sim.fog[0].visibleAt(remote.x, remote.y)).toBe(false);
    run(sim, secs(9) + 12);
    expect(sim.fog[0].visibleAt(middle.x, middle.y)).toBe(false);
  });
});

describe('kriging', () => {
  it('hints at units up to four tiles beyond the sight of a lurker, at nothing seen, nothing farther and no building', () => {
    const sim = ground(), l = sim.spawnUnit(0, 'lurker', at(20), at(20)), sight = UNITS.lurker.sight;
    const seen = dummy(sim, 1, 'upwind', 20 + sight - 2, 20), hint = dummy(sim, 1, 'mesh', 20 + sight + 3, 20);
    dummy(sim, 1, 'upwind', 20 + sight + 5, 20);
    sim.spawnBuilding(1, 'fvm', 20, 20 + sight + 2, true);
    run(sim, 6);
    expect(sim.canSee(0, seen)).toBe(true);
    expect(sim.canSee(0, hint)).toBe(false);
    expect(hotspots(sim, 0)).toEqual([{ tx: Math.floor(hint.x / TILE), ty: 20 }]);
    // A hint is nothing to shoot at.
    sim.issue({ c: 'attack', player: 0, units: [l.id], target: hint.id });
    run(sim, 24);
    expect(l.target).toBe(seen.id);
    l.dead = true;
    sim.step();
    expect(hotspots(sim, 0)).toEqual([]);
  });
});

describe('determinism', () => {
  it('1500 ticks twice, bit by bit, with everything the faction can do', () => {
    const play = (): { prints: string[]; seen: Record<string, number> } => {
      const sim = new Sim({ seed: 41, factions: ['stochastics', 'numerics'] }), prints: string[] = [], seen: Record<string, number> = {};
      sim.spawnBuilding(0, 'assimilator', 12, 20, true);
      sim.spawnBuilding(0, 'variogram', 28, 22, true);
      sim.spawnBuilding(1, 'server', 38, 24, true);
      sim.players[0].compute = 500;
      for (let i = 0; i < 20; i++) sim.spawnUnit(0, 'swarm', at(26 + (i % 4)), at(18 + (i >> 2)));
      const lurkers = [0, 1, 2].map((i) => sim.spawnUnit(0, 'lurker', at(27), at(20 + i * 2)));
      for (let i = 0; i < 12; i++) sim.spawnUnit(1, i % 4 ? 'upwind' : 'mesh', at(35 + (i % 3)), at(19 + (i >> 1)));
      sim.issue({ c: 'toggleMode', player: 1, units: [...sim.units.values()].filter((u) => u.type === 'mesh').map((u) => u.id) });
      sim.issue({ c: 'toggleMode', player: 0, units: lurkers.slice(0, 2).map((u) => u.id) });
      for (const p of [0, 1] as const) sim.issue({ c: 'amove', player: p, units: [...sim.units.values()].filter((u) => u.owner === p && UNITS[u.type].role !== 'worker' && !lurkers.slice(0, 2).includes(u)).map((u) => u.id), x: at(31), y: at(22) });
      run(sim, 1500, (evs) => {
        for (const e of evs) seen[e.e] = (seen[e.e] ?? 0) + 1;
        if (sim.tick === 60) sim.issue({ c: 'ultimate', player: 0, x: 0, y: 0 });
        if (sim.tick % 60 === 0) prints.push(sim.fingerprint());
      });
      return { prints, seen };
    };
    const a = play(), b = play();
    expect(b.prints).toEqual(a.prints);
    expect(new Set(a.prints).size).toBe(25);
    for (const k of ['ultimate', 'spike', 'miss', 'splash', 'mode']) expect(a.seen[k] ?? 0, k).toBeGreaterThan(0);
  });

  it('the fingerprint notices the new state', () => {
    const sim = ground(), u = sim.spawnUnit(0, 'lurker', at(20), at(20)), prints = new Set([sim.fingerprint()]);
    const changes: (() => void)[] = [
      () => { u.noisyUntil = 5; }, () => { u.resetUntil = 6; }, () => { u.exposed = true; }, () => { u.mode = 'burrowed'; },
      () => { sim.ultimates.push({ k: 'enkf', id: 1, owner: 0, x: 1, y: 1, at: 0, until: 9, wells: [1] }); },
      () => { const f = sim.ultimates[0]; if (f.k === 'enkf') f.wells.push(2); },
    ];
    changes.forEach((c, i) => { c(); prints.add(sim.fingerprint()); expect(prints.size, `change ${i}`).toBe(i + 2); });
  });
});

describe('the computer against an ambush', () => {
  it.each([['analyticals', 'mirror', 'theis'], ['numerics', 'mesh', 'upwind'], ['agents', 'pinn', 'blackbox']] as [FactionId, UnitType, UnitType][])('%s sends its %s out and kills what it cannot see', (f, t2, line) => {
    for (const away of [8, 14]) {
      const sim = new Sim({ seed: 5, factions: ['stochastics', f] }), h = sim.layout.starts[1], bot = createAi(f, 1, 9);
      const cx = h.tx + 2 - away * 0.8, cy = h.ty + 1.5 - away * 0.6, spot = sim.nav.nearestFree(Math.round(cx), Math.round(cy))!;
      for (let i = 0; i < 6; i++) sim.spawnUnit(1, line, (cx + 4 + (i % 3)) * TILE, (cy + 2 + Math.floor(i / 3)) * TILE);
      const lurkers = [0, 1].map((i) => sim.spawnUnit(0, 'lurker', at(spot.tx + i), at(spot.ty)));
      sim.issue({ c: 'toggleMode', player: 0, units: lurkers.map((u) => u.id) });
      let unseen = of(sim, 30, 'spike').length;
      // The detectors wait on the far side of the hall.
      const eyes = [0, 1].map((i) => sim.spawnUnit(1, t2, (h.tx + 1 + i * 2) * TILE, (h.ty + 6) * TILE));
      let found = false;
      while (!lurkers.every((u) => u.dead) && sim.tick < 24 * 60) {
        bot.update(sim);
        sim.step();
        for (const e of sim.events) if (e.e === 'spike' && !sim.units.get(e.id)?.exposed) unseen++;
        found ||= lurkers.some((u) => u.exposed);
      }
      expect(unseen, `${away} tiles: shot at from the dark`).toBeGreaterThan(0);
      expect(found).toBe(true);
      expect(lurkers.every((u) => u.dead), `${away} tiles`).toBe(true);
      expect(eyes.some((u) => !u.dead)).toBe(true);
    }
  });
});

describe('interface', () => {
  const ids = (sim: Sim, g: Unit[], page = false) => cardFor(sim, 0, g, page, { m: 'none' }).flatMap((b) => (b ? [b] : []));

  it('B digs in whenever a lurker is selected and builds otherwise; no hotkey twice', () => {
    const sim = ground(), seed = sim.spawnUnit(0, 'seed', 900, 900), lurker = sim.spawnUnit(0, 'lurker', 940, 900), swarm = sim.spawnUnit(0, 'swarm', 980, 900);
    const b = (g: Unit[]) => ids(sim, g).filter((x) => x.hotkey === 'B').map((x) => x.id);
    expect(b([seed])).toEqual(['build']);
    expect(b([seed, swarm])).toEqual(['build']);
    expect(b([lurker])).toEqual(['burrow']);
    expect(b([seed, lurker, swarm])).toEqual(['burrow']);
    expect(ids(sim, [seed, lurker]).map((x) => x.id)).toContain('gather');
    expect(ids(sim, [seed, lurker]).map((x) => x.id)).not.toContain('build');
    for (const [g, page] of [[[seed], false], [[seed], true], [[lurker, seed, swarm], false]] as [Unit[], boolean][]) {
      const keys = ids(sim, g, page).map((x) => x.hotkey);
      expect(new Set(keys).size, keys.join()).toBe(keys.length);
      expect(keys.some((k) => k === 'W' || k === 'U')).toBe(false);
    }
  });

  it('a pack that is half dug in digs in, a complete one comes up, others are left alone', () => {
    const sim = ground(), a = burrow(sim, 0, 20, 20), c = sim.spawnUnit(0, 'lurker', at(24), at(20)), s = sim.spawnUnit(0, 'swarm', at(22), at(20));
    expect(withStance([a, c, s], 'burrow')).toEqual([c.id]);
    c.mode = 'burrowed';
    expect(withStance([a, c, s], 'burrow')).toEqual([a.id, c.id]);
  });

  it('shows the price of the pair, names the field and the worker it costs, and needs no aim for the ace', () => {
    const sim = ground(), pool = sim.spawnBuilding(0, 'spawner', 20, 10, true), seed = sim.spawnUnit(0, 'seed', 900, 900);
    expect(cardFor(sim, 0, [pool], false, { m: 'none' })[0]).toMatchObject({ id: 'train-swarm', cost: { data: 70, compute: 0, bandwidth: 1 } });
    const page = ids(sim, [seed], true);
    expect(page.map((b) => b.id)).toEqual(['build-prior', 'build-variogram', 'build-sampler', 'build-spawner', 'build-assimilator', 'cancel']);
    expect(page[1].extra).toContain('空間相關場');
    for (const b of page.slice(0, 5)) expect(b.extra, b.id).toContain('消耗 1 隻隨機種子體');
    expect(aceFor(sim, 0).global).toBe(true);
    expect(aceFor(sim, 1).global).toBe(false);
  });

  it('keeps the words of a miss off everything that is taken', () => {
    const taken = [{ x: 0, y: 0, w: 120, h: 60 }, { x: 40, y: -30, w: 30, h: 20 }], want = { x: 20, y: 20, w: 70, h: 14 }, r = clearSpot(want, taken)!;
    expect(r).not.toBeNull();
    for (const t of taken) expect(overlap(r, t)).toBe(0);
    expect(clearSpot(want, [{ x: 200, y: 200, w: 5, h: 5 }])).toMatchObject(want);
    expect(clearSpot(want, [{ x: -500, y: -500, w: 1000, h: 1000 }])).toBeNull();
  });
});

describe('art', () => {
  it('uses deep amethyst and emerald everywhere, and no turned round body', () => {
    const buildings = Object.values(STOCHASTIC_BUILDING_MODELS).map((m) => [...m.solids, ...(m.moving?.solids(0) ?? [])]);
    const units = Object.values(STOCHASTIC_UNIT_MODELS).map((m) => [...m.body(0), ...m.turret(0)]);
    expect([buildings.length, units.length]).toEqual([5, 4]);
    for (const solids of [...buildings, ...units]) {
      const colors = new Set(solids.map((s) => s.c));
      expect(colors.has('#4C2A6A')).toBe(true);
      expect(['#10B981', '#6EE7B7', '#0B6E50'].some((c) => colors.has(c))).toBe(true);
      expect(solids.some((s) => s.k === 'poly')).toBe(true);
    }
  });

  it('keeps the field between 0.22 and 0.30', () => {
    for (const a of Object.values(FIELD_ALPHA)) { expect(a).toBeGreaterThanOrEqual(0.22); expect(a).toBeLessThanOrEqual(0.3); }
  });
});
