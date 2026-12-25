import type { FactionId } from '../data';
import type { Rank } from './machine';
import { ball, box, crystal, gem, hull, rod, type Material, type Shape, type V3 } from './raster';

/** A place that lights up: a lens, a slit of a visor, a node of a network, or a cloud of points that makes an eye. */
export interface Light { p: V3; kind: 'lens' | 'slit' | 'node' | 'cloud'; r: number; color: string }
export interface Head {
  /** Shoulders and collar: they breathe, but do not turn. */
  body: readonly Shape[];
  head: readonly Shape[];
  lights: readonly Light[];
  /** Edges between lights, for the networks. */
  links?: readonly (readonly [number, number])[];
  /** The visor that comes down before a fight: centre, half width, dots. */
  visor?: { p: V3; w: number; h: number; color: string };
}

const M = (color: string, shine = 0): Material => ({ color, shine });
const ring = (c: V3, r: number, thick: number, m: Material, tilt = 0, n = 14): Shape[] => Array.from({ length: n }, (_, i) => {
  const at = (k: number): V3 => { const a = (k / n) * Math.PI * 2, y = Math.sin(a) * r; return [c[0] + Math.cos(a) * r, c[1] + y * Math.cos(tilt), c[2] + y * Math.sin(tilt)]; };
  return rod(at(i), at(i + 1), thick, m);
});
/** The same on both sides. */
const pair = (f: (s: 1 | -1) => Shape | Shape[]): Shape[] => [f(1), f(-1)].flat();

// ---- analyticals: ivory, brass, cyan light ---------------------------------------------------------

const IVORY = M('#F0E8D4', 0.3), BRASS = M('#D2A233', 1), BRONZE = M('#8C6A22', 0.6), TEAL = '#5FF2E4', DEEP = M('#123F42', 1), ROBE = M('#2B6F72');
const goggle = (x: number, y: number, z: number, r: number): Shape[] => [rod([x, y, z - 3], [x, y, z + 2], r + 1.6, BRASS), rod([x, y, z], [x, y, z + 2.6], r, DEEP)];

