import { HERO_IDS, WHO, ROSTER } from '../sim/roster';
import { POSE, type Unit } from '../sim/units';
import { BLOW } from '../sim/world';
import { Springs } from './motion';
import { AT, BONE, BONES, FRAME, HOLDS, POSE_N, solve, times, unbind, type Holds, type Id } from './rig';

const TAU = Math.PI * 2;
/** Px of the way that both feet take together, and how far in front of the hips a foot comes down. */
export const CYCLE = 58, REACH = CYCLE / 4;
/** In the match everybody is a little larger than modelled, to be read from far away. */
export const GROWN = 1.13;
/** Springs of one figure: every number of the pose, then the way it looks, the cloth (east, south, up) and how much it walks. */
const EXTRA = { yaw: POSE_N, east: POSE_N + 1, south: POSE_N + 2, up: POSE_N + 3, go: POSE_N + 4 } as const, EACH = POSE_N + 5;
const ease = (t: number): number => { const v = t < 0 ? 0 : t > 1 ? 1 : t; return v * v * (3 - 2 * v); };
/** Which way of holding things is asked for. */
const enum Act { rest, wind, hit, past, draw, loose, dash, thrown, fall }

/** Where a foot is within a step: 0 to 0.5 it stands and the body passes over it, then it swings to the front. Writes way, lift and pitch. */
const foot = new Float64Array(3);
export function tread(q: number): void {
  q -= Math.floor(q);
  if (q < 0.5) { foot[0] = REACH - 4 * REACH * q; foot[1] = 0; foot[2] = q > 0.38 ? -(q - 0.38) * 4.6 : q < 0.07 ? (0.07 - q) * 4.5 : 0; return; }
  const t = (q - 0.5) * 2; foot[0] = -REACH + 2 * REACH * ease(t); foot[1] = Math.sin(Math.PI * t) * 7.5; foot[2] = -0.55 * (1 - t) * (1 - t * 0.6) + 0.32 * t * t;
}
export { foot };

/**
 * One hero who moves: takes from the match what the unit is doing and keeps a pose that runs after it with inertia. Legs and arms
 * are asked separately, so that somebody can strike while walking. Nothing of it goes back into the match.
 */
export class Actor {
  readonly pose = new Float32Array(POSE_N); private readonly goal = new Float64Array(POSE_N); private readonly hands = new Float64Array(12); private readonly springs = new Springs(EACH);
  /** Bones in the space of the figure, and what the mesh is bent with, in the space of the world around its place. */
  readonly bones = new Float32Array(BONES * 12); readonly skin = new Float32Array(BONES * 12); private readonly turned = new Float32Array(BONES * 12); private readonly root = new Float32Array(12); private off = new Float32Array(BONES * 12);
  /** How far cloth is carried off, px of the world: east, south, up. */
  readonly drift = new Float32Array(3);
  /** Way of both feet on the ground around its place: left east, south, right east, south; and how high each is. */
  readonly feet = new Float32Array(6);
  id: Id = 'eos'; yaw = 0; private t = 0; private mirror = 1; private wasT = 0; private jolt = 0; private joltY = 0; private fresh = true; private fallen = 0; private was = Act.rest;

  /** Px of the ground for both steps of this figure: the long go with longer ones. */
  get cycle(): number { return CYCLE * FRAME[this.id].size * GROWN; }
  wear(who: number): void { this.id = HERO_IDS[who]; this.off = unbind(this.id) as Float32Array<ArrayBuffer>; this.fresh = true; this.jolt = 0; this.mirror = 1; }
  /** Steps out as new: no way back from wherever it was. */
  reset(): void { this.fresh = true; this.fallen = 0; this.jolt = 0; }
  /** A blow from the direction `a`. */
  struck(a: number, k: number): void { const d = a - this.yaw; this.jolt = Math.min(1, this.jolt + 0.7 + k * 0.6); this.joltY = Math.sin(d); }

