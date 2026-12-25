import { describe, expect, it } from 'vitest';
import { createAi } from '../src/ai';
import { BUILDINGS, ULTIMATES, type FactionId } from '../src/data';
import { Sim } from '../src/engine/sim';
import { TILE, Terrain } from '../src/engine/constants';
import type { MapId } from '../src/map/mapData';

const PAIRS: [FactionId, FactionId][] = [
  ['analyticals', 'numerics'], ['numerics', 'analyticals'], ['agents', 'numerics'], ['numerics', 'agents'], ['agents', 'analyticals'], ['analyticals', 'agents'],
  ['stochastics', 'analyticals'], ['analyticals', 'stochastics'], ['stochastics', 'numerics'], ['numerics', 'stochastics'], ['stochastics', 'agents'], ['agents', 'stochastics'],
];

const MAPS: MapId[] = ['standard', 'river', 'fault'];

describe('computer against computer', () => {
  const wins = new Map<FactionId, number>();
  const used = { siege: 0, implicit: 0, walls: 0, distilled: 0, burrowed: 0, spikes: 0 };
  const aces = { built: new Set<FactionId>(), cast: new Map<FactionId, number>(), blind: 0 };
  const sinks: Record<string, number> = {};

  it.each(MAPS.flatMap((map) => PAIRS.map(([a, b]) => [map, a, b] as const)))('%s, %s against %s: decided, nothing negative, nobody in rock or river', (map, a, b) => {
    for (const seed of map === 'standard' ? [1, 2, 3] : [1, 2]) {
      const sim = new Sim({ seed, factions: [a, b], map });
      const bots = [createAi(a, 0, seed), createAi(b, 1, seed + 100)];
      // At the moment of the order, not a tick later: an enemy it can see right now has to be within reach.
      const issue = sim.issue.bind(sim);
      sim.issue = (c) => {
        if (c.c === 'ultimate') {
          const { radius } = ULTIMATES[sim.players[c.player].faction];
          // One that covers the whole map is judged by the enemies in sight around the fight it is meant for.
          const reach = (radius || 7) * TILE + 2 * TILE;
          const seen = [...sim.units.values(), ...sim.buildings.values()].some((e) => e.owner !== c.player && sim.canSee(c.player, e) && Math.hypot(e.x - c.x, e.y - c.y) <= reach);
          if (!seen) aces.blind++;
        }
        issue(c);
      };
      let buried = 0, afloat = 0, soaked = 0, lowest = Infinity;
      const wet = new Map<number, number>();
      while (sim.winner === null && sim.tick < 24 * 60 * 45) {
        for (const p of bots) p.update(sim);
        sim.step();
        for (const p of sim.players) lowest = Math.min(lowest, p.data, p.compute);
        for (const e of sim.events) {
          if (e.e === 'ultimate') aces.cast.set(e.faction, (aces.cast.get(e.faction) ?? 0) + 1);
          if (e.e === 'complete') { const b = sim.buildings.get(e.id); if (b && BUILDINGS[b.type].role === 'ultimate') aces.built.add(sim.players[b.owner].faction); }
          if (e.e === 'spike' && e.deep) used.spikes++;
          if (e.e === 'wall') used.walls++; if (e.e === 'subside') sinks[map] = (sinks[map] ?? 0) + 1;
        }
        // A crowd at the bank may squeeze somebody over the edge; whoever it is walks straight back. Nobody gets further in.
        if (map === 'river') for (const u of sim.units.values()) {
          if (sim.nav.terrainAt(u.x, u.y) !== Terrain.WATER) { wet.delete(u.id); continue; }
          const ticks = (wet.get(u.id) ?? 0) + 1;
          wet.set(u.id, ticks);
          soaked = Math.max(soaked, ticks);
          if (![-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => sim.nav.terrainAt(u.x + dx * TILE, u.y + dy * TILE) !== Terrain.WATER))) afloat++;
        }
        if (sim.tick % 240 !== 0) continue;
        for (const u of sim.units.values()) {
          if (u.mode === 'siege') used.siege++; else if (u.mode === 'implicit') used.implicit++; else if (u.mode === 'burrowed') used.burrowed++;
          if (sim.nav.isBlockedAt(u.x, u.y)) buried++;
        }
        for (const p of [0, 1] as const) expect(sim.bandwidthUsed(p)).toBeLessThanOrEqual(60);
      }
      expect(sim.winner, `seed ${seed} undecided at ${Math.round(sim.tick / 24)} s`).not.toBeNull();
      expect(lowest).toBeGreaterThanOrEqual(0);
      expect(buried).toBeLessThan(5);
      expect(afloat).toBe(0);
      expect(soaked).toBeLessThan(48);
      for (const w of sim.wells) { expect(w.head).toBeGreaterThanOrEqual(0); expect(w.head).toBeLessThanOrEqual(100); }
      if (sim.winner === 0 || sim.winner === 1) { const f = sim.players[sim.winner].faction; wins.set(f, (wins.get(f) ?? 0) + 1); }
      for (const p of sim.players) used.distilled += p.stats.distilled;
      console.info(`${map}: ${a} - ${b}, seed ${seed}: winner ${sim.winner} after ${Math.round(sim.tick / 24)} s, trained ${sim.players.map((p) => p.stats.trained)}, lost ${sim.players.map((p) => p.stats.unitsLost)}`);
    }
  }, 120000);

  // Hung for 45 minutes in 0.4.0: the army circled the map and never saw the last tower.
  it('fault, seed 104, numerics against analyticals: comes to an end', () => {
    const sim = new Sim({ seed: 104, factions: ['numerics', 'analyticals'], map: 'fault' }), bots = [createAi('numerics', 0, 104), createAi('analyticals', 1, 1104)];
    while (sim.winner === null && sim.tick < 24 * 60 * 45) { for (const p of bots) p.update(sim); sim.step(); }
    console.info(`seed 104: winner ${sim.winner} after ${Math.round(sim.tick / 24)} s`);
    expect([0, 1]).toContain(sim.winner);
    expect(sim.tick).toBeLessThan(24 * 60 * 30);
  }, 120000);

  it('overpumped clay gives way on every map', () => {
    for (const map of MAPS) expect(sinks[map] ?? 0, map).toBeGreaterThan(0);
  });

  it('all four build and use their ultimate, and never on a target they cannot see', () => {
    expect([...aces.built].sort()).toEqual(['agents', 'analyticals', 'numerics', 'stochastics']);
    for (const f of ['analyticals', 'numerics', 'agents', 'stochastics'] as const) expect(aces.cast.get(f) ?? 0, f).toBeGreaterThan(1);
    expect(aces.blind).toBe(0);
    console.info('casts', Object.fromEntries(aces.cast));
  });

  it('every special ability saw use and every faction can win', () => {
    expect(Math.min(...Object.values(used)), JSON.stringify(used)).toBeGreaterThan(20);
    for (const f of ['analyticals', 'numerics', 'agents', 'stochastics'] as const) expect(wins.get(f) ?? 0, f).toBeGreaterThan(0);
  });

  it.each([['standard', 'agents', 'analyticals'], ['river', 'agents', 'numerics'], ['fault', 'analyticals', 'numerics'], ['river', 'stochastics', 'numerics'], ['fault', 'agents', 'stochastics']] as [MapId, FactionId, FactionId][])('%s: %s against %s is reproducible bit by bit', (map, a, b) => {
    const play = (): [string, string, number] => {
      const sim = new Sim({ seed: 77, factions: [a, b], map });
      const bots = [createAi(a, 0, 77), createAi(b, 1, 177)];
      let opening = '';
      while (sim.tick < 7000 && sim.winner === null) {
        for (const p of bots) p.update(sim);
        sim.step();
        if (sim.tick === 1500) opening = sim.fingerprint();
      }
      return [opening, sim.fingerprint(), sim.players[0].stats.damage + sim.players[1].stats.damage];
    };
    const [x, y] = [play(), play()];
    expect(y[0]).toBe(x[0]);
    expect(y[1]).toBe(x[1]);
    // Without fighting the second half would prove nothing.
    expect(x[2]).toBeGreaterThan(500);
  });
});
