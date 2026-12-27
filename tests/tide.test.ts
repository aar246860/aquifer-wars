import { describe, expect, it } from 'vitest';
import { BRAID, TIDE, UNITS, type FactionId, type UnitType } from '../src/data';
import { TILE } from '../src/engine/constants';
import { Sim } from '../src/engine/sim';
import type { SimEvent, Unit } from '../src/engine/types';

const at = (t: number): number => t * TILE;
const field = (own: FactionId, foe: FactionId, seed = 5): Sim => { const sim = new Sim({ seed, factions: [own, foe] }); sim.fog[0].reveal(at(21), at(26), 18); return sim; };
const put = (sim: Sim, owner: 0 | 1, type: UnitType, x: number, y: number): Unit => { const u = sim.spawnUnit(owner, type, at(x), at(y)); sim.issue({ c: 'hold', player: owner, units: [u.id] }); return u; };
const until = <E extends SimEvent['e']>(sim: Sim, e: E, ok: (ev: Extract<SimEvent, { e: E }>) => boolean = () => true, most = 200): Extract<SimEvent, { e: E }> => {
  for (let i = 0; i < most; i++) { sim.step(); const hit = sim.events.find((ev) => ev.e === e && ok(ev as Extract<SimEvent, { e: E }>)); if (hit) return hit as Extract<SimEvent, { e: E }>; }
  throw new Error(`no ${e}`);
};
const cast = (sim: Sim, u: Unit, x: number, y: number): void => sim.issue({ c: 'skill', player: 0, units: [u.id], x: at(x), y: at(y) });
const from = (u: Unit, x: number, y: number): number => Math.hypot(u.x - at(x), u.y - at(y)) / TILE;

describe('rise and ebb', () => {
  it('pushes the group apart, then draws it together, and the clash comes last', () => {
    const sim = field('analyticals', 'agents'), rig = put(sim, 0, 'tide', 14.2, 26), foes = [put(sim, 1, 'pinn', 20.2, 26), put(sim, 1, 'pinn', 21.8, 26), put(sim, 1, 'pinn', 21, 27)], hp = foes.map((u) => u.hp);
    const start = Math.max(...foes.map((u) => from(u, 21, 26)));
    rig.cooldown = 1000;
    cast(sim, rig, 21, 26);
    until(sim, 'tide', (e) => e.phase === 'rise');
    until(sim, 'tide', (e) => e.phase === 'ebb');
    expect(Math.min(...foes.map((u) => from(u, 21, 26)))).toBeGreaterThan(start);
    expect(foes.map((u) => u.hp)).toEqual(hp);
    expect(until(sim, 'tide', (e) => e.phase === 'clash').ids).toHaveLength(3);
    expect(Math.max(...foes.map((u) => from(u, 21, 26)))).toBeLessThan(1.2);
    expect(foes.every((u, i) => u.hp < hp[i])).toBe(true);
  });

  it('hurts more, the more are drawn together', () => {
    const loss = (n: number): number => {
      const sim = field('analyticals', 'numerics'), rig = put(sim, 0, 'tide', 16, 26), foes = Array.from({ length: n }, (_, i) => put(sim, 1, 'mesh', 20.6 + (i % 3) * 0.9, 25.5 + Math.floor(i / 3) * 0.9)), hp = foes[0].hp;
      cast(sim, rig, 21, 26);
      until(sim, 'tide', (e) => e.phase === 'clash');
      return hp - foes[0].hp;
    };
    expect(loss(5)).toBeGreaterThan(loss(1));
  });

  it('gives time to leave: whoever goes on outwards after the push is not drawn in', () => {
    const sim = field('analyticals', 'agents'), rig = put(sim, 0, 'tide', 16, 26), foe = put(sim, 1, 'crawler', 23, 26);
    cast(sim, rig, 21, 26);
    until(sim, 'tide', (e) => e.phase === 'rise');
    sim.issue({ c: 'move', player: 1, units: [foe.id], x: at(28), y: at(26) });
    expect(until(sim, 'tide', (e) => e.phase === 'clash').ids).toEqual([]);
  });

  it('leaves its own side and whoever is anchored where they are', () => {
    const sim = field('analyticals', 'numerics'), rig = put(sim, 0, 'tide', 16, 26), mine = put(sim, 0, 'theis', 21, 25), gun = put(sim, 1, 'mesh', 21.6, 26.6);
    sim.issue({ c: 'toggleMode', player: 1, units: [gun.id] });
    for (let i = 0; i < 100; i++) sim.step();
    expect(gun.mode).toBe('siege');
    const [mx, my, gx, gy] = [mine.x, mine.y, gun.x, gun.y];
    cast(sim, rig, 21, 26);
    until(sim, 'tide', (e) => e.phase === 'clash');
    expect([mine.x, mine.y, gun.x, gun.y]).toEqual([mx, my, gx, gy]);
  });

  it('lets go of them afterwards: they walk again', () => {
    const sim = field('analyticals', 'agents'), rig = put(sim, 0, 'tide', 14.5, 26), foe = put(sim, 1, 'pinn', 21.5, 26);
    cast(sim, rig, 21, 26);
    until(sim, 'tide', (e) => e.phase === 'clash');
    sim.issue({ c: 'move', player: 1, units: [foe.id], x: at(27), y: at(26) });
    for (let i = 0; i < 48; i++) sim.step();
    expect(from(foe, 21, 26)).toBeGreaterThan(1.5);
    expect(TIDE.lag).toBeGreaterThanOrEqual(1);
  });
});

