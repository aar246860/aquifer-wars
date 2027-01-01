import { readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILDINGS, UNITS, type FactionId } from '../src/data';
import { BRANCHES } from '../src/data/branches';
import { HALL_KITS, UNIT_KITS } from '../src/render/stage2/kits';
import { BUILDING_MODELS, WALL_LEVELS, WELL_LEVELS } from '../src/render/models';
import { LIFT, PAGE, cutsOf, pagesOf, type Table } from '../src/render/stage2/atlas';
import { FLASH, WIND_UP, charge, recoil, tremor } from '../src/render/stage2/feel';
import { INKS, MOODS, PROP, QUILT, landOf, quilt } from '../src/render/stage2/land';
import { createLayout } from '../src/map/mapData';
import { MAP_W, TILE, Terrain } from '../src/engine/constants';

const KITS = ['kit-analyticals', 'kit-numerics', 'kit-agents', 'kit-stochastics'] as const, SETS = ['common', 'analyticals', 'numerics', 'agents', 'stochastics', ...KITS] as const;
const tables = Object.fromEntries(SETS.map((s) => [s, JSON.parse(readFileSync(`assets/stage2/${s}.json`, 'utf8')) as Table])) as Record<(typeof SETS)[number], Table>;
/** Poses of the body, and of what stands on it, that the renderer may ask for. */
const POSES: Record<keyof typeof UNITS, [number, number]> = { theis: [1, 1], probe: [7, 1], mirror: [1, 1], mesh: [2, 2], karst: [1, 1], rover: [1, 2], upwind: [1, 2], crawler: [5, 1], blackbox: [1, 2], pinn: [8, 1], graph: [8, 1], tide: [8, 1], braid: [8, 1], seed: [5, 1], swarm: [4, 1], lurker: [2, 2] };