  private act(u: Unit): Act {
    if (!u.live) return Act.fall; if (u.air > 0) return Act.thrown; if (u.dash && u.push > 0) return Act.dash; if (u.slot >= 0) return Act.draw;
    if (u.pose === POSE.cast) return u.poseT < 0.34 ? Act.loose : Act.rest; if (u.swing > 0) return Act.wind;
    return u.pose === POSE.strike ? (u.poseT < 0.075 ? Act.hit : u.poseT < BLOW.after + 0.07 ? Act.past : Act.rest) : Act.rest;
  }
  /** Copies one way of holding things into the goal, the other way round for a blow with the other hand. */
  private take(h: Holds[keyof Holds], k = 1, add = false): void {
    const o = this.hands, m = this.mirror; for (let i = 0; i < 12; i++) { const j = m > 0 ? i : (i + 6) % 12, v = h[j] * (m < 0 && i % 3 === 1 ? -1 : 1) * k; o[i] = add ? o[i] + v : v; }
  }

  /** `dt` is 0 while the match stands still or the hero is held by a blow. */
  step(u: Unit, dt: number): void {
    // The blow lands in the very picture in which it counts: the arm is there before the hitstop holds it.
    const now = this.act(u); if (now !== this.was) { this.was = now; if ((now === Act.hit || now === Act.loose) && !this.fresh && u.who !== WHO.lin && u.who !== WHO.mesh) { for (let i = 0; i < 3; i++) this.step(u, 1 / 60); return; } }
    const { goal: g, hands: o, springs: p, id } = this, hold = HOLDS[id], how = now, melee = u.shot <= 0, gun = u.who === WHO.lin || u.who === WHO.mesh; this.t += dt; const { t } = this;
    if (u.pose === POSE.strike && u.swing > 0 && u.poseT < this.wasT) { if (u.who === WHO.null || u.who === WHO.lurker) this.mirror = -this.mirror; } this.wasT = u.poseT; if (how === Act.rest && u.who !== WHO.null && u.who !== WHO.lurker) this.mirror = 1;
    const v = Math.sqrt(u.gx * u.gx + u.gy * u.gy), go = u.push > 0 ? 0 : Math.min(1, v / 40), full = Math.min(1.15, v / 130), c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const f = v > 1 ? (u.gx * c + u.gy * s) / v : 1, l = v > 1 ? (u.gx * s - u.gy * c) / v : 0, w = this.fresh ? go : p.to(EXTRA.go, go, dt, 5, 1, 0), phase = u.stride / this.cycle, beat = Math.cos(TAU * phase), breath = Math.sin(t * 2.3 + u.id * 1.7);

    // ---- arms, and how the back goes with them
    let lean = 0.05, twist = 0, tilt = 0, nod = 0, hx = 0, hz = 26, own = 0, fa = 5, za = 0.82, spread = 0, low = 0;
    if (how === Act.rest) {
      this.take(hold.walk, w); this.take(hold.idle, 1 - w, true); this.take(hold.swing, beat * w, true); for (const i of [2, 8]) o[i] += breath * 0.45 * (1 - w);
      lean += 0.15 * w * full * f; twist = 0.17 * beat * w; tilt = -0.09 * l * w; nod = -0.03 * breath * (1 - w); if (gun && id === 'lin') twist = -0.1 + 0.07 * beat * w;
    } else if (how === Act.wind) { this.take(hold.wind); fa = 13; lean = gun ? 0 : -0.14; twist = gun ? 0.1 : (melee ? -0.62 : -0.46) * this.mirror; hx = gun ? 0 : -3.4; low = 2.2; spread = 0.7; own = id === 'mist' ? 0.7 : id === 'mesh' ? 0.12 : 0.2; }
    else if (how === Act.hit) { this.take(hold.hit); fa = 24; za = 0.72; lean = gun ? -0.16 : melee ? 0.4 : 0.3; twist = gun ? -0.12 : (melee ? 0.55 : 0.42) * this.mirror; hx = gun ? -3 : 6; low = gun ? 1.4 : 3.8; spread = 1; own = id === 'mist' ? 1.8 : id === 'mesh' ? 0.3 : 1; }
    else if (how === Act.past) { this.take(hold.past); fa = 8; za = 0.7; lean = gun ? 0 : 0.24; twist = gun ? 0 : 0.36 * this.mirror; hx = gun ? -1 : 3.6; low = 2.4; spread = 0.8; own = id === 'mist' ? 0.5 : id === 'mesh' ? 0.08 : 0.5; }
    else if (how === Act.draw) { const q = 1 - u.wind / Math.max(0.05, ROSTER[u.who].skills[u.slot].wind), big = u.slot === 3 ? 1.3 : 1; const more = 0.55 + 0.6 * ease(q), shake = Math.sin(t * 47) * 0.02 * q; this.take(hold.draw); fa = 9; lean = -0.14 * big * more + shake; twist = -0.24 * more + shake; hx = -2.6 * big * more; low = 3.2 * big * more; o[2] += 1.6 * q; o[8] += 1.6 * q; spread = 0.7; nod = -0.1; own = (id === 'mesh' ? 0.75 : 1) * ease(q * 1.5); }
    else if (how === Act.loose) { const q = u.poseT / 0.34; this.take(hold.loose); fa = q < 0.3 ? 20 : 7; za = 0.7; lean = gun ? -0.2 * (1 - q) : 0.32 * (1 - q * 0.5); twist = 0.24 * (1 - q); hx = gun ? -3 : 4 * (1 - q * 0.5); low = 2.2 * (1 - q); spread = 0.8; own = id === 'mist' ? 2 - q : id === 'mesh' ? 0.75 * (1 - q) : 1 - q; }
    else if (how === Act.dash) { this.take(u.slot >= 0 || melee ? hold.hit : hold.walk); fa = 14; lean = 0.52; hx = 5; low = 4.2; nod = -0.25; own = 1; }
    else if (how === Act.thrown) { this.take(hold.idle); o[0] = -6; o[2] += 12; o[6] = -4; o[8] += 13; fa = 7; lean = -0.5 + 0.2 * Math.sin(t * 9); tilt = 0.35 * Math.sin(t * 7); nod = 0.3; low = -1; }
    else { const q = ease(this.fallen * 2.6); this.take(hold.idle); o[2] -= 9 * q; o[8] -= 9 * q; o[0] += 5 * q; o[6] += 5 * q; fa = 9; lean = 1.05 * q; nod = 0.5 * q; tilt = 0.3 * q; hx = 3 * q; low = 14 * q; spread = 0.4; }
    // The barrel lies across the chest: the chest turns away until the barrel points where the shot goes.
    if (id === 'lin' && how >= Act.wind && how <= Act.loose) { twist = -0.4; if (how === Act.loose) lean = -0.1 * (1 - u.poseT / 0.34); else if (how === Act.hit) lean = -0.08; }
    if (u.stun > 0 && how !== Act.fall) { nod += 0.42; lean += 0.14; tilt += 0.1 * Math.sin(t * 5); low += 1.4; }
    this.jolt = Math.max(0, this.jolt - dt * 4.6); if (this.jolt > 0) { const j = this.jolt * this.jolt; nod -= 0.55 * j; lean -= 0.34 * j; twist += 0.6 * j * this.joltY; tilt -= 0.2 * j * this.joltY; }
    if (how === Act.fall) this.fallen += dt; else this.fallen = 0;

    // ---- legs: the ground carries them, so they take their time from the way and not from a clock
    g[AT.lean] = lean; g[AT.twist] = twist; g[AT.tilt] = tilt; g[AT.nod] = nod; g[AT.own] = own;
    const k = how === Act.dash || how === Act.thrown || how === Act.fall ? 0 : w, wide = 6.4 - 1.5 * k;
    g[0] = hx + 1.2 * k * f; g[1] = Math.sin(TAU * phase) * 1.1 * k; g[2] = hz - low * (1 - 0.4 * k) - 1.3 * k + (0.95 * Math.cos(2 * TAU * phase + 0.5) * k + 0.28 * breath * (1 - k));
    for (let i = 0; i < 2; i++) {
      const at = i ? AT.right : AT.left, side = i ? -1 : 1; let x = side * (2.6 + 6.5 * spread) + (i ? 0 : hx * 0.8), y = side * (wide + spread * 0.8), z = 0, pitch = i && spread > 0.6 ? -0.28 * spread : 0;
      if (how === Act.dash) { x = side > 0 ? 15 : -17; y = side * 4.4; z = side > 0 ? 4 : 7; pitch = side > 0 ? 0.25 : -0.9; } else if (how === Act.thrown) { x = side * 5 + 6; z = 5 + side * 2; pitch = -0.6; } else if (how === Act.fall) { const q = ease(this.fallen * 2.6); x = side * 3 - 9 * q; pitch = -0.9 * q; }
      if (k > 0) { tread(phase + (i ? 0.5 : 0)); x += (foot[0] * f - x + 0.8) * k; y += (side * 4.9 + foot[0] * l * 0.85 - y) * k; z += (foot[1] * Math.min(1, 0.4 + full * 0.6) - z) * k; pitch += (foot[2] * f - pitch) * k; }
      g[at] = x; g[at + 1] = y; g[at + 2] = z; g[at + 3] = pitch;
    }
    for (let i = 0; i < 6; i++) { g[AT.handR + i] = o[i]; g[AT.handL + i] = o[6 + i]; }

    // ---- everything after its goal. Planted feet follow at once, the rest has weight.
    const turn = u.face - (this.fresh ? u.face : p.y[EXTRA.yaw]), near = u.face - Math.round(turn / TAU) * TAU, quick = how === Act.wind || how === Act.hit || how === Act.draw ? 15 : 7.5, fast = how === Act.hit || how === Act.dash ? 16 : 9;
    if (this.fresh) { this.fresh = false; for (let i = 0; i < POSE_N; i++) p.rest(i, g[i]); p.rest(EXTRA.yaw, u.face); p.rest(EXTRA.go, go); p.rest(EXTRA.east, 0); p.rest(EXTRA.south, 0); p.rest(EXTRA.up, 0); }
    else if (dt > 0) {
      p.to(EXTRA.yaw, near, dt, quick, 0.95, 0.3); for (let i = 0; i < POSE_N; i++) { if (i >= AT.left && i < AT.handR) p.to(i, g[i], dt, k > 0.5 ? 26 : fast, 0.95, k > 0.5 ? 1.9 : 0); else if (i >= AT.handR && i < AT.nod) p.to(i, g[i], dt, fa, za, 0); else if (i === AT.own) p.to(i, g[i], dt, 6, 0.75, 0); else p.to(i, g[i], dt, i < 3 ? fast : fa * 0.9, 0.8, 0); }
      const x = u.push > 0 ? u.vx : u.gx, y = u.push > 0 ? u.vy : u.gy, m = Math.min(1, 150 / (Math.sqrt(x * x + y * y) + 1)); p.to(EXTRA.east, -x * 0.07 * m, dt, 2.6, 0.4, -0.3); p.to(EXTRA.south, -y * 0.07 * m, dt, 2.6, 0.4, -0.3); p.to(EXTRA.up, Math.min(1.4, v / 130) * 2.4, dt, 3, 0.5, 0);
    }
    for (let i = 0; i < POSE_N; i++) this.pose[i] = p.y[i]; this.yaw = p.y[EXTRA.yaw]; this.drift[0] = p.y[EXTRA.east]; this.drift[1] = p.y[EXTRA.south]; this.drift[2] = p.y[EXTRA.up];
    // Whoever turns on the spot moves the feet too, and the back is there before the hips.
    const lag = Math.max(-0.7, Math.min(0.7, near - this.yaw)); this.pose[AT.twist] -= lag * 0.6; if (k < 0.3) { const a = Math.min(1, Math.abs(lag) * 2.4); this.pose[AT.left + 2] += a * 2.6; this.pose[AT.right + 2] += a * 1.2; }
  }

