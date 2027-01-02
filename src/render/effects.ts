import { FEW_PARTICLES, quality } from './quality';
import { BUILDINGS, FLOOD } from '../data';
import type { Flood, PlayerId } from '../engine/types';
import type { Sim } from '../engine/sim';
import { Unfinished } from './construct/sites';
import { drawSpike, type Spike } from './stochasticFx';
import { clearSpot, freeSpot, type Rect } from './statusTags';
import { NUMBERS } from './lettering';
import { t, type Key } from '../i18n';

export interface Particle {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  life: number; max: number; size: number; color: string; gravity: number; drag: number;
}
/** `bow` is how far the curve swings sideways, px. An image beam is dashed. */
interface Beam { x0: number; y0: number; x1: number; y1: number; life: number; max: number; color: string; width: number; bow: number; image: boolean }
/** Straight shot of the agents: inferred points, a conserved ray, or a hallucination that hits nothing. */
interface Laser { x0: number; y0: number; x1: number; y1: number; life: number; max: number; kind: 'points' | 'ray' | 'wild' }
/** Grid cells lit for a moment by an impact. */
interface Cells { x: number; y: number; life: number; seed: number }
interface Ring { x: number; y: number; life: number; max: number; r0: number; r1: number; color: string; width: number }
interface Flash { x: number; y: number; life: number; r: number }
interface Label { x: number; y: number; life: number; text: string; color: string; chain?: boolean; /** px, 12 if it says nothing. */ size?: number }
/** Damage put off: one translucent number per unit that keeps counting. */
interface Echo { x: number; y: number; life: number; amount: number }
interface Decal { x: number; y: number; r: number; seed: number }

const MISS = t('MISS / 雜訊'), AIR = t('半空 +50%'), BACK = t('反射');
/** 12 px monospace; Chinese characters are square. */
const textWidth = (s: string): number => [...s].reduce((w, c) => w + (c > '\u2E80' ? 12 : 7), 0);
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

/** Everything that is purely visual. Fed by simulation events; never read back by the simulation. */
export class Effects {
  private particles: Particle[] = [];
  private beams: Beam[] = [];
  private lasers: Laser[] = [];
  private cells: Cells[] = [];
  private spikes: Spike[] = [];
  private shots = 0;
  private rings: Ring[] = [];
  private flashes: Flash[] = [];
  labels: Label[] = [];
  private readonly echoes = new Map<number, Echo>();
  private decals: Decal[] = [];
  /** Entities drawn as a white silhouette for a moment: id -> seconds left. */
  readonly whiteout = new Map<number, number>();
  /** Turret recoil: id -> seconds left. */
  readonly recoil = new Map<number, number>();
  shake = 0;
  private chain = { n: 0, left: 0 };

  private readonly unfinished = new Unfinished();
  particle(p: Particle): void { this.particles.push(p); }
  halo(x: number, y: number, r0: number, r1: number, color: string, life: number, width: number): void { this.rings.push({ x, y, life, max: life, r0, r1, color, width }); }