describe('splitting stream', () => {
  const run = (seed: number) => { const sim = field('stochastics', 'numerics', seed), rig = put(sim, 0, 'braid', 16, 26); cast(sim, rig, 21, 26); until(sim, 'skill'); return { sim, rig, way: sim.strikes[0].way! }; };

  it('shows its paths before the water comes, one, then two, then four', () => {
    const { sim, way } = run(5);
    const count = (l: number): number => way.filter((a) => a.level === l).length;
    expect([count(0), count(1), count(2)]).toEqual([1, 2, 4]);
    expect((sim.strikes[0].due - sim.strikes[0].at) / 24).toBeGreaterThan(BRAID.warn);
    for (const level of [0, 1, 2]) expect(until(sim, 'stream').level).toBe(level);
  });

  it('never takes the same way twice, and the same seed takes the same way', () => {
    const ends = (seed: number): string => JSON.stringify(run(seed).way.map((a) => [a.x1, a.y1]));
    expect(ends(5)).toBe(ends(5));
    expect(new Set([1, 2, 3, 4, 5, 6].map(ends)).size).toBe(6);
    const rare = Array.from({ length: 200 }, (_, i) => run(i + 1).way.some((a) => a.level === 3)).filter(Boolean).length / 200;
    expect(Math.abs(rare - BRAID.rare)).toBeLessThan(0.09);
  });

  it('hits whoever stands in the first stretch and spares whoever stands beside it', () => {
    const sim = field('stochastics', 'numerics'), rig = put(sim, 0, 'braid', 16, 26), hit = put(sim, 1, 'mesh', 18, 26), beside = put(sim, 1, 'mesh', 18, 28.4);
    cast(sim, rig, 21, 26);
    const ev = until(sim, 'stream');
    expect(ev.ids).toContain(hit.id);
    expect(ev.ids).not.toContain(beside.id);
    expect(beside.hp).toBe(UNITS.mesh.hp);
  });

  it('is stopped by an enemy wall', () => {
    const sim = field('stochastics', 'analyticals'), rig = put(sim, 0, 'braid', 16, 26), mage = put(sim, 1, 'mirror', 21.5, 26);
    mage.energy = 200;
    sim.issue({ c: 'cast', player: 1, units: [mage.id], x: at(18), y: at(26) });
    until(sim, 'wall');
    cast(sim, rig, 21.5, 26);
    until(sim, 'skill');
    const first = sim.strikes[0].way!;
    expect(first).toHaveLength(1);
    expect(first[0].x1).toBeLessThan(at(19));
  });
});

it('a swarm is hard to catch with any of them', () => {
  const loss = (type: UnitType): number => { const sim = field('stochastics', 'stochastics'), rig = put(sim, 0, 'braid', 16, 26), foe = sim.spawnUnit(1, type, at(18), at(26)); foe.hp = 1000; sim.issue({ c: 'hold', player: 1, units: [foe.id] }); cast(sim, rig, 21, 26); until(sim, 'stream'); return 1000 - foe.hp; };
  expect(loss('swarm')).toBeLessThan(loss('seed') * 0.75);
});
