/**
 * The skeleton of the ten heroes. scripts/corridor/forge reads this file too: the meshes are bound to the pose `REST`,
 * and the game bends them with the very same arithmetic. Units are px of the world: +x forward, +y left, +z up, feet on z = 0.
 */
export type Id = 'eos' | 'zhou' | 'null' | 'mist' | 'lin' | 'shen' | 'mesh' | 'pinn' | 'lurker' | 'tide';

/** Bones by number. `more`: up to seven that only one hero has. */
export const BONE = { hips: 0, torso: 1, head: 2, thigh: 3, shin: 5, foot: 7, arm: 9, fore: 11, shoulder: 13, weapon: 15, more: 17 } as const;
export const BONES = 24;
/** Both parts of a leg are this long. */
export const LEG = 12;

/** Numbers of a pose: hips; bending forward, turning and leaning of the back; left and right foot (place, pitch); right hand and where its weapon points; left hand and where its weapon points; nod; one number of the hero's own; the head turned aside; left and right foot turned aside. */
export const AT = { hip: 0, lean: 3, twist: 4, tilt: 5, left: 6, right: 10, handR: 14, toR: 17, handL: 20, toL: 23, nod: 26, own: 27, look: 28, heel: 29 } as const;
export const POSE_N = 31;

export interface Frame { wide: number; upper: number; lower: number; apart: number; neck: readonly [number, number, number]; hunch: number; nod: number; low: number; size: number; /** The left hand holds the weapon of the right one, so far along it. */ grip: number }
const f = (o: Partial<Frame>): Frame => ({ wide: 9, upper: 9.5, lower: 9.5, apart: 0, neck: [1.8, 0, 19], hunch: 0, nod: 0, low: 0, size: 1, grip: 0, ...o });
export const FRAME: Record<Id, Frame> = {
  eos: f({ wide: 9.4, size: 0.98 }), zhou: f({ wide: 12.8, upper: 10, lower: 10, apart: 2.6, neck: [2.4, 0, 19], grip: 12, size: 1.02 }), null: f({ wide: 8.8, neck: [2.6, 0, 18.4], hunch: 0.1, nod: 0.04 }), mist: f({ wide: 8.6, neck: [2, 0, 18.4] }),
  lin: f({ wide: 9.2, neck: [2, 0, 18.6], grip: 12 }), shen: f({ wide: 8.4, neck: [1.8, 0, 18.2] }), mesh: f({ wide: 13, apart: 2.4, neck: [3.6, 1.2, 16], low: 1 }), pinn: f({ wide: 12, apart: 2, upper: 9.8, lower: 9.8, neck: [1.6, 0, 19], size: 1.03 }),
  lurker: f({ wide: 11, hunch: 0.6, neck: [7.6, 0, 14], nod: 0.12, upper: 11, lower: 11.5, apart: 3.6, low: 2.4 }), tide: f({ wide: 10.6, neck: [1, 0, 17.2], apart: 1 }),
};

