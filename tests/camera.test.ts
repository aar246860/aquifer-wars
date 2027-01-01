import { describe, expect, it } from 'vitest';
import { WORLD_H, WORLD_W } from '../src/engine/constants';
import { Camera, NOTCH, SCROLL_SPEED, edgePush } from '../src/ui/camera';

const view = (w: number, h: number, ratio = 1): Camera => { const c = new Camera(); c.resize(w, h, ratio); return c; };
const settle = (c: Camera): void => { for (let i = 0; i < 60; i++) c.update(1 / 60, 0, 0); };
/** Battlefields of windows from a small laptop to 4K, at 80 % to 150 % zoom of the browser. */
const SIZES = [[1366, 426], [1920, 726], [2560, 1076], [3840, 1786]].flatMap(([w, h]) => [0.8, 1, 1.25, 1.5].map((z) => [Math.round(w / z), Math.round((h + 224) / z) - 224, z] as const));

describe('camera', () => {
  it('never shows anything beyond the map, whatever the window, the zoom and the place', () => {
    for (const [w, h, z] of SIZES) for (const steps of [-20, 0, 20]) for (const [x, y] of [[-900, -900], [1000, 700], [9000, 9000]]) {
      const c = view(w, h, z);
      c.centerOn(x, y);
      c.zoomBy(NOTCH ** steps, w * 0.3, h * 0.8);
      settle(c);
      expect(c.left).toBeGreaterThanOrEqual(-1e-6);
      expect(c.top).toBeGreaterThanOrEqual(-1e-6);
      expect(c.left + c.w).toBeLessThanOrEqual(WORLD_W + 1e-6);
      expect(c.top + c.h).toBeLessThanOrEqual(WORLD_H + 1e-6);
    }
  });

  it('can be scrolled sideways in every one of these windows', () => {
    for (const [w, h, z] of SIZES) expect(WORLD_W - view(w, h, z).w, `${w}x${h}`).toBeGreaterThan(200);
  });

  it('keeps its centre when the window changes, even if it could not show that centre for a while', () => {
    const c = view(1280, 409);
    c.centerOn(300, 260);
    const { left, top } = c;
    c.centerOn(1300, 1000);
    const at = c.toWorld(640, 204.5);
    c.resize(2400, 964, 0.8);
    expect(c.toWorld(1200, 482).x).toBeCloseTo(WORLD_W - 750, 0); // the right edge of the map is in the way
    c.resize(1280, 409, 1);
    expect(c.toWorld(640, 204.5)).toEqual(at);
    c.centerOn(300, 260);
    expect([c.left, c.top]).toEqual([left, top]);
  });

  it('zooms around the pointer: the ground under it stays', () => {
    const c = view(1280, 576);
    c.centerOn(1000, 750);
    const before = c.toWorld(900, 200);
    c.zoomBy(NOTCH ** 2, 900, 200);
    for (let i = 0; i < 30; i++) {
      c.update(1 / 60, 0, 0);
      const now = c.toWorld(900, 200);
      expect(now.x).toBeCloseTo(before.x, 6);
      expect(now.y).toBeCloseTo(before.y, 6);
    }
    expect(c.zoom).toBeCloseTo(NOTCH ** 2, 6);
  });

  it('stops at both ends, and turns round there at once', () => {
    const c = view(1280, 576);
    c.zoomBy(NOTCH ** 30, 0, 0); settle(c);
    expect(c.zoom).toBe(2);
    c.zoomBy(1 / NOTCH, 0, 0); settle(c);
    expect(c.zoom).toBeCloseTo(2 / NOTCH, 6);
    c.zoomBy(NOTCH ** -30, 0, 0); settle(c);
    expect(c.zoom).toBeCloseTo(1280 / WORLD_W, 6);
  });

  it('scrolls the same distance on the screen in every direction, and eases in and out', () => {
    const run = (dx: number, dy: number): number => {
      const c = view(1280, 576); c.centerOn(1000, 750);
      for (let i = 0; i < 30; i++) c.update(1 / 60, 0, 0);
      const { left, top } = c;
      for (let i = 0; i < 20; i++) c.update(1 / 60, dx, dy);
      return Math.hypot(c.left - left, c.top - top);
    };
    expect(run(1, 1)).toBeCloseTo(run(1, 0), 3);
    const c = view(1280, 576); c.centerOn(1000, 750);
    const at = [c.left];
    for (let i = 0; i < 40; i++) { c.update(1 / 60, i < 20 ? 1 : 0, 0); at.push(c.left); }
    const steps = at.slice(1).map((x, i) => x - at[i]);
    expect(steps[0]).toBeLessThan(steps[1]);
    expect(steps[19]).toBeCloseTo(SCROLL_SPEED / 60, 0);
    expect(steps[20]).toBeLessThan(steps[19]);
    expect(steps[20]).toBeGreaterThan(0);
    expect(steps[39]).toBe(0);
  });

  it('is pushed by an edge, harder the closer the pointer comes', () => {
    expect(edgePush(24, 1000, 24)).toBe(0);
    expect(edgePush(20, 1000, 24)).toBeLessThan(0);
    expect(edgePush(0, 1000, 24)).toBe(-1);
    expect(edgePush(990, 1000, 24)).toBeGreaterThan(edgePush(980, 1000, 24));
    expect(edgePush(1015, 1000, 24)).toBe(1);
    expect(edgePush(500, 1000, 24)).toBe(0);
  });

  it('glides to a place and arrives there, also where plates cover part of the screen', () => {
    for (const plates of [[0, 0, 0, 0], [292, 44, 0, 0]] as const) {
      const c = view(844, 390, 2);
      c.cover(plates[0], plates[1], plates[2], plates[3]);
      c.centerOn(1100, 700);
      for (let i = 0; i < 300; i++) c.glideTo(900, 800, 0.05);
      const { middle } = c, at = c.toWorld(middle.x, middle.y);
      expect(at.x).toBeCloseTo(900, 1);
      expect(at.y).toBeCloseTo(800, 1);
    }
  });

  it('loses a throw at the edge of the map in the same time at 60 and at 144 pictures a second', () => {
    const left = (hz: number): number => { const c = view(1280, 576); c.centerOn(0, 700); c.letGo(-3000, 0); for (let i = 0; i < hz / 12; i++) c.update(1 / hz, 0, 0); return (c as unknown as { throwX: number }).throwX; };
    expect(left(60)).toBeLessThan(-12);
    expect(left(144) / left(60)).toBeCloseTo(1, 6);
  });
});
