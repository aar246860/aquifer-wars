import { describe, expect, it } from 'vitest';
import { AIRBORNE, ARMOR_MATRIX, KARST, UNITS, type FactionId, type UnitType } from '../src/data';
import { applyDamage } from '../src/engine/combat';
import { TILE } from '../src/engine/constants';
import { Sim } from '../src/engine/sim';
import type { SimEvent, Unit } from '../src/engine/types';

const at = (t: number): number => t * TILE;
const field = (foe: FactionId = 'agents'): Sim => { const sim = new Sim({ seed: 5, factions: ['numerics', foe] }); sim.fog[0].reveal(at(21), at(26), 18); return sim; };
const put = (sim: Sim, owner: 0 | 1, type: UnitType, x: number, y: number): Unit => { const u = sim.spawnUnit(owner, type, at(x), at(y)); sim.issue({ c: 'hold', player: owner, units: [u.id] }); return u; };
/** Runs until something happens, and gives that event. */
const until = <E extends SimEvent['e']>(sim: Sim, e: E, most = 200): Extract<SimEvent, { e: E }> => { for (let i = 0; i < most; i++) { sim.step(); const hit = sim.events.find((ev) => ev.e === e); if (hit) return hit as Extract<SimEvent, { e: E }>; } throw new Error(`no ${e}`); };
const cast = (sim: Sim, u: Unit, x: number, y: number): void => sim.issue({ c: 'skill', player: 0, units: [u.id], x: at(x), y: at(y) });

describe('karst burst', () => {
  it('warns first, then throws everybody within its circle up and nobody else', () => {
    const sim = field(), rig = put(sim, 0, 'karst', 16, 26), hit = put(sim, 1, 'theis', 21, 26), far = put(sim, 1, 'theis', 21, 29), mine = put(sim, 0, 'upwind', 21.4, 26.8);
    cast(sim, rig, 21, 26);
    until(sim, 'skill');
    const [s] = sim.strikes;
    expect((s.due - s.at) / 24).toBeGreaterThan(KARST.swell);
    expect(hit.air).toBe(0);
    const ev = until(sim, 'erupt');
    expect(ev.up).toEqual([hit.id]);
    expect(hit.air).toBeGreaterThan(0);
    expect(far.air + mine.air).toBe(0);
    expect(sim.strikes).toEqual([]);
  });

  it('leaves time to walk away', () => {
    const sim = field(), rig = put(sim, 0, 'karst', 14.5, 26), foe = put(sim, 1, 'theis', 22, 26);
    cast(sim, rig, 22, 26);
    until(sim, 'skill');
    sim.issue({ c: 'move', player: 1, units: [foe.id], x: at(24), y: at(28.6) });
    expect(until(sim, 'erupt').hits).toBe(0);
  });

  it('keeps whoever is in the air from acting, makes hits count for more, and puts them down again', () => {
    const sim = field(), rig = put(sim, 0, 'karst', 16, 26), foe = put(sim, 1, 'mesh', 21, 26);
    cast(sim, rig, 21, 26);
    until(sim, 'erupt');
    const before = foe.hp, x = foe.x;
    applyDamage(sim, foe, 20, 'siege', 0, 0);
    expect(before - foe.hp).toBeCloseTo(20 * AIRBORNE.bonus * ARMOR_MATRIX.siege.heavy, 5);
    sim.issue({ c: 'move', player: 1, units: [foe.id], x: at(24), y: at(26) });
    for (let i = 0; i < 12; i++) sim.step();
    expect(foe.moving).toBe(false);
    expect(until(sim, 'land').id).toBe(foe.id);
    // Thrown a little, then under its own power.
    expect(Math.hypot(foe.x - x, foe.y - at(26))).toBeLessThanOrEqual(AIRBORNE.reach[1] * TILE + 1);
    const landed = foe.x;
    for (let i = 0; i < 36; i++) sim.step();
    expect(foe.x).toBeGreaterThan(landed);
  });

  it('throws a lurker out of the ground', () => {
    const sim = field('stochastics'), rig = put(sim, 0, 'karst', 16, 26), foe = sim.spawnUnit(1, 'lurker', at(23), at(26));
    sim.issue({ c: 'toggleMode', player: 1, units: [foe.id] });
    for (let i = 0; i < 60; i++) sim.step();
    expect(foe.mode).toBe('burrowed');
    cast(sim, rig, 23, 26);
    until(sim, 'erupt');
    expect(foe.mode).toBe('normal');
    expect(sim.canSee(0, foe)).toBe(true);
  });

  it('breaks out in front of an enemy wall', () => {
    const sim = field('analyticals'), rig = put(sim, 0, 'karst', 16, 26), mage = put(sim, 1, 'mirror', 23, 26);
    mage.energy = 200;
    sim.issue({ c: 'cast', player: 1, units: [mage.id], x: at(20), y: at(26) });
    until(sim, 'wall');
    cast(sim, rig, 23, 26);
    expect(until(sim, 'erupt').x).toBeLessThan(at(21));
    expect(mage.air).toBe(0);
  });

  it('is sent by one rig per click, and by the next one after that', () => {
    const sim = field(), rigs = [put(sim, 0, 'karst', 16, 25), put(sim, 0, 'karst', 16, 27)], ids = rigs.map((u) => u.id);
    for (let i = 0; i < 2; i++) { sim.issue({ c: 'skill', player: 0, units: ids, x: at(21), y: at(26) }); until(sim, 'skill'); }
    expect(rigs.every((u) => u.abilityCd > 0)).toBe(true);
    sim.issue({ c: 'skill', player: 0, units: ids, x: at(21), y: at(26) });
    expect(until(sim, 'notice').code).toBe('onCooldown');
  });
});

it('every unit with a skill names a paper with a DOI', () => {
  for (const d of Object.values(UNITS)) if (d.skill) { expect(d.research?.doi, d.id).toMatch(/^10\.\d{4,}\//); expect(d.research!.cite).toMatch(/\(20\d\d\)/); }
});