/** What the hands do: right hand, its weapon, left hand, its weapon. */
type Hands = readonly number[];
export interface Holds { idle: Hands; /** Added with the beat of the steps, -1 to 1. */ swing: Hands; walk: Hands; wind: Hands; hit: Hands; past: Hands; draw: Hands; loose: Hands }
const h = (R: number[], to: number[], L: number[], up: number[] = [0, 0, 1]): Hands => [...R, ...to, ...L, ...up];
/** A staff in the right hand. */
const STAFF: Holds = {
  idle: h([7, -13.5, 7], [0.06, -0.08, 1], [6, 12, 3]), walk: h([5, -13.5, 5], [0.32, -0.1, 1], [3, 12, 4]), swing: h([-3, 0, 0], [0, 0, 0], [7, 0, 1], [0, 0, 0]),
  wind: h([-3, -14, 12], [-0.7, -0.25, 0.9], [12, 6, 12]), hit: h([15, -4, 11], [1, 0.12, 0.3], [3, 12, 7]), past: h([12, 1, 7], [0.75, 0.75, 0.2], [2, 12, 5]),
  draw: h([5, -9, 20], [-0.2, 0, 1], [8, 8, 17]), loose: h([14, -7, 13], [0.5, 0, 1], [14, 9, 18]),
};
export const HOLDS: Record<Id, Holds> = {
  eos: STAFF, shen: { ...STAFF, idle: h([8, -13, 9], [0.1, -0.06, 1], [4, 11, 3]) }, tide: { ...STAFF, idle: h([8, -15, 7], [0.1, -0.1, 1], [5, 14, 2]), wind: h([-4, -15, 13], [-0.8, -0.5, 0.7], [12, 7, 10]), hit: h([15, -5, 10], [1, 0.3, 0.12], [2, 14, 6]) },
  zhou: {
    idle: h([9, -10, 0], [0.28, 0.72, 0.62], [0, 0, 0]), walk: h([7, -10, 1], [0.1, 0.8, 0.62], [0, 0, 0]), swing: h([-1.5, 0, 1], [0, 0, 0.06], [0, 0, 0], [0, 0, 0]),
    wind: h([-3, -10, 15], [-0.85, 0.1, 0.65], [0, 0, 0]), hit: h([15, -3, 5], [1, 0.1, -0.42], [0, 0, 0]), past: h([13, 0, 1], [0.8, 0.45, -0.55], [0, 0, 0]),
    draw: h([4, -6, 21], [-0.45, 0.2, 1], [0, 0, 0]), loose: h([15, -3, 1], [0.7, 0.05, -0.8], [0, 0, 0]),
  },
  null: {
    idle: h([8, -12, 3], [0.8, -0.4, 0.3], [6, 13, 2], [0.75, 0.55, 0.1]), walk: h([-4, -13, 4], [-0.85, -0.4, 0.05], [-4, 13, 4], [-0.85, 0.4, 0.05]), swing: h([-6, 0, 0], [0, 0, 0], [6, 0, 0], [0, 0, 0]),
    wind: h([-7, -14, 15], [-0.6, -0.6, 0.7], [12, 5, 9], [0.6, -0.7, 0.4]), hit: h([17, 3, 9], [0.8, 0.75, -0.05], [-6, 12, 6], [-0.85, 0.4, 0.1]), past: h([10, 11, 5], [0.05, 1, -0.1], [-6, 13, 7], [-0.7, 0.65, 0.2]),
    draw: h([10, 5, 10], [0.1, 1, 0.45], [10, -5, 12], [0.1, -1, 0.45]), loose: h([11, -15, 12], [0.6, -0.9, 0.15], [11, 15, 12], [0.6, 0.9, 0.15]),
  },
  mist: {
    idle: h([10, -10, 8], [0, 0, 1], [10, 10, 7]), walk: h([1, -12.5, 5], [0, 0, 1], [1, 12.5, 5]), swing: h([-6, 0, 1], [0, 0, 0], [6, 0, 1], [0, 0, 0]),
    wind: h([-4, -14, 17], [0, 0, 1], [11, 7, 10]), hit: h([18, -3, 13], [0, 0, 1], [0, 13, 5]), past: h([15, 2, 8], [0, 0, 1], [0, 13, 5]), draw: h([5, -8, 23], [0, 0, 1], [5, 8, 23]), loose: h([16, -9, 11], [0, 0, 1], [16, 9, 11]),
  },
  lin: {
    idle: h([4, -9, 5], [0.84, 0.52, 0.22], [0, 0, 0]), walk: h([3, -9, 5], [0.72, 0.66, 0.28], [0, 0, 0]), swing: h([-1, 0, 0.6], [0, 0, 0], [0, 0, 0], [0, 0, 0]),
    wind: h([5, -7, 14.5], [1, 0.42, 0.05], [0, 0, 0]), hit: h([-1.5, -7, 15], [1, 0.42, 0.13], [0, 0, 0]), past: h([3, -7, 14], [1, 0.42, 0.05], [0, 0, 0]), draw: h([4, -7.5, 13.5], [1, 0.42, 0.02], [0, 0, 0]), loose: h([-3, -7, 15], [1, 0.42, 0.15], [0, 0, 0]),
  },
  mesh: {
    idle: h([8, -16, 1], [0, 0, 1], [9, 16, 1]), walk: h([2, -16.5, 2], [0, 0, 1], [2, 16.5, 2]), swing: h([-6, 0, 0], [0, 0, 0], [6, 0, 0], [0, 0, 0]),
    wind: h([10, -13, 9], [0, 0, 1], [11, 13, 2]), hit: h([3, -15, 8], [0, 0, 1], [7, 16, 0]), past: h([7, -15, 6], [0, 0, 1], [9, 15, 1]), draw: h([6, -15, 12], [0, 0, 1], [10, 12, 2]), loose: h([1, -16, 10], [0, 0, 1], [8, 16, 0]),
  },
  pinn: {
    idle: h([6, -15, 1], [0, 0, 1], [12, 11, 7], [1, 0.45, 0]), walk: h([0, -15.5, 3], [0, 0, 1], [11, 11, 8], [1, 0.55, 0]), swing: h([-6, 0, 0], [0, 0, 0], [0, 0, 1], [0, 0, 0]),
    wind: h([5, -14, 9], [0, 0, 1], [3, 12, 9], [0.8, 0.8, 0.1]), hit: h([-6, -14, 5], [0, 0, 1], [18, 1, 9], [1, -0.4, -0.05]), past: h([-3, -15, 4], [0, 0, 1], [15, 4, 7], [1, -0.1, -0.05]),
    draw: h([10, -7, 12], [0, 0, 1], [8, 8, 15], [1, 0.3, 0.6]), loose: h([12, -14, 15], [0, 0, 1], [16, 3, 5], [1, -0.1, -0.1]),
  },
  lurker: {
    idle: h([11, -16, 0], [0, 0, 1], [13, 16, 1]), walk: h([5, -17, 1], [0, 0, 1], [5, 17, 1]), swing: h([-9, 0, 0], [0, 0, 0], [9, 0, 0], [0, 0, 0]),
    wind: h([-2, -18, 24], [0, 0, 1], [14, 12, 4]), hit: h([21, -1, 15], [0, 0, 1], [2, 18, 8]), past: h([16, 10, 6], [0, 0, 1], [1, 18, 9]), draw: h([3, -15, 25], [0, 0, 1], [3, 15, 25]), loose: h([20, -10, 8], [0, 0, 1], [20, 10, 8]),
  },
};
/** Weapons whose own forward side is up when they are held level. */
const UPWARD: ReadonlySet<Id> = new Set<Id>(['lin', 'pinn']);
/** Which bones of its own a hero has. */
export const OWN: Record<Id, number> = { eos: 1, zhou: 0, null: 0, mist: 5, lin: 0, shen: 1, mesh: 1, pinn: 1, lurker: 0, tide: 1 };

