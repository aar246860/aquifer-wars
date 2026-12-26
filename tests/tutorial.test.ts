import { describe, expect, it } from 'vitest';
import { AQUIFER, DARCY, SHIELD, UNITS } from '../src/data';
import { TICK_RATE } from '../src/engine/constants';
import type { Command, Unit } from '../src/engine/types';
import { CHAPTER_COUNT, LOW_HEAD, Lesson, type Hands } from '../src/ui/tutorial';

const IDLE: Hands = { selection: new Set(), aiming: false };
const done = (l: Lesson): number => l.view().steps.filter((s) => s.state === 'done').length;
const mine = (l: Lesson, type: Unit['type']): Unit[] => [...l.sim.units.values()].filter((u) => u.owner === 0 && u.type === type);
/** Runs until something has happened, and tells after how many seconds. */
function until(l: Lesson, what: () => boolean, limit: number, hands = IDLE): number {
  for (let i = 0; i <= limit * TICK_RATE; i++) {
    if (what()) return i / TICK_RATE;
    l.sim.step();
    l.observe(hands);
  }
  throw new Error(`nothing within ${limit} s: ${JSON.stringify(l.view())}`);
}
const order = (l: Lesson, units: Unit[], c: { c: 'move' | 'gather' | 'attack' } & Partial<{ x: number; y: number; target: number }>): void => l.sim.issue({ player: 0, units: units.map((u) => u.id), ...c } as Command);
const wellAt = (l: Lesson): number => { const m = l.mark()!; return l.sim.wells.find((w) => w.x === m.x && w.y === m.y)!.id; };

