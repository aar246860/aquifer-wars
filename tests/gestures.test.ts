import { describe, expect, it } from 'vitest';
import { WORLD_H, WORLD_W } from '../src/engine/constants';
import { Camera } from '../src/ui/camera';
import { densest, layoutFor } from '../src/ui/touch/device';
import { Gestures, HOLD, REST, SLOP, TWICE, type Grip, type Ground } from '../src/ui/touch/gestures';

/** Writes down what the ground is told. */
function hand(grip: Grip = 'ground', asks = false): { g: Gestures; said: string[]; only: (k: string) => string[] } {
  const said: string[] = [], n = Math.round, tell = (k: string) => (...a: unknown[]): void => { said.push([k, ...a.map((v) => (typeof v === 'number' ? n(v * 100) / 100 : v))].join(' ')); };
  const ground: Ground = { grip: () => grip, blind: (x) => x < 5, still: tell('still'), missed: () => undefined, tap: tell('tap'), hold: (x, y) => { tell('hold')(x, y); return asks; }, unhold: tell('unhold'), pan: tell('pan'), fling: tell('fling'), pinch: tell('pinch'), box: tell('box'), carry: tell('carry'), drop: tell('drop') };
  return { g: new Gestures(ground), said, only: (k) => said.filter((s) => s.split(' ')[0] === k) };
}

describe('fingers on the ground', () => {
  it('a finger that trembles taps where it came down, and moves nothing', () => {
    const { g, only } = hand();
    g.down(1, 100, 100, 0); g.move(1, 100 + SLOP - 1, 100, 30); g.up(1, 104, 103, 80);
    expect(only('tap')).toEqual(['tap 100 100 false']);
    expect(only('pan')).toEqual([]);
  });
  it('two quick taps in one place are a double one, a third begins anew', () => {
    const { g, only } = hand();
    for (const at of [0, TWICE - 100, TWICE]) { g.down(1, 50, 50, at); g.up(1, 50, 50, at + 20); }
    expect(only('tap')).toEqual(['tap 50 50 false', 'tap 50 50 true', 'tap 50 50 false']);
  });
  it('a drag takes the ground along and throws it, but not after a rest', () => {
    const { g, only } = hand();
    g.down(1, 0, 0, 0);
    for (let i = 1; i <= 5; i++) g.move(1, i * 20, 0, i * 16);
    g.up(1, 100, 0, 84);
    expect(only('tap')).toEqual([]);
    expect(only('pan').reduce((s, p) => s + Number(p.split(' ')[1]), 0)).toBe(100);
    expect(Number(only('fling')[0].split(' ')[1])).toBeGreaterThan(600);
    g.down(1, 0, 0, 1000); g.move(1, 60, 0, 1016); g.up(1, 60, 0, 1400);
    expect(only('fling')[1]).toBe('fling 0 0');
  });
  it('two fingers zoom around their middle and never end in a tap or an order', () => {
    const { g, said, only } = hand();
    g.down(1, 100, 100, 0); g.down(2, 200, 100, 10);
    g.move(1, 50, 100, 30); g.move(2, 250, 100, 30);
    expect(only('pinch').reduce((k, p) => k * Number(p.split(' ')[1]), 1)).toBeCloseTo(2, 1);
    g.up(2, 250, 100, 60); g.up(1, 50, 100, 70);
    expect(only('tap')).toEqual([]);
    expect(g.busy).toBe(false);
    // Neither do two that only touch it, nor a third.
    said.length = 0;
    g.down(1, 100, 100, 500); g.down(2, 200, 100, 505); g.down(3, 300, 300, 507); g.up(1, 100, 100, 520); g.up(3, 300, 300, 521); g.up(2, 200, 100, 525);
    expect(only('tap')).toEqual([]);
  });
  it('a second finger breaks off a box; whatever is carried stays where it is', () => {
    const box = hand('box');
    box.g.down(1, 0, 0, 0); box.g.move(1, 80, 80, 20); box.g.down(2, 200, 0, 30); box.g.up(1, 80, 80, 40); box.g.up(2, 200, 0, 50);
    expect(box.only('drop')).toHaveLength(1);
    expect(box.only('box').some((s) => s.endsWith('true'))).toBe(false);
    const site = hand('site');
    site.g.down(1, 0, 0, 0); site.g.move(1, 30, 10, 20); site.g.up(1, 30, 10, 40);
    expect(site.only('carry')).toEqual(['carry 30 10 30 10 false', 'carry 0 0 30 10 false', 'carry 0 0 30 10 true']);
    expect(site.only('tap')).toEqual([]);
  });
  it('a finger that rests asks, and gives no order any more where there was an answer', () => {
    const yes = hand('ground', true);
    yes.g.down(1, 10, 10, 0); yes.g.tick(HOLD - 1); expect(yes.only('hold')).toEqual([]);
    yes.g.tick(HOLD + 1); yes.g.tick(HOLD + 20); yes.g.up(1, 10, 10, HOLD + 40);
    expect([yes.only('hold').length, yes.only('unhold').length, yes.only('tap').length]).toEqual([1, 1, 0]);
    const no = hand();
    no.g.down(1, 10, 10, 0); no.g.tick(HOLD + 1); no.g.up(1, 10, 10, HOLD + 40);
    expect(no.only('tap')).toHaveLength(1);
    // Whoever only rests there orders nothing.
    no.g.down(1, 10, 10, 5000); no.g.tick(5000 + HOLD + 1); no.g.up(1, 10, 10, 5000 + REST + 1);
    expect(no.only('tap')).toHaveLength(1);
  });
  it('beside a button or at the edge a finger moves the ground and orders nothing', () => {
    const { g, only } = hand('ground', true);
    g.down(1, 2, 50, 0); g.up(1, 2, 50, 40);
    g.down(1, 2, 50, 1000); g.tick(1000 + HOLD + 1); g.up(1, 2, 50, 1000 + HOLD + 20);
    expect([only('tap'), only('hold')]).toEqual([[], []]);
    g.down(1, 2, 50, 3000); g.move(1, 60, 50, 3020); g.up(1, 60, 50, 3040);
    expect(only('pan')).toContain('pan 58 0');
  });
  it('what the system takes away does not happen', () => {
    const { g, only } = hand('box');
    g.down(1, 0, 0, 0); g.move(1, 50, 50, 20); g.cancel(); g.up(1, 60, 60, 40);
    expect(only('drop')).toHaveLength(1);
    expect(only('box').some((s) => s.endsWith('true'))).toBe(false);
    expect(g.busy).toBe(false);
  });
});