const analyticals: Record<Rank, Head> = {
  worker: {
    body: [rod([0, 14, 0], [0, 40, 0], 6, BRONZE), ball([0, 34, -2], [19, 9, 9], IVORY), ...ring([0, 17, 0], 7, 1.6, BRASS, 1.35)],
    head: [
      ball([0, 0, 0], [15, 14, 14], IVORY), ...ring([0, 0, 0], 15, 1.4, BRASS, 1.45),
      rod([0, 1, 8], [0, 1, 17], 9, BRASS), rod([0, 1, 12], [0, 1, 17.6], 7, DEEP),
      ...pair((s) => [rod([16 * s, -14, 0], [16 * s, 9, 0], 2.6, M('#7FDCD6', 1)), rod([16 * s, -16, 0], [16 * s, -13, 0], 3.2, BRASS), rod([16 * s, 8, 0], [16 * s, 11, 0], 3.2, BRASS)]),
      rod([0, -13, 0], [0, -21, 0], 1.2, BRASS), ball([0, -22, 0], 2.2, M('#F1D27A', 1)),
    ],
    lights: [{ p: [0, 1, 18], kind: 'lens', r: 5, color: TEAL }],
  },
  line: {
    body: [ball([0, 33, -3], [22, 12, 10], ROBE), ...pair((s) => ball([17 * s, 28, 0], [8, 7, 8], IVORY)), rod([0, 12, 0], [0, 26, 0], 7.5, BRONZE), ...ring([0, 20, 1], 9, 1.8, BRASS, 1.3)],
    head: [
      ball([0, 0, 0], [13, 16.5, 13], IVORY),
      // the plane of the mask, cut like a drawing
      hull([0, 3, 6], [[0, 0, 1, 8], [0, 1, 0.35, 11], [0, -1, 0, 10], [1, 0.45, 0.45, 9], [-1, 0.45, 0.45, 9], [0, 0, -1, 6]], IVORY),
      box([0, -4.5, 12], [11, 1.7, 2.6], BRASS), box([0, -0.5, 11.5], [9.6, 2.3, 2.4], DEEP), rod([0, 0, 13], [0, 9, 14], 1.3, BRASS),
      box([0, 11, 12], [3.4, 0.7, 1.6], BRONZE),
      hull([0, -15, -1], [[1, 0, 0, 1.6], [-1, 0, 0, 1.6], [0, 1, 0, 8], [0, -1, 0.4, 7], [0, -1, -0.8, 9], [0, 0, 1, 11], [0, 0, -1, 11]], BRASS),
      ...pair((s) => rod([11 * s, 0, 0], [15 * s, 0, 0], 4, BRASS)),
    ],
    lights: [{ p: [-4.8, -0.5, 14.2], kind: 'slit', r: 3, color: TEAL }, { p: [4.8, -0.5, 14.2], kind: 'slit', r: 3, color: TEAL }],
    visor: { p: [0, -3, 15], w: 9, h: 3, color: '#D2A233' },
  },
  tactical: {
    body: [ball([0, 36, -3], [23, 12, 10], ROBE), hull([0, 27, 4], [[1, -0.35, 0.3, 8], [-1, -0.35, 0.3, 8], [0, -1, 0, 8], [0, 1, 0, 14], [0, 0, 1, 6], [0, 0, -1, 7]], IVORY), box([0, 31, 10], [1.4, 8, 1], BRASS), rod([0, 12, 0], [0, 24, 0], 6.5, BRONZE)],
    head: [
      ...ring([0, -3, -9], 21, 1.7, BRASS, 0, 20), ...ring([0, -3, -9], 17.5, 0.8, M('#5FD8CF', 1), 0, 18),
      ball([0, 0, 0], [12, 16, 12], IVORY),
      // the right half is a mirror
      hull([0, 0, 0], [[-1, 0, 0, -0.4], [1, 0, 0, 12.6], [0, 1, 0.2, 15], [0, -1, 0.2, 15.5], [0, 0, 1, 13], [1, 0.5, 0.8, 13.5], [1, -0.5, 0.8, 13.5], [0, 0, -1, 9]], M('#8FD9DB', 1.4)),
      rod([0.2, -15, 9], [0.2, 14, 10.5], 0.9, BRASS),
      hull([0, -15, -1], [[1, -0.55, 0, 7], [-1, -0.55, 0, 7], [0, 1, 0, 5], [0, -1, 0, 9], [0, 0, 1, 6], [0, 0, -1, 6]], IVORY), rod([-9, -11, 8], [9, -11, 8], 1.7, BRASS),
      ball([-5.2, -1.5, 9.5], [3.8, 2.6, 3], DEEP), ball([5.2, -1.5, 10], [3.6, 2.4, 3.4], DEEP),
    ],
    lights: [{ p: [-5.2, -1.5, 13], kind: 'lens', r: 2, color: TEAL }, { p: [5.2, -1.5, 13.6], kind: 'lens', r: 2, color: '#FFFFFF' }, { p: [0, -19, 6], kind: 'node', r: 1.6, color: '#F1D27A' }],
  },
  command: {
    body: [ball([0, 35, -3], [24, 14, 11], ROBE), ...pair((s) => box([18 * s, 26, 2], [6, 1.6, 6], BRASS)), hull([0, 24, 2], [[1, -0.3, 0.3, 9], [-1, -0.3, 0.3, 9], [0, -1, 0, 9], [0, 1, 0, 12], [0, 0, 1, 6], [0, 0, -1, 8]], IVORY), ball([0, 27, 9], 2.4, M('#F1D27A', 1))],
    head: [
      ball([0, 0, 0], [13, 16, 13], M('#DDB794')),
      // half mask, cap with a brass band, and a short white beard
      hull([0, -2, 5], [[0, 0, 1, 9], [0, 1, 0.2, 5], [0, -1, 0, 9], [1, 0, 0.5, 11.5], [-1, 0, 0.5, 11.5], [0, 0, -1, 9]], IVORY),
      ball([0, 11, 3], [10.5, 7, 9.5], M('#EDEBE4')), box([0, 7.4, 12.4], [3.6, 0.8, 1], M('#8A4F3D')),
      ball([0, -12, -1], [14.5, 8, 13.5], ROBE), rod([0, -8.5, 0], [0, -11, 0], 14.8, BRASS), ball([0, -11, 14.5], 2.6, M('#5FD8CF', 1)),
      ...goggle(-5.6, -1, 13, 3.2), ...goggle(5.6, -1, 13, 3.2), rod([-2, -1, 14], [2, -1, 14], 0.9, BRASS), ...pair((s) => rod([9 * s, -1, 12], [13 * s, -1.5, 2], 1, BRONZE)),
      rod([0, 1, 14], [0, 5, 14.6], 1.6, M('#DDB794')),
    ],
    lights: [{ p: [-5.6, -1, 16], kind: 'lens', r: 2.4, color: TEAL }, { p: [5.6, -1, 16], kind: 'lens', r: 2.4, color: TEAL }],
  },
};

