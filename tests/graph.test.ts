import { describe, expect, it } from 'vitest';
import { GRAPH, REFLECT, UNITS, type FactionId, type UnitType } from '../src/data';
import { applyDamage } from '../src/engine/combat';
import { TILE } from '../src/engine/constants';
import { Sim } from '../src/engine/sim';
import { linked } from '../src/engine/skills';
import type { SimEvent, Unit } from '../src/engine/types';

const at = (t: number): number => t * TILE;
const field = (own: FactionId = 'agents', foe: FactionId = 'numerics'): Sim => { const sim = new Sim({ seed: 5, factions: [own, foe] }); sim.fog[0].reveal(at(21), at(26), 18); return sim; };
const put = (sim: Sim, owner: 0 | 1, type: UnitType, x: number, y: number): Unit => { const u = sim.spawnUnit(owner, type, at(x), at(y)); sim.issue({ c: 'hold', player: owner, units: [u.id] }); return u; };
/** A target that shoots nobody. */
const idle = (sim: Sim, x: number, y: number): Unit => { const u = put(sim, 1, 'upwind', x, y); u.cooldown = 1e6; return u; };
const until = <E extends SimEvent['e']>(sim: Sim, e: E, most = 200): Extract<SimEvent, { e: E }> => { for (let i = 0; i < most; i++) { sim.step(); const hit = sim.events.find((ev) => ev.e === e); if (hit) return hit as Extract<SimEvent, { e: E }>; } throw new Error(`no ${e}`); };
/** Only the mark is of interest here: the node itself does not shoot. */
const mark = (sim: Sim, u: Unit, x: number, y: number): void => { u.cooldown = 1e6; sim.issue({ c: 'skill', player: 0, units: [u.id], x: at(x), y: at(y) }); };

describe('arc', () => {
  it('jumps on to the next one, weaker each time, four at most', () => {
    const sim = field(), node = put(sim, 0, 'graph', 17, 26), row = [0, 1, 2, 3, 4].map((i) => idle(sim, 21 + i * 1.4, 26));
    const ev = until(sim, 'arc');
    expect(ev.id).toBe(node.id);
    expect(ev.to.map((p) => p.id)).toEqual(row.slice(0, 4).map((u) => u.id));
    const lost = row.map((u) => u.maxHp - u.hp);
    expect(lost[0]).toBeGreaterThan(lost[1]);
    expect(lost[1]).toBeGreaterThan(lost[2]);
    expect(lost[2]).toBeGreaterThan(lost[3]);
    expect(lost[4]).toBe(0);
  });

  it('cannot cross a gap', () => {
    const sim = field(), reach = UNITS.graph.weapon!.chain!.reach;
    put(sim, 0, 'graph', 17, 26);
    const near = idle(sim, 21, 26), far = idle(sim, 21 + reach + 1.2, 26);
    expect(until(sim, 'arc').to.map((p) => p.id)).toEqual([near.id]);
    expect(far.hp).toBe(far.maxHp);
  });
});

describe('chain mark', () => {
  it('waits for the bearer to fall, then hits its neighbours and lives on in them', () => {
    const sim = field(), node = put(sim, 0, 'graph', 14.5, 26), first = idle(sim, 21, 26), next = [idle(sim, 22.4, 26), idle(sim, 21, 27.4)], far = idle(sim, 27, 26);
    mark(sim, node, 21, 26);
    until(sim, 'mark');
    expect(first.mark).toMatchObject({ owner: 0, gen: 0 });
    for (let i = 0; i < 20; i++) sim.step();
    expect(next.every((u) => u.hp === u.maxHp && !u.mark)).toBe(true);
    applyDamage(sim, first, 1e4, 'normal', node.id, 0);
    const shown = linked(sim, 0, first.x, first.y, first.id).map((u) => u.id), ev = until(sim, 'chain');
    expect(ev.to.map((p) => p.id)).toEqual(shown);
    expect(shown.sort()).toEqual(next.map((u) => u.id).sort());
    expect(next.every((u) => u.hp < u.maxHp && u.mark?.gen === 1)).toBe(true);
    expect(far.hp).toBe(far.maxHp);
  });

  it('dies out after a few links, however large the crowd', () => {
    const sim = field(), node = put(sim, 0, 'graph', 14.5, 26);
    for (let i = 0; i < 30; i++) idle(sim, 21 + (i % 6) * 0.9, 24 + Math.floor(i / 6) * 0.9).hp = 1;
    mark(sim, node, 21, 24);
    until(sim, 'mark');
    applyDamage(sim, [...sim.units.values()].find((u) => u.mark)!, 1e4, 'normal', node.id, 0);
    let deepest = 0, bursts = 0;
    for (let i = 0; i < 24 * 6; i++) { sim.step(); for (const e of sim.events) if (e.e === 'chain') { bursts++; deepest = Math.max(deepest, e.gen); } }
    expect(bursts).toBeGreaterThan(2);
    expect(deepest).toBeLessThanOrEqual(GRAPH.depth);
  });

  it('runs out if nobody falls', () => {
    const sim = field(), node = put(sim, 0, 'graph', 14.5, 26), foe = idle(sim, 21, 26);
    mark(sim, node, 21, 26);
    until(sim, 'mark');
    for (let i = 0; i <= GRAPH.lasts * 24 + 1; i++) sim.step();
    expect(foe.dead).toBe(false);
    expect(foe.mark).toBeNull();
  });

  it('keeps the skill if there is nobody to mark', () => {
    const sim = field(), node = put(sim, 0, 'graph', 14.5, 26);
    mark(sim, node, 18, 26);
    const ev = until(sim, 'notice');
    expect(ev.code).toBe('noTarget');
    expect(node.abilityCd).toBe(0);
  });
});

describe('mirror wall', () => {
  it('stops an arc and sends part of it back', () => {
    const sim = field('analyticals', 'agents'), node = put(sim, 1, 'graph', 23.5, 26), mage = put(sim, 0, 'mirror', 17, 26);
    node.cooldown = 1e6;
    mage.energy = 200;
    sim.issue({ c: 'cast', player: 0, units: [mage.id], x: at(20), y: at(26) });
    until(sim, 'wall');
    put(sim, 0, 'theis', 18.6, 26);
    const hp = node.hp;
    node.cooldown = 0;
    const ev = until(sim, 'reflect');
    expect(ev.id).toBe(node.id);
    expect(hp - node.hp).toBeGreaterThanOrEqual(UNITS.graph.weapon!.damage * REFLECT * 0.5);
  });
});

it('the same orders give the same match', () => {
  const run = (): string => {
    const sim = field(), node = put(sim, 0, 'graph', 15, 26);
    for (let i = 0; i < 12; i++) put(sim, 1, 'upwind', 21 + (i % 4), 24.5 + Math.floor(i / 4));
    mark(sim, node, 21, 25);
    node.cooldown = 0;
    for (let i = 0; i < 600; i++) sim.step();
    return sim.fingerprint();
  };
  expect(run()).toBe(run());
});
