import { describe, expect, it } from 'vitest';
import { BUILDINGS, CHARGE, DARCY, OOD, SQUAD, THM, ULTIMATES, UNITS, type FactionId } from '../src/data';
import { applyDamage } from '../src/engine/combat';
import { TILE, Terrain, secs } from '../src/engine/constants';
import { Sim } from '../src/engine/sim';
import type { SimEvent, Unit } from '../src/engine/types';
import { ultimateProblem } from '../src/engine/ultimates';
import { at, run, runUntil } from './helpers';

const FOE: Record<FactionId, FactionId> = { analyticals: 'numerics', numerics: 'analyticals', agents: 'numerics', stochastics: 'numerics' };
const FAR = { analyticals: 'boundary', numerics: 'server', agents: 'featureWell', stochastics: 'variogram' } as const;

/** Empty, explored map; player 0 has its ultimate building in a corner, and enough of everything. */
function field(faction: FactionId, foe: FactionId = FOE[faction], ready = true): Sim {
  const sim = new Sim({ seed: 1, empty: true, factions: [faction, foe] });
  // Even ground without rock; the tests that need a fault or clay lay their own.
  sim.nav.terrain.fill(0);
  sim.nav.blocked.fill(0);
  sim.spawnBuilding(0, FAR[faction], 0, 0, true);
  sim.spawnBuilding(1, FAR[foe], 62, 46, true);
  if (ready) sim.spawnBuilding(0, ULTIMATES[faction].building, 2, 40, true);
  sim.fog[0].reveal(at(30), at(24), 70);
  Object.assign(sim.players[0], { data: 1000, compute: 1000, charge: 100 });
  return sim;
}
const cast = (sim: Sim, x = at(30), y = at(24)): void => { sim.issue({ c: 'ultimate', player: 0, x, y }); sim.step(); };
/** Stands still, never shoots, and has hit points to spare. */
function dummy(sim: Sim, owner: 0 | 1, type: Unit['type'], x: number, y: number, hp = 1e5): Unit {
  const u = sim.spawnUnit(owner, type, at(x), at(y));
  u.hp = u.maxHp = hp;
  u.holdFire = true;
  sim.issue({ c: 'hold', player: owner, units: [u.id] });
  return u;
}
/** No shield, and none coming back. */
const bare = (u: Unit): void => { u.shield = 0; u.lastCombat = 1e9; };
const notices = (sim: Sim): string[] => sim.events.flatMap((e) => (e.e === 'notice' && e.owner === 0 ? [e.code] : []));
const collect = (sim: Sim, ticks: number): SimEvent[] => { const out: SimEvent[] = []; run(sim, ticks, (ev) => out.push(...ev)); return out; };

