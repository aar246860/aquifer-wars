import { describe, expect, it } from 'vitest';
import { AGENT_BUILDINGS, AGENT_UNITS } from '../src/data/agents';
import { ANALYTICAL_UNITS } from '../src/data/analyticals';
import { DISTILL, OOD, PRINT_FACTOR, UNITS } from '../src/data';
import { NUMERIC_UNITS } from '../src/data/numerics';
import { applyDamage } from '../src/engine/combat';
import { TILE, secs } from '../src/engine/constants';
import { Sim } from '../src/engine/sim';
import type { SimEvent, Unit } from '../src/engine/types';
import { at, run, runUntil } from './helpers';

/** Empty map, agents against one of the other two. The first update is over, so the start counts as known ground. */
function field(foe: 'numerics' | 'analyticals' = 'numerics', seed = 1): Sim {
  const sim = new Sim({ seed, empty: true, factions: ['agents', foe] });
  sim.spawnBuilding(0, 'featureWell', 0, 0, true);
  sim.spawnBuilding(1, 'server', 62, 46, true);
  sim.fog[0].reveal(at(30), at(24), 60);
  return sim;
}

/** A black box shooting at a wall of hit points that never answers. */
function shooting(sim: Sim, x = 30, y = 24): { box: Unit; foe: Unit } {
  const box = sim.spawnUnit(0, 'blackbox', at(x), at(y)), foe = sim.spawnUnit(1, 'mesh', at(x + 4), at(y));
  foe.hp = foe.maxHp = 1e6;
  foe.holdFire = true;
  sim.issue({ c: 'hold', player: 0, units: [box.id] });
  sim.issue({ c: 'hold', player: 1, units: [foe.id] });
  return { box, foe };
}

