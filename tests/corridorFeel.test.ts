import { describe, expect, it } from 'vitest';
import { FEEL, USUAL } from '../src/modes/corridor/feel';
import { Bodies } from '../src/modes/corridor/gl/bodies';
import { drift, Springs, Trauma } from '../src/modes/corridor/gl/motion';
import { HEROES, SIDE, STEP } from '../src/modes/corridor/sim/field';
import { HERO_IDS, WHO } from '../src/modes/corridor/sim/roster';
import { NEWS } from '../src/modes/corridor/sim/units';
import { BLOW, World } from '../src/modes/corridor/sim/world';

type Unit = World['units'][number];
/** Two heroes alone in the open, `far` px apart; nobody strikes. */
function two(a: number, b: number, far: number): { w: World; me: Unit; foe: Unit; third: Unit } {
  const others = HERO_IDS.map((_, i) => i).filter((i) => i !== a && i !== b && i !== WHO.shen), w = new World(5, [a, others[0], others[1], b, others[2], others[3]]), [me, third] = w.units, foe = w.units[SIDE];
  for (const u of w.units.slice(0, HEROES)) { u.free = false; if (u !== me && u !== foe) u.x = u.px = 130; }
  Object.assign(w, { wave: 1e9 }); w.spring.fill(1e9); me.x = me.px = 1000; foe.x = foe.px = 1000 + far; me.y = me.py = foe.y = foe.py = 800; me.energy = 100;
  return { w, me, foe, third };
}
/** Steps until something holds; the number of steps, or -1. */
const until = (w: World, f: () => boolean, most = 600): number => { for (let i = 0; i <= most; i++) { if (f()) return i; w.step(); } return -1; };
const pace = (u: Unit): number => Math.hypot(u.gx, u.gy);

describe('corridor feel: springs', () => {
  it('stay finite and settle, whatever the frame time and the setting', () => {
    for (const dt of [1 / 240, 1 / 60, 1 / 20, 0.25, 2]) for (const f of [0.5, 4, 12, 60]) for (const z of [0.1, 0.5, 1, 3]) for (const r of [-2, 0, 1, 3]) {
      const s = new Springs(1, f, z, r); let most = 0; s.goal[0] = 1;
      for (let t = 0; t < 40; t += dt) { s.run(0, 1, dt); most = Math.max(most, Math.abs(s.y[0])); }
      expect(most, `${dt} ${f} ${z} ${r}`).toBeLessThan(60); expect(s.y[0], `${dt} ${f} ${z} ${r}`).toBeCloseTo(1, 2);
    }
  });
  it('swing past the target below full damping and not above', () => {
    const top = (z: number): number => { const s = new Springs(1, 4, z); let m = 0; s.goal[0] = 1; for (let i = 0; i < 240; i++) { s.run(0, 1, 1 / 60); m = Math.max(m, s.y[0]); } return m; };
    expect(top(0.4)).toBeGreaterThan(1.1); expect(top(1.2)).toBeLessThan(1.001);
  });
});

describe('corridor feel: shaking', () => {
  it('ends exactly where it began, stays small, and never piles up', () => {
    const s = new Trauma(); let most = 0;
    for (let i = 0; i < 400; i++) { if (i < 200) s.add(0.7); s.step(1 / 60, 1); most = Math.max(most, Math.hypot(s.x, s.y)); }
    expect(s.power).toBe(0); expect(s.x).toBe(0); expect(s.y).toBe(0); expect(most).toBeGreaterThan(2); expect(most).toBeLessThan(20);
  });
  it('grows with the square and has no steps in it', () => {
    let jump = 0; for (let t = 0; t < 50; t += 0.01) jump = Math.max(jump, Math.abs(drift(t + 0.01, 1) - drift(t, 1))); expect(jump).toBeLessThan(0.08);
    const of = (power: number): number => { const s = new Trauma(); let sum = 0; for (let i = 0; i < 4000; i++) { s.power = power; s.step(1 / 600, 1); sum += Math.abs(s.x); } return sum; };
    expect(of(0.8) / of(0.4)).toBeGreaterThan(3.6); expect(of(0.8) / of(0.4)).toBeLessThan(4.4);
  });
});

