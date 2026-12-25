import { describe, expect, it } from 'vitest';
import { CFL, REPAIR, UNITS, type UnitType } from '../src/data';
import { applyDamage } from '../src/engine/combat';
import { Sim } from '../src/engine/sim';
import type { Building, Unit } from '../src/engine/types';
import { cardFor, withStance } from '../src/ui/commandCard';
import { at, run, runUntil } from './helpers';

const X = at(28), Y = at(40);

/** The player commands the numerics on an empty map. */
function field(): Sim {
  const sim = new Sim({ seed: 1, empty: true, factions: ['numerics', 'analyticals'] });
  sim.spawnBuilding(0, 'server', 0, 0, true);
  sim.spawnBuilding(1, 'boundary', 62, 46, true);
  return sim;
}
const card = (sim: Sim, sel: (Unit | Building)[]) => cardFor(sim, 0, sel, false, { m: 'none' }).filter((b) => b !== null);
const key = (sim: Sim, sel: (Unit | Building)[], hotkey: string) => card(sim, sel).find((b) => b.hotkey === hotkey);

describe('field repair (R)', () => {
  it.each(['mesh', 'fvm'] as const)('restores a damaged %s to full, never beyond, for 1 data per 4 points', (type) => {
    const sim = field();
    const rover = sim.spawnUnit(0, 'rover', X, Y);
    const target = type === 'mesh' ? sim.spawnUnit(0, 'mesh', X + 60, Y) : sim.spawnBuilding(0, 'fvm', 30, 39, true);
    sim.players[0].data = 500;
    target.hp = target.maxHp - 100;
    sim.issue({ c: 'repair', player: 0, units: [rover.id], target: target.id });
    let welds = 0, over = false;
    const started = sim.tick;
    while (rover.orders.length > 0 || sim.tick === started) {
      sim.step();
      welds += sim.events.filter((e) => e.e === 'weld').length;
      over ||= target.hp > target.maxHp;
      if (sim.tick - started > 24 * 20) throw new Error('repair never ended');
    }
    expect(target.hp).toBe(target.maxHp);
    expect(over).toBe(false);
    expect(500 - sim.players[0].data).toBe(100 / REPAIR.hpPerData);
    expect(welds).toBeGreaterThan(20);
    expect(sim.tick - started).toBeGreaterThanOrEqual((100 / REPAIR.hpPerSecond) * 24);
  });

  it('stops when the money runs out and never overdraws', () => {
    const sim = field();
    const rover = sim.spawnUnit(0, 'rover', X, Y), hall = sim.spawnBuilding(0, 'command', 30, 39, true);
    sim.players[0].data = 5;
    hall.hp = 200;
    sim.issue({ c: 'repair', player: 0, units: [rover.id], target: hall.id });
    runUntil(sim, () => sim.tick > 1 && rover.orders.length === 0, 24 * 20, 'gave up');
    expect(sim.players[0].data).toBe(0);
    expect(hall.hp).toBeGreaterThanOrEqual(200 + 5 * REPAIR.hpPerData);
    expect(hall.hp).toBeLessThan(200 + 6 * REPAIR.hpPerData + 1);
  });

  it('refuses infantry, enemies and building sites, and other factions cannot weld', () => {
    const sim = field();
    const rover = sim.spawnUnit(0, 'rover', X, Y), walker = sim.spawnUnit(0, 'upwind', X + 40, Y);
    const foe = sim.spawnBuilding(1, 'axiom', 31, 36, true), site = sim.spawnBuilding(0, 'server', 24, 40, false);
    for (const t of [walker, foe]) t.hp = 20;
    for (const t of [walker, foe, site]) sim.issue({ c: 'repair', player: 0, units: [rover.id], target: t.id });
    sim.step();
    expect(rover.orders).toEqual([]);
    const probe = sim.spawnUnit(1, 'probe', X, Y - 60);
    sim.issue({ c: 'repair', player: 1, units: [probe.id], target: foe.id });
    sim.step();
    expect(probe.orders).toEqual([]);
  });
});

