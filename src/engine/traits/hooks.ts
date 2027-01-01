import type { BuildingType, UnitType, WeaponDef } from '../../data';
import type { PowerKind } from '../../data/branches';
import type { Building, Entity, PlayerId, Unit } from '../types';
import type { Traits } from './index';

/** Ticks between two looks around: who stands near whom, who sees whom. */
export const REFRESH = 6;
export const PARTNERS = 4;
/** Seconds that a unit remembers what it has taken. */
export const MEMORY = 4;

/** What the branches keep about a unit. The unit itself has no field for it, so a match without branches does not know of any of this. */
export interface Extra {
  /** Damage put off, and the tick by which it is paid. */
  owed: number; owedUntil: number;
  /** Fires at `lagRate` until that tick. */
  lagUntil: number; lagRate: number;
  /** Ticks for which a cannon has gathered, and the factor of the shot that is on its way. */
  charge: number; shot: number;
  /** Under the cloak, since when it is in this mode, and whether the other side has found it all the same. */
  hidden: boolean; turnedAt: number; found: boolean;
  /** In the second of its two stances, and whether it holds its fire in this one. */
  alt: boolean; waits: boolean;
  /** Whom it has hit how often in a row. */
  stackOn: number; stack: number;
  /** Shots at it go astray; stands on a stable grid. */
  cloaked: boolean; covered: boolean;
  /** What the friends in its support domain are worth, and how many of them share its hits. */
  support: number; mates: number; readonly partners: number[];
  /** Enemies in its attention, and whether it stands where nothing was learnt. */
  seen: number; unsure: boolean;
  /** Who takes a part of its hits. */
  guard: number;
  /** Bit 1: in a zone of player 0. Bit 2: of player 1. */
  zones: number;
  /** A realisation that will be gone soon. */
  phantom: boolean;
  /** Taken apart until that tick. */
  apart: number;
  /** Damage of the last seconds, by second. */
  readonly memory: number[]; memoryAt: number;
}

export const freshExtra = (): Extra => ({
  owed: 0, owedUntil: 0, lagUntil: 0, lagRate: 1, charge: 0, shot: 1, hidden: false, turnedAt: -1000, found: false, alt: false, waits: false, stackOn: 0, stack: 0, cloaked: false, covered: false,
  support: 0, mates: 0, partners: new Array<number>(PARTNERS).fill(0), seen: 0, unsure: false, guard: 0, zones: 0, phantom: false, apart: 0, memory: new Array<number>(MEMORY).fill(0), memoryAt: 0,
});
export function wipe(x: Extra): Extra {
  x.owed = x.owedUntil = x.lagUntil = x.charge = x.stackOn = x.stack = x.support = x.mates = x.seen = x.guard = x.zones = x.apart = x.memoryAt = 0;
  x.lagRate = x.shot = 1; x.turnedAt = -1000;
  x.alt = x.waits = x.hidden = x.found = x.cloaked = x.covered = x.unsure = x.phantom = false;
  x.partners.fill(0); x.memory.fill(0);
  return x;
}

/**
 * One effect of a branch. It takes part only in what it implements, and the engine asks for the hook, never for a branch.
 * Hooks run in the order of the declaration. Whatever gets a number gives one back.
 */
export interface Trait {
  /** Its look around comes before that of all others, for both sides: they read what it writes. */
  first?: boolean;
  /** Once for every unit of the side: when the branch is ready, and when a unit is made later. */
  born?(t: Traits, u: Unit, x: Extra): void;
  tick?(t: Traits, p: PlayerId): void;
  refresh?(t: Traits, p: PlayerId): void;

  // The own units
  weapon?(t: Traits, u: Unit): WeaponDef | null;
  pace?(t: Traits, u: Unit, x: Extra): number;
  /** Called once for every shot, before it leaves. Factor on the rate of fire. */
  fires?(t: Traits, u: Unit, x: Extra): number;
  /** What is left of a factor that slows it down. */
  relief?(factor: number): number;
  /** True: the ground does not matter to it. */
  footloose?(u: Unit): boolean;
  turnRate?(u: Unit): number;
  drift?(u: Unit): number;
  /** The other stance, or its one trick. True: the order was for this trait, even if nothing came of it. */
  toggle?(t: Traits, u: Unit, x: Extra): boolean;
  /** Tiles from which anybody sees through the cloak of its units. */
  betrayed?: number;
  /** Seconds in or out of the ground, as a factor. */
  haste?(u: Unit): number;
  /** The own shot misses. */
  misses?(t: Traits, u: Unit, x: Extra): boolean;
  /** Its own shots are not led astray by whatever bends the way between two points. */
  unbent?: boolean;
  /** Factor on its damage to a force wall. */
  walls?: number;
  /** An enemy shot at an own unit misses. */
  deflects?(t: Traits, u: Unit, x: Extra, from: Unit | undefined): boolean;