describe('hallucination of black boxes', () => {
  it('climbs at 18 per second while firing without an anchor and ends in 2.5 s of runaway, then 35', () => {
    const sim = field(), { box } = shooting(sim);
    runUntil(sim, () => box.ood > 0, 48, 'first shot');
    const from = box.ood;
    run(sim, 48);
    expect(box.ood - from).toBeCloseTo(OOD.gain * 2, 5);
    runUntil(sim, () => box.runaway > 0, 200, 'runaway');
    expect(box.ood).toBe(100);
    let shots = 0, wild = 0;
    const ticks = 1 + runUntilCounting(sim, () => box.runaway === 0, 100, (ev) => {
      if (ev.e === 'beam' && ev.unit === 'blackbox') shots++;
      if (ev.e === 'misfire' && ev.id === box.id) wild++;
    });
    expect(Math.abs(ticks - secs(2.5))).toBeLessThanOrEqual(1);
    expect(wild).toBeGreaterThanOrEqual(4);
    expect(shots).toBeLessThanOrEqual(1);
    expect(box.ood).toBeGreaterThanOrEqual(35 - OOD.cool / 24);
    expect(box.ood).toBeLessThanOrEqual(35 + OOD.gain / 24);
  });

  it('refuses orders while it lasts and takes them again afterwards', () => {
    const sim = field(), { box } = shooting(sim);
    runUntil(sim, () => box.runaway > 0, 300, 'runaway');
    const before = { x: box.x, y: box.y, order: box.orders[0]?.t };
    let refused = 0;
    sim.issue({ c: 'move', player: 0, units: [box.id], x: at(20), y: at(24) });
    run(sim, 24, (evs) => { refused += evs.filter((e) => e.e === 'notice' && e.owner === 0 && e.code === 'runaway').length; });
    expect(refused).toBe(1);
    expect({ x: box.x, y: box.y, order: box.orders[0]?.t }).toEqual(before);
    runUntil(sim, () => box.runaway === 0, 60, 'recovery');
    sim.issue({ c: 'move', player: 0, units: [box.id], x: at(20), y: at(24) });
    run(sim, 24);
    expect(box.x).toBeLessThan(before.x - TILE);
  });

  for (const [name, place] of [
    ['a Token cache', (sim: Sim) => { sim.spawnBuilding(0, 'tokenCache', 26, 24, true); }],
    ['the hall', (sim: Sim) => { sim.spawnBuilding(0, 'datalake', 24, 23, true); }],
    ['a guard', (sim: Sim) => { sim.spawnUnit(0, 'pinn', at(27), at(24)).holdFire = true; }],
  ] as const) {
    it(`falls to zero and stays there next to ${name}, however long it fires`, () => {
      const sim = field(), { box, foe } = shooting(sim);
      place(sim);
      box.ood = 90;
      run(sim, secs(90 / OOD.cool) + 2);
      expect(box.ood).toBe(0);
      const hp = foe.hp;
      let worst = 0, lost = 0;
      run(sim, 400, () => { worst = Math.max(worst, box.ood); lost += box.runaway; });
      expect(foe.hp).toBeLessThan(hp - 100);
      expect([worst, lost]).toEqual([0, 0]);
    });
  }

  it('is not helped by a foreign, unfinished or distant anchor', () => {
    for (const place of [
      (sim: Sim) => { sim.spawnUnit(1, 'pinn', at(29), at(27)).holdFire = true; },
      (sim: Sim) => { sim.spawnBuilding(0, 'tokenCache', 26, 24, false); },
      (sim: Sim) => { sim.spawnBuilding(0, 'tokenCache', 20, 24, true); },
    ]) {
      const sim = field(), { box } = shooting(sim);
      box.hp = box.maxHp = 1e6;
      place(sim);
      runUntil(sim, () => box.runaway > 0, 300, 'runaway in spite of the anchor');
    }
  });

  it('is ended at once by a guard', () => {
    const sim = field(), { box } = shooting(sim);
    runUntil(sim, () => box.runaway > 0, 300, 'runaway');
    sim.spawnUnit(0, 'pinn', at(28), at(24)).holdFire = true;
    run(sim, 2);
    expect(box.runaway).toBe(0);
  });

  it('cools at 30 per second once the unit stops firing', () => {
    const sim = field(), box = sim.spawnUnit(0, 'blackbox', at(30), at(24));
    box.ood = 80;
    run(sim, 24);
    expect(box.ood).toBeCloseTo(50, 5);
  });

  it('climbs without a shot in ground first seen less than 15 s ago, and falls afterwards', () => {
    const sim = new Sim({ seed: 1, empty: true, factions: ['agents', 'numerics'] });
    sim.spawnBuilding(0, 'featureWell', 0, 0, true);
    sim.spawnBuilding(1, 'server', 62, 46, true);
    run(sim, 8);
    const box = sim.spawnUnit(0, 'blackbox', at(30), at(24));
    run(sim, 48);
    expect(box.lastShot).toBeLessThan(0);
    expect(box.ood).toBeGreaterThan(30);
    expect(box.ood).toBeLessThanOrEqual(36);
    run(sim, secs(OOD.freshFor));
    const later = box.ood;
    run(sim, 24);
    expect(later === 0 || box.ood < later).toBe(true);
    run(sim, 100);
    expect(box.ood).toBe(0);
  });

  it('touches no unit but the black box', () => {
    const sim = field(), ids = (['crawler', 'pinn'] as const).map((t, i) => sim.spawnUnit(0, t, at(30), at(22 + i * 3)));
    const foe = sim.spawnUnit(1, 'mesh', at(31), at(24));
    foe.hp = foe.maxHp = 1e6;
    foe.holdFire = true;
    sim.issue({ c: 'attack', player: 0, units: ids.map((u) => u.id), target: foe.id });
    run(sim, 240);
    expect(foe.hp).toBeLessThan(1e6 - 100);
    expect(ids.map((u) => u.ood)).toEqual([0, 0]);
  });
});

function runUntilCounting(sim: Sim, done: () => boolean, limit: number, each: (ev: SimEvent) => void): number {
  let n = 0;
  while (!done()) {
    if (n++ >= limit) throw new Error(`timed out after ${limit} ticks`);
    sim.step();
    sim.events.forEach(each);
  }
  return n;
}