describe('the camera in the hand', () => {
  const phone = (): Camera => { const c = new Camera(); c.inHand = true; c.resize(844, 390, 3); return c; };
  const settle = (c: Camera): void => { for (let i = 0; i < 240; i++) c.update(1 / 60, 0, 0); };
  it('keeps the ground between two fingers under them', () => {
    const c = phone(); c.centerOn(1000, 700);
    const at = c.toWorld(300, 120);
    for (let i = 0; i < 12; i++) c.pinch(1.06, 300, 120);
    expect(c.toWorld(300, 120).x).toBeCloseTo(at.x, 6);
    expect(c.toWorld(300, 120).y).toBeCloseTo(at.y, 6);
  });
  it('gives way beyond the edge, less and less, and comes back', () => {
    const c = phone(); c.centerOn(0, 0);
    c.pull(-100, 0, true);
    const once = -c.left * c.zoom;
    c.pull(-400, 0, true);
    const far = -c.left * c.zoom;
    expect(once).toBeGreaterThan(10); expect(far).toBeGreaterThan(once); expect(far).toBeLessThan(45);
    c.letGo(-2000, 0); settle(c);
    expect(c.left).toBeCloseTo(0, 6);
  });
  it('glides on after a throw and stops', () => {
    const c = phone(); c.centerOn(1000, 700);
    const { left } = c;
    c.pull(5, 0, true); c.letGo(800, 0); settle(c);
    const there = c.left;
    expect((there - left) * c.zoom).toBeGreaterThan(80); expect((there - left) * c.zoom).toBeLessThan(400);
    settle(c); expect(c.left).toBe(there);
  });
  it('brings the edges of the map out from under the buttons, and centres on what is left', () => {
    const c = phone(); c.centerOn(1000, 700); c.cover(68, 42, 172, 66);
    expect(c.toWorld((844 + 68 - 172) / 2, (390 + 42 - 66) / 2).x).toBeCloseTo(1000, 6);
    c.centerOn(-999, -999); expect(c.toWorld(68, 42)).toEqual({ x: expect.closeTo(0, 6), y: expect.closeTo(0, 6) });
    c.centerOn(9999, 9999); expect(c.toWorld(844 - 172, 390 - 66)).toEqual({ x: expect.closeTo(WORLD_W, 6), y: expect.closeTo(WORLD_H, 6) });
  });
});

describe('layouts', () => {
  it('belong to the hand first and to the window second', () => {
    for (const [w, h] of [[1440, 900], [1920, 1080], [844, 390], [390, 844]]) expect(layoutFor(false, w, h)).toBe('desk');
    for (const [w, h] of [[844, 390], [915, 412], [667, 375], [932, 430]]) expect(layoutFor(true, w, h)).toBe('phone');
    for (const [w, h] of [[1180, 820], [1024, 768], [820, 1180], [768, 1024]]) expect(layoutFor(true, w, h)).toBe('tablet');
    for (const [w, h] of [[390, 844], [430, 932]]) expect(layoutFor(true, w, h)).toBe('upright');
  });
  it('a light picture has at most one and a half pixels, a full one two', () => {
    expect([densest(true, 'phone'), densest(true, 'tablet'), densest(false, 'phone'), densest(false, 'desk')]).toEqual([1.5, 1.25, 2, 2]);
  });
});