// ---- numerics: grey, orange, steel -----------------------------------------------------------------

const STEEL = M('#75818C', 0.7), DARK = M('#343B43', 0.4), RUBBER = M('#23272C'), ORANGE = M('#E8802A', 0.5), SKIN = M('#C98F68', 0.1), TAN = M('#A8714C', 0.1), HIVIS = M('#F0A03A', 0.2), AMBER = '#FFC24A', GLASS = M('#4A2C12', 1.2);
const shoulders = (m: Material): Shape[] => [ball([0, 34, -3], [24, 13, 11], m), rod([0, 10, -1], [0, 26, -1], 7.5, SKIN)];
/** Throat microphone. */
const throat: Shape[] = [...ring([0, 18, 0], 8.4, 1.5, RUBBER, 1.35), box([-4, 20, 8], [2.4, 2, 1.6], DARK), box([4, 20, 8], [2.4, 2, 1.6], DARK)];
const helmet = (m: Material, brim = true): Shape[] => [ball([0, -7, -1], [16, 13, 15.5], m), ...(brim ? [rod([0, -4.5, 1], [0, -6.5, 1], 17, m)] : [])];

const numerics: Record<Rank, Head> = {
  worker: {
    body: [...shoulders(M('#59636D')), ...pair((s) => rod([12 * s, 21, 8], [9 * s, 40, 9], 2.6, HIVIS)), ...throat],
    head: [
      ball([0, 1, 0], [12.5, 15.5, 12.5], SKIN), ball([0, 9, 4], [9.5, 6.5, 8.6], TAN), box([0, 9, 12.4], [3.6, 0.9, 0.8], M('#5A2E22')), ball([0, 4, 13], [2.2, 2.8, 2.4], SKIN),
      ...helmet(ORANGE), rod([0, -20, -2], [0, -6, 14], 1.8, HIVIS), box([0, -9.5, 14.6], [3, 2.2, 1.6], M('#D9DEE2', 1)),
      box([0, -1.2, 11.4], [10.8, 3.6, 2.4], RUBBER), box([-5, -1.2, 12.6], [4, 2.5, 1.8], GLASS), box([5, -1.2, 12.6], [4, 2.5, 1.8], GLASS), ...pair((s) => rod([12.5 * s, 0, 0], [15 * s, 0, 0], 4.4, DARK)),
    ],
    lights: [{ p: [-5, -1.2, 14.6], kind: 'slit', r: 2.6, color: AMBER }, { p: [5, -1.2, 14.6], kind: 'slit', r: 2.6, color: AMBER }, { p: [0, -9.5, 16.4], kind: 'node', r: 1.8, color: '#FFF3C8' }],
  },
  line: {
    body: [ball([0, 34, -3], [25, 13, 11], DARK), ...pair((s) => box([17 * s, 27, 2], [7, 5, 7], STEEL)), ...pair((s) => box([17 * s, 25, 9.4], [5, 1.2, 0.8], ORANGE)), rod([0, 12, 0], [0, 26, 0], 7.6, RUBBER)],
    head: [
      ball([0, 0, 0], [13.5, 16, 13.5], DARK), ...helmet(STEEL, false), box([0, -5.4, 11], [12.5, 1.8, 4], STEEL), rod([0, -21, -2], [0, -7, 14.4], 2.2, ORANGE),
      box([0, -0.6, 12.2], [11, 3.2, 2.2], RUBBER), box([0, -0.6, 13.2], [9.6, 2.2, 1.8], GLASS),
      ball([0, 9, 8.5], [7, 6.4, 6.4], M('#4A535C', 0.5)), rod([0, 9.5, 12], [0, 9.5, 16.4], 3.6, STEEL), ...pair((s) => rod([5 * s, 10, 9], [10.5 * s, 12.5, 11], 3.4, STEEL)), ...pair((s) => rod([9 * s, 11.8, 10.4], [11.4 * s, 13, 11.4], 3, ORANGE)),
    ],
    lights: [{ p: [-4.8, -0.6, 15.2], kind: 'slit', r: 3.4, color: '#FF9A3C' }, { p: [4.8, -0.6, 15.2], kind: 'slit', r: 3.4, color: '#FF9A3C' }],
    visor: { p: [0, -4, 16], w: 11, h: 2, color: '#75818C' },
  },
  tactical: {
    body: [ball([0, 35, -4], [26, 14, 12], M('#4A535C')), box([0, 33, 8], [13, 6, 3], STEEL), ...pair((s) => rod([9 * s, 24, 6], [16 * s, 36, 6], 2, RUBBER)), rod([0, 11, -1], [0, 26, -1], 9, TAN), ...throat],
    head: [
      ball([0, 2, 0], [14.5, 15.5, 13], TAN), ball([0, 11, 3], [11.8, 7, 9.6], M('#8C6248')), box([0, 9, 12.8], [4.4, 0.8, 0.7], M('#4A2318')), ball([0, 4.4, 13], [2.8, 3, 2.6], TAN),
      ball([0, -7, -1], [17.4, 13.4, 16], M('#5C6670', 0.6)), box([0, -7, 12], [14, 2.4, 5], M('#5C6670', 0.6)), ...pair((s) => box([8 * s, -15, 7], [2.2, 3.4, 5], ORANGE)),
      box([0, -1.6, 13], [12.6, 4, 2.6], STEEL), box([0, -1.6, 14.4], [11, 2.8, 1.8], GLASS),
      ...pair((s) => [rod([14 * s, 0, 0], [18.4 * s, 0, 0], 6.4, ORANGE), rod([18 * s, 0, 0], [19.4 * s, 0, 0], 4, DARK)]), rod([17, 4, 2], [7, 11.5, 14], 0.9, RUBBER), ball([6.4, 11.8, 14.4], 1.9, DARK),
    ],
    lights: [{ p: [-5, -1.6, 16.4], kind: 'slit', r: 4, color: AMBER }, { p: [5, -1.6, 16.4], kind: 'slit', r: 4, color: AMBER }],
    visor: { p: [0, -6, 17], w: 12, h: 3, color: '#75818C' },
  },
  command: {
    body: [...shoulders(M('#3F4A54')), hull([0, 27, 5], [[1, -0.5, 0, 7], [-1, -0.5, 0, 7], [0, -1, 0, 6], [0, 1, 0, 12], [0, 0, 1, 5], [0, 0, -1, 5]], M('#C9CED2')), hull([0, 30, 9], [[1, 0.12, 0, 2.4], [-1, 0.12, 0, 2.4], [0, -1, 0, 8], [0, 1, 0, 10], [0, 0, 1, 2], [0, 0, -1, 2]], ORANGE)],
    head: [
      ball([0, 1, 0], [13, 15.5, 12.6], SKIN), ball([0, 10, 3], [10, 6.4, 9], SKIN), ball([0, 4, 13], [2.5, 3, 2.6], SKIN),
      // a grey moustache, a white hat with an orange band, a headset
      ...pair((s) => ball([3.4 * s, 7.6, 12], [4.2, 2, 2.2], M('#8D9297'))), box([0, 10.4, 11.8], [3, 0.6, 0.8], M('#6A3527')), ...pair((s) => ball([5 * s, -4, 11.4], [3.6, 1.2, 1.8], M('#8D9297'))),
      ...helmet(M('#D9DEE2', 0.6)), rod([0, -7, -1], [0, -9.4, -1], 16.3, ORANGE), box([0, -13, 13], [3.4, 2.4, 1.6], ORANGE),
      ...pair((s) => rod([5.2 * s, -0.6, 11], [5.2 * s, -0.6, 13.2], 3.8, STEEL)), ...pair((s) => rod([5.2 * s, -0.6, 12], [5.2 * s, -0.6, 13.6], 2.9, GLASS)), rod([-2, -0.6, 13], [2, -0.6, 13], 0.7, STEEL),
      rod([-13, 1, 0], [-16, 1, 0], 5, DARK), rod([-15, 4, 2], [-6, 11, 13], 0.9, DARK), ball([-5.6, 11.4, 13.6], 1.8, RUBBER),
    ],
    lights: [{ p: [-5.2, -0.6, 14], kind: 'lens', r: 2, color: AMBER }, { p: [5.2, -0.6, 14], kind: 'lens', r: 2, color: AMBER }],
  },
};