describe('corridor feel: a blow holds only the two whom it concerns', () => {
  it('for two to four steps, and nobody else', () => {
    const { w, me, foe, third } = two(WHO.zhou, WHO.lin, 60); third.x = third.px = 700; third.y = third.py = 800; third.mx = 1; me.want = foe.id;
    // The clock of a unit's pose stands while it is held; the one who strikes begins a new pose with the blow.
    const held = [0, 0]; let still = 0;
    for (let i = 0; i < 30; i++) { const { x } = third, a = me.poseT, b = foe.poseT; w.step(); if (me.poseT === a) held[0]++; if (foe.poseT === b) held[1]++; if (third.x === x) still++; if (foe.hp < foe.max && foe.hold <= 0 && me.hold <= 0) break; }
    for (const n of held) { expect(n).toBeGreaterThanOrEqual(2); expect(n).toBeLessThanOrEqual(4); } expect(still).toBe(0);
  });
  it('and never keeps somebody under a hail of blows from walking', () => {
    const { w, me, foe } = two(WHO.zhou, WHO.lin, 60); foe.max = foe.hp = 1e6; foe.mx = 0.2; let held = 0, row = 0, longest = 0;
    for (let i = 0; i < 600; i++) { w.fx.clear(me, -1); w.fx.damage = 5; w.fx.stop = 1; w.strike(w.fx, foe, me.x, me.y); w.step(); if (foe.hold > 0) { held++; longest = Math.max(longest, ++row); } else row = 0; }
    expect(longest).toBeLessThanOrEqual(4); expect(held / 600).toBeLessThan(0.4);
  });
  it('and not at all when it is switched off', () => {
    const { w, me, foe } = two(WHO.zhou, WHO.lin, 60); w.feel.still = 0; me.want = foe.id; let held = 0; for (let i = 0; i < 120; i++) { w.step(); if (foe.hold > 0) held++; } expect(foe.hp).toBeLessThan(foe.max); expect(held).toBe(0);
  });
});

describe('corridor feel: orders and recovery', () => {
  /** A hero in the recovery after a blow, with `left` seconds of it to go. */
  const recovering = (left: number): ReturnType<typeof two> => {
    const all = two(WHO.zhou, WHO.lin, 60); all.me.want = all.foe.id; expect(until(all.w, () => all.me.after > 0 && all.me.act <= 0 && all.me.hold <= 0)).toBeGreaterThan(0); all.me.want = -1; all.me.after = left; return all;
  };
  it('an order given 120 ms too early goes off in the first step in which it can', () => {
    const { w, me } = recovering(7 * STEP - 0.001); w.ask(me, 1, me.x + 50, me.y, USUAL.keep / 1000);
    const at = until(w, () => me.slot === 1, 30); expect(at).toBe(7);
  });
  it('one given much earlier is dropped, and says so', () => {
    const { w, me } = recovering(0.2); const { news } = w, from = news.n; w.ask(me, 1, me.x + 50, me.y, USUAL.keep / 1000); let lost = 0;
    for (let i = 0; i < 40; i++) { w.step(); expect(me.slot).toBe(-1); }
    const wide = 8, ring = news.data.length / wide; for (let k = from; k < news.n; k++) if (news.data[(k % ring) * wide] === NEWS.lost) lost++;
    expect(lost).toBe(1);
  });
  it('the last moment of a stun counts as well', () => {
    const { w, me } = two(WHO.zhou, WHO.lin, 400); me.stun = 0.1; w.ask(me, 1, me.x + 50, me.y, USUAL.keep / 1000);
    const at = until(w, () => me.slot === 1, 30); expect(at).toBeGreaterThanOrEqual(6); expect(at).toBeLessThanOrEqual(7);
  });
  it('walking ends the recovery at once, but not the blow', () => {
    const { w, me } = recovering(BLOW.after); me.mx = -1; w.step(); expect(me.after).toBe(0); w.step(); expect(me.gx).toBeLessThan(0);
    const b = two(WHO.zhou, WHO.lin, 60); b.me.want = b.foe.id; b.me.mx = 0; expect(until(b.w, () => b.me.swing > 0)).toBeGreaterThanOrEqual(0); b.me.mx = -0.1; const { hp } = b.foe; expect(until(b.w, () => b.foe.hp < hp, 30)).toBeGreaterThan(0);
  });
});

