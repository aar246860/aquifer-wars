import { HERO_IDS, WHO, ROSTER } from '../sim/roster';
import { POSE, type Unit } from '../sim/units';
import { BLOW } from '../sim/world';
import { Springs } from './motion';
import { AT, BONE, BONES, FRAME, HOLDS, LEG, POSE_N, solve, times, unbind, type Holds, type Id } from './rig';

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
/** Feet that stand stay where they are on the ground: whoever stops, turns or is thrown back takes steps to get under the body again. Px and radians of the error that calls for a step, seconds of a step, px of its height. */
const STEP = { far: 3.2, turn: 0.42, time: 0.135, quick: 0.075, high: 4.8 } as const;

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
  id: Id = 'eos'; yaw = 0; private t = 0; private mirror = 1; private wasT = 0; private jolt = 0; private joltX = 0; private joltY = 0; private joltT = 9; private joltA = 0; private fresh = true; private fallen = 0; private was = Act.rest;

  /** Both feet in the world: where each stands, east and south, and which way it points; where it came from, where it goes, and how far a step has got (1: it stands). */
  private readonly spot = new Float64Array(6); private readonly from = new Float64Array(6); private readonly to = new Float64Array(6); private readonly going = new Float64Array([1, 1]); private readonly pace = new Float64Array(2); private stands = false; private last = 1; private px = 0; private py = 0;
  /** Where in its two steps the walk is. It starts anew with every walk, so that the foot which stands in front stays and the other goes first. */
  phase = 0; private walks = false; private strode = 0; private v = 0; private fore = 1; private side_ = 0; private readonly begun = new Float64Array(2); private readonly aloft = new Float64Array(2); private dirX = 1; private dirY = 0; private anew = false;

  /** Set before `step` by whoever knows more than the unit tells: how much of the wait for a blow already on its way is over (0: none), and what is left of a blow that landed after its preparation, 0-1, by hand or let go. */
  wait = 0; late = 0; byHand = false;
  constructor() { const { f, z, r } = this.springs; z.fill(0.8); for (let i = AT.left; i < AT.handR; i++) z[i] = 0.95; z[EXTRA.yaw] = 0.95; f[AT.own] = 6; z[AT.own] = 0.75; f[EXTRA.east] = f[EXTRA.south] = 2.6; z[EXTRA.east] = z[EXTRA.south] = 0.4; r[EXTRA.east] = r[EXTRA.south] = -0.3; f[EXTRA.up] = 3; z[EXTRA.up] = 0.5; f[EXTRA.go] = 5; z[EXTRA.go] = 1; }
  private gait(go: number, dt: number): number { const p = this.springs; p.goal[EXTRA.go] = go; p.run(EXTRA.go, 1, dt); return p.y[EXTRA.go]; }

  /** Px of the ground for both steps of this figure: the long go with longer ones. */
  get cycle(): number { return CYCLE * FRAME[this.id].size * GROWN; }
  wear(who: number): void { this.id = HERO_IDS[who]; this.off = unbind(this.id) as Float32Array<ArrayBuffer>; this.fresh = true; this.jolt = 0; this.joltT = 9; this.mirror = 1; }
  /** Steps out as new: no way back from wherever it was. */
  reset(): void { this.wait = this.late = 0; this.fresh = true; this.fallen = 0; this.jolt = 0; this.joltT = 9; }
  /** A blow that flies in the direction `a`: the back gives way with it at once and comes back slowly. A light one does not wipe out what is left of a heavy one. */
  struck(a: number, k: number): void { const d = a - this.yaw, had = this.jolt * this.sway(), now = Math.min(1, 0.4 + k * 0.85); if (now < had) return; this.jolt = now; this.joltT = 0.02; this.joltX = Math.cos(d); this.joltY = Math.sin(d); this.joltA = a; }
  private sway(): number { const t = this.joltT; return t < 0.05 ? ease(t / 0.05) : 1 - ease((t - 0.05) / 0.26); }

  private stepping(u: Unit, go: number, f: number, l: number): number {
    const way = u.stride - this.strode; this.strode = u.stride; if (way > 0 && way < 40) this.phase += way / this.cycle; this.fore = f; this.side_ = l;
    const v = Math.sqrt(u.gx * u.gx + u.gy * u.gy) || 1, ex = u.gx / v, ey = u.gy / v, turns = this.walks && go > 0.3 && ex * this.dirX + ey * this.dirY < 0.8; if (this.stands || turns) { this.dirX = ex; this.dirY = ey; } else { this.dirX += (ex - this.dirX) * 0.15; this.dirY += (ey - this.dirY) * 0.15; }
    if (go > 0.3 && (this.stands || turns)) {
      // How far in front each foot is, seen along the way. In a sharp turn the one on the ground stays there.
      const a = this.kept[0] * f + this.kept[1] * l, b = this.kept[3] * f + this.kept[4] * l, i = turns && this.going[0] !== this.going[1] ? (this.going[0] >= 1 ? 0 : 1) : a >= b ? 0 : 1, q = Math.min(turns ? 0.36 : 0.3, Math.max(0.04, (REACH - (i ? b : a)) / (4 * REACH))); this.phase = q + (i ? 0.5 : 0); this.anew = turns;
    }
    return this.phase;
  }
  private act(u: Unit): Act {
    if (!u.live) return Act.fall; if (u.air > 0) return Act.thrown; if (this.late > 0) return this.byHand ? Act.hit : Act.loose; if (u.dash && u.push > 0) return Act.dash; if (u.slot >= 0 || this.wait > 0) return Act.draw;
    if (u.pose === POSE.cast) return u.poseT < 0.34 ? Act.loose : Act.rest; if (u.swing > 0) return Act.wind;
    return u.pose === POSE.strike ? (u.poseT < 0.075 ? Act.hit : u.poseT < BLOW.after + 0.07 ? Act.past : Act.rest) : Act.rest;
  }
  /** Copies one way of holding things into the goal, the other way round for a blow with the other hand. */
  private take(h: Holds[keyof Holds], k = 1, add = false): void {
    const o = this.hands, m = this.mirror; for (let i = 0; i < 12; i++) { const j = m > 0 ? i : (i + 6) % 12, v = h[j] * (m < 0 && i % 3 === 1 ? -1 : 1) * k; o[i] = add ? o[i] + v : v; }
  }

  /** `dt` is 0 while the match stands still or the hero is held by a blow. */
  step(u: Unit, dt: number, x = u.x, y = u.y): void {
    // The blow lands in the very picture in which it counts: the arm is there before the hitstop holds it.
    const now = this.act(u); if (now !== this.was) { this.was = now; if ((now === Act.hit || now === Act.loose) && !this.fresh && u.who !== WHO.lin && u.who !== WHO.mesh) { for (let i = 0; i < 3; i++) this.step(u, 1 / 60, x, y); return; } }
    const { goal: g, hands: o, springs: p, id } = this, hold = HOLDS[id], how = now, melee = u.shot <= 0, gun = u.who === WHO.lin || u.who === WHO.mesh; this.t += dt; const { t } = this;
    if (u.pose === POSE.strike && u.swing > 0 && u.poseT < this.wasT) { if (u.who === WHO.null || u.who === WHO.lurker) this.mirror = -this.mirror; } this.wasT = u.poseT; if (how === Act.rest && u.who !== WHO.null && u.who !== WHO.lurker) this.mirror = 1;
    const v = Math.sqrt(u.gx * u.gx + u.gy * u.gy), go = u.push > 0 ? 0 : Math.min(1, (this.v = v) / 40), full = Math.min(1.15, v / 130), c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const f = v > 1 ? (u.gx * c + u.gy * s) / v : 1, l = v > 1 ? (u.gx * s - u.gy * c) / v : 0, w = this.fresh ? go : this.gait(go, dt), phase = this.stepping(u, go, f, l), beat = Math.cos(TAU * phase), breath = Math.sin(t * 2.3 + u.id * 1.7);

    // ---- arms, and how the back goes with them
    let lean = 0.05, twist = 0, tilt = 0, nod = 0, hx = 0, hz = 26, own = 0, fa = 5, za = 0.82, spread = 0, low = 0;
    if (how === Act.rest) {
      this.take(hold.walk, w); this.take(hold.idle, 1 - w, true); this.take(hold.swing, beat * w, true); for (const i of [2, 8]) o[i] += breath * 0.45 * (1 - w);
      lean += 0.15 * w * full * f; twist = 0.17 * beat * w; tilt = -0.09 * l * w; nod = -0.03 * breath * (1 - w); if (gun && id === 'lin') twist = -0.1 + 0.07 * beat * w;
    } else if (how === Act.wind) { this.take(hold.wind); fa = 13; lean = gun ? 0 : -0.14; twist = gun ? 0.1 : (melee ? -0.62 : -0.46) * this.mirror; hx = gun ? 0 : -3.4; low = 2.2; spread = 0.7; own = id === 'mist' ? 0.7 : id === 'mesh' ? 0.12 : 0.2; }
    else if (how === Act.hit) { this.take(hold.hit); fa = 24; za = 0.72; lean = gun ? -0.16 : melee ? 0.4 : 0.3; twist = gun ? -0.12 : (melee ? 0.55 : 0.42) * this.mirror; hx = gun ? -3 : 6; low = gun ? 1.4 : 3.8; spread = 1; own = id === 'mist' ? 1.8 : id === 'mesh' ? 0.3 : 1; }
    else if (how === Act.past) { this.take(hold.past); fa = 8; za = 0.7; lean = gun ? 0 : 0.24; twist = gun ? 0 : 0.36 * this.mirror; hx = gun ? -1 : 3.6; low = 2.4; spread = 0.8; own = id === 'mist' ? 0.5 : id === 'mesh' ? 0.08 : 0.5; }
    else if (how === Act.draw) { const q = u.slot >= 0 ? 1 - u.wind / Math.max(0.05, ROSTER[u.who].skills[u.slot].wind) : 1, big = u.slot === 3 ? 1.3 : 1 + 0.35 * this.wait; const more = 0.55 + 0.6 * ease(q), shake = Math.sin(t * 47) * 0.02 * q; this.take(hold.draw); fa = 9; lean = -0.14 * big * more + shake; twist = -0.24 * more + shake; hx = -2.6 * big * more; low = 3.2 * big * more; o[2] += 1.6 * q; o[8] += 1.6 * q; spread = 0.7; nod = -0.1; own = (id === 'mesh' ? 0.75 : 1) * ease(q * 1.5); }
    else if (how === Act.loose) { const q = this.late > 0 ? 1 - this.late : u.poseT / 0.34; this.take(hold.loose); fa = q < 0.3 ? 20 : 7; za = 0.7; lean = gun ? -0.2 * (1 - q) : 0.32 * (1 - q * 0.5); twist = 0.24 * (1 - q); hx = gun ? -3 : 4 * (1 - q * 0.5); low = 2.2 * (1 - q); spread = 0.8; own = id === 'mist' ? 2 - q : id === 'mesh' ? 0.75 * (1 - q) : 1 - q; }
    else if (how === Act.dash) { this.take(u.slot >= 0 || melee ? hold.hit : hold.walk); fa = 14; lean = 0.52; hx = 5; low = 4.2; nod = -0.25; own = 1; }
    else if (how === Act.thrown) { this.take(hold.idle); o[0] = -6; o[2] += 12; o[6] = -4; o[8] += 13; fa = 7; lean = -0.5 + 0.2 * Math.sin(t * 9); tilt = 0.35 * Math.sin(t * 7); nod = 0.3; low = -1; }
    else { const q = ease(this.fallen * 2.6); this.take(hold.idle); o[2] -= 9 * q; o[8] -= 9 * q; o[0] += 5 * q; o[6] += 5 * q; fa = 9; lean = 1.05 * q; nod = 0.5 * q; tilt = 0.3 * q; hx = 3 * q; low = 14 * q; spread = 0.4; }
    // The barrel lies across the chest: the chest turns away until the barrel points where the shot goes.
    if (id === 'lin' && how >= Act.wind && how <= Act.loose) { twist = -0.4; if (how === Act.loose) lean = -0.1 * (1 - Math.min(1, u.poseT / 0.34)); else if (how === Act.hit) lean = -0.08; }
    if (u.stun > 0 && how !== Act.fall) { nod += 0.42; lean += 0.14; tilt += 0.1 * Math.sin(t * 5); low += 1.4; }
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
    const turn = u.face - (this.fresh ? u.face : p.y[EXTRA.yaw]), near = u.face - Math.round(turn / TAU) * TAU, quick = how === Act.wind || how === Act.hit || how === Act.draw ? 12 : k > 0.5 ? 7.5 : 4.2, fast = how === Act.hit || how === Act.dash ? 16 : 9;
    if (this.fresh) { this.fresh = false; for (let i = 0; i < POSE_N; i++) p.rest(i, g[i]); p.rest(EXTRA.yaw, u.face); p.rest(EXTRA.go, go); p.rest(EXTRA.east, 0); p.rest(EXTRA.south, 0); p.rest(EXTRA.up, 0); }
    else if (dt > 0) {
      const { goal, f: rate, z: damp, r: lead } = p; goal[EXTRA.yaw] = near; rate[EXTRA.yaw] = quick; lead[EXTRA.yaw] = k > 0.5 ? 0.3 : 0;
      for (let i = 0; i < POSE_N; i++) { goal[i] = g[i]; if (i >= AT.left && i < AT.handR) { rate[i] = k > 0.5 ? 26 : fast; lead[i] = k > 0.5 ? 1.9 : 0; } else if (i >= AT.handR && i < AT.nod) { rate[i] = fa; damp[i] = za; } else if (i !== AT.own) rate[i] = i < 3 ? fast : fa * 0.9; }
      const vx = u.push > 0 ? u.vx : u.gx, vy = u.push > 0 ? u.vy : u.gy, m = Math.min(1, 150 / (Math.sqrt(vx * vx + vy * vy) + 1)); goal[EXTRA.east] = -vx * 0.07 * m; goal[EXTRA.south] = -vy * 0.07 * m; goal[EXTRA.up] = Math.min(1.4, v / 130) * 2.4; p.run(0, EXTRA.go, dt);
    }
    for (let i = 0; i < POSE_N; i++) this.pose[i] = p.y[i]; this.yaw = p.y[EXTRA.yaw]; this.drift[0] = p.y[EXTRA.east]; this.drift[1] = p.y[EXTRA.south]; this.drift[2] = p.y[EXTRA.up];
    // The eyes are first, then the back, then the hips; the feet follow one after the other.
    const lag = Math.max(-1.5, Math.min(1.5, near - this.yaw)), { pose: o_ } = this; o_[AT.twist] -= Math.max(-0.75, Math.min(0.75, lag * 0.7)); o_[AT.look] = -Math.max(-0.5, Math.min(0.5, lag * 0.5));
    this.joltT += dt; const j = this.jolt * this.sway(); if (j > 0) { o_[AT.lean] += 0.48 * j * this.joltX; o_[AT.nod] += 0.36 * j * this.joltX; o_[AT.tilt] += 0.36 * j * this.joltY; o_[AT.twist] += 0.4 * j * this.joltY; o_[0] += 3.4 * j * this.joltX; o_[1] -= 3 * j * this.joltY; o_[2] -= 1.8 * j; }
    this.plant(how, go > 0.3 || how === Act.dash || how === Act.thrown || how === Act.fall, lag, dt, x, y, j);
  }

  /** Legs of somebody who does not walk. Everything is kept in the world and only then turned into the space of the figure. */
  private plant(how: Act, moves: boolean, lag: number, dt: number, x: number, y: number, j: number): void {
    const { pose, spot, from, to, going, pace, begun, springs: p } = this, scale = FRAME[this.id].size * GROWN, apart = FRAME[this.id].apart, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    if (moves) {
      const walks = how !== Act.dash && how !== Act.thrown && how !== Act.fall; this.px = x; this.py = y;
      if (!walks) { this.stands = this.walks = false; for (let i = 0; i < 2; i++) { pose[AT.heel + i] = 0; this.keep(i); } return; }
      const { phase } = this, full = Math.min(1.15, this.v / 130);
      for (let i = 0; i < 2; i++) {
        const at = i ? AT.right : AT.left, o = i * 3, side = i ? -1 : 1, q0 = phase + i * 0.5, q = q0 - Math.floor(q0), down = q < 0.5; tread(q);
        const gx = (foot[0] * this.fore + 0.8) * scale, gy = (side * (4.9 + apart) + foot[0] * this.side_ * 0.85) * scale, tx = x + c * gx + s * gy, ty = y + s * gx - c * gy; let high = foot[1] * Math.min(1, 0.4 + full * 0.6);
        // Out of a leap there is nothing to go on from; out of standing the foot is where it stood.
        if (!this.walks && !this.stands) { spot[o] = tx; spot[o + 1] = ty; going[i] = down ? 1 : 0; from[o] = from[o + 1] = 0; begun[i] = down ? 0 : (q - 0.5) * 2; }
        else if (!this.walks) { going[i] = 1; begun[i] = 0; }
        if (down) { if (going[i] < 1) { going[i] = 1; spot[o] = tx; spot[o + 1] = ty; } }
        else {
          const t = (q - 0.5) * 2; if (going[i] >= 1 || this.anew) { going[i] = 0; begun[i] = Math.min(0.8, t); this.aloft[i] = this.kept[o + 2]; from[o] = spot[o] - tx; from[o + 1] = spot[o + 1] - ty; }
          const g = Math.min(1, Math.max(0, (t - begun[i]) / (0.96 - begun[i]))), left = 1 - ease(g); spot[o] = tx + from[o] * left; spot[o + 1] = ty + from[o + 1] * left; if (begun[i] > 0.05) { const up = Math.min(1, g * 3); high = high * up + this.aloft[i] * (1 - up); }
        }
        // No leg is longer than it is: whoever turns sharply takes the foot along.
        const ex = spot[o] - x, ey = spot[o + 1] - y, far = Math.sqrt(ex * ex + ey * ey), most = (REACH + 5 + apart) * scale; if (far > most) { spot[o] = x + ex * most / far; spot[o + 1] = y + ey * most / far; }
        const wx = (spot[o] - x) / scale, wy = (spot[o + 1] - y) / scale; pose[at] = wx * c + wy * s; pose[at + 1] = wx * s - wy * c - side * apart; pose[at + 2] = high; pose[at + 3] = foot[2] * this.fore; pose[AT.heel + i] = 0; spot[o + 2] = this.yaw; this.keep(i); for (let n = 0; n < 4; n++) p.rest(at + n, pose[at + n]);
      }
      this.walks = true; this.stands = this.anew = false; this.reach(apart); return;
    }
    this.walks = false;
    const wasX = this.px, wasY = this.py; this.px = x; this.py = y; const gone = (x - wasX) ** 2 + (y - wasY) ** 2 > 3600;
    if (!this.stands || gone) {
      this.stands = true; for (let i = 0; i < 2; i++) { const side = i ? -1 : 1, fx = this.kept[i * 3] * scale, fy = (this.kept[i * 3 + 1] + side * apart) * scale, o = i * 3; spot[o] = wasX + c * fx + s * fy; spot[o + 1] = wasY + s * fx - c * fy; if (gone) { spot[o] += x - wasX; spot[o + 1] += y - wasY; } spot[o + 2] = this.yaw; going[i] = 1; if (this.kept[o + 2] > 1.2) this.lift(i, how, 0.3); }
    }
    // Where both should stand, seen from where the body will soon look; a heavy blow asks for half a step back.
    const ahead = this.yaw + Math.max(-1.2, Math.min(1.2, lag)), ca = Math.cos(ahead), sa = Math.sin(ahead), back = this.jolt > 0.55 && j > 0.25 ? 7.5 : 0, bx = Math.cos(this.joltA) * back, by = Math.sin(this.joltA) * back; let worst = -1, most = 1;
    for (let i = 0; i < 2; i++) {
      const at = i ? AT.right : AT.left, o = i * 3, side = i ? -1 : 1, gx = this.goal[at] * scale, gy = (this.goal[at + 1] + side * apart) * scale; to[o] = x + ca * gx + sa * gy + bx; to[o + 1] = y + sa * gx - ca * gy + by; to[o + 2] = ahead;
      if (going[i] >= 1) { const bad = Math.max(Math.hypot(to[o] - spot[o], to[o + 1] - spot[o + 1]) / STEP.far, Math.abs(to[o + 2] - spot[o + 2]) / STEP.turn) + (i === this.last ? 0 : 0.15); if (bad > most) { most = bad; worst = i; } }
    }
    if (worst >= 0 && dt > 0 && going[1 - worst] > 0.62) this.lift(worst, how, 0);
    for (let i = 0; i < 2; i++) {
      const at = i ? AT.right : AT.left, o = i * 3, side = i ? -1 : 1; let high = 0, e = 1;
      if (going[i] < 1) { going[i] = Math.min(1, going[i] + dt * pace[i]); const g = going[i]; e = ease(g); for (let q = 0; q < 3; q++) spot[o + q] = from[o + q] + (to[o + q] - from[o + q]) * e; high = Math.sin(Math.PI * g) * STEP.high; }
      const ex = (spot[o] - x) / scale, ey = (spot[o + 1] - y) / scale; pose[at] = ex * c + ey * s; pose[at + 1] = ex * s - ey * c - side * apart; pose[at + 2] = high; pose[at + 3] = high > 0 ? 0.3 * Math.cos(Math.PI * going[i]) * -1 : this.goal[at + 3]; pose[AT.heel + i] = Math.max(-1.1, Math.min(1.1, this.yaw - spot[o + 2])); this.keep(i);
      // The springs of the legs are where the feet are, so that the walk goes on from here.
      for (let q = 0; q < 4; q++) p.rest(at + q, pose[at + q]);
    }
    this.reach(apart);
  }
  /** A leg has its length: the hips come down until both feet can be reached. */
  private reach(apart: number): void {
    const { pose } = this, { low } = FRAME[this.id];
    for (let i = 0; i < 2; i++) { const at = i ? AT.right : AT.left, side = i ? -1 : 1, up = Math.max(0, -pose[at + 3]), dx = pose[at] - up * 1.5 - pose[0], dy = pose[at + 1] + side * apart - pose[1] - side * (4.6 + apart * 0.4); pose[2] = Math.min(pose[2], pose[at + 2] + 4 + up * 4 + low + Math.sqrt(Math.max(60, (LEG * 1.985) ** 2 - dx * dx - dy * dy))); }
  }
  private readonly kept = new Float64Array(6);
  private keep(i: number): void { const at = i ? AT.right : AT.left; for (let q = 0; q < 3; q++) this.kept[i * 3 + q] = this.pose[at + q]; }
  private lift(i: number, how: Act, begun: number): void { const o = i * 3; for (let q = 0; q < 3; q++) this.from[o + q] = this.spot[o + q]; this.going[i] = begun; this.pace[i] = 1 / (how === Act.hit || how === Act.past || how === Act.loose || this.joltT < 0.12 ? STEP.quick : STEP.time); this.last = i; }

  /** Bones and skin for a picture. Leaning is px aside for each px of height; `tall` and `long` stretch upwards and along the blow. */
  bend(lx: number, ly: number, tall: number, long: number, high: number): void {
    const { root: r, bones: b, turned: q, skin, off, yaw } = this, k = FRAME[this.id].size * GROWN, c = Math.cos(yaw), s = Math.sin(yaw), wide = 1 / Math.sqrt(Math.max(0.5, tall * long)), up = k * tall; solve(this.id, this.pose, this.t, b);
    // Forward and left of the figure, up; the world counts south downwards.
    r[0] = c * k * long * wide; r[1] = s * k * wide; r[2] = lx * up; r[3] = 0; r[4] = s * k * long * wide; r[5] = -c * k * wide; r[6] = ly * up; r[7] = 0; r[8] = 0; r[9] = 0; r[10] = up; r[11] = high;
    for (let i = 0; i < BONES; i++) { times(q, i * 12, r, 0, b, i * 12); times(skin, i * 12, q, i * 12, off, i * 12); }
    for (let i = 0; i < 2; i++) { const o = (BONE.foot + i) * 12; this.feet[i * 2] = q[o + 3] + q[o] * 1.6; this.feet[i * 2 + 1] = q[o + 7] + q[o + 4] * 1.6; this.feet[4 + i] = Math.max(0, q[o + 11] - 4); }
  }
}
