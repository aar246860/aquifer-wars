import { CARDS } from './roster';

/** Everything on the field is made once, when the match is built, and used again: nothing in here is created while it runs. */

export const KIND = { hero: 0, blade: 1, lens: 2, tower: 3, core: 4 } as const;

/** What the body of a hero is doing, for the picture. */
export const POSE = { idle: 0, walk: 1, strike: 2, cast: 3 } as const;

export class Unit {
  id = 0; kind = 0; team = 0;
  /** Number in the roster, heroes only. */
  who = 0;
  live = false;
  x = 0; y = 0; px = 0; py = 0; r = 14;
  /** Where it looks, radians, clockwise from the east as the screen has it. */
  face = 0;
  hp = 1; max = 1; armor = 0;
  /** Protection that is used up first, and how long it lasts. */
  shield = 0; shieldT = 0;
  hit = 0; reach = 0; every = 1; shot = 0; speed = 0;
  /** How it walks right now, px per second: legs need a moment to start and to stop. */
  gx = 0; gy = 0;
  /** Seconds until the next plain attack; until the one that has begun lands; whom it is meant for. */
  wait = 0; swing = 0; prey = -1;
  // ---- what others have done to it, seconds left
  stun = 0; root = 0; slow = 0; slowBy = 0; mute = 0; air = 0;
  /** Held for a moment by a heavy blow: the hitstop, for the one who strikes and the one who is struck. `spare`: seconds until it can be held again. */
  hold = 0; spare = 0;
  /** Carried along: px per second, seconds left. `dash` tells its own leap from a push. */
  vx = 0; vy = 0; push = 0; dash = false;
  /** Seconds that the leap takes as a whole. */
  pushAll = 0;
  /** After being unable to act, the next such effect is half as long. */
  guard = 0;
  haste = 0; hasteBy = 0;
  /** Out of the reach of everything, and out of sight of the other side. */
  away = 0; veil = 0; seen = 0;
  /** Cannot fall below one point. */
  firm = 0;
  /** Takes this share less or more damage. */
  tough = 0; toughBy = 0; bare = 0; bareBy = 0;
  weak = 0;
  /** White light after a hit; seconds since the last wound; since it last did harm. */
  flash = 0; calm = 9; peace = 9;
  /** The last enemy hero who hurt it and how long ago; whoever has hurt it lately, one place for each hero. */
  foe = -1; foeT = 9;
  readonly blame = new Float32Array(6);
  /** This hero has struck an enemy hero so long ago: towers look at it. */
  sin = 9;
  // ---- picture
  pose = 0; poseT = 0; stride = 0;
  // ---- towers
  heat = 0; lock = -1;
  /** No small ones of the other side are near: heroes alone hardly scratch it. */
  alone = true;
  // ---- heroes
  level = 1; xp = 0; energy = 100; back = 0; kills = 0; falls = 0; helps = 0; dealt = 0; healed = 0; taken = 0;
  readonly cd = new Float32Array(4); readonly full = new Float32Array(4);
  /** The skill in preparation, seconds left, and where it is aimed. */
  slot = -1; wind = 0; ax = 0; ay = 0;
  /** A blow or a skill has just gone off: seconds in which nothing can break it off, then seconds of recovery, which end as soon as the hero walks. */
  act = 0; after = 0;
  /** What the player or the computer wants: way to walk (length 0 to 1), whom to strike, a skill that waits for its moment. */
  mx = 0; my = 0; want = -1; free = true;
  next = -1; nextT = 0; nx = 0; ny = 0;
  /** Cards taken, how many times each; cards on offer, three or none; cards that still wait. */
  readonly cards = new Uint8Array(CARDS); readonly offer = new Int8Array(3); offers = 0; due = 0;
  /** What the cards add up to. */
  power = 1; quick = 1; leech = 0; rate = 1; flow = 1; mend = 1;
  /** Numbers of its own that only its skills know: see skills.ts. */
  a = 0; b = 0; c = 0; d = 0; e = 0;
  readonly mark = new Float32Array(6);
  stack = 0; stackOn = -1; stackT = 0;