describe('lesson', () => {
  it.each([0, 1, 2, 3])('chapter %i does not pass by itself, nor is it lost while nobody touches it', (n) => {
    const l = new Lesson(n);
    until(l, () => l.sim.tick > 60 * TICK_RATE, 62);
    expect(done(l)).toBe(0);
    expect(l.view().state).toBe('running');
  });

  it('wells: the load falls within 45 s and the head is back within 15 s of spreading out', () => {
    const l = new Lesson(0), workers = mine(l, 'probe');
    until(l, () => done(l) === 1, 1, { selection: new Set(workers.map((u) => u.id)), aiming: false });
    order(l, workers, { c: 'gather', target: wellAt(l) });
    until(l, () => done(l) === 2, 5);
    expect(l.view().live).toContain('每趟 8 數據');
    expect(until(l, () => done(l) === 3, 45)).toBeGreaterThan(15);
    expect(l.view().live).toContain('每趟 7 數據');
    // Going on like this does not pass: the player has to act.
    until(l, () => l.sim.tick % (20 * TICK_RATE) === 0, 21);
    expect(l.view().state).toBe('running');
    order(l, workers.slice(0, 2), { c: 'gather', target: wellAt(l) });
    until(l, () => l.view().state === 'passed', 25);
  });

  it('economy: tower, barracks, compute, and the first soldier, in under two minutes; nobody walks to the tower by himself', () => {
    const l = new Lesson(1), crew = mine(l, 'probe'), build = (u: Unit, type: 'analyticExtractor' | 'darcy', w: number): void => { const m = l.mark()!; l.sim.issue({ c: 'build', player: 0, units: [u.id], type, tx: Math.round(m.x / 32 - w / 2), ty: Math.round(m.y / 32 - w / 2) }); };
    expect(l.glow).toEqual(['build', 'build-analyticExtractor']);
    build(crew[3], 'analyticExtractor', 2);
    until(l, () => done(l) === 1, 10);
    build(crew[4], 'darcy', 3);
    until(l, () => done(l) === 2, 15);
    until(l, () => l.view().live === '算力 0/25', 20);
    until(l, () => l.sim.tick % (10 * TICK_RATE) === 0, 11);
    expect([done(l), l.sim.players[0].compute]).toEqual([2, 0]);
    order(l, crew.slice(3), { c: 'gather', target: [...l.sim.resources.values()].find((r) => r.res === 'compute' && r.extractor)!.id });
    until(l, () => done(l) === 3, 40);
    const camp = (): { id: number; done: boolean } => [...l.sim.buildings.values()].find((b) => b.type === 'darcy')!;
    until(l, () => camp().done, 40);
    l.sim.issue({ c: 'train', player: 0, building: camp().id, type: 'theis' });
    until(l, () => l.view().state === 'passed', 25);
    expect(l.sim.tick / TICK_RATE).toBeLessThan(120);
  });

  it('ground: the shield cap is 42 on the fault and 60 beside it; only the ram on its mesh counts', () => {
    const l = new Lesson(2), squad = mine(l, 'theis'), rams = [...l.sim.units.values()].filter((u) => u.type === 'mesh');
    const go = (): void => { const m = l.mark()!; order(l, squad, { c: 'move', x: m.x, y: m.y }); };
    go();
    until(l, () => done(l) === 1, 15);
    for (const u of squad) expect(l.sim.shieldCap(u)).toBeCloseTo(42, 9);
    go();
    until(l, () => done(l) === 2, 15);
    for (const u of squad) expect(l.sim.shieldCap(u)).toBe(60);
    const [dug, loose] = [rams.find((u) => u.mode === 'siege')!, rams.find((u) => u.mode === 'normal')!];
    for (const u of rams) expect(l.sim.canSee(0, u)).toBe(true);
    l.observe({ selection: new Set([loose.id]), aiming: false });
    expect(done(l)).toBe(2);
    l.observe({ selection: new Set([dug.id]), aiming: false });
    expect(done(l)).toBe(3);
    // Standing about, the squad does not do the last step for the player, and nobody shoots at it.
    until(l, () => l.sim.tick % (15 * TICK_RATE) === 0, 16);
    expect(rams.map((u) => u.hp)).toEqual(rams.map((u) => u.maxHp));
    order(l, squad, { c: 'attack', target: dug.id });
    until(l, () => l.view().state === 'passed', 30);
    expect(squad.every((u) => !u.dead && u.hp === u.maxHp)).toBe(true);
  });

  it.each([[null, 'failed'], [0.5, 'finished'], [2, 'finished'], [6, 'finished']] as const)('ace: launched %s s after the attack begins, the chapter is %s', (after, state) => {
    const l = new Lesson(3);
    until(l, () => done(l) === 1, 1, { selection: new Set(), aiming: true });
    if (after !== null) {
      const from = l.sim.tick;
      until(l, () => l.sim.tick - from >= after * TICK_RATE, 10);
      const m = l.mark()!;
      l.sim.issue({ c: 'ultimate', player: 0, x: m.x, y: m.y });
    }
    until(l, () => l.view().state !== 'running', 40);
    expect(l.view().state).toBe(state);
    if (state === 'failed') expect(l.view().why).toContain('陣地失守');
  });

  it('a chapter that is started again is the same scene', () => {
    for (let n = 0; n < CHAPTER_COUNT; n++) {
      const [a, b] = [new Lesson(n), new Lesson(n)];
      for (let i = 0; i < 100; i++) { a.sim.step(); b.sim.step(); }
      expect(a.sim.fingerprint()).toBe(b.sim.fingerprint());
    }
  });

  it('says the numbers that the rules use, and what has been arranged', () => {
    const [a, b, c] = [0, 2, 3].map((n) => new Lesson(n));
    expect(a.view().note).toContain(`初始水位預先調為 ${LOW_HEAD}，正式對局從 ${AQUIFER.full} 開始`);
    expect(LOW_HEAD).toBe(60);
    const m = b.mark()!;
    order(b, mine(b, 'theis'), { c: 'move', x: m.x, y: m.y });
    until(b, () => done(b) === 1, 15);
    expect(b.view().why).toContain(`${SHIELD.faultFactor * 100}%：由 ${UNITS.theis.shield} 降為 ${UNITS.theis.shield * SHIELD.faultFactor}`);
    until(c, () => done(c) === 1, 1, { selection: new Set(), aiming: true });
    expect(c.view().why).toContain(`${DARCY.duration} 秒內，場中我方受到的傷害有 ${DARCY.stored * 100}% 延後結算；站在斷層上只有 ${DARCY.storedOnFault * 100}%`);
  });
});