  /** Bones and skin for a picture. Leaning is px aside for each px of height; `tall` and `long` stretch upwards and along the blow. */
  bend(lx: number, ly: number, tall: number, long: number, high: number): void {
    const { root: r, bones: b, turned: q, skin, off, yaw } = this, k = FRAME[this.id].size * GROWN, c = Math.cos(yaw), s = Math.sin(yaw), wide = 1 / Math.sqrt(Math.max(0.5, tall * long)), up = k * tall; solve(this.id, this.pose, this.t, b);
    // Forward and left of the figure, up; the world counts south downwards.
    r[0] = c * k * long * wide; r[1] = s * k * wide; r[2] = lx * up; r[3] = 0; r[4] = s * k * long * wide; r[5] = -c * k * wide; r[6] = ly * up; r[7] = 0; r[8] = 0; r[9] = 0; r[10] = up; r[11] = high;
    for (let i = 0; i < BONES; i++) { times(q, i * 12, r, 0, b, i * 12); times(skin, i * 12, q, i * 12, off, i * 12); }
    for (let i = 0; i < 2; i++) { const o = (BONE.foot + i) * 12; this.feet[i * 2] = q[o + 3] + r[0] * 1.6; this.feet[i * 2 + 1] = q[o + 7] + r[4] * 1.6; this.feet[4 + i] = Math.max(0, q[o + 11] - 4); }
  }
}