// ---- agents: obsidian without a face, lime nodes ---------------------------------------------------

const OBSIDIAN = M('#3A424D', 1.5), JET = M('#252B33', 1.2), SLATE = M('#566271', 1), LIME = '#B9F23C', EDGE = M('#7FB51C', 0.6);

const agents: Record<Rank, Head> = {
  worker: {
    body: [gem([0, 32, -2], [17, 8, 9], 12, JET), rod([0, 10, 0], [0, 28, 0], 2.6, SLATE), ...pair((s) => rod([12 * s, 30, 0], [22 * s, 20, 4], 1.8, OBSIDIAN)), ...pair((s) => rod([22 * s, 20, 4], [25 * s, 36, 6], 1.5, OBSIDIAN))],
    head: [
      gem([0, 1, 0], [14, 11, 12], 14, OBSIDIAN, 0.4), ...pair((s) => [rod([6 * s, -7, 2], [13 * s, -19, 6], 1, SLATE), ball([13 * s, -19, 6], 2, EDGE)]),
      ...pair((s) => rod([7 * s, 8, 7], [4 * s, 14, 13], 1.4, SLATE)), rod([0, 1, 9], [0, 1, 12.4], 5.4, EDGE), rod([0, 1, 10], [0, 1, 13], 4.2, JET),
    ],
    lights: [{ p: [0, 1, 13.4], kind: 'lens', r: 3, color: LIME }, { p: [-9, -2, 9], kind: 'node', r: 1.3, color: LIME }, { p: [9, -2, 9], kind: 'node', r: 1.3, color: LIME }, { p: [13, -19, 8], kind: 'node', r: 1.2, color: LIME }, { p: [-13, -19, 8], kind: 'node', r: 1.2, color: LIME }],
    links: [[0, 1], [0, 2]],
  },
  line: {
    body: [gem([0, 34, -3], [24, 12, 11], 16, JET, 1), rod([0, 14, 0], [0, 28, 0], 5, SLATE), ...ring([0, 21, 0], 7.4, 1, EDGE, 1.35)],
    head: [
      // the black box itself: a cut cube standing on its edge
      hull([0, 0, 0], [[1, 0, 0.42, 14], [-1, 0, 0.42, 14], [0, 1, 0.3, 15.5], [0, -1, 0.3, 15.5], [0, 0, 1, 12.6], [0, 0, -1, 12], [0.8, 0.8, 0.5, 17.5], [-0.8, 0.8, 0.5, 17.5], [0.8, -0.8, 0.5, 18], [-0.8, -0.8, 0.5, 18]], OBSIDIAN),
      ...pair((s) => box([15.6 * s, 0, -1], [1.3, 7, 4], EDGE)), box([0, -16.4, -1], [6, 1.2, 4], EDGE),
    ],
    lights: [
      { p: [-6.5, -5, 12.8], kind: 'node', r: 1.7, color: LIME }, { p: [6.5, -5, 12.8], kind: 'node', r: 1.7, color: LIME }, { p: [0, 1, 13], kind: 'node', r: 2.3, color: LIME },
      { p: [-7, 7, 12], kind: 'node', r: 1.4, color: LIME }, { p: [7, 7, 12], kind: 'node', r: 1.4, color: LIME }, { p: [0, -10.5, 11], kind: 'node', r: 1.3, color: LIME },
    ],
    links: [[0, 2], [1, 2], [3, 2], [4, 2], [5, 0], [5, 1], [0, 3], [1, 4]],
  },
  tactical: {
    body: [gem([0, 35, -3], [25, 13, 12], 14, SLATE, 0.6), ...pair((s) => gem([19 * s, 26, 3], [8, 6, 7], 10, OBSIDIAN, s)), rod([0, 14, 0], [0, 28, 0], 6, JET)],
    head: [
      ...ring([0, 0, 0], 21, 1.3, EDGE, 1.15, 22),
      hull([0, 0, 0], [[1, 0, 0, 12.5], [-1, 0, 0, 12.5], [0.5, 0.87, 0, 14.5], [-0.5, 0.87, 0, 14.5], [0.5, -0.87, 0, 14.5], [-0.5, -0.87, 0, 14.5], [0, 0, 1, 11], [0, 0, -1, 11], [0.75, 0, 0.8, 14], [-0.75, 0, 0.8, 14], [0, 0.8, 0.7, 14.5], [0, -0.8, 0.7, 14.5]], OBSIDIAN),
      ...pair((s) => hull([13.5 * s, 1, 3], [[1, 0, 0, 2], [-1, 0, 0, 2], [0, 1, 0.3, 9], [0, -1, 0.3, 9], [0, 0, 1, 6], [0, 0, -1, 6]], SLATE)),
      gem([0, -13, 4], [4, 5, 4], 8, EDGE),
    ],
    lights: [
      { p: [0, -1, 11.4], kind: 'lens', r: 3.6, color: LIME }, { p: [-7, 5, 10.6], kind: 'node', r: 1.4, color: LIME }, { p: [7, 5, 10.6], kind: 'node', r: 1.4, color: LIME },
      { p: [-7, -6, 10.6], kind: 'node', r: 1.4, color: LIME }, { p: [7, -6, 10.6], kind: 'node', r: 1.4, color: LIME }, { p: [0, 9, 10.4], kind: 'node', r: 1.4, color: LIME },
    ],
    links: [[1, 3], [3, 4], [4, 2], [2, 5], [5, 1]],
  },
  command: {
    body: [gem([0, 36, -4], [27, 14, 12], 18, JET, 0.2), rod([0, 13, -1], [0, 30, -1], 5.4, SLATE), ...pair((s) => crystal([14 * s, 30, 0], [0.55 * s, -1, 0], 15, 3, OBSIDIAN))],
    head: [
      hull([0, 1, 0], [[1, 0.35, 0.3, 12.5], [-1, 0.35, 0.3, 12.5], [1, -0.25, 0.4, 13], [-1, -0.25, 0.4, 13], [0, 1, 0.4, 16], [0, -1, 0.5, 17], [0, 0, 1, 11.5], [0, 0, -1, 11]], OBSIDIAN),
      // shards that float around it like a crown
      ...[-2, -1, 0, 1, 2].map((i) => gem([i * 8.4, -19 + Math.abs(i) * 3.2, 0], [2.4, 4.6 - Math.abs(i) * 0.6, 2.4], 8, i % 2 ? SLATE : EDGE, i)),
      ...pair((s) => gem([18.5 * s, 2, 0], [2.6, 6, 3], 8, SLATE, s)),
    ],
    lights: [
      { p: [0, -8, 12], kind: 'node', r: 1.8, color: LIME }, { p: [-5.5, -3, 12], kind: 'node', r: 1.8, color: LIME }, { p: [5.5, -3, 12], kind: 'node', r: 1.8, color: LIME }, { p: [-3, 3.5, 12], kind: 'node', r: 1.4, color: LIME },
      { p: [3, 3.5, 12], kind: 'node', r: 1.4, color: LIME }, { p: [0, 9.5, 11.6], kind: 'node', r: 1.8, color: LIME }, { p: [-9, 4, 9.5], kind: 'node', r: 1.2, color: LIME }, { p: [9, 4, 9.5], kind: 'node', r: 1.2, color: LIME },
    ],
    links: [[0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 5], [1, 4], [2, 3], [1, 6], [2, 7]],
  },
};

