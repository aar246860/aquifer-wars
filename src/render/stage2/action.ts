import { FEW, quality } from '../quality';
import { BUILDINGS, FISSURE, TIDE, UNITS, type FactionId } from '../../data';
import { BRANCHES } from '../../data/branches';
import { TILE } from '../../engine/constants';
import type { Sim } from '../../engine/sim';
import type { PlayerId, SimEvent } from '../../engine/types';
import { LIFT } from './atlas';
import type { Light } from './compositor';
import { tremor } from './feel';
import { TIDE_FAR, TIDE_R } from '../streamFx';
import { PUFF } from './shaders';
import { Unfinished } from '../construct/sites';

export type Color = readonly [number, number, number];
export const EMBER: Color = [1, 0.36, 0.07], HOT: Color = [1, 0.72, 0.36], WET: Color = [0.16, 0.62, 1];
const FOAM: Color = [0.72, 0.93, 1];
const CYAN: Color = [0.1, 1, 0.88], GOLD: Color = [1, 0.62, 0.12], LIME: Color = [0.5, 1, 0.06], PALE: Color = [0.85, 1, 0.45], AMBER: Color = [1, 0.5, 0.04], RED: Color = [1, 0.12, 0.05], GREEN: Color = [0.08, 1, 0.5], VIOLET: Color = [0.5, 0.2, 1];
/** Light of a faction, and what goes with it. */
/** Water of the lag machine, and of the stream that comes out of the ground. */
const SEA: Color = [0.03, 0.3, 0.46], MOSS: Color = [0.03, 0.34, 0.26], BLOOD: Color = [0.5, 0.05, 0.02];
/** Drops of an enemy's water. */
const HURT: Color = [1, 0.17, 0.08];
export const TINT: Record<FactionId, readonly [Color, Color]> = { analyticals: [CYAN, GOLD], numerics: [EMBER, HOT], agents: [LIME, PALE], stochastics: [GREEN, VIOLET] };
const TAU = Math.PI * 2;

interface Glow { x: number; y: number; z: number; reach: number; color: Color; power: number; life: number; max: number }
interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; color: Color; fall: number; point: boolean; /** A clod that turns over as it flies: how fast. */ rock?: number; /** That clod is a square cell of a grid. */ cell?: boolean; /** A drop: a short streak in its own colour. */ wet?: boolean }
interface Smoke { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; grow: number; seed: number; tone: number }
interface Flare { x: number; y: number; size: number; color: Color; life: number; max: number }
interface Ring { x: number; y: number; from: number; to: number; color: Color; life: number; max: number }
/** `stream` bends like a streamline, its `image` is broken, `points` and `ray` run straight, `wild` hits nothing, an `arc` is jagged and never holds still. */
type BeamKind = 'stream' | 'image' | 'points' | 'ray' | 'wild' | 'arc';
interface Beam { kind: BeamKind; x0: number; y0: number; x1: number; y1: number; bow: number; color: Color; life: number; max: number }
/** Column of water that shoots up, stands for a moment and falls together. */
interface Jet { x: number; y: number; high: number; life: number; max: number; seed: number; /** Colour of its water instead of the usual blue, and how much light is in it. */ tone?: Color; /** A short splash that hides nobody: no white water at its foot, and thin. */ slim?: boolean; light?: number }
/** Wall of water that runs over the ground, outwards or back to the middle. */
interface Swash { x: number; y: number; from: number; to: number; high: number; color: Color; life: number; max: number; seed: number }
interface Row { x0: number; y0: number; x1: number; y1: number; life: number; max: number; seed: number }