describe('corridor feel: weight', () => {
  it('moves in the first step, is at full speed in 60 to 90 ms, and stands in as short a time', () => {
    const took = [WHO.lin, WHO.zhou].map((who) => {
      const { w, me } = two(who, WHO.mist, 500), x = me.x; me.mx = 1; w.step(); expect(me.x).toBeGreaterThan(x); for (let i = 0; i < 30; i++) w.step(); const full = pace(me);
      me.mx = 0; const stop = until(w, () => pace(me) === 0, 60) * STEP; me.mx = 1; const start = until(w, () => pace(me) >= full * 0.99, 60) * STEP;
      for (const s of [start, stop]) { expect(s).toBeGreaterThanOrEqual(0.06 - 1e-6); expect(s).toBeLessThanOrEqual(0.09); } return start + stop;
    });
    expect(took[1]).toBeGreaterThan(took[0]);
  });
  it('turns round without losing a tenth of a second', () => {
    const { w, me } = two(WHO.lin, WHO.zhou, 500); me.mx = 1; for (let i = 0; i < 30; i++) w.step(); const full = pace(me);
    me.mx = -1; expect(until(w, () => me.gx <= -full * 0.95, 60) * STEP).toBeLessThanOrEqual(0.1);
  });
  it('the match is played with the usual values unless somebody changes them', () => { expect(FEEL).toEqual(USUAL); });
});

describe('corridor feel: a hit by its weight', () => {
  it('a shot holds the one it hits and never the one who shot, however near', () => {
    const { w, me, foe } = two(WHO.lin, WHO.zhou, 60); me.want = foe.id; let mine = 0, theirs = 0;
    for (let i = 0; i < 60; i++) { w.step(); if (me.hold > 0) mine++; if (foe.hold > 0) theirs++; if (foe.hp < foe.max && foe.hold <= 0) break; }
    expect(mine).toBe(0); expect(theirs).toBeGreaterThanOrEqual(1);
  });
  it('lights the body for one picture or two, the harder the whiter', () => {
    const { w, foe } = two(WHO.lin, WHO.zhou, 400); void w; const seen: number[][] = [];
    for (let grade = 0; grade < 4; grade++) { const b = new Bodies(), row: number[] = []; b.struck(0, 0, 0.5, grade); for (let i = 0; i < 4; i++) { b.step(foe, 0, 1 / 60); row.push(b.flash); } seen.push(row); }
    expect(seen).toEqual([[0.6, 0, 0, 0], [1, 0.18, 0, 0], [1, 0.35, 0, 0], [1, 0.8, 0, 0]].map((r) => r.map((x) => expect.closeTo(x, 5))));
  });
  it('a body is coiled as long as its blow is on the way', () => {
    const { foe } = two(WHO.lin, WHO.zhou, 400), b = new Bodies(); b.await(0, 0.42); for (let i = 0; i < 20; i++) b.step(foe, 0, 1 / 60); expect(b.sy).toBeLessThan(0.9);
    b.strike(0, 0, true, 1.5); b.step(foe, 0, 1 / 60); expect(b.ox).toBeGreaterThan(4);
  });
});

describe('corridor feel: a leap', () => {
  const E = 2;
  it('covers its whole way, fast at first and slow at the end', () => {
    const { w, me } = two(WHO.zhou, WHO.lin, 900), from = me.x; w.ask(me, E, me.x + 400, me.y, 0.12); expect(until(w, () => me.dash, 60)).toBeGreaterThan(0); const steps: number[] = [];
    while (me.dash) { const { x } = me; w.step(); steps.push(me.x - x); }
    expect(me.x - from).toBeGreaterThan(194); expect(me.x - from).toBeLessThan(210); expect(steps[1]).toBeGreaterThan(steps[steps.length - 2] * 2);
  });
  it('ends within 20 px of the one it runs over', () => {
    const { w, me, foe } = two(WHO.zhou, WHO.lin, 110); w.ask(me, E, foe.x, foe.y, 0.12); expect(until(w, () => foe.hp < foe.max, 90)).toBeGreaterThan(0); const { x } = me; until(w, () => !me.dash, 90);
    expect(me.x - x).toBeLessThanOrEqual(20.5);
  });
});