describe('stances from the command card', () => {
  const army = (sim: Sim, ...types: UnitType[]): Unit[] => types.map((t, i) => sim.spawnUnit(0, t, X + i * 40, Y));

  it('gives every ability its key: R, E, D, V', () => {
    const sim = field();
    const [rover, walker, ram] = army(sim, 'rover', 'upwind', 'mesh');
    expect(key(sim, [rover], 'R')?.id).toBe('repair');
    expect(key(sim, [walker], 'E')?.action).toEqual({ a: 'toggle', stance: 'implicit' });
    expect(key(sim, [ram], 'D')?.action).toEqual({ a: 'toggle', stance: 'siege' });
    expect(key(sim, [ram], 'V')?.action).toEqual({ a: 'holdFire', on: true });
    expect(key(sim, [walker], 'D')).toBeUndefined();
    expect(key(sim, [rover], 'D')).toBeUndefined();
  });

  it('E slows by half and saves 35 % of the damage, a second E undoes it', () => {
    const sim = field();
    const [walker] = army(sim, 'upwind');
    const toggle = (): void => sim.issue({ c: 'toggleMode', player: 0, units: withStance([walker], 'implicit') });
    const speed = sim.speed(walker);
    toggle(); sim.step();
    expect(walker.mode).toBe('implicit');
    expect(sim.speed(walker)).toBeCloseTo(speed * 0.5, 9);
    applyDamage(sim, walker, 20, 'normal', 0, 1);
    expect(walker.maxHp - walker.hp).toBeCloseTo(13, 9);
    toggle(); sim.step();
    expect(walker.mode).toBe('normal');
    expect(sim.speed(walker)).toBeCloseTo(speed, 9);
  });

  it('D deploys the rams of a mixed group and leaves the infantry alone, and the other way round', () => {
    const sim = field();
    const group = army(sim, 'upwind', 'mesh', 'upwind', 'rover');
    const [w1, ram, w2] = group;
    sim.issue({ c: 'toggleMode', player: 0, units: withStance(group, 'siege') });
    run(sim, 40);
    expect([w1.mode, ram.mode, w2.mode]).toEqual(['normal', 'siege', 'normal']);
    expect(sim.weapon(ram).range).toBe(9.5);
    sim.issue({ c: 'toggleMode', player: 0, units: withStance(group, 'implicit') });
    run(sim, 2);
    expect([w1.mode, ram.mode, w2.mode]).toEqual(['implicit', 'siege', 'implicit']);
    sim.issue({ c: 'toggleMode', player: 0, units: withStance(group, 'siege') });
    run(sim, 40);
    expect(ram.mode).toBe('normal');
  });

  it('a mixed selection keeps every combat button and overwrites none', () => {
    const sim = field();
    const group = army(sim, 'rover', 'upwind', 'mesh');
    const ids = card(sim, group).map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(['move', 'stop', 'attack', 'hold', 'patrol', 'siege', 'ceasefire', 'implicit', 'build']);
    expect(card(sim, group.slice(0, 2)).map((b) => b.id).slice(5)).toEqual(['implicit', 'build', 'repair', 'gather']);
    expect(card(sim, group.slice(0, 1)).map((b) => b.id).slice(5)).toEqual(['gather', 'build', 'repair']);
  });
});

describe('ceasefire (V)', () => {
  function hot(): { sim: Sim; ram: Unit } {
    const sim = field();
    const ram = sim.spawnUnit(0, 'mesh', X, Y);
    sim.spawnBuilding(1, 'axiom', 34, 39, true);
    sim.issue({ c: 'toggleMode', player: 0, units: [ram.id] });
    runUntil(sim, () => ram.heat >= 66, 24 * 15, 'three shots');
    return { sim, ram };
  }

  it('starts to cool on the very next tick, at 16 per second, and stays silent', () => {
    const { sim, ram } = hot();
    const before = ram.heat;
    let shots = 0;
    sim.issue({ c: 'holdFire', player: 0, units: [ram.id], on: true });
    sim.step();
    expect(ram.heat).toBeCloseTo(before - CFL.coolRate / 24, 9);
    run(sim, 47, (ev) => { shots += ev.filter((e) => e.e === 'shot').length; });
    expect(ram.heat).toBeCloseTo(before - CFL.coolRate * 2, 6);
    expect(shots).toBe(0);
    sim.issue({ c: 'holdFire', player: 0, units: [ram.id], on: false });
    runUntil(sim, () => sim.events.some((e) => e.e === 'shot'), 24 * 4, 'fires again');
  });

  it('without the order the heat stays for three seconds after the last shot', () => {
    const { sim, ram } = hot();
    for (const b of [...sim.buildings.values()]) if (b.type === 'axiom') { sim.destroyBuilding(b); }
    const before = ram.heat, last = ram.lastShot;
    while (sim.tick < last + CFL.coolDelay * 24) sim.step();
    expect(ram.heat).toBe(before);
    run(sim, 24);
    expect(ram.heat).toBeLessThan(before - 10);
  });

  it('only rams carry heat, so only they get a gauge', () => {
    expect(Object.values(UNITS).filter((u) => u.weapon.heat || u.siege).map((u) => u.id)).toEqual(['mesh']);
    expect(CFL.warn).toBe(60);
  });
});