const size = (file: string): [number, number] => {
  const b = readFileSync(file), kind = b.toString('latin1', 12, 16);
  // AVIF names its size in a box of its own; WebP in its head, which may be extended, lossless or lossy.
  if (file.endsWith('avif')) { const at = b.indexOf('ispe', 0, 'latin1'); return [b.readUInt32BE(at + 8), b.readUInt32BE(at + 12)]; }
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (kind === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
};

describe('atlases of stage 2', () => {
  it('hold every unit of every faction from every side', () => {
    for (const [type, [body, top]] of Object.entries(POSES)) {
      const t = tables[UNITS[type as keyof typeof UNITS].faction];
      for (const name of [...Array.from({ length: body }, (_, i) => `${type}/body/${i}`), ...Array.from({ length: top }, (_, i) => `${type}/turret/${i}`)]) {
        const n = t.turns[name];
        if (n) for (let i = 0; i < n; i++) expect(t.sprites[`${name}/${i}`], `${name}/${i}`).toBeDefined(); else expect(t.sprites[name], name).toBeDefined();
      }
    }
    for (let i = 0; i < 32; i++) expect(tables.numerics.sprites[`mesh/head/${i}`]).toBeDefined();
    for (let i = 0; i < 32; i++) for (const f of [0, 1, 2]) expect(tables.numerics.sprites[`karst/drill/${f}/${i}`]).toBeDefined();
    for (let i = 0; i < 8; i++) for (const k of ['raised', 'down']) expect(tables.numerics.sprites[`rover/${k}/${i}`]).toBeDefined();
  });

  it('hold every building with every frame of its moving part', () => {
    for (const [type, d] of Object.entries(BUILDINGS)) {
      const { sprites } = tables[d.faction as FactionId];
      expect(sprites[type], type).toBeDefined();
      for (let f = 0; f < (BUILDING_MODELS[d.id].moving?.frames ?? 1); f++) expect(sprites[`${type}/moving/${f}`], `${type}/${f}`).toBeDefined();
    }
    for (let l = 0; l < WALL_LEVELS; l++) expect(tables.analyticals.sprites[`wall/${l}`]).toBeDefined();
    expect(tables.analyticals.sprites['image-well']).toBeDefined();
  });

  it('hold what every map needs in the common one', () => {
    for (let l = 0; l < WELL_LEVELS; l++) for (const rich of [0, 1]) expect(tables.common.sprites[`well/${l}/${rich}`]).toBeDefined();
    for (const k of ['data', 'compute']) expect(tables.common.turns[`cargo/${k}`]).toBe(8);
    expect(tables.common.sprites.node).toBeDefined();
  });

  it.each(SETS)('%s: four channels that fit, no picture across two pages, all clear of their neighbours', (set) => {
    const t = tables[set], boxes = Object.values(t.sprites);
    expect(t.width).toBe(PAGE.w);
    for (const c of ['diffuse.webp', 'normal.avif', 'emissive.webp']) expect(size(`assets/stage2/${set}_${c}`), c).toEqual([t.width, t.height]);
    expect(size(`assets/stage2/${set}_shadow.avif`)).toEqual([t.width / 2, t.height / 2]);
    let close = 0;
    for (const [i, [x, y, w, h]] of boxes.entries()) {
      if (x + w > t.width || y + h > t.height || Math.floor(y / PAGE.h) !== Math.floor((y + h - 1) / PAGE.h)) close++;
      for (let j = i + 1; j < boxes.length; j++) { const [u, v, a, b] = boxes[j]; if (Math.floor(v / PAGE.h) === Math.floor(y / PAGE.h) && !(x + w + 4 <= u || u + a + 4 <= x || y + h + 4 <= v || v + b + 4 <= y)) close++; }
    }
    expect(close).toBe(0);
  });

  it('hold every piece that a second stage adds to its unit and its hall', () => {
    for (const d of Object.values(BRANCHES)) {
      const { sprites } = tables[`kit-${d.faction}`], kit = UNIT_KITS[d.id];
      expect(kit.type).toBe(d.morph.unit);
      for (const key of [...kit.frames.flat(), ...HALL_KITS[d.id].flatMap((p) => p.turn ?? [p.key])]) expect(sprites[key], `${d.id}: ${key}`).toBeDefined();
    }
  });

  it('keep what second stages add to a match under 4 MB, and the pictures of all cards under 800 KB', () => {
    const weigh = (files: string[]): number => files.reduce((n, f) => n + statSync(f).size, 0), kits = KITS.map((k) => weigh(['diffuse.webp', 'normal.avif', 'emissive.webp', 'shadow.avif'].map((c) => `assets/stage2/${k}_${c}`))).sort((a, b) => b - a);
    expect(kits[0]! + kits[1]!).toBeLessThan(4 * 1024 * 1024);
    const cards = Object.keys(BRANCHES).flatMap((id) => [`assets/branches/${id}.webp`, `assets/branches/unit-${id}.webp`]);
    expect(readdirSync('assets/branches').sort()).toEqual(cards.map((f) => f.split('/')[2]).sort());
    expect(weigh(cards)).toBeLessThan(800 * 1024);
    for (const id of Object.keys(BRANCHES)) expect(size(`assets/branches/${id}.webp`)).toEqual([1120, 630]);
  });

  it('keep a match of two factions under 8 MB', () => {
    const bytes = (set: string): number => ['.json', '_diffuse.webp', '_normal.avif', '_emissive.webp', '_shadow.avif'].reduce((n, e) => n + readFileSync(`assets/stage2/${set}${e}`).length, 0);
    const worst = SETS.slice(1, 5).map(bytes).sort((a, b) => b - a);
    expect(bytes('common') + worst[0] + worst[1]).toBeLessThan(8e6);
  });

  it('turn places in the atlas into a page and px of the world', () => {
    const [[key, cut]] = cutsOf({ scale: 2, sprites: { a: [1024, 1536, 512, 256, -7, -9] } }, 3);
    expect(key).toBe('a');
    expect(cut).toEqual({ page: 4, u0: 0.5, v0: 0.5, u1: 0.75, v1: 0.75, x: -7, y: -9, w: 256, h: 128 });
    expect(pagesOf({ height: 1025 })).toBe(2);
    // Seen from 55 degrees: one px of height is 0.70 px up the screen, and the ground stays square.
    expect(LIFT).toBeCloseTo(0.7002, 4);
  });
});

describe('weapon feel', () => {
  it('winds up late and fully', () => {
    expect(charge(WIND_UP)).toBe(0);
    expect(charge(9)).toBe(0);
    expect(charge(WIND_UP / 2)).toBeLessThan(0.2);
    expect(charge(0)).toBe(1);
  });

  it('kicks within two frames, swings back past rest and settles', () => {
    expect(recoil(-1)).toBe(0);
    expect(recoil(1 / 60)).toBeGreaterThan(0.8);
    const swing = Array.from({ length: 60 }, (_, i) => recoil(0.035 + i / 100));
    expect(Math.max(...swing)).toBeCloseTo(1, 1);
    expect(Math.min(...swing)).toBeLessThan(-0.1);
    expect(Math.min(...swing)).toBeGreaterThan(-0.5);
    expect(Math.abs(recoil(0.6))).toBeLessThan(0.01);
  });

  it('flashes for two frames and shakes only for a moment', () => {
    expect(FLASH).toBeGreaterThan(1 / 60);
    expect(FLASH).toBeLessThan(2 / 60);
    expect(tremor(0, 4, 0)[0]).toBeCloseTo(4);
    expect(tremor(0.7, 4, 0)).toEqual([0, 0]);
    for (let t = 0; t < 0.7; t += 0.01) expect(Math.hypot(...tremor(t, 4, 1))).toBeLessThanOrEqual(4);
  });
});

describe('ground of stage 2', () => {
  const maps = (['standard', 'river', 'fault'] as const).map((id) => ({ id, layout: createLayout(id) }));
  const tile = (terrain: Uint8Array, x: number, y: number): number => terrain[Math.floor(y / TILE) * MAP_W + Math.floor(x / TILE)];

  it('keeps the ground that is walked on darker and calmer than the rock in the sun', () => {
    const bright = ([r, g, b]: readonly number[]): number => 0.3 * r + 0.59 * g + 0.11 * b;
    for (const { ink } of Object.values(MOODS)) {
      expect(INKS.every((n) => ink[n].every((v) => v >= 0 && v < 0.6))).toBe(true);
      for (const n of ['walk', 'walkDark', 'walkWarm', 'clay', 'fault'] as const) expect(bright(ink[n])).toBeLessThan(bright(ink.rockWarm) / 1.7);
      expect(bright(ink.walkWarm) - bright(ink.walkDark)).toBeLessThan(0.09);
    }
  });

  it('knows the way to the next rock, clay, fault and water, inside above zero', () => {
    for (const { layout } of maps) {
      const { fields } = landOf(layout), at = (x: number, y: number, c: number): number => fields[(y * 8 + 4) * MAP_W * 8 * 4 + (x * 8 + 4) * 4 + c];
      layout.terrain.forEach((t, k) => {
        const x = k % MAP_W, y = Math.floor(k / MAP_W), inside = [-1, 0, 1].every((j) => [-1, 0, 1].every((i) => x + i >= 0 && x + i < MAP_W && layout.terrain[(y + j) * MAP_W + x + i] === t));
        const c = { [Terrain.ROCK]: 0, [Terrain.CLAY]: 1, [Terrain.FAULT]: 2, [Terrain.WATER]: 3 }[t];
        if (inside && c !== undefined) expect(at(x, y, c)).toBeGreaterThan(0);
        if (inside && c !== undefined) expect(at(x, y, (c + 1) % 4)).toBeLessThan(0);
      });
    }
  });

  it('puts props and scrub only where nobody can go', () => {
    for (const { layout } of maps) {
      const { set, loose, tufts } = landOf(layout);
      expect(set.filter((s) => s[5] === PROP.bridge)).toHaveLength(layout.bridges.length);
      for (const [x, y, , , , kind] of [...set, ...loose]) if (kind !== PROP.bridge) expect([Terrain.ROCK, Terrain.WATER]).toContain(tile(layout.terrain, x, y));
      expect(tufts.length % 4).toBe(0);
      expect(tufts.length / 4).toBeGreaterThan(30);
      expect(tufts.length / 4).toBeLessThan(3000);
      // The same map is dressed the same way every time.
      expect(landOf(layout).tufts).toEqual(tufts);
    }
  });

  it('has noise that goes on over its border', () => {
    const q = quilt(), jump = (a: number, b: number): number => Math.abs(q[a * 4] - q[b * 4]);
    let inside = 0, over = 0;
    for (let y = 0; y < QUILT; y++) { inside = Math.max(inside, jump(y * QUILT + 100, y * QUILT + 101)); over = Math.max(over, jump(y * QUILT, y * QUILT + QUILT - 1)); }
    expect(over).toBeLessThanOrEqual(inside * 2 + 2);
  });
});
