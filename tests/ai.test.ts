import { describe, expect, it } from 'vitest';
import { createAi, type AiPhase } from '../src/ai';
import { AgentsAI } from '../src/ai/agents';
import { EASY_AI, STANDARD_AI } from '../src/ai/ai';
import { BUILDINGS, UNITS, buildingFor, unitFor, type BuildingType, type FactionId, type UnitType } from '../src/data';
import { MAP_W, TILE } from '../src/engine/constants';
import { Sim } from '../src/engine/sim';
import type { PlayerId, Unit } from '../src/engine/types';
import type { MapId } from '../src/map/mapData';
import { at } from './helpers';

function match(seed: number, minutes: number) {
  const sim = new Sim({ seed });
  const ai = createAi('numerics', 1, seed);
  const phases = new Set<AiPhase>();
  const log: Record<string, number> = {};
  const mark = (k: string, ok: boolean) => { if (ok && !(k in log)) log[k] = sim.tick / 24; };
  let negative = 0;
  while (sim.winner === null && sim.tick < minutes * 60 * 24) {
    ai.update(sim);
    sim.step();
    phases.add(ai.phase);
    const p = sim.players[1];
    if (p.data < 0 || p.compute < 0) negative++;
    if (sim.tick % 24 === 0) {
      const units = [...sim.units.values()].filter((u) => u.owner === 1);
      const b = [...sim.buildings.values()].filter((x) => x.owner === 1 && x.done);
      mark('server', b.some((x) => x.type === 'server'));
      mark('fvm', b.some((x) => x.type === 'fvm'));
      mark('refinery', b.some((x) => x.type === 'refinery'));
      mark('expansion', b.filter((x) => x.type === 'command').length > 1);
      mark('upwind', units.some((u) => u.type === 'upwind'));
      mark('mesh', units.some((u) => u.type === 'mesh'));
      mark('wave', ai.wave > 0);
    }
  }
  return { sim, ai, phases, log, negative };
}

describe('NumericsAI', () => {
  it.each([1, 2, 3])('seed %i: builds an economy, attacks in waves and defeats a passive player', (seed) => {
    const m = match(seed, 20);
    expect(m.log, JSON.stringify(m.log)).toMatchObject({
      server: expect.any(Number), fvm: expect.any(Number), refinery: expect.any(Number),
      upwind: expect.any(Number), mesh: expect.any(Number), wave: expect.any(Number),
    });
    expect(m.log.wave).toBeGreaterThanOrEqual(240);
    expect(m.log.wave).toBeLessThan(480);
    expect(m.negative).toBe(0);
    expect(m.sim.players[1].stats.mined).toBeGreaterThan(2000);
    for (const p of ['opening', 'barracks', 'scout', 'mass', 'attack'] as const) expect(m.phases.has(p), p).toBe(true);
    expect(m.sim.winner, `tick ${m.sim.tick}`).toBe(1);
  });

  it('defends its base when attacked', () => {
    const sim = new Sim({ seed: 5 });
    const ai = createAi('numerics', 1, 5);
    for (let t = 0; t < 24 * 150; t++) { ai.update(sim); sim.step(); }
    const raiders = [0, 1].map((i) => sim.spawnUnit(0, 'theis', 48 * 32 + i * 30, 34 * 32));
    sim.issue({ c: 'amove', player: 0, units: raiders.map((u) => u.id), x: 53 * 32, y: 37 * 32 });
    let defended = false;
    for (let t = 0; t < 24 * 60; t++) { ai.update(sim); sim.step(); defended ||= ai.phase === 'defend'; }
    expect(defended).toBe(true);
    for (const r of raiders) expect(sim.units.has(r.id)).toBe(false);
    expect(sim.winner).toBeNull();
  });

  it('is reproducible', () => {
    const a = match(9, 4), b = match(9, 4);
    expect(a.sim.players[1].stats.trained).toBeGreaterThan(5);
    expect(b.sim.fingerprint()).toBe(a.sim.fingerprint());
  });
});