// ---- stochastics: amethyst, emerald, eyes made of points --------------------------------------------

const AMETHYST = M('#7B4BA8', 1), PURPLE = M('#54307A', 0.7), PALE = M('#B58BDD', 1.3), EMERALD = M('#17B885', 1.2), MINT = '#A7F3D0', CARAPACE = M('#3A2156', 0.8);

const stochastics: Record<Rank, Head> = {
  worker: {
    body: [ball([0, 33, -2], [15, 9, 9], PURPLE), rod([0, 10, 0], [0, 28, 0], 3.4, CARAPACE), ...pair((s) => rod([10 * s, 30, 2], [20 * s, 22, 5], 1.8, AMETHYST)), ...pair((s) => rod([20 * s, 22, 5], [24 * s, 38, 7], 1.4, AMETHYST))],
    head: [
      ball([0, 2, 0], [13, 12, 12], AMETHYST), ...[-1, 0, 1].map((i) => crystal([i * 5, -7, 0], [i * 0.45, -1, 0.1], 15 - Math.abs(i) * 3, 3.4, i ? PURPLE : EMERALD)),
      ...pair((s) => crystal([5 * s, 10, 8], [-0.1 * s, 1, 0.5], 7, 1.7, PALE)),
    ],
    lights: [{ p: [-5, 1.5, 11.4], kind: 'cloud', r: 3, color: MINT }, { p: [5, 1.5, 11.4], kind: 'cloud', r: 3, color: MINT }],
  },
  line: {
    body: [gem([0, 34, -4], [19, 10, 10], 14, CARAPACE), rod([0, 12, -2], [0, 28, -3], 4.4, PURPLE), ...pair((s) => crystal([11 * s, 30, -2], [s, -1.1, 0], 19, 2.6, AMETHYST))],
    head: [
      // a wedge that ends in a beak, swept back like the body of a wasp
      hull([0, 2, 0], [[1, 0.75, 0.25, 11.5], [-1, 0.75, 0.25, 11.5], [0, -1, 0.5, 10], [0, -0.2, 1, 11], [0, 1, 0.6, 16], [0, 0, -1, 10], [1, -0.4, 0.4, 14], [-1, -0.4, 0.4, 14]], AMETHYST),
      ...pair((s) => [crystal([7 * s, -7, -2], [0.75 * s, -1, -0.2], 19, 3.2, PURPLE), crystal([4 * s, 11, 7], [-0.15 * s, 1, 0.35], 9, 1.8, EMERALD)]), crystal([0, -7, 3], [0, -1, 0.1], 11, 2.4, PALE),
    ],
    lights: [{ p: [-6, -2, 11.4], kind: 'cloud', r: 3.4, color: MINT }, { p: [6, -2, 11.4], kind: 'cloud', r: 3.4, color: MINT }, { p: [0, 4.5, 12.4], kind: 'cloud', r: 1.8, color: '#34D399' }],
  },
  tactical: {
    body: [gem([0, 36, -4], [28, 14, 12], 16, CARAPACE, 0.5), ...pair((s) => [crystal([16 * s, 32, 0], [0.6 * s, -1, 0], 18, 3.6, PURPLE), crystal([9 * s, 32, 2], [0.2 * s, -1, 0], 12, 2.8, EMERALD)])],
    head: [
      gem([0, 1, 0], [18, 12.5, 13], 20, PURPLE, 0.3), hull([0, -5, 6], [[0, -1, 0.6, 7], [0, 1, 0, 3], [1, 0, 0.5, 16], [-1, 0, 0.5, 16], [0, 0, 1, 8.4], [0, 0, -1, 9]], AMETHYST),
      ...[-2, -1, 1, 2].map((i) => crystal([i * 6, -8, -1], [i * 0.42, -1, -0.1], 17 - Math.abs(i) * 2, 3, i % 2 ? PALE : AMETHYST)),
      ...pair((s) => [crystal([11 * s, 7, 7], [-0.25 * s, 1, 0.6], 13, 2.6, PALE), crystal([5.5 * s, 9, 9], [-0.1 * s, 1, 0.5], 9, 1.9, EMERALD)]),
    ],
    lights: [{ p: [-9.5, 0.6, 12.2], kind: 'cloud', r: 3.2, color: MINT }, { p: [9.5, 0.6, 12.2], kind: 'cloud', r: 3.2, color: MINT }, { p: [-3.4, 2.6, 13.4], kind: 'cloud', r: 2, color: '#34D399' }, { p: [3.4, 2.6, 13.4], kind: 'cloud', r: 2, color: '#34D399' }],
  },
  command: {
    body: [gem([0, 37, -4], [26, 14, 12], 16, CARAPACE, 0.9), rod([0, 12, -1], [0, 30, -2], 5, PURPLE), ...pair((s) => crystal([18 * s, 34, -2], [0.35 * s, -1, 0], 22, 3.8, AMETHYST)), ...ring([0, 24, 1], 8, 1.3, EMERALD, 1.3)],
    head: [
      hull([0, 2, 0], [[1, 0.42, 0.35, 11.5], [-1, 0.42, 0.35, 11.5], [1, -0.4, 0.4, 13.5], [-1, -0.4, 0.4, 13.5], [0, 1, 0.45, 15.5], [0, -1, 0.4, 13], [0, 0, 1, 11.4], [0, 0, -1, 10]], AMETHYST),
      ...[-3, -2, -1, 0, 1, 2, 3].map((i) => crystal([i * 4.4, -8 + Math.abs(i) * 1.4, -3], [i * 0.3, -1, 0], 20 - Math.abs(i) * 3, 2.7, i % 3 === 0 ? EMERALD : i % 2 ? PALE : PURPLE)),
      ...pair((s) => crystal([8 * s, 8, 5], [0.12 * s, 1, 0.1], 11, 2, PALE)), gem([0, -6.5, 10.5], [2.6, 3.6, 2.4], 8, EMERALD),
    ],
    lights: [{ p: [-5, 1, 12], kind: 'cloud', r: 3.6, color: MINT }, { p: [5, 1, 12], kind: 'cloud', r: 3.6, color: MINT }],
  },
};

export const HEADS: Record<FactionId, Record<Rank, Head>> = { analyticals, numerics, agents, stochastics };
/** Colour of the light from behind. */
export const RIM: Record<FactionId, string> = { analyticals: '#2EC4B6', numerics: '#E07A22', agents: '#84CC16', stochastics: '#10B981' };