describe('ultimate buildings', () => {
  it.each([['analyticals', 'sanctum', 400, 400, 'darcy'], ['numerics', 'thmFoundry', 850, 0, 'fvm'], ['agents', 'orchestrator', 750, 0, 'proxyPrinter']] as const)(
    '%s: %s costs 250 and 200, takes 45 s, 3x3 tiles, no bandwidth, after the barracks', (faction, type, hp, shield, barracks) => {
      const d = BUILDINGS[type];
      expect([d.faction, d.data, d.compute, d.buildTime, d.w, d.h, d.bandwidth, d.sight, d.hp, d.shield, d.hotkey]).toEqual([faction, 250, 200, 45, 3, 3, 0, 8, hp, shield, 'C']);
      expect(d.requires).toEqual([barracks]);
      expect(d.needsField).toBe(faction === 'analyticals');
      expect(BUILDINGS.orchestrator.calibration).toBe(8);
    });

  it('needs the barracks, both resources and the field; a second one is refused, even next to a site', () => {
    const sim = field('analyticals', 'numerics', false), worker = sim.spawnUnit(0, 'probe', at(20), at(20));
    const build = (tx = 22, ty = 20): string[] => { sim.issue({ c: 'build', player: 0, units: [worker.id], type: 'sanctum', tx, ty }); sim.step(); return notices(sim); };
    sim.spawnBuilding(0, 'boundary', 20, 23, true);
    expect(build()).toEqual(['needTech']);
    sim.spawnBuilding(0, 'darcy', 16, 23, true);
    sim.players[0].compute = 199;
    expect(build()).toEqual(['noCompute']);
    sim.players[0].compute = 1000;
    expect(build(40, 20)).toEqual(['needField']);
    expect(build()).toEqual([]);
    runUntil(sim, () => sim.players[0].compute < 1000, 200, 'site placed');
    expect([sim.players[0].data, sim.players[0].compute]).toEqual([750, 800]);
    expect(build(22, 26)).toEqual(['onlyOne']);
    const site = [...sim.buildings.values()].find((b) => b.type === 'sanctum')!;
    expect(ultimateProblem(sim, 0)).toBe('needUltimate');
    sim.issue({ c: 'cancelBuild', player: 0, building: site.id });
    sim.step();
    expect([sim.players[0].data, sim.players[0].compute]).toEqual([750 + 187, 800 + 150]);
    expect(build()).toEqual([]);
    runUntil(sim, () => [...sim.buildings.values()].some((b) => b.type === 'sanctum'), 200, 'second attempt');
    const from = sim.tick;
    runUntil(sim, () => sim.has(0, 'sanctum'), 1300, 'finished');
    expect(Math.abs(sim.tick - from - secs(45))).toBeLessThanOrEqual(2);
    // Off cooldown the moment it stands.
    expect(ultimateProblem(sim, 0)).toBeNull();
  });
});

describe('casting', () => {
  it('refuses without building, compute or known ground, and then costs nothing', () => {
    const sim = field('numerics', 'analyticals', false);
    const refused = (): string[] => { const before = [sim.players[0].compute, sim.players[0].ultimateAt]; cast(sim); expect([sim.players[0].compute, sim.players[0].ultimateAt]).toEqual(before); expect(sim.ultimates).toEqual([]); return notices(sim); };
    expect(refused()).toEqual(['needUltimate']);
    const hall = sim.spawnBuilding(0, 'thmFoundry', 2, 40, false);
    expect(refused()).toEqual(['needUltimate']);
    hall.done = true;
    sim.players[0].compute = 99;
    expect(refused()).toEqual(['noCompute']);
    sim.players[0].compute = 100;
    sim.fog[0].state.fill(0);
    expect(refused()).toEqual(['unexplored']);
    sim.fog[0].reveal(at(30), at(24), 5);
    cast(sim);
    expect(notices(sim)).toEqual([]);
    expect(sim.players[0].compute).toBe(0);
    expect(sim.ultimates.length).toBe(1);
  });

  it.each([['analyticals', 75, 75], ['numerics', 80, 100], ['agents', 65, 0]] as const)('%s: %i s of cooldown, %i compute, and a new building does not reset it', (faction, cooldown, compute) => {
    const sim = field(faction);
    cast(sim);
    const t0 = sim.tick;
    expect(sim.players[0].compute).toBe(1000 - compute);
    expect(sim.players[0].stats.ultimates).toBe(1);
    const again = (): string[] => { sim.players[0].charge = 100; cast(sim); return notices(sim); };
    run(sim, 48);
    expect(again()).toEqual(['onCooldown']);
    const old = [...sim.buildings.values()].find((b) => b.type === ULTIMATES[faction].building)!;
    applyDamage(sim, old, 1e6, 'normal', 0, 1);
    sim.step();
    expect(again()).toEqual(['needUltimate']);
    sim.spawnBuilding(0, ULTIMATES[faction].building, 2, 40, true);
    expect(again()).toEqual(['onCooldown']);
    while (sim.tick - t0 < secs(cooldown) - 2) sim.step();
    expect(again()).toEqual(['onCooldown']);
    expect(again()).toEqual([]);
    expect(sim.players[0].stats.ultimates).toBe(2);
    expect(sim.players[0].compute).toBe(1000 - 2 * compute);
  });
});