  reset(): void {
    this.shield = this.shieldT = this.wait = this.swing = this.stun = this.root = this.slow = this.mute = this.air = this.hold = this.spare = this.gx = this.gy = this.act = this.after = this.vx = this.vy = this.push = 0;
    this.prey = this.foe = this.want = this.next = this.lock = this.slot = this.stackOn = -1;
    this.dash = false; this.guard = this.haste = this.away = this.veil = this.seen = this.firm = this.tough = this.bare = this.weak = this.flash = 0;
    this.calm = this.foeT = this.sin = this.peace = 9; this.blame.fill(9); this.heat = this.wind = this.nextT = this.stack = 0;
    this.pose = this.poseT = 0; this.mx = this.my = 0; this.px = this.x; this.py = this.y;
  }
}

/** What an attack does to whoever it reaches. One of these is filled in for each cast and copied into the shot or the place that carries it. */
export class Fx {
  owner = 0; team = 0;
  /** Hero times four plus slot; -1 for a plain attack, -2 for a tower. */
  skill = -1;
  damage = 0; heal = 0; shield = 0; shieldT = 0;
  stun = 0; root = 0; slow = 0; slowT = 0; mute = 0; air = 0;
  /** Px away from the middle (below zero towards it), or along the way of the shot. */
  push = 0;
  haste = 0; hasteT = 0;
  /** Seconds of hitstop. */
  stop = 0;

  clear(owner: Unit, skill: number): this {
    this.owner = owner.id; this.team = owner.team; this.skill = skill;
    this.damage = this.heal = this.shield = this.shieldT = this.stun = this.root = this.slow = this.slowT = this.mute = this.air = this.push = this.haste = this.hasteT = this.stop = 0;
    return this;
  }
  copy(o: Fx): void {
    this.owner = o.owner; this.team = o.team; this.skill = o.skill; this.damage = o.damage; this.heal = o.heal; this.shield = o.shield; this.shieldT = o.shieldT;
    this.stun = o.stun; this.root = o.root; this.slow = o.slow; this.slowT = o.slowT; this.mute = o.mute; this.air = o.air; this.push = o.push; this.haste = o.haste; this.hasteT = o.hasteT; this.stop = o.stop;
  }
}

export class Shot {
  live = false;
  readonly fx = new Fx();
  x = 0; y = 0; px = 0; py = 0; vx = 0; vy = 0; r = 6; left = 0; age = 0;
  /** Follows this unit; -1 flies straight. */
  to = -1;
  /** How many it may still go through; what is left of its strength after each. */
  pierce = 0; fade = 1;
  /** Everybody it has reached, one bit each. */
  met = 0;
  /** Comes back to where it began. */
  turn = false;
}

export const FORM = { circle: 0, ring: 1, cone: 2, bar: 3 } as const;
/** Places that do more than their Fx says: a wall, a trap, a dome that walks with its owner, and so on. */
export const TRAIT = { none: 0, wall: 1, trap: 2, dome: 3, fog: 4, post: 5, strip: 6, clay: 7 } as const;

export class Zone {
  live = false;
  readonly fx = new Fx();
  form = 0; trait = 0;
  x = 0; y = 0;
  /** Outer and inner radius; for a bar half its length and half its width; for a fan its reach and half its angle. */
  r = 0; r2 = 0; turn = 0;
  /** Seconds until it takes effect, of how many; then seconds that it stays, of how many, and between two effects. */
  delay = 0; first = 0; life = 0; whole = 0; every = 0; beat = 0;
  fired = false; met = 0;
  /** Follows its owner. */
  tied = false;
  /** Shown to the other side. A trap is not. */
  open = true;
}

/** What happened, for picture and sound: a ring that is written over and over. Eight numbers each. */
export const NEWS = {
  hurt: 1, heal: 2, cast: 3, burst: 4, kill: 5, fall: 6, level: 7, lock: 8, ruin: 9, spring: 10, drink: 11, crack: 12, sink: 13,
  shoot: 14, land: 15, end: 16, block: 17, leap: 18, card: 19, blast: 20, gather: 21, back: 22, first: 23, wall: 24, strike: 25, fire: 26, lost: 27,
} as const;
export const RING = 512, WIDTH = 8;
export class News {
  readonly data = new Float32Array(RING * WIDTH);
  /** Entries ever written; a reader keeps its own count. */
  n = 0;
  add(kind: number, x: number, y: number, a = 0, b = 0, c = 0, d = 0, e = 0): void {
    const i = (this.n++ % RING) * WIDTH, q = this.data;
    q[i] = kind; q[i + 1] = x; q[i + 2] = y; q[i + 3] = a; q[i + 4] = b; q[i + 5] = c; q[i + 6] = d; q[i + 7] = e;
  }
}
