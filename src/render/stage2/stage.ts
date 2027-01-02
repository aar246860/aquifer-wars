import { AQUIFER, BUILDINGS, DARCY, FISSURE, FLOOD, SUBSIDENCE, UNITS, type BuildingType, type FactionId, type UnitType } from '../../data';
import { TICK_RATE, TILE } from '../../engine/constants';
import type { Sim } from '../../engine/sim';
import { FLOOD_HALF, crestAt } from '../../engine/ground';
import type { Building, Flood, PlayerId, Resource, Unit } from '../../engine/types';
import type { MapId } from '../../map/mapData';
import { AUGER_DOWN, WALL_LEVELS, WELL_LEVELS } from '../models';
import type { HeadLayer } from '../headLayer';
import { slotsOf } from '../sideMarks';
import { crackAt } from '../../engine/skills';
import { crestRow, midOf } from '../flood';
import { drawPool, headOf, swellOf } from '../strikeFx';
import { TIDE_FAR, armAt, filled, stepOf } from '../streamFx';
import { isLocal, reachOf } from '../ultimateFx';
import { Action, EMBER, HOT, TINT, WET, rnd, type Color } from './action';
import { LIFT, fetchAhead, loadAtlas, type Atlas } from './atlas';
import { Compositor, type Light } from './compositor';
import { FLASH, charge, recoil } from './feel';
import { HALL_KITS, PULSE, kitOf, kitSets } from './kits';
import { BRANCHES, type BranchId } from '../../data/branches';
import { MAX_PITS, PUFF, STYLE } from './shaders';
import { landOf, type Land } from './land';
import { WaterTable } from './waterTable';
import { Sites } from '../construct/sites';
import type { Cut, Host } from '../construct/kit';

const TURNS = 32, TAU = Math.PI * 2, FACTIONS: readonly FactionId[] = ['analyticals', 'numerics', 'agents', 'stochastics'], REFUSED = 4;
/** Light of the water in a well, from dry to full, as in the bake. */
const WATER: readonly Color[] = [[0.3, 0.1, 0.02], [0.4, 0.3, 0.05], [0.12, 0.4, 0.1], [0.05, 0.5, 0.42], [0.06, 0.4, 0.8], [0.08, 0.5, 1]];
/** Height of the ram on its rods, folded and set up, and how far it falls on a shot. */
const RAM = [34, 47] as const, FALL = 15;
/** Mouth of the weapon before the middle and above the ground, how far it kicks, and whether it sits low enough for the body to hide it when it looks up the screen. */
const MOUTH: Record<UnitType, { reach: number; z: number; kick: number; low?: boolean }> = {
  theis: { reach: 21, z: 17, kick: 5.5 }, probe: { reach: 18, z: 12, kick: 0, low: true }, mirror: { reach: 17, z: 9, kick: 3, low: true },
  mesh: { reach: 24, z: 30, kick: 2.6 }, karst: { reach: 27, z: 10, kick: -4 }, rover: { reach: 15, z: 10, kick: 0 }, upwind: { reach: 18, z: 10, kick: 3.4 },
  crawler: { reach: 13, z: 12, kick: 0, low: true }, blackbox: { reach: 15, z: 17, kick: 4 }, pinn: { reach: 21, z: 21, kick: 3.5, low: true }, graph: { reach: 0, z: 26, kick: 0 }, tide: { reach: 0, z: 34, kick: 0 }, braid: { reach: 0, z: 30, kick: 0 },
  seed: { reach: 17, z: 9, kick: 0, low: true }, swarm: { reach: 15, z: 7, kick: -5 }, lurker: { reach: 24, z: 8, kick: -4, low: true },
};
const CARGO: Partial<Record<UnitType, number>> = { rover: 19, crawler: 15.4, seed: 14 };

/** How a sprite is drawn: opacity, edge (1 dark, below 0 a line of light, see `lit`, above 1 the colour of another side, see `edgeOf`), style and its amount. */
interface Look { fade: number; edge: number; style: number; amount: number }
const PLAIN: Look = { fade: 1, edge: 1, style: STYLE.solid, amount: 0 };
/** Red line around whoever belongs to the other side: in a dense crowd it is all that can be seen of them besides the bars. `sure`: wide, while nothing of theirs can miss. */
const edgeOf = (side: number, sure = false): number => side * 2 + (sure ? 1 : 0);
const OTHERS: readonly Look[] = [0, 1, 2, 3, 4].map((side) => (side ? { ...PLAIN, edge: edgeOf(side) } : PLAIN));
/** Edge that glows in the colour of a faction, white while `light` (0-1) is high. The shader reads both from one number. */
const lit = (faction: FactionId, light: number): number => -(2 + FACTIONS.indexOf(faction) + Math.min(0.99, light));
/** What the renderer knows about a unit in this picture. `tear` breaks it up, 0-1; `double` is how far a loose second image stands off; `light` runs along the edge. */
export interface Pose { facing: number; turret: number; alt: boolean; float: number; /** Thrown up: height above its shadow. */ lift: number; /** Fallen into a hole: px below the ground. */ sunk: number; body: number; top: number; tear: number; double: number; certain: boolean; light: number; /** Its place in `SIDE_COLOR`; 0 for the player. */ side: number }

const turn = (a: number): number => ((Math.round((a / TAU) * TURNS) % TURNS) + TURNS) % TURNS;
/** The ground of the last map: working it out takes a moment, and most matches are followed by one on the same map. */
const lands = new Map<MapId, Land>();