/** Joint of a limb of two parts: writes joint and end into `out`. */
const bent = new Float64Array(6);
function bend(ax: number, ay: number, az: number, bx: number, by: number, bz: number, l1: number, l2: number, hx: number, hy: number, hz: number): void {
  let dx = bx - ax, dy = by - ay, dz = bz - az; const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, far = Math.max(2, Math.min(d, (l1 + l2) * 0.995)); dx /= d; dy /= d; dz /= d;
  const s = hx * dx + hy * dy + hz * dz; hx -= s * dx; hy -= s * dy; hz -= s * dz; const n = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1, along = (l1 * l1 - l2 * l2 + far * far) / (2 * far), out = Math.sqrt(Math.max(0, l1 * l1 - along * along)) / n;
  bent[0] = ax + dx * along + hx * out; bent[1] = ay + dy * along + hy * out; bent[2] = az + dz * along + hz * out; bent[3] = ax + dx * far; bent[4] = ay + dy * far; bent[5] = az + dz * far;
}

/** Matrices are three rows of four numbers. a = b * c, a may be neither. */
function times(a: Float32Array, o: number, b: Float32Array, p: number, c: Float32Array, q: number): void {
  for (let r = 0; r < 12; r += 4) { const x = b[p + r], y = b[p + r + 1], z = b[p + r + 2]; for (let k = 0; k < 4; k++) a[o + r + k] = x * c[q + k] + y * c[q + 4 + k] + z * c[q + 8 + k] + (k === 3 ? b[p + r + 3] : 0); }
}
function put(m: Float32Array, o: number, xx: number, yx: number, zx: number, tx: number, xy: number, yy: number, zy: number, ty: number, xz: number, yz: number, zz: number, tz: number): void {
  m[o] = xx; m[o + 1] = yx; m[o + 2] = zx; m[o + 3] = tx; m[o + 4] = xy; m[o + 5] = yy; m[o + 6] = zy; m[o + 7] = ty; m[o + 8] = xz; m[o + 9] = yz; m[o + 10] = zz; m[o + 11] = tz;
}
/** Turned about x, then y, then z, and moved. */
function turned(m: Float32Array, o: number, rx: number, ry: number, rz: number, x: number, y: number, z: number): void {
  const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), g = Math.sin(rz);
  put(m, o, e * c, e * d * b - g * a, e * d * a + g * b, x, g * c, g * d * b + e * a, g * d * a - e * b, y, -d, c * b, c * a, z);
}
/** Space along a bone: z runs from a towards b, x looks as far along `forward` as it can. */
function along(m: Float32Array, o: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, fx: number, fy: number, fz: number): void {
  let zx = bx - ax, zy = by - ay, zz = bz - az; const l = Math.sqrt(zx * zx + zy * zy + zz * zz) || 1; zx /= l; zy /= l; zz /= l;
  let s = fx * zx + fy * zy + fz * zz, x = fx - s * zx, y = fy - s * zy, z = fz - s * zz, n = Math.sqrt(x * x + y * y + z * z);
  if (n < 0.05) { s = zz; x = -s * zx; y = -s * zy; z = 1 - s * zz; n = Math.sqrt(x * x + y * y + z * z) || 1; } x /= n; y /= n; z /= n;
  put(m, o, x, zy * z - zz * y, zx, ax, y, zz * x - zx * z, zy, ay, z, zx * y - zy * x, zz, az);
}