/** One computer player against an idle opponent. */
function solo(faction: FactionId, seat: PlayerId, seed: number, ticks: number, map?: MapId) {
  const rival: FactionId = faction === 'numerics' ? 'analyticals' : 'numerics';
  const sim = new Sim({ seed, factions: seat === 0 ? [faction, rival] : [rival, faction], map });
  const ai = createAi(faction, seat, seed);
  const placed: Partial<Record<BuildingType, number>> = {}, done: typeof placed = {}, trained: Partial<Record<UnitType, number>> = {};
  let wave = Infinity, lowest = Infinity;
  while (sim.winner === null && sim.tick < ticks) {
    ai.update(sim);
    sim.step();
    for (const e of sim.events) {
      if (e.e === 'placed' && e.owner === seat) placed[sim.buildings.get(e.id)!.type] ??= sim.tick;
      if (e.e === 'complete' && e.owner === seat) done[sim.buildings.get(e.id)!.type] ??= sim.tick;
      if (e.e === 'trained' && e.owner === seat) trained[e.unit] ??= sim.tick;
    }
    if (ai.wave > 0) wave = Math.min(wave, sim.tick);
    lowest = Math.min(lowest, sim.players[seat].data, sim.players[seat].compute);
  }
  return { sim, ai, placed, done, trained, wave, lowest };
}

/** Furthest finished building of a type from the own hall, in tiles. */
const reach = (sim: Sim, seat: PlayerId, type: BuildingType): number => {
  const s = sim.layout.starts[seat], x = (s.tx + 2) * TILE, y = (s.ty + 1.5) * TILE;
  return Math.max(0, ...[...sim.buildings.values()].filter((b) => b.owner === seat && b.type === type && b.done).map((b) => Math.hypot(b.x - x, b.y - y) / TILE));
};

describe('AnalyticalAI', () => {
  // Seat 1 is the computer's seat in a match. The first version starved there: no tower reached the compute node.
  it.each([[0, 1], [0, 2], [1, 1], [1, 2], [1, 3]] as [PlayerId, number][])('seat %i, seed %i: opens on time, trains both soldiers and attacks', (seat, seed) => {
    const m = solo('analyticals', seat, seed, 7200);
    const log = JSON.stringify([m.placed, m.done, m.trained, m.wave]);
    expect(m.done.boundary, log).toBeLessThanOrEqual(1500);
    expect(m.placed.darcy, log).toBeLessThanOrEqual(1500);
    expect(m.done.analyticExtractor, log).toBeLessThan(2500);
    expect(m.trained.theis, log).toBeLessThanOrEqual(3000);
    expect(m.trained.mirror, log).toBeLessThan(5000);
    expect(m.wave, log).toBeLessThanOrEqual(7200);
    expect(m.lowest).toBeGreaterThanOrEqual(0);
    expect(m.sim.players[seat].stats.damage).toBeGreaterThan(0);
    // The field grows towards the enemy; everything that needs it stands inside.
    expect(reach(m.sim, seat, 'boundary')).toBeGreaterThan(12);
    for (const b of m.sim.buildings.values()) if (b.owner === seat && BUILDINGS[b.type].needsField) expect(m.sim.inField(seat, b.tx, b.ty, b.w, b.h), b.type).toBe(true);
  });
});

class Reckless extends AgentsAI { protected override micro(): void { /* never breaks off to cool */ } }