describe('lagging Darcy field', () => {
  const hit = (sim: Sim, u: Unit, raw: number): void => { applyDamage(sim, u, raw, 'normal', 0, 1); };

  it('lets 30 % through and puts 70 % off, inside the circle only, for own units only', () => {
    const sim = field('analyticals');
    const inn = dummy(sim, 0, 'theis', 30, 24), worker = dummy(sim, 0, 'probe', 33, 24), out = dummy(sim, 0, 'theis', 36, 24), foe = dummy(sim, 1, 'mesh', 31, 26);
    for (const u of [inn, worker, out]) bare(u);
    cast(sim);
    for (const u of [inn, worker, out, foe]) { const hp = u.hp; hit(sim, u, 100); expect(hp - u.hp, u.type).toBeCloseTo(u === inn || u === worker ? 30 : 100, 6); }
    expect([inn.delayed, worker.delayed, out.delayed, foe.delayed].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([70, 70, 0, 0]);
    // Shields absorb the part that comes through, not the part that waits.
    inn.shield = 60;
    const hp = inn.hp;
    hit(sim, inn, 100);
    expect(inn.shield).toBeCloseTo(30, 6);
    expect(inn.hp).toBe(hp);
    expect(inn.delayed).toBeCloseTo(140, 6);
  });

  it('stores armour-weighted damage: siege shells against light armour count 65 %', () => {
    const sim = field('analyticals'), u = dummy(sim, 0, 'theis', 30, 24);
    bare(u);
    cast(sim);
    const hp = u.hp;
    applyDamage(sim, u, 100, 'siege', 0, 1);
    expect(hp - u.hp).toBeCloseTo(30 * 0.65, 6);
    expect(u.delayed).toBeCloseTo(70 * 0.65, 6);
  });

  it('keeps only 40 % for who stands on a fault, 70 % for the one beside it', () => {
    const sim = field('analyticals'), u = dummy(sim, 0, 'theis', 30, 24), beside = dummy(sim, 0, 'theis', 34, 24);
    for (let y = 22; y < 27; y++) for (let x = 28; x < 33; x++) sim.nav.terrain[y * 64 + x] = Terrain.FAULT;
    expect(sim.nav.terrainAt(u.x, u.y)).toBe(Terrain.FAULT);
    bare(u);
    cast(sim);
    const hp = u.hp;
    hit(sim, u, 100);
    expect(hp - u.hp).toBeCloseTo(60, 6);
    expect(u.delayed).toBeCloseTo(40, 6);
    hit(sim, beside, 100);
    expect(beside.delayed).toBeCloseTo(70, 6);
  });

  it('after 5 s settles 35 %, sends half as a wave that meets each enemy once and pushes it, and spares buildings', () => {
    const sim = field('analyticals'), u = dummy(sim, 0, 'theis', 30, 24);
    const near = dummy(sim, 1, 'upwind', 32, 24), rim = dummy(sim, 1, 'mesh', 30, 30), far = dummy(sim, 1, 'upwind', 38, 24), wall = sim.spawnBuilding(1, 'server', 25, 24, true);
    bare(u);
    cast(sim);
    const t0 = sim.tick;
    hit(sim, u, 200); // 60 now, 140 later
    const hp = u.hp, x = near.x, y = rim.y;
    let waveAt = 0;
    const hits: number[] = [];
    run(sim, secs(DARCY.duration + DARCY.waveTime) + 6, (evs) => {
      for (const e of evs) { if (e.e === 'wave') { waveAt = sim.tick; expect(e.damage).toBeCloseTo(70, 6); } if (e.e === 'waveHit') hits.push(e.id); }
    });
    expect(Math.abs(waveAt - t0 - secs(5))).toBeLessThanOrEqual(1);
    expect(hp - u.hp).toBeCloseTo(140 * 0.35, 6);
    expect(u.delayed).toBe(0);
    expect(hits).toEqual([near.id, rim.id]);
    expect(near.maxHp - near.hp).toBeCloseTo(70, 6);
    expect(rim.maxHp - rim.hp).toBeCloseTo(70, 6);
    expect([far.hp, wall.hp]).toEqual([far.maxHp, wall.maxHp]);
    expect(near.x - x).toBeCloseTo(TILE, 1);
    expect(rim.y - y).toBeCloseTo(TILE, 1);
    expect(sim.ultimates).toEqual([]);
  });

  it('caps the wave at 120 per unit', () => {
    const sim = field('analyticals'), own = [0, 1, 2].map((i) => dummy(sim, 0, 'theis', 29 + i, 24)), foe = dummy(sim, 1, 'upwind', 30, 27);
    cast(sim);
    for (const u of own) hit(sim, u, 1000);
    const evs = collect(sim, secs(6));
    expect(evs.filter((e) => e.e === 'wave').map((e) => (e.e === 'wave' ? e.damage : 0))).toEqual([120]);
    expect(foe.maxHp - foe.hp).toBeCloseTo(120, 6);
  });

  it('never pushes anyone into rock or a building, and a deployed ram not at all', () => {
    const sim = field('analyticals'), u = dummy(sim, 0, 'theis', 30, 24);
    sim.spawnBuilding(1, 'server', 33, 23, true);
    const pinned = dummy(sim, 1, 'upwind', 32, 24), ram = dummy(sim, 1, 'mesh', 30, 27);
    ram.mode = 'siege';
    cast(sim);
    hit(sim, u, 500);
    const spot = [ram.x, ram.y];
    run(sim, secs(6) + 4, () => { expect(sim.nav.isBlockedAt(pinned.x, pinned.y)).toBe(false); expect(pinned.x + pinned.r * 0.9).toBeLessThanOrEqual(33 * TILE); });
    expect(pinned.hp).toBeLessThan(pinned.maxHp);
    expect(ram.hp).toBeLessThan(ram.maxHp);
    expect([ram.x, ram.y]).toEqual(spot);
  });

  it('spares the last point of structure, also for units that have left the circle', () => {
    const sim = field('analyticals'), u = dummy(sim, 0, 'theis', 30, 24, 80);
    bare(u);
    cast(sim);
    hit(sim, u, 250); // 75 now, 175 later: 61 of it due, 5 left
    expect(u.hp).toBeCloseTo(5, 6);
    u.x = at(45);
    run(sim, secs(5) + 2);
    expect(sim.units.has(u.id)).toBe(true);
    expect(u.hp).toBe(DARCY.floor);
  });

  it('counts the buffers of the fallen towards the wave', () => {
    const sim = field('analyticals'), u = dummy(sim, 0, 'theis', 30, 24, 20);
    bare(u);
    cast(sim);
    hit(sim, u, 100);
    expect(u.dead).toBe(true);
    expect(collect(sim, secs(5) + 1).flatMap((e) => (e.e === 'wave' ? [e.damage] : []))).toEqual([expect.closeTo(35, 6)]);
  });

  it('losing the sanctum settles everything at once, without mercy and without a wave', () => {
    const sim = field('analyticals'), weak = dummy(sim, 0, 'theis', 30, 24, 80), tough = dummy(sim, 0, 'theis', 32, 24), foe = dummy(sim, 1, 'upwind', 30, 26);
    bare(weak); bare(tough);
    cast(sim);
    hit(sim, weak, 200); // 60 now, 140 later
    hit(sim, tough, 200);
    run(sim, 24);
    expect(sim.units.has(weak.id)).toBe(true);
    const hp = tough.hp, hall = [...sim.buildings.values()].find((b) => b.type === 'sanctum')!;
    applyDamage(sim, hall, 1e6, 'normal', 0, 1);
    const evs = collect(sim, secs(6));
    expect(hp - tough.hp).toBeCloseTo(140, 6);
    expect(sim.units.has(weak.id)).toBe(false);
    expect(evs.some((e) => e.e === 'wave')).toBe(false);
    expect(evs.filter((e) => e.e === 'settled' && e.full).length).toBe(2);
    expect(foe.hp).toBe(foe.maxHp);
  });
});

describe('implicit coupled compaction', () => {
  /** A ram with an endless target in range. */
  const firing = (sim: Sim, x = 20, y = 12): { ram: Unit; foe: Unit } => {
    const ram = sim.spawnUnit(0, 'mesh', at(x), at(y)), foe = dummy(sim, 1, 'theis', x + 4, y, 1e6);
    ram.hp = ram.maxHp = 1e6;
    sim.issue({ c: 'hold', player: 0, units: [ram.id] });
    return { ram, foe };
  };
  const shots = (sim: Sim, ram: Unit, ticks: number): number[] => { const out: number[] = []; let last = ram.lastShot; run(sim, ticks, () => { if (ram.lastShot !== last) { last = ram.lastShot; out.push(sim.tick); } }); return out; };

  it('clears heat and paralysis at once and keeps both away for 8 s of steady fire', () => {
    const sim = field('numerics'), { ram } = firing(sim);
    runUntil(sim, () => ram.stun > 0, 3000, 'overheated');
    cast(sim);
    expect([ram.stun, ram.heat]).toEqual([0, 0]);
    const from = ram.lastShot;
    run(sim, secs(THM.duration) - 2, () => expect(ram.heat + ram.stun).toBe(0));
    expect(ram.lastShot).toBeGreaterThan(from + 100);
  });

  it('heat really builds without it', () => {
    const sim = field('numerics'), { ram } = firing(sim);
    run(sim, secs(THM.duration));
    expect(ram.heat).toBeGreaterThan(20);
  });

  it.each(['tank', 'siege'] as const)('fires 20 %% faster in %s mode', (mode) => {
    const gap = (solve: boolean): number => {
      const sim = field('numerics'), { ram } = firing(sim);
      if (mode === 'siege') { ram.mode = 'siege'; }
      if (solve) cast(sim); else sim.step();
      run(sim, 24);
      const s = shots(sim, ram, secs(6.8));
      expect(s.length).toBeGreaterThan(1);
      return (s[s.length - 1] - s[0]) / (s.length - 1);
    };
    const plain = gap(false), fast = gap(true);
    expect(plain / fast).toBeGreaterThan(1.15);
    expect(plain / fast).toBeLessThan(1.25);
  });

  it('takes 22 per second from enemy buildings in the zone, 176 in all, shields first; own ones and those outside stay whole', () => {
    const sim = field('numerics'), foe = sim.spawnBuilding(1, 'axiom', 29, 23, true), far = sim.spawnBuilding(1, 'boundary', 40, 23, true), own = sim.spawnBuilding(0, 'server', 27, 27, true);
    const unit = dummy(sim, 1, 'theis', 28, 21);
    cast(sim);
    run(sim, secs(4) - 1);
    expect(foe.maxShield - foe.shield).toBeCloseTo(88, 6);
    run(sim, secs(4) + 5);
    expect(foe.maxShield - foe.shield).toBeCloseTo(176, 6);
    expect([foe.hp, far.shield, own.hp, unit.hp]).toEqual([foe.maxHp, far.maxShield, own.maxHp, unit.maxHp]);
    expect(sim.ultimates).toEqual([]);
  });

  it('slows enemy units to 55 %, on top of clay, but not on top of sunken ground', () => {
    const sim = field('numerics', 'numerics' as FactionId), foe = sim.spawnUnit(1, 'mesh', at(30), at(24)), own = sim.spawnUnit(0, 'mesh', at(31), at(24)), out = sim.spawnUnit(1, 'mesh', at(38), at(24));
    const speed = (): number[] => [foe, own, out].map((u) => sim.speed(u));
    const [base] = speed();
    cast(sim);
    expect(speed().map((v) => v / base)).toEqual([expect.closeTo(0.55, 9), 1, 1]);
    sim.nav.terrain[24 * 64 + 30] = Terrain.CLAY;
    expect(sim.speed(foe) / base).toBeCloseTo(0.55 * 0.7, 9);
    sim.nav.terrain[24 * 64 + 30] = 0;
    sim.sinks.push({ id: 999, x: at(30), y: at(24), until: sim.tick + 1000 } as Sim['sinks'][number]);
    expect(sim.speed(foe) / base).toBeCloseTo(0.55, 9);
    run(sim, secs(8) + 1);
    expect(sim.speed(foe) / base).toBeCloseTo(0.6, 9);
  });

  it('afterwards only rams that fired reassemble for 4 s: no shot, but they drive', () => {
    const sim = field('numerics'), { ram } = firing(sim), idle = sim.spawnUnit(0, 'mesh', at(10), at(34)), rifle = sim.spawnUnit(0, 'upwind', at(20), at(13));
    idle.hp = rifle.hp = 1e6;
    cast(sim);
    runUntil(sim, () => sim.ultimates.length === 0, secs(8) + 2, 'solve over');
    expect(ram.recompile).toBeGreaterThan(secs(4) - 2);
    expect([idle.recompile, rifle.recompile]).toEqual([0, 0]);
    // The idle one can open fire at once.
    const extra = dummy(sim, 1, 'theis', 13, 34, 1e6);
    const before = ram.lastShot, start = sim.tick;
    expect(shots(sim, idle, secs(3)).length).toBeGreaterThan(0);
    expect(extra.shield).toBeLessThan(extra.maxShield);
    expect(ram.lastShot).toBe(before);
    const x = ram.x;
    sim.issue({ c: 'move', player: 0, units: [ram.id], x: at(17), y: at(12) });
    run(sim, 18);
    expect(x - ram.x).toBeGreaterThan(20);
    sim.issue({ c: 'attack', player: 0, units: [ram.id], target: extra.id });
    sim.issue({ c: 'stop', player: 0, units: [ram.id] });
    runUntil(sim, () => ram.lastShot > before, 200, 'fires again');
    expect(sim.tick - start).toBeGreaterThanOrEqual(secs(4) - 2);
  });
});

describe('zero-shot orchestration', () => {
  it('needs the full charge: 96 is refused, 100 is spent', () => {
    const sim = field('agents');
    sim.players[0].charge = 96;
    cast(sim);
    expect(notices(sim)).toEqual(['noCharge']);
    expect(sim.players[0].charge).toBe(96);
    sim.players[0].charge = 100;
    cast(sim);
    expect(notices(sim)).toEqual([]);
    expect(sim.players[0].charge).toBe(0);
  });

  it('charges 4 per distillation up to 100, nothing for what a crawler steals in passing', () => {
    const sim = field('agents');
    sim.players[0].charge = 0;
    const box = sim.spawnUnit(0, 'blackbox', at(20), at(20)), foe = dummy(sim, 1, 'mesh', 23, 20, 1e6);
    box.hp = 1e6;
    runUntil(sim, () => sim.players[0].stats.distilled > 0, 200, 'distilled');
    expect(sim.players[0].charge).toBe(CHARGE.perDistill);
    sim.players[0].charge = 98;
    const n = sim.players[0].stats.distilled;
    runUntil(sim, () => sim.players[0].stats.distilled > n, 400, 'distilled again');
    expect(sim.players[0].charge).toBe(CHARGE.max);

    const den = field('agents'), thief = den.spawnUnit(0, 'crawler', at(20), at(20)), prey = den.spawnBuilding(1, 'server', 22, 20, true);
    thief.holdFire = true;
    den.players[1].compute = 500;
    den.players[0].charge = 0;
    const had = den.players[0].compute;
    run(den, 120);
    expect(den.players[0].compute).toBeGreaterThan(had);
    expect(den.players[0].charge).toBe(0);
    expect(prey.hp).toBe(prey.maxHp);
    expect(foe.dead).toBe(false);
  });

  const drop = (sim: Sim, x = at(30), y = at(24)): Unit[] => {
    cast(sim, x, y);
    const t0 = sim.tick;
    let ids: number[] = [];
    while (ids.length === 0) { if (sim.tick - t0 > 60) throw new Error('nobody landed'); sim.step(); for (const e of sim.events) if (e.e === 'landed') ids = e.ids; }
    expect(Math.abs(sim.tick - t0 - secs(SQUAD.telegraph))).toBeLessThanOrEqual(1);
    return ids.map((id) => sim.units.get(id)!);
  };

  it('lands three distillates and a faster core after 1.2 s at 65 % structure, without bandwidth', () => {
    const sim = field('agents');
    const used = sim.bandwidthUsed(0), squad = drop(sim);
    expect(squad.map((u) => [u.type, u.hp, u.maxHp])).toEqual([['pinn', 88, 88], ...[0, 1, 2].map(() => ['blackbox', 39, 39])]);
    expect(sim.bandwidthUsed(0)).toBe(used);
    const plain = sim.spawnUnit(0, 'pinn', at(20), at(20));
    expect(sim.speed(squad[0]) / sim.speed(plain)).toBeCloseTo(3.0 / 2.3, 9);
    for (const u of squad) expect(Math.hypot(u.x - at(30), u.y - at(24))).toBeLessThan(2 * TILE);
  });

  it('finds open ground when the spot is taken', () => {
    const sim = field('agents');
    sim.spawnBuilding(1, 'command', 28, 23, true);
    for (const u of drop(sim)) expect(sim.nav.isBlockedAt(u.x, u.y)).toBe(false);
  });

  it('keeps its head far from the core and pays double, but charges nothing', () => {
    const pay = (squad: boolean): { gain: number; charge: number; ood: number } => {
      const sim = field('agents'), box = squad ? drop(sim)[1] : sim.spawnUnit(0, 'blackbox', at(30), at(24));
      for (const u of sim.units.values()) if (u !== box) u.holdFire = true;
      box.x = at(45); box.y = at(24);
      const foe = dummy(sim, 1, 'mesh', 48, 24, 1e6);
      sim.players[0].charge = 0;
      sim.players[0].data = 0;
      sim.players[0].compute = 0;
      const n = sim.players[0].stats.distilled;
      runUntil(sim, () => sim.players[0].stats.distilled > n, 200, 'distilled');
      const gain = sim.players[0].data + sim.players[0].compute, charge = sim.players[0].charge;
      run(sim, 72);
      expect(foe.hp).toBeLessThan(foe.maxHp);
      return { gain, charge, ood: box.ood };
    };
    const own = pay(false), air = pay(true);
    expect(own.gain).toBeGreaterThan(0);
    expect(air.gain).toBe(own.gain * SQUAD.distillFactor);
    expect([own.charge, air.charge]).toEqual([CHARGE.perDistill, 0]);
    expect(own.ood).toBeGreaterThan(20);
    expect(air.ood).toBe(0);
  });

  it('collapses after 12 s, which is neither a loss nor a kill', () => {
    const sim = field('agents'), squad = drop(sim), t0 = sim.tick;
    run(sim, secs(SQUAD.lifetime) - 2);
    expect(squad.every((u) => sim.units.has(u.id))).toBe(true);
    const evs = collect(sim, 4);
    expect(squad.some((u) => sim.units.has(u.id))).toBe(false);
    expect(sim.tick - t0).toBeLessThanOrEqual(secs(12) + 2);
    expect(evs.filter((e) => e.e === 'collapse').length).toBe(4);
    expect(evs.some((e) => e.e === 'death')).toBe(false);
    expect([sim.players[0].stats.unitsLost, sim.players[1].stats.unitsKilled]).toEqual([0, 0]);
  });

  it('without its core the other three run wild in the same tick and stay mortal to hallucination', () => {
    const sim = field('agents'), [core, ...boxes] = drop(sim);
    const bystander = sim.spawnUnit(0, 'blackbox', at(12), at(12));
    applyDamage(sim, core, 1e6, 'normal', 0, 1);
    expect(boxes.map((u) => u.runaway)).toEqual([0, 0, 0].map(() => secs(OOD.runaway)));
    expect(bystander.runaway).toBe(0);
    // No guard and no field in reach: afterwards the usual rules hold for them.
    for (const u of boxes) { u.hp = u.maxHp = 1e5; }
    runUntil(sim, () => boxes.every((u) => u.runaway === 0), 80, 'recovered');
    dummy(sim, 1, 'mesh', 33, 24, 1e6);
    run(sim, 48);
    expect(Math.max(...boxes.map((u) => u.ood))).toBeGreaterThan(OOD.afterRunaway + 5);
  });
});

describe('determinism with ultimates', () => {
  it.each(['analyticals', 'numerics', 'agents'] as const)('%s: 1500 ticks twice, bit by bit, with an ultimate that really worked', (faction) => {
    const play = (): { prints: string[]; seen: Record<string, number> } => {
      const sim = new Sim({ seed: 41, factions: [faction, FOE[faction]] }), prints: string[] = [], seen: Record<string, number> = {};
      const mine = { analyticals: ['theis', 'mirror'], numerics: ['mesh', 'upwind'], agents: ['blackbox', 'pinn'] } as const, X = 32, Y = 24;
      sim.spawnBuilding(0, ULTIMATES[faction].building, 12, 20, true);
      sim.spawnBuilding(1, FAR[FOE[faction]], 36, 24, true);
      sim.fog[0].reveal(at(X), at(Y), 20);
      Object.assign(sim.players[0], { compute: 500, charge: 100 });
      for (let i = 0; i < 16; i++) sim.spawnUnit(i % 2 as 0 | 1, (i % 2 ? mine[FOE[faction] as 'numerics'] : mine[faction])[(i >> 1) % 2], at(X + (i % 2 ? 4 : -4)), at(Y - 4 + (i >> 1)));
      for (const p of [0, 1] as const) sim.issue({ c: 'amove', player: p, units: [...sim.units.values()].filter((u) => u.owner === p && UNITS[u.type].role !== 'worker').map((u) => u.id), x: at(X), y: at(Y) });
      run(sim, 1500, (evs) => {
        for (const e of evs) seen[e.e] = (seen[e.e] ?? 0) + 1;
        if (sim.tick === 40) sim.issue({ c: 'ultimate', player: 0, x: at(X), y: at(Y) });
        if (sim.tick % 60 === 0) prints.push(sim.fingerprint());
      });
      return { prints, seen };
    };
    const a = play(), b = play();
    expect(a.prints.length).toBe(25);
    expect(b.prints).toEqual(a.prints);
    expect(new Set(a.prints).size).toBe(25);
    expect(a.seen.ultimate).toBe(1);
    const proof = { analyticals: ['delayed', 'settled', 'wave', 'waveHit'], numerics: ['compact', 'recompile'], agents: ['landed', 'collapse', 'distill'] }[faction];
    for (const k of proof) expect(a.seen[k] ?? 0, k).toBeGreaterThan(0);
  });

  it('the fingerprint notices every new piece of state', () => {
    const sim = field('agents'), u = sim.spawnUnit(0, 'blackbox', at(20), at(20)), prints = new Set([sim.fingerprint()]);
    const changes: (() => void)[] = [
      () => { sim.players[0].charge = 40; }, () => { sim.players[0].ultimateAt = 9; }, () => { u.stun = 3; }, () => { u.holdFire = true; }, () => { u.delayed = 5; },
      () => { u.solving = true; }, () => { u.recompile = 7; }, () => { u.squad = { until: 5, core: 1 }; }, () => { u.push = { x: 1, y: 0, left: 2 }; }, () => { u.modeTimer = 4; },
      () => { sim.ultimates.push({ k: 'thm', id: 1, owner: 0, x: 1, y: 1, at: 0, until: 9 }); },
    ];
    changes.forEach((c, i) => { c(); prints.add(sim.fingerprint()); expect(prints.size, `change ${i}`).toBe(i + 2); });
  });
});