const local = new Float32Array(12);
/** All bones of a hero in the space of the whole figure. `t`: seconds, for what turns by itself. `rest`: as the mesh was made, weapons and loose parts laid out beside the body. */
export function solve(id: Id, p: Float32Array | readonly number[], t: number, m: Float32Array, rest = false): void {
  const s = FRAME[id], B = BONE, at = (bone: number): number => bone * 12, hx = p[0], hy = p[1], hz = p[2] - s.low, lean = p[AT.lean] + s.hunch;
  for (let i = 0; i < 2; i++) {
    const side = i ? -1 : 1, q = i ? AT.right : AT.left, pitch = p[q + 3], up = Math.max(0, -pitch), ax = p[q] - up * 1.5, ay = p[q + 1] + side * s.apart, az = p[q + 2] + 4 + up * 4, x = hx, y = hy + side * (4.6 + s.apart * 0.4);
    bend(x, y, hz, ax, ay, az, LEG, LEG, 1, side * 0.25, 0.1); const kx = bent[0], ky = bent[1], kz = bent[2], ex = bent[3], ey = bent[4], ez = bent[5];
    along(m, at(B.thigh + i), x, y, hz, kx, ky, kz, 1, 0, 0); along(m, at(B.shin + i), kx, ky, kz, ex, ey, ez, 1, 0, 0); turned(m, at(B.foot + i), 0, -pitch, side * 0.16 + p[AT.heel + i], ex, ey, ez);
  }
  turned(m, at(B.hips), p[AT.tilt] * 0.4, p[AT.lean] * 0.3, p[AT.twist] * 0.35, hx, hy, hz); turned(m, at(B.torso), p[AT.tilt], lean, p[AT.twist], hx, hy, hz);
  turned(local, 0, -p[AT.tilt] * 0.6, -lean * 0.8 + s.nod + p[AT.nod], -p[AT.twist] * 0.7 + p[AT.look], s.neck[0], s.neck[1], s.neck[2]); times(m, at(B.head), m, at(B.torso), local, 0);
  const rx = p[AT.handR], ry = p[AT.handR + 1], rz = p[AT.handR + 2]; let wx = p[AT.toR], wy = p[AT.toR + 1], wz = p[AT.toR + 2]; const wl = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1; wx /= wl; wy /= wl; wz /= wl;
  const lx = s.grip && !rest ? rx + wx * s.grip : p[AT.handL], ly = s.grip && !rest ? ry + wy * s.grip : p[AT.handL + 1], lz = s.grip && !rest ? rz + wz * s.grip : p[AT.handL + 2];
  for (let i = 0; i < 2; i++) {
    const side = i ? -1 : 1, y = side * s.wide, low = id === 'lurker' ? 0.5 : -0.5; bend(0, y, 15.5, i ? rx : lx, i ? ry : ly, i ? rz : lz, s.upper, s.lower, -0.5, side * 0.8, low); const ex = bent[0], ey = bent[1], ez = bent[2], gx = bent[3], gy = bent[4], gz = bent[5];
    along(local, 0, 0, y, 15.5, ex, ey, ez, 1, 0, 0); times(m, at(B.arm + i), m, at(B.torso), local, 0); along(local, 0, ex, ey, ez, gx, gy, gz, 1, 0, 0); times(m, at(B.fore + i), m, at(B.torso), local, 0);
    // A plate on the shoulder goes with the arm, but only part of the way.
    const dx = ex / s.upper, dy = (side * (ey - y)) / s.upper, dz = (15.5 - ez) / s.upper; turned(local, 0, side * (-0.2 + 0.42 * Math.atan2(Math.max(0, dy), Math.max(0.2, dz))), -0.42 * Math.atan2(dx, Math.max(0.35, dz)), 0, 0, y, 16.5); times(m, at(B.shoulder + i), m, at(B.torso), local, 0);
  }
  const up = UPWARD.has(id), fx = up || id === 'null' ? 0 : 1, fz = up ? 1 : id === 'null' ? -1 : 0, A = at(B.weapon), L = at(B.weapon + 1), O = at(B.more);
  if (rest) { put(m, A, 1, 0, 0, 0, 0, 1, 0, -64, 0, 0, 1, 26); put(m, L, 1, 0, 0, 0, 0, 1, 0, 64, 0, 0, 1, 26); } else {
    along(local, 0, rx, ry, rz, rx + wx, ry + wy, rz + wz, fx, 0, fz); times(m, A, m, at(B.torso), local, 0);
    along(local, 0, lx, ly, lz, lx + p[AT.toL], ly + p[AT.toL + 1], lz + p[AT.toL + 2], fx, 0, fz); times(m, L, m, at(B.torso), local, 0);
  }
  const own = p[AT.own];
  if (id === 'mesh') { const a = rest ? 0.3 : 0.3 + own; along(local, 0, -2, -9, 21.5, -2 + Math.cos(a), -9, 21.5 + Math.sin(a), 0, 0, 1); times(m, O, m, at(B.torso), local, 0); }
  else if (id === 'pinn') { turned(local, 0, rest ? 0 : t * 0.5 + own * 2, 0, 0, 0, 0, 0); turned(spare, 0, 0, -0.45, 0, -4.2, 0, 7.4); times(spare, 12, spare, 0, local, 0); times(m, O, m, at(B.head), spare, 12); }
  else if (id === 'eos' || id === 'shen' || id === 'tide') { const a = rest ? 0 : id === 'tide' ? Math.sin(t * 2.1) * 0.22 + own : id === 'shen' ? Math.sin(t * 1.7) * 0.14 + own * 0.4 : t * 1.1 + own * 3; if (id === 'eos') turned(local, 0, 0, 0, a, 0, 0, 27); else turned(local, 0, 0, a, 0, id === 'shen' ? 8 : 0, 0, id === 'shen' ? 25 : 24); times(m, O, m, A, local, 0); }
  else if (id === 'mist') for (let i = 0; i < 5; i++) {
    // Shards around the shoulders. `own` 0-1 gathers them over the hands, 1-2 sends them forward.
    const a = (i / 5) * Math.PI * 2 + 0.4 + (rest ? 0 : t * 0.8), g = rest ? 0 : Math.min(1, Math.max(0, own)), o = rest ? 0 : Math.min(1, Math.max(0, own - 1)), r = rest ? 44 : 19 - 9 * g + 10 * o;
    const x = hx - 1 + Math.cos(a) * r + 6 * g + 22 * o, y = Math.sin(a) * r, z = 41 + (rest ? 0 : Math.sin(t * 2 + i * 2) * 2.4) + 15 * g - 24 * o; along(m, O + i * 12, x, y, z, x + 0.12 + 2.2 * o, y + Math.cos(a) * 0.2, z + 1 - 0.9 * o, 1, 0.3 * i, 0);
  }
}
const spare = new Float32Array(24);

/** Standing with arms and legs away from the body, so that nothing shades what it will not touch. */
export const REST = (id: Id): number[] => { const w = FRAME[id].wide; return [0, 0, 26.5, -FRAME[id].hunch * 0.4, 0, 0, 0, 6.4, 0, 0, 0, -6.4, 0, 0, 2, -(w + 13), 5, 0, 0, 1, 2, w + 13, 5, 0, 0, 1, 0, 0, 0, 0, 0]; };

/** Inverse of a matrix that only turns and moves. */
function back(o: Float32Array, i: number, m: Float32Array): void { const [a, b, c, x, d, e, g, y, k, l, n, z] = m.subarray(i, i + 12); put(o, i, a, d, k, -(a * x + d * y + k * z), b, e, l, -(b * x + e * y + l * z), c, g, n, -(c * x + g * y + n * z)); }
/** What takes the mesh back into the space of each of its bones. */
export function unbind(id: Id): Float32Array { const m = new Float32Array(BONES * 12), o = new Float32Array(BONES * 12); for (let i = 0; i < BONES; i++) put(m, i * 12, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0); solve(id, REST(id), 0, m, true); for (let i = 0; i < BONES; i++) back(o, i * 12, m); return o; }
export { times, put };