describe('data distillation', () => {
  it('pays 2 data per hit on a unit, at most once per 1.5 s and attacker', () => {
    const sim = field(), { box } = shooting(sim);
    sim.spawnUnit(0, 'pinn', at(28), at(24)).holdFire = true;
    const start = sim.players[0].data, paid: number[] = [];
    let hits = 0;
    run(sim, 240, (evs) => {
      for (const e of evs) {
        if (e.e === 'beam' && e.unit === 'blackbox') hits++;
        if (e.e === 'distill') { expect([e.res, e.amount, e.id]).toEqual(['data', DISTILL.data, box.id]); paid.push(sim.tick); }
      }
    });
    expect(paid.length).toBeGreaterThanOrEqual(4);
    expect(hits).toBeGreaterThan(paid.length);
    for (let i = 1; i < paid.length; i++) expect(paid[i] - paid[i - 1]).toBeGreaterThanOrEqual(secs(1.5));
    expect(sim.players[0].data - start).toBe(paid.length * 2);
    expect(sim.players[0].stats.distilled).toBe(paid.length * 2);
  });

  it('pays 1 compute per hit on a building', () => {
    const sim = field();
    const target = sim.spawnBuilding(1, 'command', 33, 23, true), box = sim.spawnUnit(0, 'blackbox', at(30), at(24));
    const before = { ...sim.players[0] };
    sim.issue({ c: 'attack', player: 0, units: [box.id], target: target.id });
    let paid = 0;
    run(sim, 100, (evs) => { paid += evs.filter((e) => e.e === 'distill').length; });
    expect(paid).toBeGreaterThanOrEqual(2);
    expect(sim.players[0].compute - before.compute).toBe(paid);
    expect(sim.players[0].data).toBe(before.data);
  });

  it('pays nothing to the other factions', () => {
    const sim = field('analyticals');
    const theis = sim.spawnUnit(1, 'theis', at(30), at(24)), box = sim.spawnUnit(0, 'crawler', at(33), at(24));
    box.hp = box.maxHp = 1e6;
    const before = sim.players[1].data;
    sim.issue({ c: 'attack', player: 1, units: [theis.id], target: box.id });
    run(sim, 200);
    expect(box.hp).toBeLessThan(1e6);
    expect(sim.players[1].data).toBe(before);
  });

  it('crawlers move compute from the enemy account to their own and never overdraw it', () => {
    const sim = field();
    sim.spawnBuilding(1, 'command', 33, 23, true);
    sim.spawnUnit(0, 'crawler', at(30), at(24)).holdFire = true;
    sim.spawnUnit(0, 'crawler', at(31), at(26)).holdFire = true;
    sim.players[1].compute = 5;
    const total = sim.players[0].compute + 5, foreign: number[] = [];
    run(sim, secs(1.5) * 6, () => {
      foreign.push(sim.players[1].compute);
      expect(sim.players[0].compute + sim.players[1].compute).toBe(total);
    });
    expect(foreign[0]).toBeGreaterThan(0);
    expect(Math.min(...foreign)).toBe(0);
    expect(sim.players[0].compute).toBe(total);
  });

  it('crawlers steal nothing from more than 4 tiles away', () => {
    const sim = field();
    sim.spawnBuilding(1, 'command', 36, 23, true);
    sim.spawnUnit(0, 'crawler', 36 * TILE - 4 * TILE - 4, at(24)).holdFire = true;
    sim.players[1].compute = 50;
    run(sim, 100);
    expect(sim.players[1].compute).toBe(50);
  });
});

describe('residual penetration of the guard', () => {
  it('does 25% more to analytical shields, and exactly the plain damage to everything else', () => {
    const { damage, type, shieldBonus } = UNITS.pinn.weapon;
    expect(damage).toBe(18);
    const sim = field('analyticals');
    const theis = sim.spawnUnit(1, 'theis', at(30), at(24));
    applyDamage(sim, theis, damage, type, 0, 0, shieldBonus);
    expect([theis.maxShield - theis.shield, theis.maxHp - theis.hp]).toEqual([22.5, 0]);
    // 9 shield points take 7.2 of the 18; the other 10.8 meet the hull without any bonus.
    const plain = sim.spawnUnit(1, 'theis', at(30), at(28)), thin = sim.spawnUnit(1, 'theis', at(30), at(32));
    plain.shield = 0;
    applyDamage(sim, plain, 10.8, type, 0, 0);
    thin.shield = 9;
    applyDamage(sim, thin, damage, type, 0, 0, shieldBonus);
    expect(thin.shield).toBe(0);
    expect(thin.maxHp - thin.hp).toBeCloseTo(plain.maxHp - plain.hp, 9);
    const a = sim.spawnUnit(1, 'mesh', at(34), at(24)), b = sim.spawnUnit(1, 'mesh', at(34), at(28));
    applyDamage(sim, a, damage, type, 0, 0, shieldBonus);
    applyDamage(sim, b, damage, type, 0, 0);
    expect(a.maxHp - a.hp).toBeGreaterThan(0);
    expect(a.hp).toBe(b.hp);
  });
});