  /** Reads one tick of events. Fights in the fog stay silent and dark. `all`: the viewer watches both sides alike. */
  consume(sim: Sim, viewer: PlayerId, all = false): void {
    const seen = (x: number, y: number): boolean => sim.fog[viewer].visibleAt(x, y);
    for (const ev of sim.events) {
      switch (ev.e) {
        case 'beam': {
          if (!seen(ev.x0, ev.y0) && !seen(ev.x1, ev.y1)) break;
          if (ev.unit === 'blackbox' || ev.unit === 'pinn') {
            const ray = ev.unit === 'pinn', max = ray ? 0.3 : 0.18;
            this.lasers.push({ x0: ev.x0, y0: ev.y0 - (ray ? 15 : 13), x1: ev.x1, y1: ev.y1 - 6, life: max, max, kind: ray ? 'ray' : 'points' });
            if (ray) for (const r1 of [14, 24]) this.rings.push({ x: ev.x1, y: ev.y1 - 4, life: max, max, r0: 4, r1, color: '#C6F26A', width: 2 });
            break;
          }
          const theis = ev.unit === 'theis';
          const life = theis ? 0.3 : 0.34, len = Math.hypot(ev.x1 - ev.x0, ev.y1 - ev.y0);
          const beam = { x0: ev.x0, y0: ev.y0 - 12, x1: ev.x1, y1: ev.y1 - 6, life, max: life, color: theis ? '#22D8C6' : '#7DEBFF', width: theis ? 3.4 : 2.6, image: false };
          const bow = Math.min(34, len * 0.22) * (this.shots++ % 2 ? 1 : -1);
          this.beams.push({ ...beam, bow });
          // The image-well mage fires a real stream and its mirror image.
          if (!theis) this.beams.push({ ...beam, bow: -bow, image: true });
          for (const r1 of [12, 20]) this.rings.push({ x: ev.x1, y: ev.y1, life, max: life, r0: 3, r1, color: beam.color, width: 1.5 });
          break;
        }
        case 'shot':
          if (ev.kind === 'tool' || !seen(ev.x, ev.y)) break;
          this.recoil.set(ev.id, ev.kind === 'arty' ? 0.3 : 0.12);
          if (ev.kind === 'bullet') this.muzzle(ev.x, ev.y, ev.angle, 3);
          else {
            // The ram strikes the ground: dust and a square shock, no muzzle fire.
            this.mud(ev.x, ev.y, ev.kind === 'arty' ? 12 : 6);
            if (ev.kind === 'arty') this.cells.push({ x: ev.x, y: ev.y, life: 0.22, seed: this.shots++ });
          }
          break;
        case 'hit':
          if (!seen(ev.x, ev.y)) break;
          if (ev.shield) this.rings.push({ x: ev.x, y: ev.y - 6, life: 0.22, max: 0.22, r0: 12, r1: 21, color: '#2EC4B6', width: 2 });
          else this.sparks(ev.x, ev.y, '#FFB45C', 4, 60);
          if (ev.air && this.labels.filter((l) => l.text === AIR).length < 3 && !this.labels.some((l) => l.text === AIR && Math.hypot(l.x - ev.x, l.y - ev.y + 92) < 60)) this.labels.push({ x: ev.x, y: ev.y - 92, life: 0.8, text: AIR, color: '#FFD84A' });
          break;
        case 'arc':
          if (!seen(ev.x, ev.y)) break;
          for (const [i, p] of ev.to.entries()) { const from = i ? ev.to[i - 1] : { x: ev.x, y: ev.y - 14 }; this.lasers.push({ x0: from.x, y0: from.y - 8, x1: p.x, y1: p.y - 8, life: 0.2, max: 0.2, kind: 'points' }); }
          break;
        case 'chain': {
          if (!seen(ev.x, ev.y)) break;
          for (const p of ev.to) this.lasers.push({ x0: ev.x, y0: ev.y - 8, x1: p.x, y1: p.y - 8, life: 0.3, max: 0.3, kind: 'ray' });
          this.rings.push({ x: ev.x, y: ev.y, life: 0.3, max: 0.3, r0: 8, r1: 70, color: '#B8F53A', width: 3 });
          // One count for everything that goes off in quick succession.
          this.chain = { n: this.chain.left > 0 ? this.chain.n + 1 : 1, left: 1.2 };
          if (this.chain.n > 1) { this.labels = this.labels.filter((l) => !l.chain); this.labels.push({ x: ev.x, y: ev.y - 96, life: 1, text: t('連鎖 {0} 次', this.chain.n), color: !sim.foes(ev.owner, viewer) ? '#D8FF6A' : '#FF8A7D', chain: true, size: Math.min(26, 13 + this.chain.n * 1.5) }); }
          break;
        }
        case 'reflect':
          if (!seen(ev.x, ev.y)) break;
          this.lasers.push({ x0: ev.x, y0: ev.y - 10, x1: ev.tx, y1: ev.ty - 8, life: 0.2, max: 0.2, kind: 'ray' });
          if (!this.labels.some((l) => l.text === BACK && Math.hypot(l.x - ev.tx, l.y - ev.ty) < 90)) this.labels.push({ x: ev.tx, y: ev.ty - 34, life: 0.9, text: BACK, color: '#FFD84A' });
          break;
        case 'tide':
          if (!seen(ev.x, ev.y)) break;
          this.rings.push({ x: ev.x, y: ev.y, life: 0.35, max: 0.35, r0: ev.phase === 'ebb' ? 100 : 10, r1: ev.phase === 'ebb' ? 10 : ev.phase === 'rise' ? 100 : 60, color: '#7DEBFF', width: 4 });
          if (ev.phase === 'clash' && ev.ids.length > 1) this.labels.push({ x: ev.x, y: ev.y - 92, life: 1, text: t('集中 {0} 名', ev.ids.length), color: !sim.foes(ev.owner, viewer) ? '#8FF5E6' : '#FF8A7D', size: Math.min(26, 15 + ev.ids.length) });
          break;
        case 'stream': {
          for (const a of ev.arms) if (a.tip && seen(a.x1, a.y1)) { this.rings.push({ x: a.x1, y: a.y1, life: 0.3, max: 0.3, r0: 5, r1: 38, color: '#6EF0B8', width: 3 }); this.sparks(a.x1, a.y1, '#8FE8D0', 8, 140); }
          const last = ev.arms[Math.floor(ev.arms.length / 2)];
          if (ev.level === 3 && seen(last.x0, last.y0)) this.labels.push({ x: last.x0, y: Math.min(...ev.arms.map((a) => a.y1)) - 68, life: 1.1, text: t('再分一次'), color: !sim.foes(ev.owner, viewer) ? '#8CFFC8' : '#FF8A7D', size: 20 });
          break;
        }
        case 'erupt':
          if (!seen(ev.x, ev.y)) break;
          this.flashes.push({ x: ev.x, y: ev.y, life: 0.06, r: 60 });
          this.shake = Math.max(this.shake, 5);
          this.rings.push({ x: ev.x, y: ev.y, life: 0.35, max: 0.35, r0: 12, r1: 90, color: '#9FE4FF', width: 4 });
          this.mud(ev.x, ev.y, 26);
          this.sparks(ev.x, ev.y, '#6FC3E8', 34, 210);
          break;
        case 'splash':
          if (!seen(ev.x, ev.y)) break;
          this.flashes.push({ x: ev.x, y: ev.y, life: 0.04, r: 46 });
          for (const id of ev.hits) this.whiteout.set(id, 0.04);
          this.shake = Math.max(this.shake, 4);
          this.cells.push({ x: ev.x, y: ev.y, life: 0.45, seed: this.shots++ });
          this.mud(ev.x, ev.y, 18);
          this.sparks(ev.x, ev.y, '#FF9A3D', 12, 150);
          this.scorch(ev.x, ev.y, 1);
          break;
        case 'death': {
          // A building site has an end of its own.
          if (!seen(ev.x, ev.y) || (ev.building && this.unfinished.has(ev.id))) break;
          const hall = !!ev.building && BUILDINGS[ev.building].role === 'hall';
          const size = ev.building ? (hall ? 3.4 : 2.2) : ev.unit === 'mesh' ? 1.3 : 0.7;
          this.explosion(ev.x, ev.y, size);
          if (ev.building) {
            this.flashes.push({ x: ev.x, y: ev.y, life: hall ? 0.12 : 0.04, r: hall ? 190 : 90 });
            this.shake = Math.max(this.shake, hall ? 14 : 7);
          }
          break;
        }
        case 'deposit':
          if (all || ev.owner === viewer) this.labels.push({ x: ev.x, y: ev.y - 14, life: 0.8, text: `+${ev.amount}`, color: ev.res === 'data' ? '#BFE3F7' : '#C4EB8E' });
          break;
        case 'mine':
          // Augers throw up slurry; the standpipe takes its sample without a splash.
          if (seen(ev.x, ev.y) && sim.players[ev.owner].faction === 'numerics') this.mud(ev.x + rnd(-12, 12), ev.y + 14, 9);
          if (seen(ev.x, ev.y) && sim.players[ev.owner].faction === 'agents') this.points(ev.x + rnd(-10, 10), ev.y + 10, ev.x, ev.y - 60, 7);
          break;
        case 'weld':
          // Solder points: a few hot drops that fall, and one that glows on the seam for a moment.
          if (!seen(ev.x, ev.y)) break;
          this.sparks(ev.x, ev.y - 4, '#FF8A1F', 5, 95);
          this.particles.push({ x: ev.x + rnd(-5, 5), y: ev.y + rnd(-5, 5), z: 6, vx: 0, vy: 0, vz: 0, life: 0.45, max: 0.45, size: 4, color: '#FFC36B', gravity: 0, drag: 0 });
          break;
        case 'subside':
          if (!seen(ev.x, ev.y)) break;
          this.shake = Math.max(this.shake, 5);
          this.caught(viewer, ev.owners ?? [], ev.x, ev.y - 96, '陷落 {0} 名', '陷落：敵 {0}，我 {1}');
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2, r = 40 + rnd(0, 44);
            this.particles.push({ x: ev.x + Math.cos(a) * r, y: ev.y + Math.sin(a) * r, z: 2, vx: Math.cos(a) * 14, vy: Math.sin(a) * 14, vz: rnd(14, 30), life: 0.9, max: 0.9, size: 4, color: '#8E7F6B', gravity: 40, drag: 2 });
          }
          break;
        case 'crack':
          if (seen(ev.x, ev.y)) this.mud(ev.x, ev.y, 12);
          break;
        case 'swept':
          if (!seen(ev.x, ev.y)) break;
          this.sparks(ev.x, ev.y, '#BFEFFF', 18, 170);
          // The crest takes them one after the other: one label counts them all, and jumps with each.
          if (this.wash?.flood !== sim.flood) this.wash = { flood: sim.flood, owners: [], label: null };
          this.wash.owners.push(...ev.owners);
          if (this.wash.label) this.labels = this.labels.filter((l) => l !== this.wash?.label);
          this.wash.label = this.caught(viewer, this.wash.owners, ev.x, ev.y - 84, '捲走 {0} 名', '捲走：敵 {0}，我 {1}');
          break;
        case 'refill':
          if (!seen(ev.x, ev.y)) break;
          this.rings.push({ x: ev.x, y: ev.y, life: 0.5, max: 0.5, r0: 8, r1: 54, color: '#7DEBFF', width: 3 });
          this.labels.push({ x: ev.x, y: ev.y - 52, life: 1.2, text: t('水位 +{0}', FLOOD.refill), color: '#9FEFFF', size: 17 });
          break;
        case 'misfire':
          if (seen(ev.x0, ev.y0)) this.lasers.push({ x0: ev.x0, y0: ev.y0 - 13, x1: ev.x1, y1: ev.y1, life: 0.42, max: 0.42, kind: 'wild' });
          break;
        case 'runaway':
          if (seen(ev.x, ev.y)) this.sparks(ev.x, ev.y - 8, '#F59E0B', 10, 130);
          break;
        case 'distill':
          if (seen(ev.x, ev.y)) this.points(ev.fx, ev.fy - 6, ev.x, ev.y - 10, 4);
          if (all || ev.owner === viewer) this.labels.push({ x: ev.x, y: ev.y - 26, life: 0.6, text: `+${ev.amount}`, color: ev.res === 'data' ? '#BFE3F7' : '#C4EB8E' });
          break;
        case 'ultimate':
          if (!seen(ev.x, ev.y)) break;
          this.shake = Math.max(this.shake, 6);
          for (const [r1, color] of ({ analyticals: [[150, '#2EC4B6'], [190, '#FFC93C']], numerics: [[150, '#FF5A2A'], [170, '#FFB054']], agents: [[70, '#84CC16'], [96, '#C6F26A']], stochastics: [[190, '#10B981'], [150, '#A7F3D0']] } as const)[ev.faction]) {
            this.rings.push({ x: ev.x, y: ev.y, life: 0.45, max: 0.45, r0: 10, r1, color, width: 3 });
          }
          break;
        case 'delayed': {
          if (!seen(ev.x, ev.y)) break;
          const old = this.echoes.get(ev.id);
          this.echoes.set(ev.id, { x: ev.x, y: ev.y, life: 0.9, amount: (old?.amount ?? 0) + ev.amount });
          break;
        }
        case 'settled':
          this.echoes.delete(ev.id);
          if (seen(ev.x, ev.y)) this.labels.push({ x: ev.x + 24, y: ev.y - 22, life: 0.8, text: `-${Math.round(ev.amount)}`, color: ev.full ? '#FF8A7D' : '#FFD97A' });
          break;
        case 'wave':
          if (seen(ev.x, ev.y)) this.shake = Math.max(this.shake, 7);
          break;
        case 'waveHit':
          if (!seen(ev.x, ev.y)) break;
          this.sparks(ev.x, ev.y, '#2FE0D0', 7, 140);
          this.sparks(ev.x, ev.y, '#FFC93C', 5, 110);
          break;
        case 'compact':
          if (!seen(ev.x, ev.y)) break;
          this.mud(ev.x + rnd(-34, 34), ev.y + rnd(20, 40), 6);
          this.sparks(ev.x + rnd(-30, 30), ev.y + rnd(-10, 30), '#FF5A2A', 5, 90);
          break;
        case 'recompile':
          if (seen(ev.x, ev.y)) this.sparks(ev.x, ev.y - 14, '#FF5A2A', 6, 60);
          break;
        case 'landed':
          for (const id of ev.ids) {
            const u = sim.units.get(id);
            if (u && seen(u.x, u.y)) this.assemble(u.x, u.y);
          }
          break;
        case 'collapse':
          if (!seen(ev.x, ev.y)) break;
          for (let i = 0; i < 16; i++) {
            const a = rnd(0, Math.PI * 2), v = rnd(8, 40), life = rnd(0.4, 0.9);
            this.particles.push({ x: ev.x + rnd(-12, 12), y: ev.y + rnd(-8, 8), z: rnd(4, 26), vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(20, 60), life, max: life, size: i % 2 ? 4 : 3, color: i % 3 ? '#84CC16' : '#C6F26A', gravity: -10, drag: 1 });
          }
          break;
        case 'spike':
          if (!seen(ev.x0, ev.y0) && !seen(ev.x1, ev.y1)) break;
          this.spikes.push({ x0: ev.x0, y0: ev.y0, x1: ev.x1, y1: ev.y1, life: 0.42, max: 0.42, seed: this.shots++ });
          break;
        case 'miss':
          if (seen(ev.x, ev.y) && this.labels.filter((l) => l.text === MISS).length < 4) this.labels.push({ x: ev.x, y: ev.y - 26, life: 0.7, text: MISS, color: '#A7F3D0' });
          break;
        case 'mutate':
          if (!seen(ev.x, ev.y)) break;
          for (let i = 0; i < 18; i++) {
            const a = rnd(0, Math.PI * 2), v = rnd(20, 70), life = rnd(0.35, 0.8);
            this.particles.push({ x: ev.x, y: ev.y, z: rnd(2, 14), vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(20, 70), life, max: life, size: i % 2 ? 3 : 4, color: ['#10B981', '#A7F3D0', '#A873D6'][i % 3], gravity: 60, drag: 1.4 });
          }
          break;
        case 'overheat':
          if (!seen(ev.x, ev.y)) break;
          this.rings.push({ x: ev.x, y: ev.y, life: 0.4, max: 0.4, r0: 8, r1: 44, color: '#FF3B22', width: 3 });
          this.sparks(ev.x, ev.y, '#FF6A3A', 16, 170);
          break;
        case 'mode':
          if (ev.mode === 'burrowed' && seen(ev.x, ev.y)) this.mud(ev.x, ev.y, 9);
          if (seen(ev.x, ev.y) && (ev.mode === 'siege' || ev.mode === 'implicit')) {
            this.rings.push({ x: ev.x, y: ev.y, life: 0.3, max: 0.3, r0: 34, r1: 16, color: '#E07A22', width: 2 });
            if (ev.mode === 'siege') this.mud(ev.x, ev.y, 10);
          }
          break;
        case 'wall':
          if (seen(ev.x, ev.y)) this.rings.push({ x: ev.x, y: ev.y, life: 0.35, max: 0.35, r0: 10, r1: 60, color: '#2EC4B6', width: 3 });
          break;
        case 'wallHit':
          if (seen(ev.x, ev.y)) this.sparks(ev.x, ev.y, '#9FF5EC', 8, 90);
          break;
        case 'wallDown':
          if (seen(ev.x, ev.y)) this.sparks(ev.x, ev.y, '#2EC4B6', 18, 80);
          break;
        default:
          break;
      }
    }
    this.unfinished.observe(sim);
  }

  private sparks(x: number, y: number, color: string, n: number, speed: number): void {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), v = rnd(speed * 0.3, speed);
      this.particles.push({ x, y, z: 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(20, 70), life: rnd(0.15, 0.4), max: 0.4, size: 2, color, gravity: 220, drag: 1.5 });
    }
  }

  /** A cloud of points comes down and takes the shape of a unit. */
  private assemble(x: number, y: number): void {
    for (let i = 0; i < 26; i++) {
      const life = rnd(0.25, 0.5), dx = rnd(-46, 46), dy = rnd(-34, 34), up = rnd(60, 120);
      this.particles.push({ x: x + dx, y: y + dy, z: up, vx: -dx / life, vy: -dy / life, vz: -up / life, life, max: life, size: i % 2 ? 4 : 3, color: i % 3 ? '#84CC16' : '#E4FFB0', gravity: 0, drag: 0 });
    }
  }

  /** Data points travelling from one place to another. */
  private points(x0: number, y0: number, x1: number, y1: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const life = rnd(0.35, 0.6);
      this.particles.push({ x: x0 + rnd(-6, 6), y: y0 + rnd(-6, 6), z: 4, vx: (x1 - x0) / life, vy: (y1 - y0) / life, vz: 0, life, max: life, size: i % 2 ? 3 : 4, color: i % 3 ? '#84CC16' : '#C6F26A', gravity: 0, drag: 0 });
    }
  }

  private muzzle(x: number, y: number, a: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const d = a + rnd(-0.35, 0.35), v = rnd(40, 190);
      this.particles.push({ x, y, z: 10, vx: Math.cos(d) * v, vy: Math.sin(d) * v, vz: rnd(-6, 14), life: rnd(0.06, 0.2), max: 0.2, size: n > 8 ? 4 : 3, color: i % 3 ? '#FFC36B' : '#FFF3D6', gravity: 0, drag: 6 });
    }
  }

  /** Square blobs of drilling mud and water, thrown up and falling back. */
  /** How many the land has caught, in the colour of the side that is better off for it. */
  /** Everybody the present flood has taken in sight of the player. */
  private wash: { flood: Flood | null; owners: PlayerId[]; label: Label | null } | null = null;

  private caught(viewer: PlayerId, owners: readonly PlayerId[], x: number, y: number, text: Key, both: Key): Label | null {
    const all = owners.length, mine = owners.filter((o) => o === viewer).length, good = mine * 2 <= all;
    if (all < 2) return null;
    const label = { x, y, life: 1.2, text: mine > 0 && mine < all ? t(both, all - mine, mine) : t(text, all), color: good ? '#FFE27A' : '#FF8A7D', size: Math.min(28, 16 + all) };
    this.labels.push(label);
    return label;
  }

  private mud(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), v = rnd(10, 60);
      this.particles.push({ x, y, z: 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, vz: rnd(60, 150), life: rnd(0.35, 0.75), max: 0.75, size: i % 3 ? 3 : 4, color: ['#6E5138', '#8A6A48', '#4F8FB8', '#5A4330'][i % 4], gravity: 340, drag: 0.6 });
    }
  }

  private smoke(x: number, y: number, n: number, size: number): void {
    for (let i = 0; i < n; i++) {
      this.particles.push({ x: x + rnd(-8, 8) * size, y: y + rnd(-6, 6) * size, z: 6, vx: rnd(-14, 14), vy: rnd(-10, 6), vz: rnd(18, 46), life: rnd(0.5, 1.2), max: 1.2, size: Math.round(rnd(4, 8)), color: i % 2 ? '#3A3F44' : '#5B6167', gravity: -6, drag: 1.2 });
    }
  }

  private explosion(x: number, y: number, k: number): void {
    const n = Math.round(14 * k);
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), v = rnd(20, 150) * Math.sqrt(k);
      this.particles.push({ x, y, z: 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8, vz: rnd(20, 130), life: rnd(0.25, 0.6), max: 0.6, size: Math.round(rnd(3, 5 + k)), color: ['#FFF3D6', '#FFC36B', '#E07A22', '#D9483B'][i % 4], gravity: 200, drag: 2.4 });
    }
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), v = rnd(30, 120) * Math.sqrt(k);
      this.particles.push({ x, y, z: 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(60, 180), life: rnd(0.5, 1.1), max: 1.1, size: 3, color: i % 2 ? '#2C3135' : '#6C757D', gravity: 330, drag: 0.8 });
    }
    this.smoke(x, y, Math.round(6 * k), k);
    this.rings.push({ x, y, life: 0.32, max: 0.32, r0: 6, r1: 40 * Math.sqrt(k), color: '#FFE2B8', width: 3 });
    this.scorch(x, y, k);
  }

  private scorch(x: number, y: number, k: number): void {
    this.decals.push({ x, y, r: 15 * Math.sqrt(k), seed: Math.random() * 1000 });
    if (this.decals.length > 70) this.decals.shift();
  }

  update(dt: number): void {
    this.chain.left -= dt;
    const alive = <T extends { life: number }>(list: T[]): T[] => list.filter((p) => (p.life -= dt) > 0);
    this.particles = alive(this.particles);
    if (quality.light && this.particles.length > FEW_PARTICLES) this.particles.splice(0, this.particles.length - FEW_PARTICLES);
    if (this.particles.length > 900) this.particles.splice(0, this.particles.length - 900);
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= p.gravity * dt;
      const k = Math.max(0, 1 - p.drag * dt);
      p.vx *= k;
      p.vy *= k;
      if (p.z < 0) { p.z = 0; p.vz *= -0.3; }
    }
    this.beams = alive(this.beams);
    this.lasers = alive(this.lasers);
    this.cells = alive(this.cells);
    this.spikes = alive(this.spikes);
    this.rings = alive(this.rings);
    this.flashes = alive(this.flashes);
    this.labels = alive(this.labels);
    for (const [id, e] of this.echoes) if ((e.life -= dt) <= 0) this.echoes.delete(id);
    for (const m of [this.whiteout, this.recoil]) {
      for (const [id, t] of m) { if (t - dt <= 0) m.delete(id); else m.set(id, t - dt); }
    }
    this.shake = Math.max(0, this.shake - dt * 30);
  }

  drawGround(g: CanvasRenderingContext2D): void {
    for (const d of this.decals) {
      g.fillStyle = 'rgba(20,18,16,0.26)';
      for (let i = 0; i < 9; i++) {
        const a = d.seed + i * 2.4, r = d.r * (((d.seed * (i + 3)) % 1) * 0.6 + 0.2);
        const w = Math.round(d.r * 0.7);
        g.fillRect(Math.round(d.x + Math.cos(a) * r - w / 2), Math.round(d.y + Math.sin(a) * r * 0.7 - w / 3), w, Math.round(w * 0.66));
      }
    }
  }

  /** Impact cells lie on the ground, under the units standing there. */
  drawImpacts(g: CanvasRenderingContext2D): void {
    for (const s of this.spikes) drawSpike(g, s);
    const s = 16;
    for (const c of this.cells) {
      const k = Math.min(1, c.life / 0.3), cx = Math.floor(c.x / s), cy = Math.floor(c.y / s);
      for (let j = -3; j <= 3; j++) {
        for (let i = -3; i <= 3; i++) {
          const d = Math.abs(i) + Math.abs(j);
          // Diamond-shaped spread: how a five-point stencil passes a value on.
          if (d > 3 || (d + Math.floor((1 - k) * 4)) % 2) continue;
          g.globalAlpha = k * (0.9 - d * 0.18);
          g.fillStyle = d === 0 ? '#FFF0CF' : d === 1 ? '#FFB04A' : '#EE6A1E';
          g.fillRect((cx + i) * s + 1, (cy + j) * s + 1, s - 2, s - 2);
        }
      }
    }
    g.globalAlpha = 1;
  }

  drawAir(g: CanvasRenderingContext2D): void {
    g.lineCap = 'round';
    for (const b of this.beams) {
      const k = b.life / b.max, len = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) || 1;
      const nx = -(b.y1 - b.y0) / len, ny = (b.x1 - b.x0) / len;
      // A cubic that leaves along the fork and bends into the target, like a streamline into a well.
      const path = new Path2D();
      path.moveTo(b.x0, b.y0);
      path.bezierCurveTo(
        b.x0 + (b.x1 - b.x0) * 0.3 + nx * b.bow * 1.4, b.y0 + (b.y1 - b.y0) * 0.3 + ny * b.bow * 1.4,
        b.x0 + (b.x1 - b.x0) * 0.75 + nx * b.bow * 0.9, b.y0 + (b.y1 - b.y0) * 0.75 + ny * b.bow * 0.9, b.x1, b.y1);
      if (b.image) g.setLineDash([6, 7]);
      for (const [width, alpha, color] of [[b.width * 3.2, 0.22, b.color], [b.width * 1.5, 0.85, b.color], [b.width * 0.5, 1, '#F4FFFE']] as const) {
        g.globalAlpha = alpha * Math.min(1, k * 1.8);
        g.strokeStyle = color;
        g.lineWidth = Math.max(1, width * (0.4 + 0.6 * k));
        g.stroke(path);
      }
      g.setLineDash([]);
    }
    g.lineCap = 'butt';
    for (const l of this.lasers) this.laser(g, l);
    for (const r of this.rings) {
      const k = 1 - r.life / r.max;
      g.globalAlpha = 1 - k;
      g.strokeStyle = r.color;
      g.lineWidth = r.width;
      g.beginPath(); g.ellipse(r.x, r.y, r.r0 + (r.r1 - r.r0) * k, r.r0 + (r.r1 - r.r0) * k, 0, 0, Math.PI * 2); g.stroke();
    }
    g.globalAlpha = 1;
    for (const p of this.particles) {
      const s = Math.max(1, Math.round(p.size * Math.min(1, (p.life / p.max) * 1.6)));
      g.fillStyle = p.color;
      g.fillRect(Math.round(p.x - s / 2), Math.round(p.y - p.z * 0.72 - s / 2), s, s);
    }
    // impact frame: a hard white star, gone after 40 ms
    g.fillStyle = '#FFFFFF';
    for (const f of this.flashes) {
      g.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2, r = i % 2 ? f.r * 0.45 : f.r;
        g.lineTo(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.8);
      }
      g.fill();
    }
  }

  private laser(g: CanvasRenderingContext2D, l: Laser): void {
    const k = l.life / l.max, dx = l.x1 - l.x0, dy = l.y1 - l.y0, len = Math.hypot(dx, dy) || 1;
    const line = (off: number, width: number, color: string, alpha: number): void => {
      const nx = (-dy / len) * off, ny = (dx / len) * off;
      g.globalAlpha = alpha;
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath(); g.moveTo(l.x0 + nx, l.y0 + ny); g.lineTo(l.x1 + nx, l.y1 + ny); g.stroke();
    };
    if (l.kind === 'points') {
      line(0, 3, '#0D1013', 0.45 * k);
      line(0, 1, '#84CC16', 0.8 * k);
      // Samples running down the line: no wave, no curve, just points.
      for (let d = (1 - k) * 14; d < len; d += 9) {
        const x = Math.round(l.x0 + (dx * d) / len), y = Math.round(l.y0 + (dy * d) / len);
        g.globalAlpha = Math.min(1, k * 1.6);
        g.fillStyle = '#0D1013'; g.fillRect(x - 3, y - 3, 6, 6);
        g.fillStyle = Math.round(d / 9) % 2 ? '#84CC16' : '#E4FFB0'; g.fillRect(x - 2, y - 2, 4, 4);
      }
    } else if (l.kind === 'ray') {
      const a = Math.min(1, k * 1.8);
      line(0, 7, '#0D1013', 0.4 * a);
      line(0, 4.5, '#84CC16', 0.9 * a);
      line(0, 1.8, '#F6FFE2', a);
      // The residual on either side shrinks to nothing.
      line(7 * k, 1.2, '#C6F26A', 0.9 * a);
      line(-7 * k, 1.2, '#C6F26A', 0.9 * a);
    } else {
      const on = Math.floor(l.life * 24) % 3 !== 0;
      g.setLineDash([7, 6]);
      line(0, 4, '#0D1013', 0.5);
      line(0, 2, on ? '#F59E0B' : '#FF5A2A', 0.95);
      g.setLineDash([]);
      g.globalAlpha = 0.95;
      g.strokeStyle = '#F59E0B';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(l.x1 - 4, l.y1 - 4); g.lineTo(l.x1 + 4, l.y1 + 4); g.moveTo(l.x1 + 4, l.y1 - 4); g.lineTo(l.x1 - 4, l.y1 + 4);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  /** Drawn above the fog. Numbers keep off `taken`, the bars and labels of the units, and off each other. */
  drawOverlay(g: CanvasRenderingContext2D, taken: readonly Rect[], bodies: readonly Rect[]): void {
    const busy = [...taken];
    const place = (text: string, x: number, y: number, room: number): [number, number] | null => {
      const w = textWidth(text) + 2 + room, r = freeSpot({ x: Math.round(x - w / 2), y: y - 10 - room, w, h: 12 + room }, busy);
      if (!r) return null;
      busy.push(r);
      return [Math.round(r.x + w / 2), r.y + 10 + room];
    };
    g.font = `700 12px ${NUMBERS}`;
    g.textAlign = 'center';
    // The hit that has not happened yet: the same number twice, out of step, in the two phases of the field.
    for (const e of this.echoes.values()) {
      const text = String(Math.round(e.amount)), spot = place(text, e.x + 30, Math.round(e.y) - 24, 3), a = Math.min(1, e.life * 2);
      if (!spot) continue;
      const [x, y] = spot;
      for (const [dx, dy, color, alpha] of [[3, -3, '#FFC93C', 0.55], [1, 1, '#0D1013', 0.8], [0, 0, '#9FF9F0', 0.8]] as const) {
        g.globalAlpha = alpha * a;
        g.fillStyle = color;
        g.fillText(text, x + dx, y + dy);
      }
    }
    for (const l of this.labels) {
      let spot: [number, number] | null;
      if (l.text === MISS) {
        // Words are wider than a number: they stand beside the fight, off every unit, and stay where they are.
        const w = textWidth(MISS) + 4, r = clearSpot({ x: Math.round(l.x - w / 2), y: Math.round(l.y) - 11, w, h: 14 }, [...busy, ...bodies]);
        if (r) { busy.push(r); l.x = r.x + w / 2; l.y = r.y + 11; }
        spot = r && [l.x, l.y];
      } else if (l.size) spot = [Math.round(l.x), Math.round(l.y - (0.8 - l.life) * 26)];
      else spot = place(l.text, l.x, Math.round(l.y - (0.8 - l.life) * 26), 0);
      g.font = `700 ${l.size ?? 12}px ${NUMBERS}`;
      if (!spot) continue;
      const [x, y] = spot;
      g.globalAlpha = Math.min(1, l.life * 3);
      if (l.text === MISS || l.chain || l.size) { g.strokeStyle = '#0D1013'; g.lineWidth = l.size ? 5 : 3; g.lineJoin = 'round'; g.strokeText(l.text, x, y); }
      g.fillStyle = '#0D1013';
      g.fillText(l.text, x + 1, y + 1);
      g.fillStyle = l.color;
      g.fillText(l.text, x, y);
    }
    g.globalAlpha = 1;
  }
}