describe('AgentsAI', () => {
  it.each([0, 1] as PlayerId[])('seat %i: raids early, carries caches to the front, then marches with guards', (seat) => {
    const m = solo('agents', seat, 2, 5000);
    const log = JSON.stringify([m.placed, m.done, m.trained]);
    expect((m.ai as AgentsAI).raids, log).toBeGreaterThan(0);
    expect(m.wave).toBeGreaterThan(5000);
    expect(m.trained.blackbox, log).toBeLessThan(2500);
    expect(m.trained.pinn, log).toBeLessThan(4500);
    expect(m.sim.players[seat].stats.unitsKilled).toBeGreaterThan(0);
    expect(m.lowest).toBeGreaterThanOrEqual(0);
    // Half of the 52 tiles between the halls.
    expect(reach(m.sim, seat, 'tokenCache'), log).toBeGreaterThan(20);
    expect(solo('agents', seat, 2, 7200).wave).toBeLessThanOrEqual(7200);
  });

  it.each([0, 1] as PlayerId[])('seat %i: the chain of caches crosses the river, and its fields still touch', (seat) => {
    const { sim } = solo('agents', seat, 2, 6000, 'river');
    const own = [...sim.buildings.values()].filter((b) => b.owner === seat && BUILDINGS[b.type].calibration), foe = sim.layout.starts[seat === 0 ? 1 : 0].tx * TILE;
    const over = own.filter((b) => Math.abs(b.x - foe) < Math.abs((MAP_W / 2) * TILE - foe) - 2 * TILE);
    expect(over.length, JSON.stringify(own.map((b) => [b.type, b.tx, b.ty]))).toBeGreaterThan(0);
    for (const b of over) expect(own.some((o) => o !== b && Math.hypot(o.x - b.x, o.y - b.y) <= (BUILDINGS[o.type].calibration! + BUILDINGS[b.type].calibration!) * TILE)).toBe(true);
  });

  it('breaks off before it hallucinates: far fewer runaways than the same army without that rule', () => {
    // Counted per thousand shots, because an army that lives longer also fires more.
    const rate = (make: (seed: number) => AgentsAI): number => {
      let lost = 0, shots = 0;
      for (const foe of ['numerics', 'analyticals'] as const) for (const seed of [1, 2, 3, 4]) {
        const sim = new Sim({ seed, factions: [foe, 'agents'] });
        const bots = [createAi(foe, 0, seed), make(seed + 100)];
        while (sim.winner === null && sim.tick < 12000) {
          for (const b of bots) b.update(sim);
          sim.step();
          for (const e of sim.events) { if (e.e === 'runaway') lost++; else if (e.e === 'beam' && e.unit === 'blackbox') shots++; }
        }
      }
      expect(shots).toBeGreaterThan(2000);
      return (lost / shots) * 1000;
    };
    const careful = rate((s) => new AgentsAI(1, s, STANDARD_AI)), reckless = rate((s) => new Reckless(1, s, STANDARD_AI));
    console.info(`runaways per 1000 shots: ${careful.toFixed(1)} with the rule, ${reckless.toFixed(1)} without`);
    expect(careful).toBeLessThan(reckless / 2);
  }, 120000);
});

/** A settled base and an army with one heavy unit for a computer player that has no workers, no money and no scout to send. */
function garrison(faction: FactionId, soldiers: number, foe: FactionId = 'stochastics', map: MapId = 'standard') {
  const sim = new Sim({ seed: 3, factions: [faction, foe], map, empty: true }), s = sim.layout.starts[0], line = unitFor(faction, 'line').id, heavy = { analyticals: 'mirror', numerics: 'mesh', agents: 'pinn', stochastics: 'lurker' }[faction] as UnitType;
  sim.spawnBuilding(0, buildingFor(faction, 'hall').id, s.tx, s.ty, true);
  sim.spawnBuilding(0, buildingFor(faction, 'barracks').id, s.tx + 6, s.ty + 4, true);
  const army = Array.from({ length: soldiers }, (_, i) => sim.spawnUnit(0, i === 0 ? heavy : line, at(s.tx + 3 + (i % 6)), at(s.ty + 8 + Math.floor(i / 6))));
  const ai = createAi(faction, 0, 3);
  Object.assign(ai, { scouted: true });
  const broke = (): void => { Object.assign(sim.players[0], { data: 0, compute: 0 }); };
  const play = (seconds: number, until: () => boolean = () => false): void => {
    for (let i = 0; i < seconds * 24 && !until() && sim.winner === null; i++) { broke(); ai.update(sim); sim.step(); }
  };
  return { sim, ai, army, play };
}
/** Stands around, never fights back. */
const crowdOf = (sim: Sim, type: UnitType, n: number, x: number, y: number): Unit[] => Array.from({ length: n }, (_, i) => {
  const u = sim.spawnUnit(1, type, at(x + (i % 8) * 0.8), at(y + Math.floor(i / 8) * 0.8));
  u.holdFire = true;
  sim.issue({ c: 'hold', player: 1, units: [u.id] });
  return u;
});

