import { describe, expect, it } from 'vitest';
import { Prng } from '../src/engine/prng';
import { TAG, freeSpot, layoutTags, overlap, type Rect, type TagRequest } from '../src/render/statusTags';

const box = (x: number, y: number): Rect => ({ x: x - 22, y: y - 33, w: 44, h: 48 });
const body = (x: number, y: number): Rect => ({ x: x - 11, y: y - 17, w: 22, h: 28 });
const req = (id: number, x: number, y: number, severity: number): TagRequest => ({ id, box: box(x, y), severity, wild: severity >= 100 });
const area = (t: { x: number; y: number }): Rect => ({ x: t.x, y: t.y, ...TAG });

describe('OOD label layer', () => {
  it('puts a lone label right below its box', () => {
    const b = box(100, 100);
    expect(layoutTags([req(1, 100, 100, 70)], [], [body(100, 100)])).toEqual([{ id: 1, x: b.x, y: b.y + b.h, wild: false }]);
  });

  it('moves away from the unit standing below', () => {
    const below = body(96, 138);
    const usual = { x: box(100, 100).x, y: box(100, 100).y + 48 };
    expect(overlap(area(usual), below)).toBeGreaterThan(0);
    const [t] = layoutTags([req(1, 100, 100, 70)], [], [body(100, 100), below]);
    expect(overlap(area(t), below)).toBe(0);
  });

  it('labels never overlap each other or a bar, in five hundred random crowds', () => {
    const rng = new Prng(4);
    let placed = 0, dropped = 0;
    for (let k = 0; k < 500; k++) {
      const n = 2 + Math.floor(rng.next() * 12);
      const at = Array.from({ length: n }, () => [rng.next() * 160, rng.next() * 160] as const);
      const bars = at.map(([x, y]) => ({ x: x - 15, y: y - 36, w: 30, h: 9 }));
      const tags = layoutTags(at.map(([x, y], i) => req(i, x, y, 60 + rng.next() * 60)), bars, at.map(([x, y]) => body(x, y)));
      placed += tags.length;
      dropped += n - tags.length;
      for (let i = 0; i < tags.length; i++) {
        for (const b of bars) expect(overlap(area(tags[i]), b)).toBe(0);
        for (let j = i + 1; j < tags.length; j++) expect(overlap(area(tags[i]), area(tags[j]))).toBe(0);
      }
    }
    // Both outcomes have to occur, or the crowds were too loose or too tight to show anything.
    expect(placed).toBeGreaterThan(1000);
    expect(dropped).toBeGreaterThan(50);
  });

  it('floating numbers keep off every bar, and are dropped rather than drawn across one', () => {
    const rng = new Prng(9);
    let moved = 0, dropped = 0;
    for (let k = 0; k < 500; k++) {
      const bars = Array.from({ length: 8 + Math.floor(rng.next() * 30) }, () => ({ x: rng.next() * 140, y: rng.next() * 140, w: 38, h: 9 }));
      const want = { x: 60, y: 60, w: 24, h: 12 }, r = freeSpot(want, bars);
      if (!r) { dropped++; continue; }
      if (r.x !== want.x || r.y !== want.y) moved++;
      for (const b of bars) expect(overlap(r, b)).toBe(0);
    }
    expect(moved).toBeGreaterThan(100);
    expect(dropped).toBeGreaterThan(20);
  });

  it('keeps the most severe label when there is no room for all', () => {
    const crowd = Array.from({ length: 14 }, (_, i) => req(i, 100, 100, 61 + i));
    const tags = layoutTags(crowd, [], []);
    expect(tags.length).toBeGreaterThan(0);
    expect(tags.length).toBeLessThan(14);
    expect(tags.map((t) => t.id)).toEqual(Array.from({ length: tags.length }, (_, i) => 13 - i));
  });
});
