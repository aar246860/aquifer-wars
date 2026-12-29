import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Minds } from '../src/modes/corridor/sim/ai';
import { clash, fillUp, put, redraw, swap } from '../src/modes/corridor/sim/draft';
import { CROWD, HEROES, MINION0, SIDE, STEP, STONE0, stoneAt, UNITS } from '../src/modes/corridor/sim/field';
import { cardAt, HERO_IDS, OPENS, ROSTER, WHO } from '../src/modes/corridor/sim/roster';
import { KIND } from '../src/modes/corridor/sim/units';
import { World } from '../src/modes/corridor/sim/world';
import { COMMON_SAID, HEROES_SAID } from '../src/modes/corridor/words';

const PICKS = [WHO.eos, WHO.zhou, WHO.lin, WHO.null, WHO.pinn, WHO.mist];
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
/** A computer plays all six. */
function play(seed: number, picks = PICKS, until = 900, look: (w: World) => void = () => undefined): World {
  const w = new World(seed, picks), m = new Minds(w, -1, [0.8, 0.8]);
  while (w.winner < 0 && w.t < until) { m.step(); w.step(); look(w); }
  return w;
}

describe('corridor: a match', () => {
  it('ends by itself in the time it promises, with never more on the field than agreed', () => {
    let most = 0;
    const w = play(11, PICKS, 900, (v) => {
      for (const from of [MINION0, MINION0 + CROWD]) { let n = 0; for (let i = from; i < from + CROWD; i++) if (v.units[i].live) n++; most = Math.max(most, n); }
      for (const u of v.units) if (!Number.isFinite(u.x + u.y + u.hp)) throw new Error(`unit ${u.id} is lost at ${v.t}`);
    });
    expect(w.winner).toBeGreaterThanOrEqual(0); expect(w.t).toBeGreaterThan(180); expect(w.t).toBeLessThan(540);
    expect(most).toBeGreaterThan(4); expect(most).toBeLessThanOrEqual(CROWD); expect(w.units.length).toBe(UNITS); expect(UNITS).toBe(HEROES + 2 * CROWD + 6);
  });
  it('goes the same way with the same seed', () => {
    const of = (w: World): number[] => [w.t, w.winner, ...w.score, ...w.units.slice(0, HEROES).flatMap((u) => [u.x, u.y, u.dealt])];
    expect(of(play(5, PICKS, 120))).toEqual(of(play(5, PICKS, 120))); expect(of(play(5, PICKS, 120))).not.toEqual(of(play(6, PICKS, 120)));
  });
  it('creates no objects while it runs: every unit, shot and place is the one it began with', () => {
    const w = new World(3, PICKS), m = new Minds(w, -1, [0.8, 0.8]), before = [...w.units, ...w.shots, ...w.zones];
    for (let i = 0; i < 60 * 60; i++) { m.step(); w.step(); }
    const after = [...w.units, ...w.shots, ...w.zones]; expect(after.length).toBe(before.length); expect(after.every((o, i) => o === before[i])).toBe(true);
  });
});

describe('corridor: towers', () => {
  it('shoot at the small ones first, and at a hero as soon as it hurts a hero of theirs', () => {
    const w = new World(1, PICKS), at = stoneAt(1, 2), tower = w.units[STONE0 + 5], [me] = w.units, foe = w.units[SIDE], small = w.units[MINION0];
    expect(tower.kind).toBe(KIND.tower);
    const stand = (): void => { for (const u of w.units) { if (u.kind === KIND.hero && u !== me && u !== foe) { u.x = u.px = u.team ? 1900 : 150; } u.mx = u.my = 0; } me.x = at.x - 120; me.y = at.y + 40; foe.x = at.x - 20; foe.y = at.y + 60; me.hp = me.max; foe.hp = foe.max; small.x = at.x - 100; small.y = at.y - 30; small.hp = small.max; };
    small.live = true; small.kind = KIND.blade; small.team = 0; small.max = small.hp = 5000; small.r = 14;
    for (let i = 0; i < 40; i++) { stand(); me.sin = 9; w.step(); }
    expect(tower.lock).toBe(small.id);
    w.hurt(foe, me, 10, -1); stand();
    for (let i = 0; i < 20; i++) { stand(); w.step(); }
    expect(tower.lock).toBe(me.id);
  });
});

describe('corridor: heroes', () => {
  it('have four skills, a role and words for everything', () => {
    expect(HERO_IDS.length).toBe(10); expect(ROSTER.map((h) => h.id)).toEqual([...HERO_IDS]);
    for (const h of ROSTER) { const said = HEROES_SAID[h.id]; expect(h.skills.length).toBe(4); expect([said.name, said.office, said.line, ...said.passive, ...said.skills.flat(), ...said.cards.flat()].every((x) => x.length > 0)).toBe(true); }
    expect(Object.keys(COMMON_SAID).length).toBe(8);
  });
  it('differ in what their skills do', () => {
    const kind = ROSTER.map((h) => h.skills.map((s) => `${s.aim}/${s.use}`).join(' ')); expect(new Set(kind).size).toBe(ROSTER.length);
  });
  it('choose a card at every second level, and have their last skill from the third on', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter(cardAt)).toEqual([3, 5, 7, 9, 11]);
    const w = new World(1, PICKS), [h] = w.units; expect(w.ready(h, 3)).toBe(false);
    while (h.level < OPENS) w.learn(h, 50);
    expect(w.ready(h, 3)).toBe(true); expect(h.due).toBe(1);
  });
});