describe('no match without an end', () => {
  // The first one is where the match of seed 104 hung; the others are just as blind.
  it.each([['fault', 39, 2], ['standard', 0, 28], ['river', 2, 28]] as const)('%s: finds the last tower at %i,%i, which no fixed place of the search overlooks', (map, tx, ty) => {
    const { sim, play } = garrison('numerics', 14, 'analyticals', map), l = sim.layout;
    const places = [l.starts[1], ...l.resources.filter((r) => r.res === 'compute'), ...l.naturals, ...l.sweep];
    expect(Math.min(...places.map((s) => Math.hypot(s.tx + 2 - tx - 1, s.ty + 1.5 - ty - 1)))).toBeGreaterThan(UNITS.upwind.sight + 1);
    const tower = sim.spawnBuilding(1, 'boundary', tx, ty, true);
    play(60 * 20, () => !sim.buildings.has(tower.id));
    expect(sim.buildings.has(tower.id), `still standing after ${Math.round(sim.tick / 24)} s`).toBe(false);
    expect(sim.winner).toBe(0);
  }, 60000);

  it('a wave that never reaches its size marches anyway, 150 s after it was due', () => {
    const { sim, ai, play } = garrison('numerics', 4);
    sim.spawnBuilding(1, 'variogram', 60, 44, true);
    play(240 + 145);
    expect(ai.wave).toBe(0);
    play(10);
    expect([ai.wave, ai.phase]).toEqual([1, 'attack']);
  });

  it('two units are no wave, however long they wait', () => {
    const { sim, ai, play } = garrison('numerics', 2);
    sim.spawnBuilding(1, 'variogram', 60, 44, true);
    play(600);
    expect(ai.wave).toBe(0);
  });
});

describe('braids', () => {
  /** Whether the first one is ordered behind so many orders of swarm, without a lurker anywhere. */
  const ordered = (orders: number): boolean => {
    const sim = new Sim({ seed: 3, factions: ['stochastics', 'numerics'], empty: true }), s = sim.layout.starts[0], ai = createAi('stochastics', 0, 3);
    sim.spawnBuilding(0, 'prior', s.tx, s.ty, true);
    sim.spawnBuilding(0, 'sampler', s.tx + 6, s.ty + 4, true);
    sim.spawnBuilding(0, 'spawner', s.tx + 10, s.ty + 4, true);
    for (let i = 0; i < 3; i++) sim.spawnBuilding(0, 'variogram', s.tx + 6 + 3 * i, s.ty, true);
    sim.spawnBuilding(1, 'server', 60, 44, true);
    for (let i = 0; i < orders * UNITS.swarm.batch!; i++) sim.spawnUnit(0, 'swarm', at(s.tx + 3 + (i % 8)), at(s.ty + 8 + Math.floor(i / 8)));
    Object.assign(ai, { scouted: true });
    Object.assign(sim.players[0], { data: 2000, compute: 1000 });
    for (let i = 0; i < 24; i++) { ai.update(sim); sim.step(); }
    return [...sim.buildings.values()].some((b) => b.queue.some((q) => q.type === 'braid'));
  };
  it('come behind twelve orders of swarm, not before', () => expect([ordered(8), ordered(13)]).toEqual([false, true]));
});