  // Hits. `area`: it did not aim at this one alone.
  strike?(t: Traits, p: PlayerId, from: Unit | undefined, to: Entity, damage: number, area: boolean): number;
  struck?(t: Traits, to: Entity, from: Unit | undefined, damage: number, area: boolean): number;
  dealt?(t: Traits, from: Unit, to: Entity, amount: number, area: boolean): void;
  felt?(t: Traits, to: Unit, x: Extra, from: Unit | undefined, amount: number, area: boolean): void;

  // The own side
  /** Ticks of production on top of the usual one. */
  output?(t: Traits, b: Building): number;
  price?: number;
  /** How many phantoms there may be, for how long, and with what share of the body. */
  phantoms?: { cap: number; seconds: number; body: number };
  /** Units more in every order. */
  brood?(type: UnitType): number;
  siteFree?(type: BuildingType): boolean;
  lookout?(type: BuildingType): number;
  /** Middle of the map tiles between two units of a formation. */
  spacing?: number;
  /** Tiles around an own hall in which the other side cannot read the heads of the wells. */
  masks?: number;
  /** Enemies in its zones cannot bring their attention to bear. */
  jams?: boolean;
}

/** A power at work. */
export interface Active {
  id: number; kind: PowerKind; owner: PlayerId; x: number; y: number;
  /** Ticks: called, in force, over. */
  at: number; from: number; until: number;
  /** Whom it is aimed at, how many steps it has done, and how many it will do. */
  target: number; done: number; todo: number;
}

/** What a power does while it is in force. The numbers are in its declaration. */
export interface Power {
  /** Something to aim at that has to be there: its id, or 0. */
  aims?(t: Traits, p: PlayerId, x: number, y: number): number;
  begin?(t: Traits, a: Active): void;
  tick?(t: Traits, a: Active): void;
  end?(t: Traits, a: Active): void;
  pace?(t: Traits, a: Active, u: Unit): number;
  strike?(t: Traits, a: Active, p: PlayerId, to: Entity, damage: number): number;
  struck?(t: Traits, a: Active, to: Entity, damage: number): number;
  deflects?(t: Traits, a: Active, u: Unit, from: Unit | undefined): boolean;
  /** Moves the point that somebody of the side `p` aims at. */
  bend?(t: Traits, a: Active, p: PlayerId, at: Point): void;
  idles?(t: Traits, a: Active, u: Unit): boolean;
  halts?(t: Traits, a: Active, b: Building): boolean;
  reveals?(t: Traits, a: Active, u: Unit): boolean;
  /** What it does to the splitting of an own unit: factor on the chance, and phantoms more. */
  splits?(t: Traits, a: Active, u: Unit): { chance: number; more: number } | null;
}
export interface Point { x: number; y: number }

/** Traces for the picture: written here, read there, never read by the rules. One ring of fixed length. */
export type TrailKind = 'deflect' | 'share' | 'lag' | 'split' | 'ward' | 'recoil' | 'shell' | 'charge';
const KINDS: readonly TrailKind[] = ['deflect', 'share', 'lag', 'split', 'ward', 'recoil', 'shell', 'charge'];
export const TRAILS = 96;
export class Trails {
  readonly x0 = new Float32Array(TRAILS); readonly y0 = new Float32Array(TRAILS);
  readonly x1 = new Float32Array(TRAILS); readonly y1 = new Float32Array(TRAILS);
  readonly at = new Int32Array(TRAILS).fill(-100000);
  readonly owner = new Uint8Array(TRAILS);
  private readonly kinds = new Uint8Array(TRAILS);
  private next = 0;
  kind(i: number): TrailKind { return KINDS[this.kinds[i]]; }
  add(kind: TrailKind, owner: PlayerId, tick: number, x0: number, y0: number, x1: number, y1: number): void {
    const i = this.next;
    this.next = (i + 1) % TRAILS;
    this.kinds[i] = KINDS.indexOf(kind); this.owner[i] = owner; this.at[i] = tick;
    this.x0[i] = x0; this.y0[i] = y0; this.x1[i] = x1; this.y1[i] = y1;
  }
}
