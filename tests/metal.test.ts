import { readFileSync, statSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Table } from '../src/render/stage2/atlas';
import { fixMetal, metalLevel, quality, toggleMetal } from '../src/render/quality';
import { FLY_FS, GROUND_FS, LIGHT_FS, SPRITE_FS } from '../src/render/stage2/shaders';
import { SITE_FS } from '../src/render/construct/shaders';
import { STRUCK_FS, TINTED_FS } from '../src/modes/corridor/gl/shaders';

const SETS = ['common', 'analyticals', 'numerics', 'agents', 'stochastics', 'kit-analyticals', 'kit-numerics', 'kit-agents', 'kit-stochastics'];
/** AVIF names its size in a box of its own. */
const size = (file: string): [number, number] => { const b = readFileSync(file), at = b.indexOf('ispe', 0, 'latin1'); return [b.readUInt32BE(at + 8), b.readUInt32BE(at + 12)]; };

describe('finish of metal and stone', () => {
  beforeEach(() => { Object.assign(quality, { light: false, hand: false, metal: true, tired: 0, fixed: null }); });

  it('steps down with the device and with its pace, and is gone when the player wants it gone', () => {
    expect(metalLevel()).toBe(2);
    quality.tired = 1; expect(metalLevel()).toBe(1);
    quality.tired = 2; expect(metalLevel()).toBe(0);
    quality.tired = 1;
    quality.light = true; expect(metalLevel()).toBe(0);
    quality.tired = 0; expect(metalLevel()).toBe(1);
    quality.metal = false; expect(metalLevel()).toBe(0);
  });

  it('stays without pictures of its own in the hands, also when the player wants the finest picture', () => {
    quality.hand = true; expect(metalLevel()).toBe(1);
    quality.tired = 1; expect(metalLevel()).toBe(0);
  });

  it('keeps the choice, and gives a tired device another chance with it', () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } });
    quality.tired = 1;
    toggleMetal(); expect([metalLevel(), kept.get('aquifer_wars_metal_v1')]).toEqual([0, 'plain']);
    toggleMetal(); expect([metalLevel(), kept.get('aquifer_wars_metal_v1')]).toEqual([2, 'worn']);
    vi.unstubAllGlobals();
  });

  it('can be held by the address whatever the device says', () => {
    quality.light = true;
    for (const [word, level] of [['off', 0], ['lite', 1], ['full', 2]] as const) { fixMetal(word); expect(metalLevel()).toBe(level); }
    fixMetal('shiny'); expect(metalLevel()).toBe(1);
    fixMetal(null); expect(metalLevel()).toBe(1);
  });

  it('asks before it touches anything in any program, so that the picture from before stays as it was', () => {
    for (const fs of [SPRITE_FS, SITE_FS, FLY_FS, LIGHT_FS, GROUND_FS, STRUCK_FS, TINTED_FS]) {
      expect(fs.match(/uniform float metalOn;/g)).toHaveLength(1);
      expect(fs).toMatch(/if \(metalOn > /);
    }
  });
});

describe('pictures of roughness and wear', () => {
  it.each(SETS)('%s: half the size of the others', (set) => {
    const t = JSON.parse(readFileSync(`assets/stage2/${set}.json`, 'utf8')) as Table;
    expect(size(`assets/stage2/${set}_mask.avif`)).toEqual([t.width / 2, t.height / 2]);
  });

  it('exist for the corridor too', () => {
    const t = JSON.parse(readFileSync('assets/heroes/field.json', 'utf8')) as Table;
    expect(size('assets/heroes/field_mask.avif')).toEqual([t.width / 2, t.height / 2]);
  });

  it('add less than 2 MB to a match of two factions, second stages included', () => {
    const weigh = (s: string): number => statSync(`assets/stage2/${s}_mask.avif`).size, pairs = SETS.slice(1, 5).map((s) => weigh(s) + weigh(`kit-${s}`)).sort((a, b) => b - a);
    expect(weigh('common') + pairs[0] + pairs[1]).toBeLessThan(2 * 1024 * 1024);
  });
});