describe('mirror wells', () => {
  /** The most of them that stand at once in four minutes with plenty of money, after eight such enemies came into sight. */
  const most = (foe: FactionId, type: UnitType): number => {
    const { sim, ai, play } = garrison('analyticals', 7, foe), s = sim.layout.starts[0];
    sim.spawnBuilding(1, buildingFor(foe, 'supply').id, 60, 44, true);
    sim.spawnBuilding(0, 'boundary', s.tx + 10, s.ty + 4, true);
    sim.spawnBuilding(0, 'analyticExtractor', s.tx + 10, s.ty + 7, true);
    crowdOf(sim, type, 8, s.tx + 12, s.ty + 10);
    // It has to see them before there is money to spend.
    play(1);
    let n = 0;
    for (let i = 0; i < 240 * 24; i++) {
      Object.assign(sim.players[0], { data: 2000, compute: 2000 });
      ai.update(sim);
      sim.step();
      n = Math.max(n, [...sim.units.values()].filter((u) => u.owner === 0 && u.type === 'mirror').length);
    }
    return n;
  };
  it('one against a swarm, which bites past the wall; more against those who shoot', () => {
    expect(most('stochastics', 'swarm')).toBe(1);
    expect(most('numerics', 'upwind')).toBeGreaterThan(2);
  }, 60000);
});

describe('when the army goes out', () => {
  it.each([['analyticals', 11, 0], ['analyticals', 12, 1], ['numerics', 6, 0], ['numerics', 7, 1]] as const)('%s with %i soldiers at 4:10 has sent %i waves', (faction, n, waves) => {
    const { sim, ai, play } = garrison(faction, n);
    sim.spawnBuilding(1, 'variogram', 60, 44, true);
    play(239);
    expect(ai.wave).toBe(0);
    play(11);
    expect(ai.wave).toBe(waves);
  });

  it.each([[2, true], [30, false]])('analyticals meet %i swarms at a distant tower: %s', (n, goes) => {
    const { sim, ai, army, play } = garrison('analyticals', 6);
    sim.spawnBuilding(1, 'variogram', 60, 44, true);
    sim.spawnBuilding(0, 'boundary', 26, 18, true);
    crowdOf(sim, 'swarm', n, 28, 21);
    let nearest = Infinity, defended = false;
    play(25, () => { defended ||= ai.phase === 'defend'; nearest = Math.min(nearest, ...army.map((u) => Math.hypot(u.x / TILE - 28, u.y / TILE - 21))); return false; });
    expect(defended).toBe(true);
    expect(nearest < 6, `came within ${nearest.toFixed(1)} tiles`).toBe(goes);
  });

  it.each(['analyticals', 'numerics'] as const)('%s turn round before an army more than twice as strong, not before a smaller one', (faction) => {
    const after = (n: number): string => {
      const { sim, ai, army, play } = garrison(faction, 14);
      sim.spawnBuilding(1, 'variogram', 60, 44, true);
      play(245);
      expect(ai.phase).toBe('attack');
      const lead = army.filter((u) => u.orders[0]?.t === 'amove').reduce((a, b) => (b.x > a.x ? b : a));
      crowdOf(sim, 'swarm', n, lead.x / TILE + 4, lead.y / TILE);
      play(2);
      return ai.phase;
    };
    expect(after(6)).toBe('attack');
    expect(after(60)).not.toBe('attack');
  });

  it('numerics put more than 1000 spare data into a third barracks, analyticals never do', () => {
    const barracks = (faction: FactionId, data: number): number => {
      const sim = new Sim({ seed: 1, factions: [faction, 'agents'] }), ai = createAi(faction, 0, 1), id = buildingFor(faction, 'barracks').id;
      const count = (): number => [...sim.buildings.values()].filter((b) => b.owner === 0 && b.type === id).length;
      for (let i = 0; i < 24 * 200; i++) { ai.update(sim); sim.step(); }
      expect(count()).toBe(2);
      for (let i = 0; i < 24 * 40; i++) { sim.players[0].data = data; ai.update(sim); sim.step(); }
      return count();
    };
    expect(barracks('numerics', 1000)).toBe(2);
    expect(barracks('numerics', 1100)).toBe(3);
    expect(barracks('analyticals', 3000)).toBe(2);
  });
});

