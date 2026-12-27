import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { atan2, cos, hypot, log, sin } from '../src/engine/exact';
import { Prng } from '../src/engine/prng';

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}/${f.name}`) : f.name.endsWith('.ts') ? [`${dir}/${f.name}`] : []));

describe('mathematics with the same last digit everywhere', () => {
  it('is as good as that of the browser', () => {
    const rng = new Prng(7), off = { sin: 0, cos: 0, atan2: 0, log: 0, hypot: 0 };
    for (let i = 0; i < 50_000; i++) {
      const a = rng.range(-7, 7), far = rng.int(20_000) * 2.4, x = rng.range(-2048, 2048), y = rng.range(-1536, 1536), v = rng.range(1e-3, 1e3);
      off.sin = Math.max(off.sin, Math.abs(sin(a) - Math.sin(a)), Math.abs(sin(far) - Math.sin(far)));
      off.cos = Math.max(off.cos, Math.abs(cos(a) - Math.cos(a)), Math.abs(cos(far) - Math.cos(far)));
      off.atan2 = Math.max(off.atan2, Math.abs(atan2(y, x) - Math.atan2(y, x)));
      off.log = Math.max(off.log, Math.abs(log(v) - Math.log(v)));
      off.hypot = Math.max(off.hypot, Math.abs(hypot(x, y) / Math.hypot(x, y) - 1));
    }
    for (const [k, v] of Object.entries(off)) expect(v, k).toBeLessThan(2e-15);
  });
  it('is exact where a match counts on it', () => {
    expect([sin(0), cos(0), log(1), atan2(0, 0), hypot(3, 4)]).toEqual([0, 1, 0, 0, 5]);
    const around = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].map(([x, y]) => atan2(y, x) / (Math.PI / 4));
    expect(around).toEqual([0, 1, 2, 3, 4, -3, -2, -1]);
    // Both sides of a map are each other's reflection, and so are the directions.
    const rng = new Prng(3);
    for (let i = 0; i < 1000; i++) { const x = rng.range(-9, 9), y = rng.range(-9, 9); expect(atan2(-y, x)).toBe(-atan2(y, x)); expect(sin(-x)).toBe(-sin(x)); expect(cos(-x)).toBe(cos(x)); }
    for (const v of [0, -1, NaN, Infinity]) expect(() => log(v)).toThrow(RangeError);
  });
  it('nothing that decides a match calculates with functions that a browser may round in its own way', () => {
    // Allowed: `** 2`, which every browser multiplies out.
    const bad = ['src/engine', 'src/ai', 'src/map', 'src/data'].flatMap(files).flatMap((f) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').flatMap((l) =>
      (/Math\.(?!(abs|ceil|clz32|floor|fround|imul|max|min|round|sign|sqrt|trunc|PI|SQRT2|SQRT1_2|LN2)\b)\w+/.exec(l) ?? /\*\*(?! 2\b(?!\.))/.exec(l.replace(/\/\/.*$/, ''))) ? [`${f}: ${l.trim()}`] : []));
    expect(bad).toEqual([]);
  });
});