describe('corridor: teams', () => {
  const roll = (seed: number) => (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const shut = new Set([WHO.shen]), empty = [-1, -1, -1, -1, -1, -1];
  const clean = (six: readonly number[]): boolean => six.every((a, i) => a >= 0 && six.every((b, j) => i === j || !clash(a, b)));
  it('are six different heroes, and nobody who is still to be kept secret', () => {
    for (let s = 1; s < 300; s++) { const six = fillUp(empty, roll(s), shut); expect(clean(six)).toBe(true); expect(six).not.toContain(WHO.shen); for (const from of [0, SIDE]) expect(six.slice(from, from + SIDE).some((h) => ROSTER[h].reach < 100)).toBe(true); }
  });
  it('never have the two on the field who cannot meet', () => {
    expect(clash(WHO.mist, WHO.shen)).toBe(true);
    for (let s = 1; s < 300; s++) expect(clean(fillUp(empty, roll(s), new Set()))).toBe(true);
    const six = fillUp(put([WHO.eos, WHO.mist, WHO.zhou, WHO.lin, WHO.mesh, WHO.tide], 0, WHO.shen), roll(4), new Set()); expect(six[0]).toBe(WHO.shen); expect(clean(six)).toBe(true);
  });
  it('can be drawn again and swapped', () => {
    const six = fillUp(empty, roll(9), shut), again = redraw(six, roll(2), shut, new Set([six[0]])); expect(again[0]).not.toBe(six[0]); expect(again.slice(1)).toEqual(six.slice(1)); expect(clean(again)).toBe(true);
    const other = swap(six, 2); expect([other[0], other[2]]).toEqual([six[2], six[0]]);
  });
});

describe('corridor: its walls', () => {
  const own = files('src/modes/corridor');
  it('asks nothing of the simulation of the standard game but the size of its painted ground', () => {
    const asked = own.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/from '([^']*\/(?:engine|ai|map)\/[^']*)'/g)].map((m) => [f.split(/[\\/]/).at(-2), m[1]]));
    expect(asked.every(([dir, from]) => dir === 'gl' && from === '../../../engine/constants')).toBe(true);
  });
  it('is not known to the simulation of the standard game', () => {
    for (const f of [...files('src/engine'), ...files('src/ai'), ...files('src/data'), ...files('src/map')]) expect(readFileSync(f, 'utf8'), f).not.toMatch(/corridor/i);
  });
  it('gives the secret of the campaign away only once it is known', () => {
    const kept = readFileSync('src/modes/corridor/ui/kept.ts', 'utf8'); expect(kept).toContain("won.includes('unsteady')");
    expect(STEP).toBeCloseTo(1 / 60);
  });
});

describe('corridor: skills do what they say', () => {
  /** Two heroes alone in the open, `far` px apart; nobody strikes. */
  const two = (a: number, b: number, far: number): { w: World; me: World['units'][number]; foe: World['units'][number]; mate: World['units'][number]; run: (s: number) => void } => {
    const others = HERO_IDS.map((_, i) => i).filter((i) => i !== a && i !== b && i !== WHO.shen), w = new World(5, [a, others[0], others[1], b, others[2], others[3]]), [me, mate] = w.units, foe = w.units[SIDE];
    for (const u of w.units.slice(0, HEROES)) { u.free = false; if (u !== me && u !== foe) u.x = u.px = 130; }
    Object.assign(w, { wave: 1e9 }); w.spring.fill(1e9); me.x = me.px = 1000; foe.x = foe.px = 1000 + far; me.y = me.py = foe.y = foe.py = 800; me.energy = 100;
    return { w, me, foe, mate, run: (s) => { for (let i = 0; i < s * 60; i++) w.step(); } };
  };
  it('the cable of Korr brings its target right up to him', () => {
    const { w, me, foe, run } = two(WHO.zhou, WHO.lin, 260); w.ask(me, 0, foe.x, foe.y); run(1.2);
    expect(foe.x - me.x).toBeLessThan(me.r + foe.r + 30); expect(foe.x).toBeGreaterThan(me.x);
  });
  it('the wave of the delay unit comes back with whoever it meets', () => {
    const at = (card: number): number => { const { w, me, foe, run } = two(WHO.tide, WHO.zhou, 150); me.cards[0] = card; w.ask(me, 0, foe.x, foe.y); run(2.2); return foe.x - me.x; };
    expect(at(0)).toBeGreaterThan(190); expect(at(1)).toBeLessThan(at(0) - 40);
  });
  it('relief makes help from others larger as well', () => {
    const healed = (cards: number): number => { const { w, me } = two(WHO.zhou, WHO.lin, 400); me.cards[4 + 7] = cards; w.measure(me); me.hp = 100; w.heal(me, 50, w.units[1]); return me.hp - 100; };
    expect(healed(0)).toBeCloseTo(50); expect(healed(1)).toBeCloseTo(60);
  });
  it('a skill that is broken off costs no energy', () => {
    const { w, me, foe, run } = two(WHO.lin, WHO.zhou, 300); w.ask(me, 0, foe.x, foe.y); run(0.1); expect(me.slot).toBe(0); expect(me.energy).toBeLessThan(90);
    w.fx.clear(foe, 0); w.fx.stun = 0.5; w.strike(w.fx, me, foe.x, foe.y); expect(me.slot).toBe(-1); expect(me.energy).toBeGreaterThan(98);
  });
});
