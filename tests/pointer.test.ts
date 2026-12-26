import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pointerFor, type Pointer, type Scene } from '../src/ui/pointer';

const calm: Scene = { panning: false, watching: false, still: false, mode: 'none', over: 'ground', armed: false, workers: false, barred: false };
const at = (more: Partial<Scene>): Pointer => pointerFor({ ...calm, ...more });

describe('pointer', () => {
  it('tells what the right button would do', () => {
    expect(at({})).toBe('default');
    expect(at({ armed: true })).toBe('default');
    expect(at({ over: 'own' })).toBe('ally');
    expect(at({ over: 'foe' })).toBe('default');
    expect(at({ over: 'foe', armed: true })).toBe('attack');
    expect(at({ over: 'resource', armed: true })).toBe('default');
    expect(at({ over: 'resource', armed: true, workers: true })).toBe('move');
  });
  it('tells what an armed command would do, whatever lies below it', () => {
    for (const over of ['ground', 'own', 'foe', 'resource'] as const) {
      expect(at({ mode: 'amove', over })).toBe('attack');
      for (const mode of ['move', 'patrol', 'gather', 'repair', 'rally'] as const) expect(at({ mode, over })).toBe('move');
      for (const mode of ['build', 'cast', 'ultimate'] as const) { expect(at({ mode, over })).toBe('ability'); expect(at({ mode, over, barred: true })).toBe('invalid'); }
    }
  });
  it('is a hand while the ground moves, and promises nothing while a click gives no order', () => {
    expect(at({ panning: true, mode: 'amove' })).toBe('pan');
    expect(at({ watching: true })).toBe('pan');
    expect(at({ watching: true, over: 'foe' })).toBe('ally');
    expect(at({ still: true, over: 'foe', armed: true })).toBe('default');
  });
  it('has a picture of 32 and one of 64 pixels for each shape, with the point that counts where it is drawn', () => {
    const css = readFileSync('src/ui/cursors.css', 'utf8'), drawn = readFileSync('scripts/cursors.mjs', 'utf8');
    const names: Pointer[] = ['default', 'ally', 'attack', 'move', 'ability', 'invalid', 'pan'];
    expect(readdirSync('assets/cursors').sort()).toEqual(names.flatMap((n) => [`${n}.png`, `${n}@2x.png`]).sort());
    for (const n of names) {
      for (const [file, size] of [[`${n}.png`, 32], [`${n}@2x.png`, 64]] as const) { const b = readFileSync(`assets/cursors/${file}`); expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([size, size]); }
      const spot = new RegExp(`// hot spot (\\d+ \\d+)\\n  ${n}:`).exec(drawn.replaceAll('\r', ''))![1];
      expect(css).toMatch(new RegExp(`\\{ cursor: url\\("[^"]*/${n}\\.png"\\) ${spot}, [a-z-]+; cursor: image-set\\(url\\("[^"]*/${n}\\.png"\\) 1x, url\\("[^"]*/${n}@2x\\.png"\\) 2x\\) ${spot}, [a-z-]+; \\}`));
    }
    // Whoever has no mouse, or wants less motion, keeps the shapes of the system.
    expect(css.indexOf('url(')).toBeGreaterThan(css.indexOf('@media (any-pointer: fine) and (prefers-reduced-motion: no-preference)'));
  });
});