describe('a faction that can be played', () => {
  it('prints in 65% of the average time of its counterparts', () => {
    // The graph node has no counterpart; its time is its own.
    for (const [i, u] of AGENT_UNITS.filter((a) => a.id !== 'graph').entries()) {
      const mean = (ANALYTICAL_UNITS[i].buildTime + NUMERIC_UNITS[i].buildTime) / 2;
      expect(u.buildTime, u.id).toBeCloseTo(mean * PRINT_FACTOR, 9);
    }
  });

  it('gathers, builds up its tech and prints both combat units through normal commands', () => {
    const sim = new Sim({ seed: 3, factions: ['agents', 'numerics'] });
    const mine = (type: string) => [...sim.buildings.values()].find((b) => b.owner === 0 && b.type === type && b.done);
    const workers = [...sim.units.values()].filter((u) => u.owner === 0);
    expect(workers.map((u) => u.type)).toEqual(Array(5).fill('crawler'));
    const hall = mine('datalake')!;
    const near = (res: string) => [...sim.resources.values()].filter((r) => r.res === res)
      .sort((a, b) => (a.x - hall.x) ** 2 + (a.y - hall.y) ** 2 - (b.x - hall.x) ** 2 - (b.y - hall.y) ** 2)[0];
    const start = sim.players[0].data;
    sim.issue({ c: 'gather', player: 0, units: workers.slice(0, 4).map((u) => u.id), target: near('data').id });
    runUntil(sim, () => sim.players[0].data > start, 600, 'first delivery');
    sim.players[0].data = 2000;
    sim.players[0].compute = 500;

    const place = (type: 'tokenCache' | 'featureWell' | 'proxyPrinter'): void => {
      const { w, h } = AGENT_BUILDINGS.find((b) => b.id === type)!, node = near('compute');
      let spot = { tx: node.tx, ty: node.ty };
      if (type !== 'featureWell') {
        search: for (let r = 3; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          spot = { tx: hall.tx + dx, ty: hall.ty + dy };
          if (sim.siteProblem(0, type, spot.tx, spot.ty) === null) break search;
        }
      }
      expect(w * h).toBeGreaterThan(0);
      sim.issue({ c: 'build', player: 0, units: [workers[4].id], type, tx: spot.tx, ty: spot.ty });
      runUntil(sim, () => !!mine(type), 2400, type);
    };
    place('tokenCache');
    place('featureWell');
    place('proxyPrinter');
    const count = (t: string) => [...sim.units.values()].filter((u) => u.owner === 0 && u.type === t).length;
    for (const unit of ['blackbox', 'pinn'] as const) {
      const before = sim.players[0].data;
      sim.issue({ c: 'train', player: 0, building: mine('proxyPrinter')!.id, type: unit });
      sim.step();
      expect(before - sim.players[0].data).toBeGreaterThanOrEqual(UNITS[unit].data - 10);
      const ticks = runUntil(sim, () => count(unit) === 1, 600, unit);
      expect(Math.abs(ticks - secs(UNITS[unit].buildTime))).toBeLessThanOrEqual(3);
    }
  });

  it('plays out identically from the same seed, runaways and thefts included', () => {
    const play = (): { prints: string[]; seen: Set<string> } => {
      const sim = new Sim({ seed: 9, factions: ['agents', 'numerics'] });
      const own = Array.from({ length: 6 }, (_, i) => sim.spawnUnit(0, 'blackbox', at(24), at(20 + i)));
      const foes = Array.from({ length: 6 }, (_, i) => sim.spawnUnit(1, 'upwind', at(32), at(20 + i)));
      for (const u of [...own, ...foes]) u.hp = u.maxHp = 600;
      sim.issue({ c: 'amove', player: 0, units: own.map((u) => u.id), x: at(32), y: at(23) });
      sim.issue({ c: 'amove', player: 1, units: foes.map((u) => u.id), x: at(24), y: at(23) });
      const prints: string[] = [], seen = new Set<string>();
      run(sim, 480, (evs) => { for (const e of evs) seen.add(e.e); if (sim.tick % 40 === 0) prints.push(sim.fingerprint()); });
      return { prints, seen };
    };
    const a = play(), b = play();
    expect([...a.seen]).toEqual(expect.arrayContaining(['runaway', 'misfire', 'distill']));
    expect(new Set(a.prints).size).toBe(12);
    expect(b.prints).toEqual(a.prints);
  });
});
