import { BUILDINGS, UNITS, type FactionId } from '../../data';
import type { Sim } from '../../engine/sim';
import type { PlayerId, SimEvent } from '../../engine/types';
import { LIFT } from './atlas';
import type { Light } from './compositor';
import { tremor } from './feel';
import { PUFF } from './shaders';

export type Color = readonly [number, number, number];
export const EMBER: Color = [1, 0.36, 0.07], HOT: Color = [1, 0.72, 0.36];
const CYAN: Color = [0.1, 1, 0.88], GOLD: Color = [1, 0.62, 0.12], LIME: Color = [0.5, 1, 0.06], PALE: Color = [0.85, 1, 0.45], AMBER: Color = [1, 0.5, 0.04], RED: Color = [1, 0.12, 0.05], GREEN: Color = [0.08, 1, 0.5], VIOLET: Color = [0.5, 0.2, 1];
/** Light of a faction, and what goes with it. */
export const TINT: Record<FactionId, readonly [Color, Color]> = { analyticals: [CYAN, GOLD], numerics: [EMBER, HOT], agents: [LIME, PALE], stochastics: [GREEN, VIOLET] };
const TAU = Math.PI * 2;

interface Glow { x: number; y: number; z: number; reach: number; color: Color; power: number; life: number; max: number }
interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; color: Color; fall: number; point: boolean }
interface Smoke { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; grow: number; seed: number; tone: number }
interface Flare { x: number; y: number; size: number; color: Color; life: number; max: number }
interface Ring { x: number; y: number; from: number; to: number; color: Color; life: number; max: number }
/** `stream` bends like a streamline, its `image` is broken, `points` and `ray` run straight, `wild` hits nothing. */
type BeamKind = 'stream' | 'image' | 'points' | 'ray' | 'wild';
interface Beam { kind: BeamKind; x0: number; y0: number; x1: number; y1: number; bow: number; color: Color; life: number; max: number }
interface Row { x0: number; y0: number; x1: number; y1: number; life: number; max: number; seed: number }

export const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const roll = (a: number, b: number): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** What happens: turns events of the match into light, sparks, smoke and marks that burn out by themselves. */
export class Action {
  /** Clock of the pictures: stands still while the match does. */
  time = 0;
  dt = 0;
  /** When a unit last shot, and when it was last hit. */
  readonly fired = new Map<number, number>();
  readonly struck = new Map<number, number>();
  /** New holes and burns since the last picture. */
  decals: number[] = [];
  private glows: Glow[] = [];
  private sparks: Spark[] = [];
  private smoke: Smoke[] = [];
  private flares: Flare[] = [];
  private beams: Beam[] = [];
  private rings: Ring[] = [];
  private rows: Row[] = [];
  private blow = { at: -9, strength: 0, angle: 0 };
  private shots = 0;

  constructor(private readonly calm: () => boolean) {}

  /** How far the camera is off its place after a heavy blow. */
  get offset(): [number, number] { return this.calm() ? [0, 0] : tremor(this.time - this.blow.at, this.blow.strength, this.blow.angle); }

  /** Reads one tick of events. Fights in the fog stay dark. */
  consume(sim: Sim, viewer: PlayerId): void {
    const seen = (x: number, y: number): boolean => sim.fog[viewer].visibleAt(x, y);
    for (const ev of sim.events) if ('x' in ev ? seen(ev.x, ev.y) : 'x0' in ev ? seen(ev.x0, ev.y0) || seen(ev.x1, ev.y1) : false) this.event(sim, ev, seen);
  }