/** Everybody who may turn up: the two sides, and whoever a scenario has put on the map. */
export function factionsIn(sim: Sim): FactionId[] {
  return [...new Set([...sim.players.map((p) => p.faction), ...[...sim.units.values()].map((u) => UNITS[u.type].faction), ...[...sim.buildings.values()].map((b) => BUILDINGS[b.type].faction)])];
}

/** The holes in sight: they break in at once and fill up slowly at the end. */
function pitsOf(sim: Sim, viewer: PlayerId, now: number): number[] {
  return sim.sinks.filter((s) => sim.fog[viewer].visibleAt(s.x, s.y)).slice(-MAX_PITS).flatMap((s) => {
    const left = (s.until - now) / TICK_RATE, k = Math.max(0, Math.min(1, (SUBSIDENCE.duration - left) / 0.26)), size = 0.4 + 0.6 * (1 - (1 - k) ** 3);
    return [s.x, s.y, FISSURE.radius * TILE * size * (sim.resources.has(s.id) ? -1 : 1), Math.min(k, Math.max(0, left / 1.6))];
  });
}
/** What the water does: whether there is any, how far the crest has come in tiles, which way it runs, and how near the next one is, 0-1. */
function riverOf({ layout, flood: f }: Sim, now: number): [number, number, number, number] {
  if (layout.id !== 'river') return [0, 0, 0, 0];
  return f ? [1, now < f.at ? -9 : crestAt(f, now), f.dir, now < f.at ? 1 - (f.at - now) / TICK_RATE / FLOOD.warn : 0] : [1, -9, 1, 0];
}

/** The lit picture under the usual canvas: takes what the renderer would draw and hands it to the compositor. */
export class Stage {
  /** Marks on the ground go here; the compositor lays them on the terrain. */
  private readonly sheet = document.createElement('canvas').getContext('2d')!;
  private view = { x: 0, y: 0, w: 1, h: 1, width: 1, height: 1 };
  private sprites: number[] = [];
  private puffs: number[] = [];
  /** Those of the sprites that are in the air: they come again above the puffs. */
  private flying: number[] = [];
  private aloft = false;
  private steady: Light[] = [];
  /** Height of each ram, which follows its mount without a jump. */
  private readonly rams = new Map<number, number>();
  private readonly action: Action;
  lost = false;
  /** Clay at the gates that has lost water, as far as the viewer knows, 0-1. */
  dry: { lens: readonly [number, number, number, number]; k: number }[] = [];
  /** Tick up to which the crack of a strike has been scored into the ground, by its id. */
  private readonly scored = new Map<number, number>();

  /** Only where the lit picture can be had: it is several megabytes. */
  static fetchAhead(factions: readonly FactionId[], force: boolean, branches = false): void { if (Compositor.possible(force)) fetchAhead(factions, branches ? kitSets(factions) : []); }

  /** Null wherever the lit picture cannot be had; the drawn one stays then. `behind`: the field is out of sight, so that nothing need be done in small steps. */
  static async open(sim: Sim, calm: () => boolean, force: boolean, behind: () => boolean = () => false): Promise<Stage | null> {
    if (!Compositor.possible(force)) return null;
    const { id } = sim.layout, atlas = await loadAtlas(factionsIn(sim), sim.traits ? kitSets(factionsIn(sim)) : []), land = lands.get(id) ?? landOf(sim.layout);
    if (!atlas) return null;
    lands.set(id, land);
    const made = await Compositor.create(atlas, land, force, behind);
    if (!made) return null;
    const stage = new Stage(atlas, made, calm);
    stage.table = new WaterTable(sim.layout.w, sim.layout.h);
    return stage;
  }

  private constructor(private readonly atlas: Atlas, readonly compositor: Compositor, private readonly calm: () => boolean) {
    const { canvas } = compositor;
    this.action = new Action(calm);
    this.sites = new Sites(this.host(), calm);
    canvas.dataset.testid = 'stage2';
    canvas.style.imageRendering = 'auto';
    canvas.addEventListener('webglcontextlost', () => { this.lost = true; });
  }

  private readonly sites: Sites;
  /** The colours of the sides, as long as the same match is seen by the same player. */
  private slots: { sim: Sim; viewer: PlayerId; all: readonly number[] } | null = null;
  private slotsFor(sim: Sim, viewer: PlayerId): readonly number[] {
    if (this.slots?.sim !== sim || this.slots.viewer !== viewer) this.slots = { sim, viewer, all: slotsOf(sim, viewer) };
    return this.slots.all;
  }
  private order: number[] = [];
  private shades: number[] = [];
  /** What building sites throw into the air. */
  private host(): Host {
    const { action } = this;
    return {
      lamp: (x, y, z, reach, color, power) => { this.lamp(x, y, z, reach, color, power); },
      flash: (x, y, z, reach, color, power, life) => { action.flash(x, y, z, reach, color, power, life); },
      spot: (x, y, size, color, a) => { this.spot(x, y, size, color, a); },
      sparks: (x, y, z, angle, cone, n, speed, color) => { action.spray(x, y, z, angle, cone, n, speed, color); },
      dust: (x, y, z, n, size, vx, vy, tone) => { action.cloud(x, y, z, n, size, vx, vy, tone); },
      mist: (x, y, size, age, seed, color, a) => { this.puffs.push(x, y, size, 0, size * 0.75, PUFF.smoke, age, seed, ...color, a); },
      ring: (x, y, from, to, color, life) => { action.ring(x, y, from, to, color, life); },
      splinter: (x, y, vx, vy, vz, color, size, square) => { action.shard(x, y, vx, vy, vz, color, size, square); },
      thud: (strength) => { action.thud(strength); },
    };
  }
  /** The baked pictures of a building, with whatever moves on it in its place of this moment. */
  private cuts(type: BuildingType, frame: number): Cut[] { return [type, `${type}/moving/${frame}`].flatMap((k) => this.atlas.cuts.get(k) ?? []); }