describe('the computer and the aquifer', () => {
  /** Settled opening, then the well with the first miner is drawn down. */
  const mining = () => {
    const sim = new Sim({ seed: 1, factions: ['analyticals', 'numerics'] }), ai = createAi('numerics', 1, 1);
    const targets = () => [...sim.units.values()].filter((u) => u.owner === 1).flatMap((u) => (u.orders[0]?.t === 'gather' ? [u.orders[0].target] : []));
    for (let i = 0; i < 240; i++) { ai.update(sim); sim.step(); }
    return { sim, ai, targets };
  };

  it('spreads over the wells and leaves one that runs low for a full one', () => {
    const { sim, ai, targets } = mining();
    const used = targets().filter((id) => sim.resources.get(id)!.res === 'data');
    expect(new Set(used).size).toBe(used.length);
    const low = sim.wells.find((w) => w.id === used[0])!;
    for (let i = 0; i < 24 * 30; i++) { low.head = 10; ai.update(sim); sim.step(); }
    expect(targets().length).toBeGreaterThanOrEqual(5);
    expect(targets()).not.toContain(low.id);
  });

  it.each([[100, 5, true], [5, 100, false]])('goes by the head last seen (%i), not by the true one out of sight (%i)', (known, real, goes) => {
    const { sim, ai, targets } = mining();
    const hall = [...sim.buildings.values()].find((b) => b.owner === 1)!;
    const close = sim.wells.filter((w) => Math.hypot(w.x - hall.x, w.y - hall.y) < 12 * TILE);
    const used = targets(), spare = close.filter((w) => !used.includes(w.id));
    expect(spare.length).toBeGreaterThan(1);
    // Fog over one unused well; every other one in reach stands low, so a full one would draw a worker at once.
    const hidden = spare[0], fog = sim.fog[1], look = fog.rectVisible.bind(fog);
    fog.rectVisible = (tx, ty, w, h) => !(tx === hidden.tx && ty === hidden.ty) && look(tx, ty, w, h);
    fog.heads.set(hidden.id, known);
    let went = false;
    for (let i = 0; i < 24 * 12; i++) {
      for (const w of close) w.head = w === hidden ? real : 20;
      ai.update(sim); sim.step();
      went ||= targets().includes(hidden.id);
    }
    expect(went).toBe(goes);
  });
});

describe('easy opponent', () => {
  it('leaves the standard one as it was', () => expect(STANDARD_AI).toEqual({ maxBarracks: 2, maxWorkers: 16, expandAt: 420 }));

  it.each(['analyticals', 'numerics', 'agents', 'stochastics'] as FactionId[])('%s comes late, with a small army, at the same prices', (faction) => {
    const sim = new Sim({ seed: 7, factions: [faction === 'numerics' ? 'analyticals' : 'numerics', faction] }), ai = createAi(faction, 1, 7, EASY_AI);
    const start = [...sim.buildings.values()][0], attack: number[] = [];
    let most = 0;
    while (sim.tick < 24 * 60 * 8 && sim.winner === null) {
      ai.update(sim); sim.step();
      if (ai.phase === 'attack' && attack.length === 0) attack.push(sim.tick / 24);
      const mine = [...sim.units.values()].filter((u) => u.owner === 1 && UNITS[u.type].role !== 'worker' && !u.squad);
      // What was ordered before the limit was reached still arrives: one batch from each barracks.
      most = Math.max(most, mine.reduce((n, u) => n + UNITS[u.type].bandwidth, 0) - (6 + sim.tick / 1440));
      if (sim.tick < 24 * 300) expect(mine.some((u) => Math.hypot(u.x - start.x, u.y - start.y) < 14 * TILE && UNITS[u.type].role === 'line' && mine.length > 3)).toBe(false);
    }
    expect(attack[0] ?? Infinity).toBeGreaterThanOrEqual(330);
    expect(most).toBeLessThan(8);
    expect(sim.players[1].stats.trained).toBeGreaterThan(0);
  });
});