  private event(sim: Sim, ev: SimEvent, seen: (x: number, y: number) => boolean): void {
    const tint = (id: number): readonly [Color, Color] => { const u = sim.units.get(id); return TINT[u ? UNITS[u.type].faction : 'numerics']; };
    switch (ev.e) {
      case 'beam': { this.beam(sim, ev); break; }
      case 'shot': {
        if (ev.kind === 'tool') break;
        this.fired.set(ev.id, this.time);
        const heavy = ev.kind === 'arty', { x, y } = ev, [color, second] = tint(ev.id);
        this.flash(x, y, 16, heavy ? 210 : 140, color, heavy ? 9 : 5, 0.09);
        this.flares.push({ x, y: y - 12, size: heavy ? 40 : 24, color: second, life: 0.08, max: 0.08 });
        this.spray(x, y, 12, ev.angle, 0.45, heavy ? 16 : 7, heavy ? 260 : 170, second);
        this.cloud(x + Math.cos(ev.angle) * 14, y + Math.sin(ev.angle) * 14, 6, heavy ? 5 : 2, heavy ? 10 : 7, Math.cos(ev.angle) * 46, Math.sin(ev.angle) * 46, 0.1);
        if (heavy) this.shake(2.2, ev.angle);
        break;
      }
      case 'hit':
        this.struck.set(ev.id, this.time);
        if (ev.shield) { this.flash(ev.x, ev.y, 14, 70, CYAN, 2.4, 0.16); this.ring(ev.x, ev.y - 8, 10, 22, CYAN, 0.2); } else { this.spray(ev.x, ev.y, 9, rnd(0, TAU), 1.4, 5, 150, HOT); this.flash(ev.x, ev.y, 12, 80, EMBER, 2.2, 0.1); }
        break;
      case 'splash':
        this.blast(ev.x, ev.y, 1.15, true, [EMBER, HOT]);
        for (const id of ev.hits) this.struck.set(id, this.time);
        break;
      case 'death': {
        const faction = ev.building ? BUILDINGS[ev.building].faction : UNITS[ev.unit!].faction, hall = !!ev.building && BUILDINGS[ev.building].role === 'hall';
        this.blast(ev.x, ev.y, hall ? 4 : ev.building ? 2.6 : ev.unit === 'mesh' ? 1.7 : 0.85, false, TINT[faction], faction === 'agents');
        if (ev.building) this.ring(ev.x, ev.y, 20, hall ? 260 : 130, TINT[faction][0], 0.5);
        break;
      }
      case 'ultimate': { const [a, b] = TINT[ev.faction]; this.flash(ev.x, ev.y, 40, 320, a, 8, 0.4); this.ring(ev.x, ev.y, 10, 170, a, 0.45); this.ring(ev.x, ev.y, 10, 130, b, 0.45); this.shake(3, -Math.PI / 2); break; }
      case 'wave': this.flash(ev.x, ev.y, 46, 420, CYAN, 12, 0.35); this.shake(6, -Math.PI / 2); break;
      case 'waveHit': this.struck.set(ev.id, this.time); this.spray(ev.x, ev.y, 10, rnd(0, TAU), 1.8, 9, 210, CYAN); this.spray(ev.x, ev.y, 10, rnd(0, TAU), 1.8, 5, 170, GOLD); break;
      case 'mode':
        if (ev.mode === 'siege') {
          // Dust where the four feet come down, not over the hull.
          for (const [fx, fy] of [[-25, -23], [25, -23], [-25, 23], [25, 23]]) this.cloud(ev.x + fx, ev.y + fy, 0, 2, 7, fx, fy, 0.14);
          this.shake(1.2, Math.PI / 2);
        } else if (ev.mode === 'burrowed') for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; this.cloud(ev.x + Math.cos(a) * 14, ev.y + Math.sin(a) * 10, 0, 1, 7, Math.cos(a) * 30, Math.sin(a) * 24, 0.13); }
        else if (ev.mode === 'implicit') this.ring(ev.x, ev.y, 34, 14, EMBER, 0.3);
        break;
      case 'spike': this.fired.set(ev.id, this.time); this.rows.push({ x0: ev.x0, y0: ev.y0, x1: ev.x1, y1: ev.y1, life: 0.5, max: 0.5, seed: this.shots++ }); this.flash((ev.x0 + ev.x1) / 2, (ev.y0 + ev.y1) / 2, 12, 110, GREEN, 3.4, 0.35); this.flash(ev.x1, ev.y1, 14, 100, VIOLET, 5, 0.35); break;
      case 'misfire': this.fired.set(ev.id, this.time); this.beams.push({ kind: 'wild', x0: ev.x0, y0: ev.y0 - 13, x1: ev.x1, y1: ev.y1, bow: 0, color: AMBER, life: 0.42, max: 0.42 }); this.flash(ev.x0, ev.y0, 18, 110, AMBER, 4, 0.16); this.spray(ev.x1, ev.y1, 2, rnd(0, TAU), 1.8, 6, 130, AMBER); break;
      case 'runaway': this.spray(ev.x, ev.y, 14, 0, Math.PI, 12, 160, AMBER); this.flash(ev.x, ev.y, 16, 110, AMBER, 4, 0.25); break;
      case 'overheat': this.spray(ev.x, ev.y, 18, 0, Math.PI, 20, 210, RED); this.flash(ev.x, ev.y, 26, 160, RED, 7, 0.35); this.ring(ev.x, ev.y, 8, 46, RED, 0.4); this.cloud(ev.x, ev.y, 24, 4, 9, 0, 0, 0.25); break;
      case 'mutate': for (let i = 0; i < 22; i++) this.mote(ev.x, ev.y, rnd(2, 14), rnd(-60, 60), rnd(-60, 60), rnd(30, 90), rnd(0.35, 0.8), [GREEN, PALE, VIOLET][i % 3], 60); this.flash(ev.x, ev.y, 14, 130, GREEN, 5, 0.4); break;
      case 'collapse': for (let i = 0; i < 18; i++) { const a = rnd(0, TAU), v = rnd(8, 40); this.mote(ev.x + rnd(-12, 12), ev.y + rnd(-8, 8), rnd(4, 26), Math.cos(a) * v, Math.sin(a) * v, rnd(20, 60), rnd(0.4, 0.9), i % 3 ? LIME : PALE, -10); } this.flash(ev.x, ev.y, 18, 90, LIME, 3, 0.3); break;
      case 'landed':
        for (const id of ev.ids) {
          const u = sim.units.get(id);
          if (!u || !seen(u.x, u.y)) continue;
          // A cloud of points comes down and takes the shape of a unit.
          for (let i = 0; i < 26; i++) { const life = rnd(0.25, 0.5), dx = rnd(-46, 46), dy = rnd(-34, 34), up = rnd(60, 120); this.mote(u.x + dx, u.y + dy, up, -dx / life, -dy / life, -up / life, life, i % 3 ? LIME : PALE, 0); }
          this.flash(u.x, u.y, 24, 130, LIME, 5, 0.5); this.ring(u.x, u.y, 40, 14, LIME, 0.45);
        }
        break;
      case 'distill': this.travel(ev.fx, ev.fy, ev.x, ev.y, 5, LIME, PALE); break;
      case 'mine': {
        const { faction } = sim.players[ev.owner];
        // Augers throw up slurry; the standpipe takes its sample without a splash.
        if (faction === 'numerics') { this.cloud(ev.x + rnd(-10, 10), ev.y + 14, 2, 2, 5, 0, 10, 0.09); for (let i = 0; i < 6; i++) this.mote(ev.x + rnd(-12, 12), ev.y + 12, 4, rnd(-40, 40), rnd(-26, 26), rnd(60, 150), rnd(0.35, 0.7), i % 3 ? [0.1, 0.06, 0.035] : [0.08, 0.28, 0.5], 340); }
        else if (faction === 'agents') this.travel(ev.x + rnd(-10, 10), ev.y + 10, ev.x, ev.y - 60, 6, LIME, PALE);
        break;
      }
      // Solder: a few hot drops that fall, and the light of the seam.
      case 'weld': this.spray(ev.x, ev.y, 10, 0, Math.PI, 5, 110, HOT); this.flash(ev.x, ev.y, 12, 90, HOT, 3.6, 0.12); this.flares.push({ x: ev.x, y: ev.y - 8, size: 14, color: HOT, life: 0.1, max: 0.1 }); break;
      case 'subside': for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, r = rnd(40, 84); this.cloud(ev.x + Math.cos(a) * r, ev.y + Math.sin(a) * r, 1, 1, 9, Math.cos(a) * 20, Math.sin(a) * 20, 0.16); } break;
      case 'complete': this.ring(ev.x, ev.y, 20, 84, [0.9, 0.95, 1], 0.5); this.flash(ev.x, ev.y, 40, 200, HOT, 4, 0.3); break;
      case 'compact': this.cloud(ev.x + rnd(-34, 34), ev.y + rnd(20, 40), 0, 1, 8, 0, 0, 0.1); this.spray(ev.x + rnd(-30, 30), ev.y + rnd(-10, 30), 4, 0, Math.PI, 5, 120, EMBER); this.flash(ev.x, ev.y, 20, 150, EMBER, 2.5, 0.2); break;
      case 'recompile': this.spray(ev.x, ev.y, 20, 0, Math.PI, 6, 80, EMBER); break;
      case 'wall': this.ring(ev.x, ev.y, 10, 70, CYAN, 0.35); this.flash(ev.x, ev.y, 24, 200, CYAN, 5, 0.35); break;
      case 'wallHit': this.spray(ev.x, ev.y, 18, 0, Math.PI, 8, 130, CYAN); this.flash(ev.x, ev.y, 20, 80, CYAN, 2.6, 0.12); break;
      case 'wallDown': this.spray(ev.x, ev.y, 16, 0, Math.PI, 18, 140, CYAN); this.flash(ev.x, ev.y, 20, 120, CYAN, 4, 0.25); break;
      default: break;
    }
  }

  private beam(sim: Sim, ev: Extract<SimEvent, { e: 'beam' }>): void {
    for (const u of sim.units.values()) if (u.lastShot === sim.tick && u.type === ev.unit && Math.hypot(u.x - ev.x0, u.y - ev.y0) < u.r + 7) { this.fired.set(u.id, this.time); break; }
    const a = Math.atan2(ev.y1 - ev.y0, ev.x1 - ev.x0), len = Math.hypot(ev.x1 - ev.x0, ev.y1 - ev.y0), x = ev.x0 + Math.cos(a) * 6, y = ev.y0 + Math.sin(a) * 6, straight = ev.unit === 'blackbox' || ev.unit === 'pinn', color = TINT[UNITS[ev.unit].faction][0];
    const life = ev.unit === 'blackbox' ? 0.18 : ev.unit === 'pinn' ? 0.3 : 0.26, base = { x0: x, y0: y - 14, x1: ev.x1, y1: ev.y1 - 6, color, life, max: life }, bow = straight ? 0 : Math.min(34, len * 0.2) * (this.shots++ % 2 ? 1 : -1);
    this.beams.push({ ...base, kind: ev.unit === 'pinn' ? 'ray' : straight ? 'points' : 'stream', bow });
    // The image-well mage fires a real stream and its mirror image.
    if (ev.unit === 'mirror') this.beams.push({ ...base, kind: 'image', bow: -bow });
    const k = ev.unit === 'blackbox' ? 0.55 : 1;
    this.flash(x, y, 18, 170, color, 7 * k, 0.09); this.flash(ev.x1, ev.y1, 12, 130, color, 5 * k, 0.16);
    this.flares.push({ x, y: y - 14, size: 26 * k, color, life: 0.07, max: 0.07 }, { x: ev.x1, y: ev.y1 - 7, size: 20 * k, color, life: 0.12, max: 0.12 });
    this.spray(x, y, 17, a, 0.5, straight ? 1 : 4, 150, color); this.spray(ev.x1, ev.y1, 9, a + Math.PI, 1.1, straight ? 4 : 9, 190, color);
    if (ev.unit === 'pinn') this.ring(ev.x1, ev.y1 - 4, 4, 24, color, 0.3);
  }

  /** Shell or wreck going off: light, glowing splinters, dark smoke, and a hole that stays. `points`: it comes apart into data. */
  private blast(x: number, y: number, k: number, shell: boolean, [color, second]: readonly [Color, Color], points = false): void {
    this.flash(x, y, 20, 150 + 70 * k, color, 9 + 3 * k, 0.2 + 0.06 * k);
    this.flares.push({ x, y: y - 6, size: 44 * k, color: HOT, life: 0.09, max: 0.09 });
    const n = Math.round(20 * k);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd(-0.2, 0.2), v = 220 * Math.sqrt(k) * rnd(0.3, 1);
      if (points) this.mote(x, y, 6, Math.cos(a) * v, Math.sin(a) * v, rnd(30, 150), rnd(0.3, 0.7), i % 3 ? color : second, 260);
      else this.spray(x, y, 5, a, 0.12, 1, 270 * Math.sqrt(k), i % 2 ? color : shell ? HOT : second, 1.5);
    }
    this.cloud(x, y, 8, Math.round(8 * k), 12 * Math.sqrt(k), 0, 0, 0.035);
    this.decals.push(x, y, (shell ? 25 : 28) * Math.sqrt(k), (shell ? 90 : 55) + Math.random() * 0.99);
    this.shake(Math.min(8, shell ? 3.4 : 2.2 * k), rnd(0, TAU));
  }

  private shake(strength: number, angle: number): void { if (strength >= this.blow.strength * Math.exp(-8 * (this.time - this.blow.at))) this.blow = { at: this.time, strength, angle }; }
  private flash(x: number, y: number, z: number, reach: number, color: Color, power: number, life: number): void { this.glows.push({ x, y, z, reach, color, power, life, max: life }); }
  private ring(x: number, y: number, from: number, to: number, color: Color, life: number): void { this.rings.push({ x, y, from, to, color, life, max: life }); }
  /** A square data point, or a drop. */
  private mote(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, color: Color, fall: number): void { this.sparks.push({ x, y, z, vx, vy, vz, life, max: life, size: rnd(1.5, 2.4), color, fall, point: true }); }
  private travel(x0: number, y0: number, x1: number, y1: number, n: number, a: Color, b: Color): void { for (let i = 0; i < n; i++) { const life = rnd(0.35, 0.6); this.mote(x0 + rnd(-6, 6), y0 + rnd(-6, 6), 8, (x1 - x0) / life, (y1 - y0) / life, 0, life, i % 3 ? a : b, 0); } }

  spray(x: number, y: number, z: number, angle: number, cone: number, n: number, speed: number, color: Color, size = 1.1): void {
    for (let i = 0; i < n; i++) { const a = angle + rnd(-cone, cone), v = speed * rnd(0.35, 1), life = rnd(0.16, 0.5); this.sparks.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(20, 150), life, max: life, size: size * rnd(0.7, 1.2), color, fall: 520, point: false }); }
  }

  cloud(x: number, y: number, z: number, n: number, size: number, vx: number, vy: number, tone: number): void {
    for (let i = 0; i < n; i++) { const life = rnd(0.7, 1.7); this.smoke.push({ x: x + rnd(-7, 7), y: y + rnd(-5, 5), z: z + rnd(0, 8), vx: vx * rnd(0.3, 1.3) + rnd(-12, 12), vy: vy * rnd(0.3, 1.3) + rnd(-8, 8), vz: rnd(14, 40), life, max: life, size: size * rnd(0.6, 1), grow: size * rnd(0.7, 1.3), seed: Math.random(), tone: tone * rnd(0.7, 1.3) }); }
  }
  /** Thin smoke behind a shell. */
  trail(x: number, y: number, z: number): void { this.smoke.push({ x: x + rnd(-2, 2), y: y + rnd(-2, 2), z, vx: 0, vy: 0, vz: 6, life: 0.55, max: 0.55, size: 4, grow: 7, seed: Math.random(), tone: 0.08 }); }

  update(dt: number): void {
    this.time += dt; this.dt = dt;
    const alive = <T extends { life: number }>(list: T[], most: number): T[] => { const left = list.filter((p) => (p.life -= dt) > 0); return left.length > most ? left.slice(left.length - most) : left; };
    this.glows = alive(this.glows, 28); this.sparks = alive(this.sparks, 700); this.smoke = alive(this.smoke, 140); this.flares = alive(this.flares, 60); this.beams = alive(this.beams, 80); this.rings = alive(this.rings, 40); this.rows = alive(this.rows, 30);
    for (const p of this.sparks) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= p.fall * dt;
      if (p.fall > 100) { const k = Math.exp(-2.6 * dt); p.vx *= k; p.vy *= k; }
      if (p.z < 0) { p.z = 0; p.vz *= -0.35; p.vx *= 0.6; p.vy *= 0.6; }
    }
    for (const p of this.smoke) { p.x += (p.vx + 6) * dt; p.y += p.vy * dt; p.z += p.vz * dt; const k = Math.exp(-1.7 * dt); p.vx *= k; p.vy *= k; p.vz *= Math.exp(-0.7 * dt); }
    for (const m of [this.fired, this.struck]) for (const [id, at] of m) if (this.time - at > 1) m.delete(id);
  }

  lights(): Light[] { return this.glows.map((g) => { const k = (g.life / g.max) ** 1.5 * g.power; return { x: g.x, y: g.y, z: g.z, reach: g.reach, color: [g.color[0] * k, g.color[1] * k, g.color[2] * k] }; }); }

  /** Everything in the air, as puffs. Smoke takes the colour of the lights around it. */
  draw(puffs: number[], lights: readonly Light[]): void {
    for (const p of this.smoke) {
      const k = p.life / p.max, c = [p.tone, p.tone * 0.96, p.tone * 0.92], size = p.size + p.grow * (1 - k);
      for (const l of lights) { const d = Math.hypot(l.x - p.x, l.y - p.y, l.z - p.z), f = Math.max(0, 1 - d / l.reach) ** 2 * 0.05; if (f > 0) for (let i = 0; i < 3; i++) c[i] += l.color[i] * f * (0.4 + p.tone); }
      puffs.push(p.x, p.y - p.z * LIFT, size, 0, size, PUFF.smoke, 1 - k, p.seed, c[0], c[1], c[2], Math.min(1, k * 1.8) * Math.min(1, (p.max - p.life) * 9) * 0.5);
    }
    for (const r of this.rows) this.splinters(puffs, r);
    for (const b of this.beams) this.stream(puffs, b);
    for (const p of this.sparks) {
      const k = p.life / p.max, l = 0.016, y = p.y - p.z * LIFT;
      if (p.point) puffs.push(p.x, y, p.size, 0, p.size, PUFF.point, 0, 0, ...p.color, Math.min(1, k * 2.4));
      else puffs.push(p.x, y, p.vx * l, (p.vy - p.vz * LIFT) * l, p.size, PUFF.streak, 0, 0, p.color[0] * 2.4, p.color[1] * (0.6 + 1.6 * k), p.color[2] * (0.4 + 1.6 * k), Math.min(1, k * 2));
    }
    for (const r of this.rings) { const k = r.life / r.max, s = r.from + (r.to - r.from) * (1 - k ** 2); puffs.push(r.x, r.y, s, 0, s, PUFF.ring, Math.min(0.4, 3.4 / s), 0, ...r.color, 1.3 * k); }
    for (const f of this.flares) { const k = f.life / f.max, s = f.size * (1.25 - 0.4 * k); puffs.push(f.x, f.y, s, 0, s, PUFF.flash, 0, 0, f.color[0], f.color[1], f.color[2], 2.6 * k); }
  }

  /** Crystals that break out of the ground one after the other. */
  private splinters(puffs: number[], r: Row): void {
    const dx = r.x1 - r.x0, dy = r.y1 - r.y0, l = Math.hypot(dx, dy) || 1, t = 1 - r.life / r.max;
    for (let d = 14, i = 0; d <= l; d += 8, i++) {
      const k = Math.max(0, Math.min(1, (t * 2.6 - d / l) * 5)) * Math.min(1, (1 - t) * 3.5); if (k < 0.05) continue;
      const side = (roll(r.seed, i) - 0.5) * 13, h = (9 + roll(r.seed, i + 40) * 9 + (d > l - 20 ? 7 : 0)) * k, lean = (roll(r.seed, i + 80) - 0.5) * 9 + (dx / l) * 5, x = r.x0 + (dx * d) / l - (dy / l) * side, y = r.y0 + (dy * d) / l + (dx / l) * side, c = i % 3 ? VIOLET : GREEN;
      puffs.push(x + lean * 0.5, y - h * 0.5, lean * 0.5, -h, 3.8 * Math.min(1, k * 1.4), PUFF.shard, 0, 0, c[0] * 0.9 + 0.1, c[1] * 0.9 + 0.1, c[2], 1);
    }
  }

  private stream(puffs: number[], b: Beam): void {
    const k = b.life / b.max, len = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) || 1, ux = (b.x1 - b.x0) / len, uy = (b.y1 - b.y0) / len;
    const line = (off: number, width: number, a: number): void => { puffs.push((b.x0 + b.x1) / 2 - uy * off, (b.y0 + b.y1) / 2 + ux * off, (b.x1 - b.x0) / 2, (b.y1 - b.y0) / 2, width, PUFF.beam, 0, 0, ...b.color, a); };
    if (b.kind === 'points') {
      // Samples running down the line: no wave, no curve, just points.
      line(0, 2.2, 0.55 * k);
      for (let d = (1 - k) * 14, i = 0; d < len; d += 9, i++) puffs.push(b.x0 + ux * d, b.y0 + uy * d, 2.5, 0, 2.5, PUFF.point, 0, 0, ...(i % 2 ? b.color : PALE), Math.min(1, k * 1.6));
    } else if (b.kind === 'ray') {
      // The residual on either side shrinks to nothing.
      line(0, 8 * (0.4 + 0.6 * k), Math.min(1.2, k * 2.2)); line(8 * k, 1.8, 0.8 * k); line(-8 * k, 1.8, 0.8 * k);
    } else {
      const wild = b.kind === 'wild', at = (t: number): [number, number] => { const s = Math.sin(Math.PI * t ** 0.85) * b.bow + (wild ? (roll(Math.floor(b.life * 24), Math.round(t * 18)) - 0.5) * 9 : 0); return [b.x0 + (b.x1 - b.x0) * t - uy * s, b.y0 + (b.y1 - b.y0) * t + ux * s]; };
      let [x, y] = at(0);
      for (let i = 1; i <= 18; i++) { const [u, v] = at(i / 18); if (b.kind === 'stream' || i % 2) puffs.push((x + u) / 2, (y + v) / 2, (u - x) / 2, (v - y) / 2, (wild ? 3.5 : 5.5) * (0.35 + 0.65 * k), PUFF.beam, 0, 0, ...b.color, Math.min(1.1, k * 2) * (b.kind === 'image' ? 0.7 : 1)); x = u; y = v; }
    }
  }
}