export const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const roll = (a: number, b: number): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Who may have hurt somebody: the nearest enemy soldier. Asked once in a while for each of them, as many hits follow each other. */
const blamed = new Map<number, { by: PlayerId; tick: number }>();
function blameOf(sim: Sim, hurt: { id: number; x: number; y: number; owner: PlayerId }): PlayerId {
  const known = blamed.get(hurt.id);
  if (known && sim.tick >= known.tick && sim.tick - known.tick < 24) return known.by;
  if (blamed.size > 400) blamed.clear();
  let best: PlayerId = hurt.owner, near = Infinity;
  for (const u of sim.units.values()) { if (!sim.foes(u.owner, hurt.owner)) continue; const d = (u.x - hurt.x) ** 2 + (u.y - hurt.y) ** 2; if (d < near) { near = d; best = u.owner; } }
  blamed.set(hurt.id, { by: best, tick: sim.tick });
  return best;
}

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
  /** When a chain last hit somebody, and who fell a moment ago. */
  readonly chained = new Map<number, number>();
  fallen: { id: number; owner: PlayerId; x: number; y: number; at: number }[] = [];
  /** Where and when something went off, so that many at once do not add up to a white field. */
  private booms: { x: number; y: number; at: number }[] = [];
  /** Craters that are there already. */
  private scars: { x: number; y: number; r: number }[] = [];
  private glows: Glow[] = [];
  private sparks: Spark[] = [];
  private smoke: Smoke[] = [];
  private flares: Flare[] = [];
  private beams: Beam[] = [];
  private rings: Ring[] = [];
  private rows: Row[] = [];
  private jets: Jet[] = [];
  private walls: Swash[] = [];
  /** Water left on the ground, which dries up. */
  pools: { x: number; y: number; r: number; seed: number; life: number; max: number }[] = [];
  private blow = { at: -9, strength: 0, angle: 0 };
  private shots = 0;
  /** What follows a moment later, like the next jump of an arc. */
  private next: { at: number; run: () => void }[] = [];
  private viewer: PlayerId = 0;
  private sides: Pick<Sim, 'foes'> | null = null;
  /** Does somebody belong to the viewer, or to an ally? */
  private ours(owner: PlayerId): boolean { return !this.sides?.foes(owner, this.viewer); }

  constructor(private readonly calm: () => boolean) {}

  /** How far the camera is off its place after a heavy blow. */
  get offset(): [number, number] { return this.calm() ? [0, 0] : tremor(this.time - this.blow.at, this.blow.strength, this.blow.angle); }

  /** True where a fountain stands in front of somebody. */
  hides(x: number, y: number): boolean { return this.jets.some((j) => Math.abs(x - j.x) < 52 && y < j.y + 6 && y > j.y - 125); }

  private readonly unfinished = new Unfinished();
  /** Reads one tick of events. Fights in the fog stay dark. */
  consume(sim: Sim, viewer: PlayerId): void {
    this.viewer = viewer;
    this.sides = sim;
    const seen = (x: number, y: number): boolean => sim.fog[viewer].visibleAt(x, y);
    for (const ev of sim.events) if ('x' in ev ? seen(ev.x, ev.y) : 'x0' in ev ? seen(ev.x0, ev.y0) || seen(ev.x1, ev.y1) : 'arms' in ev && ev.arms.some((a) => seen(a.x0, a.y0) || seen(a.x1, a.y1))) this.event(sim, ev, seen);
    this.unfinished.observe(sim);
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
        if (ev.air) { this.ring(ev.x, ev.y - 40, 6, 30, GOLD, 0.24); this.flares.push({ x: ev.x, y: ev.y - 40, size: 26, color: GOLD, life: 0.09, max: 0.09 }); }
        if (ev.shield) { this.flash(ev.x, ev.y, 14, 70, CYAN, 2.4, 0.16); this.ring(ev.x, ev.y - 8, 10, 22, CYAN, 0.2); } else this.impact(sim, ev.id, ev.x, ev.y);
        break;
      case 'splash':
        this.blast(ev.x, ev.y, 1.15, true, [EMBER, HOT]);
        for (const id of ev.hits) this.struck.set(id, this.time);
        break;
      case 'death': {
        // A building site has an end of its own.
        if (ev.building && this.unfinished.has(ev.id)) break;
        const faction = ev.building ? BUILDINGS[ev.building].faction : UNITS[ev.unit!].faction, hall = !!ev.building && BUILDINGS[ev.building].role === 'hall';
        if (ev.unit) this.fallen.push({ id: ev.id, owner: ev.owner, x: ev.x, y: ev.y, at: this.time });
        this.blast(ev.x, ev.y, hall ? 4 : ev.building ? 2.6 : ev.unit === 'mesh' ? 1.7 : 0.85, false, TINT[faction], faction === 'agents');
        this.dissolve(ev.x, ev.y, faction, ev.building ? 2.2 : UNITS[ev.unit!].armor === 'heavy' ? 1.4 : 1);
        if (ev.building) this.ring(ev.x, ev.y, 20, hall ? 260 : 130, TINT[faction][0], 0.5);
        break;
      }
      case 'ultimate': { const [a, b] = TINT[ev.faction]; this.flash(ev.x, ev.y, 40, 320, a, 8, 0.4); this.ring(ev.x, ev.y, 10, 170, a, 0.45); this.ring(ev.x, ev.y, 10, 130, b, 0.45); this.shake(3, -Math.PI / 2); break; }
      case 'power': { const [a, b] = TINT[BRANCHES[ev.branch].faction]; this.flash(ev.x, ev.y, 40, 300, a, 7, 0.4); this.ring(ev.x, ev.y, 10, 190, a, 0.4); this.ring(ev.x, ev.y, 10, 140, b, 0.45); this.shake(2.6, -Math.PI / 2); break; }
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
      case 'crack': this.shake(2, rnd(0, TAU)); for (let i = 0; i < 10; i++) this.pebble(ev.x + rnd(-26, 26), ev.y + rnd(-20, 20), 130); this.cloud(ev.x, ev.y, 0, 4, 8, 0, 0, 0.15); break;
      case 'subside': {
        // The ground drops away: dust is pressed out along the edge, clods fly, and a second cloud rises out of the hole.
        const r = FISSURE.radius * TILE;
        for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU + rnd(-0.1, 0.1), v = rnd(60, 150); this.cloud(ev.x + Math.cos(a) * r * 0.92, ev.y + Math.sin(a) * r * 0.92, 1, 1, rnd(9, 15), Math.cos(a) * v, Math.sin(a) * v * 0.85, 0.17); }
        for (let i = 0; i < 34; i++) { const a = rnd(0, TAU), v = rnd(30, 150); this.chunk(ev.x + Math.cos(a) * r * 0.8, ev.y + Math.sin(a) * r * 0.8, Math.cos(a) * v, Math.sin(a) * v, rnd(90, 290)); }
        this.later(0.16, () => { for (let i = 0; i < 7; i++) this.cloud(ev.x + rnd(-40, 40), ev.y + rnd(-26, 30), 0, 1, 13, 0, -8, 0.11); });
        this.shake(ev.ids?.length ? 7 : 4.5, Math.PI / 2);
        for (const id of ev.ids ?? []) this.struck.set(id, this.time);
        break;
      }
      case 'swept':
        for (const id of ev.ids) {
          const u = sim.units.get(id);
          if (!u || !seen(u.x, u.y)) continue;
          this.struck.set(id, this.time);
          this.jets.push({ x: u.x, y: u.y + 6, high: 46, life: 0.5, max: 0.5, seed: rnd(0, 9), slim: true });
          for (let i = 0; i < 16; i++) { const a = rnd(0, TAU), v = rnd(40, 190); this.drop(u.x, u.y, 8, Math.cos(a) * v, Math.sin(a) * v, rnd(80, 260), [0.6, 1, 1.2]); }
        }
        this.shake(3.4, 0);
        break;
      case 'refill': this.jets.push({ x: ev.x, y: ev.y + 4, high: 74, life: 0.95, max: 0.95, seed: rnd(0, 9), slim: true }); this.ring(ev.x, ev.y, 10, 58, CYAN, 0.6); this.flash(ev.x, ev.y, 16, 150, CYAN, 3, 0.7); break;
      case 'compact': this.cloud(ev.x + rnd(-34, 34), ev.y + rnd(20, 40), 0, 1, 8, 0, 0, 0.1); this.spray(ev.x + rnd(-30, 30), ev.y + rnd(-10, 30), 4, 0, Math.PI, 5, 120, EMBER); this.flash(ev.x, ev.y, 20, 150, EMBER, 2.5, 0.2); break;
      case 'recompile': this.spray(ev.x, ev.y, 20, 0, Math.PI, 6, 80, EMBER); break;
      case 'skill': if (ev.kind === 'graph') { const c = this.ours(ev.owner) ? LIME : RED; this.jump(ev.x, ev.y - 22, ev.tx, ev.ty - 8, c, 1); this.travel(ev.x, ev.y, ev.tx, ev.ty, 12, LIME, PALE); break; } else if (ev.kind === 'tide') { this.beams.push({ kind: 'stream', x0: ev.x, y0: ev.y - 40, x1: ev.tx, y1: ev.ty, bow: -18, color: CYAN, life: 0.35, max: 0.35 }); this.flash(ev.x, ev.y, 40, 110, CYAN, 2.4, 0.3); this.travel(ev.x, ev.y, ev.tx, ev.ty, 12, CYAN, FOAM); break; } else if (ev.kind === 'braid') { this.flash(ev.x, ev.y, 24, 120, GREEN, 2.6, 0.45); this.ring(ev.x, ev.y, 30, 6, GREEN, 0.4); for (let i = 0; i < 10; i++) this.shard(ev.x, ev.y, rnd(-70, 70), rnd(-60, 60), rnd(60, 150), i % 2 ? GREEN : VIOLET, 0.7); break; } else { const a = Math.atan2(ev.ty - ev.y, ev.tx - ev.x), x = ev.x + Math.cos(a) * 26, y = ev.y + Math.sin(a) * 26; this.flash(x, y, 10, 150, WET, 6, 0.3); this.spray(x, y, 4, a + Math.PI, 0.9, 14, 200, HOT); this.cloud(x, y, 2, 5, 10, -Math.cos(a) * 40, -Math.sin(a) * 40, 0.12); this.shake(1.6, a); break; }
      case 'tide': {
        const { x, y } = ev, own = this.ours(ev.owner), side = own ? CYAN : RED, sea = own ? SEA : BLOOD, wet = own ? undefined : HURT, R = TIDE_R + 26;
        if (ev.phase === 'rise') {
          // A wall of water runs outwards and carries everybody with it.
          this.flash(x, y, 40, 190, side, 2.4, 0.35);
          for (const [i, c] of [side, FOAM].entries()) this.ring(x, y, 12, R + 8 - i * 12, c, 0.34 + i * 0.06);
          this.walls.push({ x, y, from: 14, to: R + 14, high: 24, color: sea, life: 0.46, max: 0.46, seed: Math.random() * 9 });
          for (let i = 0; i < 44; i++) { const a = (i / 44) * TAU + rnd(-0.05, 0.05), v = rnd(230, 330); this.drop(x + Math.cos(a) * 18, y + Math.sin(a) * 14, 4, Math.cos(a) * v, Math.sin(a) * v, rnd(60, 170), wet); }
          for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; this.cloud(x + Math.cos(a) * 40, y + Math.sin(a) * 40, 0, 1, 9, Math.cos(a) * 130, Math.sin(a) * 130, 0.13); }
          this.shake(1.6, -Math.PI / 2);
        } else if (ev.phase === 'ebb') {
          this.walls.push({ x, y, from: TIDE_FAR + 6, to: 16, high: 30, color: sea, life: TIDE.pull, max: TIDE.pull, seed: Math.random() * 9 });
          for (let i = 0; i < 46; i++) { const a = rnd(0, TAU), r = TIDE_FAR * rnd(0.55, 1), v = r / TIDE.pull; this.drop(x + Math.cos(a) * r, y + Math.sin(a) * r, 4, -Math.cos(a) * v, -Math.sin(a) * v, rnd(60, 120), wet); }
        } else {
          // The more it has gathered, the higher the water jumps.
          const n = ev.ids.length, k = Math.min(1, n / 7);
          this.jets.push({ x, y: y + 6, high: 62 + 78 * k, tone: own ? undefined : BLOOD, life: 0.75, max: 0.75, seed: Math.random() * 9 });
          // The crown: smaller ones around it, a moment later, and what splashes out runs away over the ground.
          const crown = 3 + Math.round(4 * k);
          for (let i = 0; i < crown; i++) { const a = (i / crown) * TAU + 0.4; this.later(0.05, () => this.jets.push({ x: x + Math.cos(a) * 40, y: y + Math.sin(a) * 30, high: 30 + 26 * k, tone: own ? undefined : BLOOD, life: 0.5, max: 0.5, seed: Math.random() * 9 })); }
          this.walls.push({ x, y, from: 26, to: 70 + 46 * k, high: 16, color: sea, life: 0.5, max: 0.5, seed: Math.random() * 9 });
          this.flash(x, y, 34, 130 + 90 * k, side, 2 + 1.6 * k, 0.3);
          // The edge of the danger stays for a moment after an enemy's blow.
          if (!own) this.ring(x, y, TIDE_FAR, TIDE_FAR, RED, 0.45);
          this.ring(x, y, 8, 46 + 44 * k, side, 0.3); if (n > 2) this.later(0.06, () => this.ring(x, y, 8, 30 + 40 * k, GOLD, 0.34));
          for (let i = 0; i < 18 + 26 * k; i++) { const a = rnd(0, TAU), v = rnd(40, 200); this.drop(x, y, 8, Math.cos(a) * v, Math.sin(a) * v * 0.8, rnd(120, 200 + 130 * k), wet); }
          this.pools.push({ x, y, r: 40 + 14 * k, seed: Math.random() * 99, life: 5, max: 5 });
          this.shake(1.5 + 3.5 * k, -Math.PI / 2);
        }
        break;
      }
      case 'stream': {
        const own = this.ours(ev.owner), side = own ? GREEN : RED, wet = own ? undefined : HURT, tips = ev.arms.filter((a) => a.tip).length;
        for (const a of ev.arms) {
          const q = Math.atan2(a.y1 - a.y0, a.x1 - a.x0);
          this.flash(a.x1, a.y1, 16, 90, side, 1.6, 0.2);
          for (let i = 0; i < 7; i++) { const t = rnd(0.2, 1), v = rnd(30, 130), s = q + (i % 2 ? 1 : -1) * rnd(0.6, 1.4); this.drop(a.x0 + (a.x1 - a.x0) * t, a.y0 + (a.y1 - a.y0) * t, 2, Math.cos(s) * v, Math.sin(s) * v, rnd(60, 170), wet); }
          if (!a.tip) continue;
          // Every end bursts a little later than the last, and none like another. What lies on the ground is drawn under the units.
          this.later(rnd(0, 0.09), () => {
            // Where nobody looks the ground is dim, and white water would turn grey below that: deep colour instead. Many ends share the light.
            const k = rnd(0.8, 1.25), lit = sim.fog[this.viewer].visibleAt(a.x1, a.y1), light = (lit ? 1 : 0.4) * (tips > 4 ? 0.6 : 1) * (own ? 1 : 0.6), tone: Color = own ? (lit ? [0.24, 0.8, 0.72] : [0.02, 0.4, 0.34]) : lit ? [0.8, 0.11, 0.05] : [0.6, 0.08, 0.03];
            this.jets.push({ x: a.x1 + rnd(-6, 6), y: a.y1 + rnd(-4, 4), high: 50 * k, tone: own ? MOSS : BLOOD, slim: true, light, life: 0.5 * k, max: 0.5 * k, seed: Math.random() * 9 });
            for (let i = 0; i < (tips > 4 ? 10 : 18); i++) { const b = rnd(0, TAU), v = rnd(30, 170) * k; this.drop(a.x1, a.y1, 6, Math.cos(b) * v, Math.sin(b) * v * 0.8, rnd(90, 290), tone); }
          });
          this.pools.push({ x: a.x1, y: a.y1, r: 22, seed: Math.random() * 99, life: 4, max: 4 });
        }
        if (ev.arms.some((a) => a.tip)) this.shake(ev.rare ? 3.6 : 2.2, rnd(0, TAU));
        break;
      }
      case 'erupt': {
        const { x, y } = ev;
        this.jets.push({ x, y, high: 104, life: 0.8, max: 0.8, seed: Math.random() * 9 });
        this.flash(x, y, 60, 260, WET, 3.2, 0.5);
        this.pools.push({ x, y, r: 46, seed: Math.random() * 99, life: 7, max: 7 });
        this.ring(x, y, 14, 88, this.ours(ev.owner) ? WET : RED, 0.3);
        // Clods of earth fly highest, water rains down after them, and dust rolls outwards.
        for (let i = 0; i < 22; i++) { const a = rnd(0, TAU), v = rnd(30, 170); this.chunk(x + Math.cos(a) * 14, y + Math.sin(a) * 10, Math.cos(a) * v, Math.sin(a) * v * 0.8, rnd(150, 330)); }
        for (let i = 0; i < 60; i++) { const a = rnd(0, TAU), v = rnd(30, 190); this.drop(x + Math.cos(a) * 8, y + Math.sin(a) * 6, rnd(2, 20), Math.cos(a) * v, Math.sin(a) * v * 0.8, rnd(120, 330)); }
        // The crown around the foot.
        for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU, v = rnd(130, 210); this.drop(x + Math.cos(a) * 16, y + Math.sin(a) * 12, 2, Math.cos(a) * v, Math.sin(a) * v * 0.8, rnd(70, 130)); }
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; this.cloud(x + Math.cos(a) * 26, y + Math.sin(a) * 20, 0, 1, 12, Math.cos(a) * 95, Math.sin(a) * 75, 0.14); }
        this.decals.push(x, y, 40, 85 + Math.random() * 0.99);
        this.shake(Math.min(6, 3.6 + ev.hits * 0.5), -Math.PI / 2);
        break;
      }
      case 'land': this.cloud(ev.x, ev.y, 0, ev.heavy ? 5 : 3, ev.heavy ? 10 : 7, rnd(-30, 30), rnd(-20, 20), 0.14); this.spray(ev.x, ev.y, 2, rnd(0, TAU), Math.PI, ev.heavy ? 9 : 5, 120, FOAM); this.ring(ev.x, ev.y, 6, ev.heavy ? 40 : 28, FOAM, 0.22); if (ev.heavy) this.shake(1.4, Math.PI / 2); break;
      case 'wall': this.ring(ev.x, ev.y, 10, 70, CYAN, 0.35); this.flash(ev.x, ev.y, 24, 200, CYAN, 5, 0.35); break;
      case 'wallHit': this.spray(ev.x, ev.y, 18, 0, Math.PI, 8, 130, CYAN); this.flash(ev.x, ev.y, 20, 80, CYAN, 2.6, 0.12); break;
      case 'arc': {
        this.fired.set(ev.id, this.time);
        const color = LIME, up = 26 * LIFT;
        let x = ev.x, y = ev.y - up;
        this.flash(ev.x, ev.y, 26, 90, color, 1.6, 0.12);
        ev.to.forEach((p, i) => { const [x0, y0] = [x, y], k = 1 - i * 0.22; this.later(i * 0.045, () => { this.jump(x0, y0, p.x, p.y - 8, color, k); }); x = p.x; y = p.y - 8; });
        break;
      }
      case 'mark': { const c = this.ours(ev.owner) ? LIME : RED; if (ev.gen === 0) this.ring(ev.x, ev.y, 60, 12, c, 0.3); this.flash(ev.x, ev.y, 20, 80, c, 1.2, 0.3); break; }
      case 'chain': {
        // The bearer is gone; what it carried runs over to the next ones, brighter every time.
        const c = this.ours(ev.owner) ? LIME : RED, k = 1 + ev.gen * 0.15, { x, y } = ev;
        this.flash(x, y, 24, 110 * k, c, 1.5 * k, 0.24);
        // One ring for all that goes off together; the way it takes is what should be seen.
        if (this.crowd(x, y, 110) < 2) this.ring(x, y, 8, 77, c, 0.3);
        ev.to.forEach((p, i) => this.later(i * 0.05, () => { this.chained.set(p.id, this.time); this.jump(x, y - 8, p.x, p.y - 8, c, 1); }));
        this.shake(1.6 + ev.gen, rnd(0, TAU));
        break;
      }
      case 'reflect': {
        // The same shot once more, from the mirror image on the other side of the wall.
        const a = Math.atan2(ev.ty - ev.y, ev.tx - ev.x);
        this.beams.push({ kind: 'ray', x0: ev.x, y0: ev.y - 12, x1: ev.tx, y1: ev.ty - 8, bow: 0, color: GOLD, life: 0.22, max: 0.22 });
        this.flash(ev.x, ev.y, 20, 140, GOLD, 5, 0.16); this.spray(ev.x, ev.y, 14, a, 0.5, 8, 260, GOLD); this.ring(ev.x, ev.y - 10, 4, 26, FOAM, 0.2);
        this.flares.push({ x: ev.tx, y: ev.ty - 8, size: 22, color: GOLD, life: 0.12, max: 0.12 });
        break;
      }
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
    const dim = 1 / (1 + 1.5 * this.crowd(x, y, 130));
    this.booms.push({ x, y, at: this.time });
    this.flash(x, y, 20, 150 + 70 * k, color, (9 + 3 * k) * dim, 0.2 + 0.06 * k);
    this.flares.push({ x, y: y - 6, size: 44 * k * Math.sqrt(dim), color: HOT, life: 0.09, max: 0.09 });
    const n = Math.round(20 * k * Math.max(0.45, dim));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd(-0.2, 0.2), v = 220 * Math.sqrt(k) * rnd(0.3, 1);
      if (points) this.mote(x, y, 6, Math.cos(a) * v, Math.sin(a) * v, rnd(30, 150), rnd(0.3, 0.7), i % 3 ? color : second, 260);
      else this.spray(x, y, 5, a, 0.12, 1, 270 * Math.sqrt(k), i % 2 ? color : shell ? HOT : second, 1.5);
    }
    this.cloud(x, y, 8, Math.round(8 * k), 12 * Math.sqrt(k), 0, 0, 0.035);
    this.shake(Math.min(8, shell ? 3.4 : 2.2 * k), rnd(0, TAU));
    // A crowd that falls in one place leaves a few craters, not a black field.
    const wide = (shell ? 25 : 28) * Math.sqrt(k);
    const near = this.scars.map((s) => Math.hypot(s.x - x, s.y - y) / Math.max(s.r, wide)).filter((d) => d < 5.5);
    if (near.some((d) => d < 2.3) || near.length > 3) return;
    this.scars.push({ x, y, r: wide });
    if (this.scars.length > 240) this.scars.shift();
    this.decals.push(x, y, wide * rnd(0.6, 1.1), (shell ? 90 : 55) + Math.random() * 0.99);
  }

  /** How much has gone off close by within the last moment. */
  private crowd(x: number, y: number, reach: number): number { return this.booms.filter((b) => this.time - b.at < 0.3 && Math.hypot(b.x - x, b.y - y) < reach).length; }

  /** What a hit throws up shows whose it was: among four, that of whoever stands closest. */
  private impact(sim: Sim, id: number, x: number, y: number): void {
    const hurt = sim.units.get(id) ?? sim.buildings.get(id), from: FactionId = hurt ? sim.players[sim.players.length > 2 ? blameOf(sim, hurt) : hurt.owner === 0 ? 1 : 0].faction : 'numerics', [color, second] = TINT[from], a = rnd(0, TAU);
    this.flash(x, y, 12, 80, color, 2.2, 0.1);
    if (from === 'numerics') this.spray(x, y, 9, a, 1.4, 6, 170, HOT);
    else if (from === 'analyticals') { this.ring(x, y - 8, 3, 15, color, 0.18); this.spray(x, y, 9, a, 1.4, 3, 130, second); }
    else if (from === 'agents') for (let i = 0; i < 5; i++) this.mote(x, y, 8, rnd(-80, 80), rnd(-60, 60), rnd(20, 110), rnd(0.18, 0.4), i % 2 ? color : second, 300);
    else for (let i = 0; i < 4; i++) this.shard(x, y, rnd(-90, 90), rnd(-70, 70), rnd(30, 120), i % 2 ? color : second, 0.6);
  }

  /** Every school leaves the field in its own way. */
  private dissolve(x: number, y: number, faction: FactionId, k: number): void {
    const n = Math.round(16 * k);
    if (faction === 'analyticals') {
      // Closed curves around a point that is no longer there, and splinters of glass.
      for (let i = 0; i < 4; i++) this.later(i * 0.07, () => this.ring(x, y - 4, 4 + i * 2, (18 + i * 7) * k, i % 2 ? GOLD : CYAN, 0.5));
      for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = rnd(40, 150); this.shard(x, y, Math.cos(a) * v, Math.sin(a) * v * 0.8, rnd(60, 200), i % 3 ? CYAN : GOLD, 0.9); }
    } else if (faction === 'numerics') {
      // It breaks along the grid: plates and cells that tumble.
      for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = rnd(30, 140), c = i % 3 ? 0.09 : 0.5; this.shard(x, y, Math.cos(a) * v, Math.sin(a) * v * 0.8, rnd(90, 260), i % 3 ? [c, c * 1.1, c * 1.2] : EMBER, 1.1, true); }
      this.cloud(x, y, 10, Math.round(5 * k), 13, 0, -12, 0.05);
    } else if (faction === 'agents') {
      // Nothing falls: the points are let go and rise.
      for (let i = 0; i < n * 2; i++) this.mote(x + rnd(-15, 15) * k, y + rnd(-10, 10) * k, rnd(2, 30), rnd(-14, 14), rnd(-10, 10), rnd(24, 90), rnd(0.6, 1.3), i % 3 ? LIME : PALE, -30);
    } else {
      // Many possible places at once, and then none.
      for (let i = 0; i < 5 * k; i++) { const a = rnd(0, TAU), r = rnd(8, 26) * k; this.later(i * 0.05, () => { const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; this.flash(px, py, 10, 60, i % 2 ? VIOLET : GREEN, 3, 0.25); for (let j = 0; j < 6; j++) { const b = rnd(0, TAU), v = rnd(20, 90); this.shard(px, py, Math.cos(b) * v, Math.sin(b) * v, rnd(40, 140), j % 2 ? VIOLET : GREEN, 0.8); } }); }
    }
  }
  /** Splinter that turns over as it flies, in its own colour. */
  shard(x: number, y: number, vx: number, vy: number, vz: number, color: Color, size: number, cell = false): void { const life = rnd(0.45, 0.95); this.sparks.push({ x, y, z: 8, vx, vy, vz, life, max: life, size: size * rnd(2.4, 5), color, fall: 480, point: true, rock: rnd(-16, 16), cell }); }
  private later(wait: number, run: () => void): void { if (wait <= 0) run(); else this.next.push({ at: this.time + wait, run }); }
  /** Lightning from one to the next: each jump a little later, a little thinner. */
  private jump(x0: number, y0: number, x1: number, y1: number, color: Color, k: number): void {
    this.beams.push({ kind: 'arc', x0, y0, x1, y1, bow: 0.5 + 0.5 * k, color, life: 0.26, max: 0.26 });
    // Little light: many of these land close together, and the victims have to stay in sight.
    this.flash(x1, y1, 16, 50 + 20 * k, color, 0.4 + 0.5 * k, 0.16);
    this.flares.push({ x: x1, y: y1, size: 5 + 5 * k, color, life: 0.1, max: 0.1 });
    for (let i = 0; i < 2 + 3 * k; i++) this.mote(x1, y1, 4, rnd(-90, 90), rnd(-70, 70), rnd(30, 130), rnd(0.2, 0.5), i % 3 ? color : PALE, 300);
  }
  private shake(strength: number, angle: number): void { if (strength >= this.blow.strength * Math.exp(-8 * (this.time - this.blow.at))) this.blow = { at: this.time, strength, angle }; }
  flash(x: number, y: number, z: number, reach: number, color: Color, power: number, life: number): void { this.glows.push({ x, y, z, reach, color, power, life, max: life }); }
  ring(x: number, y: number, from: number, to: number, color: Color, life: number): void { this.rings.push({ x, y, from, to, color, life, max: life }); }
  /** A square data point, or a drop. */
  private mote(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, color: Color, fall: number): void { this.sparks.push({ x, y, z, vx, vy, vz, life, max: life, size: rnd(1.5, 2.4), color, fall, point: true }); }
  drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, tone: Color = [0.35, 0.8, 1.15]): void { const life = rnd(0.55, 1.05), b = rnd(0.5, 1); this.sparks.push({ x, y, z, vx, vy, vz, life, max: life, size: rnd(1.6, 3.4), color: [tone[0] * b, tone[1] * b, tone[2] * b], fall: 620, point: false, wet: true }); }
  /** Small stones that jump when the ground works, and a short shiver of the camera. */
  pebble(x: number, y: number, high: number): void { const life = rnd(0.3, 0.6), dark = rnd(0.08, 0.2); this.sparks.push({ x, y, z: 1, vx: rnd(-26, 26), vy: rnd(-18, 18), vz: rnd(0.4, 1) * high, life, max: life, size: rnd(1.6, 3.4), color: [dark * 1.9, dark * 1.4, dark], fall: 520, point: true, rock: rnd(-14, 14) }); }
  tremble(strength: number): void { this.shake(strength, rnd(0, TAU)); }
  /** Something heavy that comes down. */
  thud(strength: number): void { this.shake(strength, Math.PI / 2); }
  /** A clod of earth. */
  private chunk(x: number, y: number, vx: number, vy: number, vz: number): void { const life = rnd(0.6, 1.1), dark = rnd(0.05, 0.13); this.sparks.push({ x, y, z: 4, vx, vy, vz, life, max: life, size: rnd(3, 8), color: [dark * 2.2, dark * 1.5, dark], fall: 560, point: true, rock: rnd(-14, 14) }); }
  private travel(x0: number, y0: number, x1: number, y1: number, n: number, a: Color, b: Color): void { for (let i = 0; i < n; i++) { const life = rnd(0.35, 0.6); this.mote(x0 + rnd(-6, 6), y0 + rnd(-6, 6), 8, (x1 - x0) / life, (y1 - y0) / life, 0, life, i % 3 ? a : b, 0); } }

  /** What hangs in the air over a finished building, each school in its own way: rings that settle, sparks from the welding, points that rise, drifting spores. */
  ambient(faction: FactionId, x: number, y: number, w: number, h: number): void {
    const px = x + rnd(-0.5, 0.5) * w, py = y + rnd(-0.4, 0.5) * h, [a, b] = TINT[faction];
    const float = (vx: number, vy: number, vz: number, life: number, fall: number, c: Color, dim: number): void => { this.sparks.push({ x: px, y: py, z: rnd(4, 26), vx, vy, vz, life, max: life, size: rnd(1.1, 1.9), color: [c[0] * dim, c[1] * dim, c[2] * dim], fall, point: true }); };
    if (faction === 'analyticals') { const r = Math.max(w, h) * 0.62; this.ring(x, y + 6, r * 0.7, r, [a[0] * 0.3, a[1] * 0.3, a[2] * 0.3], 1.8); }
    else if (faction === 'numerics') { if (Math.random() < 0.3) this.cloud(px, y - h * 0.2, 26, 1, 8, 8, -4, 0.09); for (let i = 0; i < 3; i++) float(rnd(-14, 20), rnd(-10, 4), rnd(30, 80), rnd(0.7, 1.5), 40, i ? a : b, 0.8); }
    else if (faction === 'agents') for (let i = 0; i < 2; i++) float(0, 0, rnd(16, 34), rnd(1.4, 2.4), -6, i ? a : b, 0.7);
    else { const q = this.time * 0.6 + x; for (let i = 0; i < 2; i++) float(Math.cos(q + i * 2) * 14, Math.sin(q * 1.3 + i) * 10, rnd(4, 14), rnd(1.6, 2.8), 0, i ? a : b, 0.8); }
  }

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
    const due = this.next.filter((n) => n.at <= this.time);
    if (due.length > 0) { this.next = this.next.filter((n) => n.at > this.time); for (const n of due) n.run(); }
    const alive = <T extends { life: number }>(list: T[], most: number): T[] => { const left = list.filter((p) => (p.life -= dt) > 0); return left.length > most ? left.slice(left.length - most) : left; };
    this.glows = alive(this.glows, 28); this.sparks = alive(this.sparks, quality.light ? 700 * FEW : 700); this.smoke = alive(this.smoke, quality.light ? 140 * FEW : 140); this.flares = alive(this.flares, 60); this.beams = alive(this.beams, 80); this.rings = alive(this.rings, 40); this.rows = alive(this.rows, 30); this.jets = alive(this.jets, 18); this.walls = alive(this.walls, 14); this.pools = alive(this.pools, 14);
    const rub = 0.6 ** (dt * 60);
    for (const p of this.sparks) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= p.fall * dt;
      if (p.fall > 100) { const k = Math.exp(-2.6 * dt); p.vx *= k; p.vy *= k; }
      if (p.z < 0) { p.z = 0; p.vz *= -0.35; p.vx *= rub; p.vy *= rub; }
    }
    for (const p of this.smoke) { p.x += (p.vx + 6) * dt; p.y += p.vy * dt; p.z += p.vz * dt; const k = Math.exp(-1.7 * dt); p.vx *= k; p.vy *= k; p.vz *= Math.exp(-0.7 * dt); }
    this.fallen = this.fallen.filter((f) => this.time - f.at < 0.26); this.booms = this.booms.filter((b) => this.time - b.at < 0.3);
    for (const m of [this.fired, this.struck, this.chained]) for (const [id, at] of m) if (this.time - at > 1) m.delete(id);
  }

  lights(): Light[] { return this.glows.map((g) => { const k = (g.life / g.max) ** 1.5 * g.power; return { x: g.x, y: g.y, z: g.z, reach: g.reach, color: [g.color[0] * k, g.color[1] * k, g.color[2] * k] }; }); }

  /** Everything in the air, as puffs. Smoke takes the colour of the lights around it. */
  draw(puffs: number[], lights: readonly Light[]): void {
    for (const p of this.smoke) {
      const k = p.life / p.max, c = [p.tone, p.tone * 0.96, p.tone * 0.92], size = p.size + p.grow * (1 - k);
      for (const l of lights) { const d = Math.hypot(l.x - p.x, l.y - p.y, l.z - p.z), f = Math.max(0, 1 - d / l.reach) ** 2 * 0.05; if (f > 0) for (let i = 0; i < 3; i++) c[i] += l.color[i] * f * (0.4 + p.tone); }
      puffs.push(p.x, p.y - p.z * LIFT, size, 0, size, PUFF.smoke, 1 - k, p.seed, c[0], c[1], c[2], Math.min(1, k * 1.8) * Math.min(1, (p.max - p.life) * 9) * 0.5);
    }
    for (const w of this.walls) this.swash(puffs, w);
    for (const j of this.jets) this.fountain(puffs, j);
    for (const r of this.rows) this.splinters(puffs, r);
    for (const b of this.beams) this.stream(puffs, b);
    for (const p of this.sparks) {
      const k = p.life / p.max, l = 0.016, y = p.y - p.z * LIFT;
      if (p.cell) { const a = p.rock! * (p.max - p.life), s = p.size; puffs.push(p.x, y, Math.cos(a) * s, Math.sin(a) * s, s * (0.35 + 0.65 * Math.abs(Math.cos(a * 1.7))), PUFF.point, 0, 0, ...p.color, Math.min(1, k * 4)); }
      else if (p.rock !== undefined) { const a = p.rock * (p.max - p.life), s = p.size; puffs.push(p.x, y, Math.cos(a) * s, Math.sin(a) * s, s * 0.8, PUFF.shard, 0, 0, ...p.color, Math.min(1, k * 4)); }
      else if (p.wet) puffs.push(p.x, y, p.vx * (p.size - 1.1) * 0.015 + 0.01, (p.vy - p.vz * LIFT) * (p.size - 1.1) * 0.015, p.size, PUFF.streak, 1, 0, ...p.color, Math.min(1, k * 2.5));
      else if (p.point) puffs.push(p.x, y, p.size, 0, p.size, PUFF.point, 0, 0, ...p.color, Math.min(1, k * 2.4));
      else puffs.push(p.x, y, p.vx * l, (p.vy - p.vz * LIFT) * l, p.size, PUFF.streak, 0, 0, p.color[0] * 2.4, p.color[1] * (0.6 + 1.6 * k), p.color[2] * (0.4 + 1.6 * k), Math.min(1, k * 2));
    }
    for (const r of this.rings) { const k = r.life / r.max, s = r.from + (r.to - r.from) * (1 - k ** 2); puffs.push(r.x, r.y, s, 0, s, PUFF.ring, Math.min(0.4, 3.4 / s), 0, ...r.color, 1.3 * k); }
    for (const f of this.flares) { const k = f.life / f.max, s = f.size * (1.25 - 0.4 * k); puffs.push(f.x, f.y, s, 0, s, PUFF.flash, 0, 0, f.color[0], f.color[1], f.color[2], 2.6 * k); }
  }

  /** One quad, whose shader draws the whole wave: a torn crest in front, streaks of foam behind it. */
  private swash(puffs: number[], w: Swash): void {
    const t = 1 - w.life / w.max, out = w.to > w.from, r = (w.from + (w.to - w.from) * (out ? 1 - (1 - t) ** 2 : t ** 1.5)) / (out ? 0.8 : 0.58);
    puffs.push(w.x, w.y - 3, r, 0, r, out ? PUFF.surge : PUFF.ebb, Math.min(out ? 0.5 : 0.3, w.high / r), w.seed / 9, ...w.color, Math.min(1, t * 8) * Math.min(1, (1 - t) * 2.6));
  }

  /** Bright core, three ragged streams around it, and foam that opens like a crown at the top. */
  private fountain(puffs: number[], j: Jet): void {
    const t = 1 - j.life / j.max, up = 1 - (1 - Math.min(1, t / 0.16)) ** 3, down = Math.max(0, (t - 0.5) / 0.5) ** 1.6, h = j.high * up * (1 - down), a = Math.min(1, (1 - t) * 2.4), thin = 1 - 0.55 * down, sea = j.tone ?? [0.05, 0.24, 0.5], foe = sea[0] > sea[2], edge = foe ? [0.95, 0.2, 0.1] : [sea[0] + 0.25, sea[1] + 0.51, sea[2] + 0.6];
    if (h < 2) return;
    // Heavy blue water, dense at the foot and torn at the top, between bright edges that lean outwards.
    for (let i = 0; i < 16; i++) {
      const k = (i / 16 + t * 1.3) % 1, side = i % 2 ? 1 : -1, wave = Math.abs(Math.sin(j.seed + i * 2.4 + t * 9)), wide = 5 + 15 * k * k, size = (j.slim ? 5 + 4 * (1 - k) : 9 + 9 * (1 - k) ** 2) * thin;
      puffs.push(j.x + side * wide * wave, j.y - h * k * 0.92, size, 0, size * 1.5, PUFF.smoke, 0.08 + 0.5 * t + 0.25 * k, (j.seed + i * 0.137) % 1, sea[0] + 0.1 * k, sea[1] + 0.22 * k, sea[2] + 0.2 * k, a * (j.slim ? 0.42 : 0.95));
    }
    const stream = (lean: number, high: number, w: number, b: number): void => { const n = 7; for (let i = 0; i < n; i++) { const p = i / n, q = (i + 1) / n, at = (v: number): number => lean * v * v + Math.sin(j.seed * 3 + v * 7 + t * 22 + lean) * 2.6 * v, up = (v: number): number => h * high * (1 - (1 - v) ** 1.7); puffs.push(j.x + (at(p) + at(q)) / 2, j.y - (up(p) + up(q)) / 2, (at(q) - at(p)) / 2, -(up(q) - up(p)) / 2 * 1.15 - 0.5, w * thin * (1 - 0.7 * q), PUFF.streak, 0, 0, edge[0], edge[1], edge[2], b * a * (j.light ?? 1)); } };
    for (const [lean, high, w] of [[-62, 0.42, 6], [64, 0.4, 6], [-44, 0.62, 7], [46, 0.58, 7], [-27, 0.8, 7], [29, 0.78, 7], [-11, 0.95, 7], [13, 0.97, 7], [1, 1.04, 9]]) stream(lean, high, w, 0.85);
    if (j.slim) return;
    // White water where it breaks out.
    for (let i = 0; i < 7; i++) { const q = (i / 7) * TAU + j.seed, r = 17 + 16 * t; puffs.push(j.x + Math.cos(q) * r, j.y + Math.sin(q) * r * 0.7, 9, 0, 7, PUFF.smoke, 0.2 + 0.7 * t, (i * 0.21 + j.seed) % 1, foe ? 0.62 : 0.42, foe ? 0.22 : 0.6, foe ? 0.16 : 0.72, a * 0.8); }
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
    } else if (b.kind === 'arc') {
      // Two strands that take a new way many times a second, around a bright core.
      const beat = Math.floor(this.time * 30), n = Math.max(3, Math.round(len / 13));
      for (const strand of [0, 1]) {
        let x = b.x0, y = b.y0;
        for (let i = 1; i <= n; i++) {
          const t = i / n, off = i === n ? 0 : (roll(beat + strand * 57 + Math.round(b.x0), i * 3.1 + Math.round(b.y1)) - 0.5) * (strand ? 30 : 17) * Math.min(1, len / 60), u = b.x0 + (b.x1 - b.x0) * t - uy * off, v = b.y0 + (b.y1 - b.y0) * t + ux * off;
          puffs.push((x + u) / 2, (y + v) / 2, (u - x) / 2 * 1.08, (v - y) / 2 * 1.08, (strand ? 2 : 5.2) * b.bow * (0.45 + 0.55 * k), PUFF.beam, 0, 0, ...b.color, Math.min(1.4, k * 2.6) * (strand ? 0.6 : 1));
          x = u; y = v;
        }
      }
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