  private table = new WaterTable();
  private low: Float32Array | null = null;
  /** What the ground water does to the ground. */
  water(sim: Sim, viewer: PlayerId, all: boolean, heads: HeadLayer, lines: boolean, dt: number): void { this.low = this.table.update(sim, viewer, all, heads, lines, dt); }
  /** The whole map in one small picture. */
  get plate(): HTMLCanvasElement { return this.compositor.plate; }

  get canvas(): HTMLCanvasElement { return this.compositor.canvas; }
  close(): void { this.lost = true; this.compositor.close(); }
  /** How far the camera is off its place after a heavy blow. */
  get offset(): [number, number] { return this.action.offset; }
  consume(sim: Sim, viewer: PlayerId): void { this.action.consume(sim, viewer); }
  update(dt: number): void { this.action.update(dt); }

  /** Opens a picture and gives the brush for marks on the ground, in px of the world. */
  begin(x: number, y: number, w: number, h: number, scale: number, width: number, height: number): CanvasRenderingContext2D {
    this.view = { x, y, w, h, width, height };
    this.sprites = []; this.flying = []; this.puffs = []; this.steady = []; this.order = []; this.shades = []; this.sites.begin();
    const g = this.sheet;
    if (this.scored.size > 60) this.scored.clear();
    if (g.canvas.width !== width || g.canvas.height !== height) { g.canvas.width = width; g.canvas.height = height; }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, width, height);
    g.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
    for (const p of this.action.pools) drawPool(g, p.x, p.y, p.r, 1 - p.life / p.max, p.seed);
    return g;
  }

  private put(key: string, x: number, y: number, z = 0, flash = 0, gain = 1, look: Look = PLAIN): void {
    const c = this.atlas.cuts.get(key);
    if (!c) return;
    this.sprites.push(x + c.x, y + c.y, c.w, c.h, c.u0, c.v0, c.u1, c.v1, flash, gain, z, look.fade, c.page, look.edge, look.style, look.amount);
    if (this.aloft) this.flying.push(x + c.x, y + c.y, c.w, c.h, c.u0, c.v0, c.u1, c.v1, flash, gain, z, look.fade, c.page, look.edge, look.style, look.amount);
  }
  /** Part that turns: the bake keeps as many headings as there are to tell apart. */
  private part(name: string, angle: number, x: number, y: number, z: number, flash: number, gain: number, look: Look): void {
    const n = this.atlas.turns.get(name);
    this.put(n ? `${name}/${turn(angle) % n}` : name, x, y, z, flash, gain, look);
  }
  private lamp(x: number, y: number, z: number, reach: number, color: Color, power: number): void { this.steady.push({ x, y, z, reach, color: [color[0] * power, color[1] * power, color[2] * power] }); }
  /** A light from outside, for as long as this picture. */
  glow(x: number, y: number, z: number, reach: number, color: Color, power: number): void { this.lamp(x, y, z, reach, color, power); }
  private spot(x: number, y: number, size: number, color: Color, a: number): void { this.puffs.push(x, y, size, 0, size, PUFF.flash, 0, 0, ...color, a); }
  /** How every unit was drawn last. */
  private readonly looks = new Map<number, { at: number; sprites: number[] }>();
  private hit(id: number): boolean { return this.action.time - (this.action.struck.get(id) ?? -9) < FLASH; }

  /** False for everything the atlas does not hold: that is drawn the old way. */
  unit(sim: Sim, u: Unit, x: number, y: number, p: Pose): boolean {
    // Nobody disappears behind water, whether it has thrown them up or not.
    // Nor in the light of a chain, and least of all whoever carries its mark.
    const { time, chained } = this.action, from = this.sprites.length;
    this.aloft = p.lift > 3 || this.action.hides(x, y) || !!u.mark || time - (chained.get(u.id) ?? -9) < 0.35;
    if (p.sunk > 0) { p = { ...p, lift: -p.sunk / LIFT }; this.soil(x, y + u.r * 0.9, u.r, u.id, p.sunk / 16); }
    const known = this.figure(sim, u, x, y, p);
    this.aloft = false;
    if (known) this.looks.set(u.id, { at: time, sprites: this.sprites.slice(from) });
    return known;
  }

  /** Loose ground around whoever sits in a hole: it hides where the figure is cut off. */
  private soil(x: number, y: number, r: number, id: number, k: number): void {
    for (let i = 0; i < 6; i++) { const at = (i / 5 - 0.5) * 2, size = r * (0.62 - 0.12 * Math.abs(at)), tone = 0.07 + 0.045 * ((id + i * 3) % 4); this.puffs.push(x + at * r * 1.25, y + 3 - Math.abs(at) * 5, size * 1.25, 0, size * 0.8, PUFF.smoke, 0.1, ((id * 7 + i * 13) % 17) / 17, tone * 1.45, tone, tone * 0.66, 0.95 * Math.min(1, k * 1.5)); }
  }

  /** Threads of light from the bearer of a mark to everybody it would hit, with pulses that run outwards. */
  links(x: number, y: number, near: readonly (readonly [number, number])[], ours: boolean): void {
    const c: Color = ours ? TINT.agents[0] : [1, 0.12, 0.05], { time } = this.action;
    y -= 10;
    for (const [ox, oy] of near) {
      const dx = ox - x, dy = oy - 8 - y;
      this.puffs.push(x + dx / 2, y + dy / 2, dx / 2, dy / 2, 6.5, PUFF.beam, 0, 0, ...c, 0.75);
      for (const shift of [0, 0.5]) { const t = (time * 1.6 + shift) % 1; this.spot(x + dx * t, y + dy * t, 8, c, 1.5 * Math.sin(Math.PI * t)); }
      this.spot(ox, oy - 8, 9, c, 0.8);
    }
    // Three points circle the bearer: the sign of the node that marked it.
    for (let i = 0; i < 3; i++) { const a = time * 3.2 + (i / 3) * TAU; this.spot(x + Math.cos(a) * 21, y + Math.sin(a) * 15, 8, c, 2.2); }
  }

  private figure(sim: Sim, u: Unit, x: number, y: number, p: Pose): boolean {
    const { type } = u, { action } = this, since = action.time - (action.fired.get(u.id) ?? -9), kick = recoil(since), flash = this.hit(u.id) ? 0.6 : 0, mouth = MOUTH[type], color = TINT[UNITS[type].faction][0];
    const armed = UNITS[type].role !== 'worker', ready = armed && u.target && sim.tick - u.lastCombat < TICK_RATE * 4 ? charge(u.cooldown / TICK_RATE) : 0, cos = Math.cos(p.turret), sin = Math.sin(p.turret);
    const calm: Look = p.sunk > 0 ? { fade: 1, edge: p.side ? edgeOf(p.side) : -0.6, style: STYLE.sunk, amount: y + u.r * 1.3 - p.sunk } : p.tear > 0 ? { fade: 1, edge: p.side ? edgeOf(p.side) : 1, style: STYLE.torn, amount: p.tear } : p.certain ? { ...PLAIN, edge: p.side ? edgeOf(p.side, true) : -1 } : OTHERS[p.side], look = p.light > 0 ? { ...calm, edge: lit(UNITS[type].faction, p.light) } : calm, gain = 1 + ready * 1.6 + Math.max(0, kick) * 2.2;
    if (!this.atlas.cuts.has(['pinn', 'swarm', 'graph', 'tide', 'braid'].includes(type) ? `${type}/body/0` : `${type}/body/0/0`)) return false;
    if (type === 'mesh') { this.mesh(u, x, y, p, kick, ready, flash, look); return true; }
    const back = mouth.kick * (kick - 0.3 * ready), tx = x - cos * back, ty = y - sin * back, sway = type === 'theis' ? p.float : 0, up = sin < -0.3;
    const body = `${type}/body/${type === 'lurker' ? (p.alt ? 1 : 0) : p.body}`, top = `${type}/turret/${type === 'lurker' || type === 'upwind' ? (p.alt ? 1 : 0) : type === 'rover' ? (p.top >= AUGER_DOWN ? 1 : 0) : type === 'blackbox' ? p.top : 0}`;
    // What the second stage of its side has made of it.
    const kit = sim.traits ? kitOf(sim.traits.stages[u.owner], type) : null;
    const turret = (): void => {
      if (kit?.instead) { this.put(kit.frames[p.alt && kit.frames.length > 1 ? 1 : 0][turn(p.turret) % TURNS], tx, ty, p.float + p.lift, flash, gain, look); return; }
      // A second image that has not made up its mind.
      if (p.double > 0) { const a = Math.floor(action.time * 9 + u.id * 0.61) * 2.4; this.part(top, p.turret, tx + Math.cos(a) * p.double, ty + Math.sin(a) * p.double, p.float + p.lift, 0, gain, { ...PLAIN, fade: 0.3, edge: 0 }); }
      this.part(top, p.turret, tx, ty, p.float + p.lift, flash, gain, look);
    };
    const bore = (): void => {
      if (type === 'karst') {
        // While its water is on the way the head bites into the ground.
        const busy = sim.strikes.some((s) => s.by === u.id), dig = busy ? 3 + Math.sin(action.time * 60) * 1.2 : 0;
        this.part(`karst/drill/${busy ? Math.floor(action.time * 30) % 3 : p.top}`, p.turret, tx + cos * dig, ty + sin * dig, p.lift, flash, gain, look);
        return;
      }
      if (type !== 'rover') return;
      const boring = p.top >= AUGER_DOWN, spin = boring ? action.time * 1.75 : 0, f = ((Math.round((spin - p.turret / TAU) * 8) % 8) + 8) % 8;
      this.put(`rover/${boring ? 'down' : 'raised'}/${f}`, x + cos * 15, y + sin * 15, p.lift, flash, 1, look);
    };
    if (up) { bore(); if (mouth.low) turret(); }
    this.part(body, p.facing, x - cos * kick, y - sin * kick, sway + p.lift, flash, 1 + ready * 0.8, look);
    if (u.cargo && CARGO[type]) this.part(`cargo/${u.cargo.res}`, p.facing, x - Math.cos(p.facing) * 7, y - Math.sin(p.facing) * 7, CARGO[type]! + p.lift, flash, 1, look);
    if (!up || !mouth.low) turret();
    if (!up) bore();
    if (kit && !kit.instead) this.put(kit.frames[p.alt && kit.frames.length > 1 ? 1 : 0][turn(kit.hull ? p.facing : p.turret) % TURNS], x, y, p.float + p.lift, flash, 1 + ready * 0.8, look);
    if (ready > 0.02) this.lamp(x + cos * mouth.reach, y + sin * mouth.reach, mouth.z, 60, color, ready * 1.1);
    if (ready > 0.05) this.spot(x + cos * mouth.reach, y + sin * mouth.reach - (mouth.z + p.float) * LIFT, 5 + ready * 6, color, ready * 0.9);
    return true;
  }

  private mesh(u: Unit, x: number, y: number, p: Pose, kick: number, ready: number, flash: number, look: Look): void {
    const { dt } = this.action, alt = p.alt ? 1 : 0, back = MOUTH.mesh.kick * kick, rest = RAM[alt], old = this.rams.get(u.id) ?? rest, high = old + (rest - old) * (1 - Math.exp(-9 * dt)), cos = Math.cos(p.turret), sin = Math.sin(p.turret), bx = x - cos * back, by = y - sin * back;
    this.rams.set(u.id, high);
    this.part(`mesh/body/${alt}`, p.facing, x - cos * back * 0.5, y - sin * back * 0.5, p.lift, flash, 1, look);
    this.part(`mesh/turret/${alt}`, p.turret, bx, by, p.lift, flash, 1 + ready * 1.6 + Math.max(0, kick) * 2.4, look);
    this.part('mesh/head', p.turret, bx, by, p.lift + Math.max(high - FALL, high + ready * 5 - FALL * kick), flash, 1 + ready * 1.4, look);
    this.lamp(x + cos * 24, y + sin * 24, 30, 74, EMBER, 0.25 + ready * 1.5 + Math.max(0, kick) * 1.6);
    if (alt && u.heat > 45 && Math.random() < dt * 7) this.action.cloud(x - cos * 16, y - sin * 16, 26, 1, 5, 0, 0, 0.2);
  }

  /** One set for what fades in with the work on a second stage: no new object for every picture. */
  private readonly growing: Look = { fade: 1, edge: 1, style: STYLE.hologram, amount: 0 };
  /** What the second stage has built on a hall: the half behind it, or the half before it. `k`: how much of it is done, 0-1. Until then it is a drawing in light. */
  crown(b: Building, id: BranchId, k: number, back: boolean, side: number): void {
    const { time } = this.action, [speed, depth] = PULSE[id], flash = this.hit(b.id) ? 0.5 : 0, done = k >= 1, look = done ? OTHERS[side] : this.growing, still = this.calm();
    if (!done) { look.fade = 0.25 + 0.5 * k; look.amount = FACTIONS.indexOf(BRANCHES[id].faction); }
    for (const p of HALL_KITS[id]) {
      if (p.back !== back) continue;
      const at = time * speed - p.beat, wave = id === 'fdm' ? (Math.floor(at * 2) % 2 ? 1 : -1) : Math.sin(at * TAU), lift = p.bob && !still ? Math.sin(time * 1.3 + p.beat * TAU) * p.bob : 0;
      this.put(p.turn ? p.turn[(Math.floor((time * 0.11 + 0.5 + p.beat * 0.06) * p.turn.length) % p.turn.length)] : p.key, b.x + p.x, b.y + p.y, p.z + lift, flash, 1 + (still ? 0 : depth * wave), look);
    }
  }

  /** `hand`: where somebody is building it. */
  building(b: Building, frame: number, light = 0, side = 0, hand: readonly [number, number] | null = null): boolean {
    const cut = this.atlas.cuts.get(b.type);
    if (!cut) return false;
    const { faction } = BUILDINGS[b.type], [color] = TINT[faction], { dt, time } = this.action, flash = this.hit(b.id) ? 0.5 : 0, both = (f: number, look: Look, gain = 1): void => { this.put(b.type, b.x, b.y, 0, flash, gain, look); this.put(`${b.type}/moving/${f}`, b.x, b.y, 0, flash, gain, look); };
    if (this.sites.draw(b, time, this.cuts(b.type, b.done ? frame : 0), hand)) {
      this.order.push(this.sprites.length / 16, this.sites.scene.body.n);
      // As much of the shadow as there is of the building.
      const from = this.sprites.length, there = b.done ? 1 : 0.9 * Math.max(0, Math.min(1, (b.progress - 0.27) / 0.55)) ** 1.5;
      both(b.done ? frame : 0, { ...PLAIN, fade: there });
      this.shades.push(...this.sprites.splice(from));
      return true;
    }
    const h2 = b.h * TILE * 0.34;
    both(frame, light > 0 ? { ...PLAIN, edge: lit(faction, light) } : OTHERS[side]);
    // The land of each school lives to its own beat: a slow swell, the flicker of welding, a double pulse, and one that never repeats.
    const seat = b.id * 1.7, hall = BUILDINGS[b.type].role === 'hall', beat = faction === 'analyticals' ? 0.5 + 0.5 * Math.sin(time * 1.3 + seat) : faction === 'numerics' ? 0.55 + 0.45 * Math.sin(time * 11 + seat) * Math.sin(time * 2.3 + seat) : faction === 'agents' ? Math.max(0, Math.sin(time * 2.6 + seat)) ** 6 + 0.6 * Math.max(0, Math.sin(time * 2.6 + seat - 0.7)) ** 6 : 0.5 + 0.25 * Math.sin(time * 1.9 + seat) + 0.25 * Math.sin(time * 3.1 + seat * 2);
    this.lamp(b.x, b.y, 34, 120, color, 0.6);
    this.lamp(b.x, b.y + h2, 26, hall ? 300 : 190, color, (hall ? 0.75 : 0.45) * (0.45 + 0.55 * beat));
    if (Math.random() < dt * (faction === 'analyticals' ? 0.35 : faction === 'numerics' ? 0.8 : 1.6) * (hall ? 1.6 : 1)) this.action.ambient(faction, b.x, b.y, b.w * TILE, b.h * TILE);
    // Somebody is at work.
    if (b.queue.length > 0 && Math.floor(time * 3) % 2 === 0) for (const s of [-1, 1]) { const x = b.x + s * (b.w * TILE * 0.5 - 8), y = b.y + b.h * TILE * 0.5 - 8; this.spot(x, y, 11, TINT[faction][1], 1.6); this.lamp(x, y + 6, 8, 44, TINT[faction][1], 0.9); }
    if (b.hp < b.maxHp * 0.4) for (let i = 0; i < 3; i++) {
      const x = b.x + ((i * 37) % (b.w * 20)) - b.w * 9, y = b.y - 8 + i * 9, k = 0.7 + 0.3 * Math.sin(time * (17 + i * 4) + i * 2);
      this.spot(x, y - 14, 13 * k, EMBER, 1.6); this.spot(x + Math.sin(time * 9 + i) * 2, y - 20, 8 * k, HOT, 1.6);
      if (i === 1) this.lamp(x, y, 26, 110, EMBER, 2.2 * k);
      if (Math.random() < dt * 5) this.action.cloud(x, y, 22, 1, 9, 6, 0, 0.03);
      if (Math.random() < dt * 4) this.action.spray(x, y, 20, 0, Math.PI, 1, 60, HOT);
    }
    return true;
  }

  /** What a player remembers of a building in the fog: it stands still, and its lights are low. */
  memory(type: BuildingType, x: number, y: number): boolean {
    if (!this.atlas.cuts.has(type)) return false;
    this.put(type, x, y, 0, 0, 0.35); this.put(`${type}/moving/0`, x, y, 0, 0, 0.35);
    return true;
  }

  /** Where a building would go. */
  plan(type: BuildingType, x: number, y: number, ok: boolean): boolean {
    if (!this.atlas.cuts.has(type)) return false;
    const look: Look = ok ? { ...PLAIN, fade: 0.78 } : { fade: 0.8, edge: 1, style: STYLE.hologram, amount: REFUSED };
    this.put(type, x, y, 0, 0, 1, look); this.put(`${type}/moving/0`, x, y, 0, 0, 1, look);
    return true;
  }

  wall(x: number, y: number, health: number, fade: number): boolean {
    if (!this.atlas.cuts.has('wall/0')) return false;
    this.put(`wall/${Math.max(0, Math.min(WALL_LEVELS - 1, Math.ceil(health * WALL_LEVELS) - 1))}`, x, y, 0, 0, 1, { ...PLAIN, fade });
    this.lamp(x, y + 8, 22, 70, TINT.analyticals[0], 0.35 + 0.4 * health);
    return true;
  }
  /** Mirror image of a well behind a wall. */
  image(x: number, y: number): void { this.put('image-well', x, y, 0, 0, 1, { ...PLAIN, fade: 0.8, edge: 0 }); this.lamp(x, y, 18, 70, TINT.analyticals[0], 0.5); }

  resource(r: Resource, head: number): boolean {
    if (r.res === 'compute') { this.put('node', r.x, r.y); this.lamp(r.x, r.y, 20, 80, [0.3, 0.9, 0.12], 0.8); return true; }
    const level = Math.max(0, Math.min(WELL_LEVELS - 1, Math.ceil((head / AQUIFER.full) * WELL_LEVELS) - 1));
    this.put(`well/${level}/${r.rich ? 1 : 0}`, r.x, r.y);
    this.lamp(r.x, r.y + 12, 20, 115, WATER[level], 1 + 0.1 * Math.sin(this.action.time * 1.7 + r.id));
    return true;
  }

  private projectiles(sim: Sim, viewer: PlayerId, alpha: number): void {
    for (const p of sim.projectiles) {
      if (!sim.fog[viewer].visibleAt(p.x, p.y)) continue;
      const x = p.px + (p.x - p.px) * alpha, y = p.py + (p.y - p.py) * alpha, heavy = p.kind === 'arty', dx = p.tx - p.sx, dy = p.ty - p.sy, l = Math.hypot(dx, dy) || 1, k = Math.min(1, Math.hypot(x - p.sx, y - p.sy) / l), [color, second] = TINT[sim.players[p.owner].faction];
      const z = heavy ? 26 * (1 - k) + 4 * k * (1 - k) * Math.min(70, l * 0.24) + 4 : 14 - 6 * k, slope = heavy ? (-26 + 4 * (1 - 2 * k) * Math.min(70, l * 0.24)) / l : 0, ax = dx / l, ay = dy / l - slope * LIFT, n = heavy ? 15 : 9;
      this.puffs.push(x - ax * n, y - z * LIFT - ay * n, ax * n, ay * n, heavy ? 3.4 : 2.2, PUFF.streak, 0, 0, ...color, 1.6); this.spot(x, y - z * LIFT, heavy ? 11 : 7, second, 1.4);
      this.lamp(x, y, z, heavy ? 130 : 80, color, heavy ? 3 : 1.6);
      if (heavy && Math.random() < this.action.dt * 40) this.action.trail(x, y, z);
    }
  }

  /** The crest of the flood: a wall of white water across the channel, and spray along the banks behind it. */
  private surge(f: Flood, now: number): void {
    const { y: top, h } = this.view, { action } = this, row = crestRow(f, now), t = action.time;
    if (row === null) {
      if (now < f.at) for (let i = 0; i < 4; i++) { const y = top + ((i + 0.5) / 4) * h; this.lamp(midOf(y), y, 26, 260, [0.12, 0.8, 1], 1.1 + 0.4 * Math.sin(t * 8 + i)); }
      return;
    }
    for (let i = 0; i < 4; i++) { const y = top + ((i + 0.5) / 4) * h, behind = (row - y) * f.dir; if (behind > 0 && behind < FLOOD.length * TILE) this.lamp(midOf(y), y, 40, 250, [0.2, 0.55, 0.7], 0.9); }
    if (row < top - 160 || row > top + h + 160) return;
    const mid = midOf(row), half = FLOOD_HALF * TILE;
    this.lamp(mid, row + 30 * f.dir, 30, 300, [0.35, 0.9, 1.1], 3);
    // The ground draws the wave; here is what flies off its crest. The middle runs ahead of the sides.
    for (let i = 0; i < 26; i++) {
      const life = (t * 2.6 + i * 0.381) % 1, born = Math.floor(t * 2.6 + i * 0.381), r = Math.abs(Math.sin((i + born * 31) * 12.9898) * 43758.5453) % 1, u = r * 2 - 1, up = 34 * life - 26 * life * life, size = 5 + 11 * life;
      this.puffs.push(mid + u * half + u * 14 * life, row + ((1 - u * u) * 36 - 24 + 14 * life) * f.dir - up, size, 0, size * 0.85, PUFF.smoke, 0.15 + 0.75 * life, (i * 0.137 + born * 0.31) % 1, 0.5, 0.68, 0.74, 0.62 * (1 - life));
    }
    for (let n = action.dt * 150; Math.random() < n; n--) { const u = rnd(-1, 1); action.drop(mid + u * half, row + (1 - u * u) * 30 * f.dir, rnd(8, 26), rnd(-60, 60) + u * 70, f.dir * rnd(120, 330), rnd(60, 230), [0.6, 1, 1.2]); }
  }

  /** Lays everything together. `veil`: what is not in sight, see `Frame`; `extra` are lights of a test. */
  end(sim: Sim, viewer: PlayerId, alpha: number, veil: Uint8Array | null = null, extra: readonly Light[] = []): void {
    this.sites.remains(sim, viewer, veil === null, this.action.time, (s) => this.cuts(s.type, 0));
    this.order.push(this.sprites.length / 16, this.sites.scene.body.n);
    this.projectiles(sim, viewer, alpha);
    const { x, y, w, h, width, height } = this.view, { action } = this;
    let wave: [number, number, number, number] = [0, 0, 0, 0];
    for (const f of sim.ultimates) {
      if (!isLocal(f) || (f.owner !== viewer && !sim.fog[viewer].visibleAt(f.x, f.y))) continue;
      if (f.k === 'wave') { const k = Math.max(0, Math.min(1, (sim.tick - 1 + alpha - f.at) / TICK_RATE / DARCY.waveTime)); wave = [f.x, f.y, reachOf(f) * k, Math.min(1, (1 - k) * 2.5 + 0.1)]; continue; }
      const color = TINT[f.k === 'darcy' ? 'analyticals' : f.k === 'thm' ? 'numerics' : 'agents'][0];
      this.lamp(f.x, f.y, 60, reachOf(f) * 1.5, color, 1.1 + 0.35 * Math.sin(action.time * 5));
      if (f.k === 'thm' && Math.random() < action.dt * 9) { const a = rnd(0, TAU), r = Math.sqrt(Math.random()) * reachOf(f); action.cloud(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, 0, 1, 7, 0, 0, 0.1); action.spray(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, 2, 0, Math.PI, 2, 60, EMBER); }
    }
    // Marks light up the ground around their bearers.
    for (const u of sim.units.values()) if (u.mark && sim.canSee(viewer, u)) this.lamp(u.x, u.y, 16, 110, !sim.foes(u.mark.owner, viewer) ? TINT.agents[0] : [1, 0.1, 0.04], 2 + 0.8 * Math.sin(action.time * 9));
    for (const s of sim.strikes) {
      const own = !sim.foes(s.owner, viewer), t = sim.tick - 1 + alpha;
      if (s.k === 'tide' && (own || sim.fog[viewer].visibleAt(s.x, s.y))) this.lamp(s.x, s.y, 14, TIDE_FAR * 1.5, own ? TINT.analyticals[0] : [1, 0.12, 0.05], 0.7 + 1.3 * stepOf(s, t));
      if (s.k === 'braid') s.way!.forEach((a, i) => {
        const run = filled(s, a, t);
        if (run <= 0 || run >= 1 || !(own || sim.fog[viewer].visibleAt(a.x0, a.y0))) return;
        // The head of the water, white with foam.
        const [hx, hy] = armAt(s, i, run);
        this.lamp(hx, hy, 12, 90, TINT.stochastics[0], 2.2); this.spot(hx, hy - 4, 15 - a.level * 1.5, [0.5, 0.9, 0.75], 0.35);
        if (Math.random() < action.dt * 60) action.drop(hx, hy, 4, Math.cos(Math.atan2(a.y1 - a.y0, a.x1 - a.x0) + rnd(-1.1, 1.1)) * 130, Math.sin(Math.atan2(a.y1 - a.y0, a.x1 - a.x0) + rnd(-1.1, 1.1)) * 130, rnd(50, 140));
      });
      if (s.k !== 'karst') continue;
      // The crack stays in the ground, pit beside pit.
      const done = this.scored.get(s.id) ?? s.at;
      if (sim.tick > done && crackAt(s, done) < 1) {
        this.scored.set(s.id, sim.tick);
        for (let i = 1; i <= 4; i++) { const [px, py] = headOf(s, done + ((sim.tick - done) * i) / 4); if (s.owner === viewer || sim.fog[viewer].visibleAt(px, py)) action.decals.push(px, py, 6 + (i % 2), 78 + Math.random() * 0.99); }
      }
      const now = sim.tick - 1 + alpha, [hx, hy] = headOf(s, now), swell = swellOf(s, now), there = sim.fog[viewer].visibleAt(s.x, s.y) || s.owner === viewer;
      if (s.owner === viewer || sim.fog[viewer].visibleAt(hx, hy)) {
        if (swell === 0) { this.lamp(hx, hy, 10, 100, EMBER, 3); if (Math.random() < action.dt * 60) { action.spray(hx, hy, 2, rnd(0, TAU), 1, 2, 130, Math.random() < 0.5 ? HOT : WET); action.cloud(hx, hy, 0, 1, 6, 0, 0, 0.12); } }
      }
      if (there && swell > 0) { this.lamp(s.x, s.y, 14, 170, WET, 6 * swell); if (Math.random() < action.dt * 70 * swell) { const a = rnd(0, TAU), r = rnd(4, 44); action.spray(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, 2, -Math.PI / 2, 0.8, 1, 90, WET); } }
    }
    for (const c of sim.cracks) {
      // The edge shows through a crowd, the more so the nearer the end is.
      if (sim.fog[viewer].visibleAt(c.x, c.y)) { const k = Math.max(0, Math.min(1, (sim.tick - 1 + alpha - c.at) / (c.due - c.at))), r = FISSURE.radius * TILE + 3; this.puffs.push(c.x, c.y, r, 0, r, PUFF.ring, 0.07, 0, 1, 0.6, 0.12, (0.12 + 0.75 * k * k) * (this.calm() ? 0.8 : 0.8 + 0.2 * Math.sin(k * k * 46))); }
      if (!sim.fog[viewer].visibleAt(c.x, c.y)) continue;
      // Dust spurts out of the cracks, more and more of it, and pebbles jump.
      const k = Math.max(0, Math.min(1, (sim.tick - 1 + alpha - c.at) / (c.due - c.at))), a = rnd(0, TAU), r = FISSURE.radius * TILE * Math.sqrt(Math.random()) * Math.min(1, 0.3 + k * 1.4);
      if (Math.random() < action.dt * (6 + 26 * k)) action.cloud(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, 0, 1, 5 + 5 * k, 0, 0, 0.16);
      if (Math.random() < action.dt * (5 + 40 * k)) action.pebble(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, 60 + 90 * k);
      if (Math.random() < action.dt * 9 * k) action.tremble(0.6 + 1.2 * k);
    }
    if (sim.flood) this.surge(sim.flood, sim.tick - 1 + alpha);
    // Whoever has just fallen is still there for a moment, as a dark shape against the flash.
    for (const f of action.fallen) {
      const look = this.looks.get(f.id);
      if (!look || (f.owner !== viewer && !sim.fog[viewer].visibleAt(f.x, f.y))) continue;
      const s = look.sprites.slice();
      for (let i = 0; i < s.length; i += 16) { s[i + 8] = 0; s[i + 9] = 0.1; s[i + 13] = f.owner === viewer ? 1 : edgeOf(this.slotsFor(sim, viewer)[f.owner]); }
      this.flying.push(...s);
    }
    for (const [id, l] of this.looks) if (action.time - l.at > 0.6) this.looks.delete(id);
    // The card takes only so many lights: what flashes comes before what always shines.
    const near = [...extra, ...action.lights(), ...this.steady].filter((l) => l.x > x - l.reach && l.x < x + w + l.reach && l.y > y - l.reach && l.y < y + h + l.reach);
    action.draw(this.puffs, near);
    this.compositor.render({ view: [x, y, w, h], sprites: this.sprites, flying: this.flying, puffs: this.puffs, decals: action.decals, lights: near, wave, works: { floor: this.sites.scene.floor, body: this.sites.scene.body, order: this.order, shades: this.shades }, bend: this.calm() ? 0 : 1, sheet: this.sheet.canvas, water: this.low, veil, still: this.calm(), time: action.time, river: riverOf(sim, sim.tick - 1 + alpha), lens: this.dry.flatMap((d) => d.lens.map((v) => v * TILE)), dry: this.dry.flatMap((d) => [d.k, 0, 0, 0]), pits: pitsOf(sim, viewer, sim.tick - 1 + alpha), cracks: sim.cracks.filter((c) => sim.fog[viewer].visibleAt(c.x, c.y)).slice(-MAX_PITS).flatMap((c) => [c.x, c.y, FISSURE.radius * TILE, Math.max(0, Math.min(1, (sim.tick - 1 + alpha - c.at) / (c.due - c.at)))]) }, width, height);
    action.decals = [];
  }
}
