import { ahead, ALTAR_R, ALTARS, CROWD, CX, CY, EAST, H, HEROES, homeX, MINION0, northOf, SIDE, southOf, STEP, STONE0, stoneAt, TEAMS, UNITS, W, WEST, len } from './field';
import { CARDS, cardAt, COMMON, OPENS, ROSTER, TOP, WHO, type CommonId } from './roster';
import { fire, follow, landed, passive, reached, wounded } from './skills';
import { FORM, Fx, KIND, News, NEWS, POSE, Shot, TRAIT, Unit, Zone } from './units';

/** Seconds of the match at which the walls begin to give way, and at which the weaker core sinks. */
export const DRY = 180, SINK = 420;
const WAVE = { first: 4, every: 17, blades: 3, lenses: 1 } as const;
export const SPRING = { first: 24, again: 32 } as const;
/** Clay in the middle: harm done there in a short time makes it give way. */
const CLAY = { wide: 230, limit: 1500, fade: 0.1, r: 116, warn: 1.3, life: 5.5, rest: 18 } as const;
const TOWER = { hp: [1750, 1300, 1200], hit: 74, reach: 230, every: 0.95 } as const;
/** Fights between heroes are short. */
const FIERCE = 1.35;
/** After being unable to act, the next such effect within this time is half as long. */
const HOLD = 2.2;

/** Seconds from standing to full speed, and from full speed to standing; share of the speed that the first step has at once. */
const LEGS = { start: 0.075, stop: 0.065, first: 0.3 } as const;
/** Whoever carries armour needs longer for both. */
const HEFT = ROSTER.map((h) => (h.role === 'vanguard' ? 1.2 : 1));
/** Seconds of a plain attack: before the blow, with it, after it. The last part is given up for a step. */
export const BLOW = { near: 0.13, far: 0.12, act: 0.034, after: 0.15 } as const;
/** The same after a skill has gone off, by slot; what needs no preparation is over at once. */
const AFTER = [0.13, 0.12, 0.13, 0.24] as const;
/** Frames of hitstop, least and most; after one, the same unit cannot be held again for so many seconds, or many small blows would nail it to the ground. */
const STILL = { least: 2, most: 4, spare: 0.12 } as const;
/** Seconds for which an order is kept that cannot be carried out yet. */
export const KEEP = 0.32;

/** Seconds a hero is gone. */
export const absence = (level: number, t: number): number => Math.min(30, 3 + 0.9 * level + (t * t) / 9500);
export const needs = (level: number): number => 34 + 21 * level;
export const grown = (level: number): number => 1 + 0.085 * (level - 1);

interface Later { t: number; who: number; code: number; x: number; y: number; a: number; live: boolean }

/** One match. Runs in steps of 1/60 s, knows nothing of pictures, and creates nothing after it has been built. */
export class World {
  t = 0; tick = 0;
  readonly units: Unit[] = Array.from({ length: UNITS }, () => new Unit());
  readonly shots: Shot[] = Array.from({ length: 96 }, () => new Shot());
  readonly zones: Zone[] = Array.from({ length: 96 }, () => new Zone());
  private readonly queue: Later[] = Array.from({ length: 48 }, () => ({ t: 0, who: 0, code: 0, x: 0, y: 0, a: 0, live: false }));
  readonly news = new News();
  /** Scratch for the cast at hand. */
  readonly fx = new Fx();
  /** For trying things out by hand: legs with weight or without, most frames of hitstop. Computers and tests leave it alone. */
  readonly feel = { legs: true, still: STILL.most as number };
  /** Side that has won, -1 while it goes on. */
  winner = -1;
  readonly score = new Int32Array(TEAMS);
  /** Seconds until each altar runs again; 0: it does now. */
  readonly spring = new Float32Array([SPRING.first, SPRING.first]);
  /** How much the clay in the middle has had to bear, where, and until it may give way again. */
  stress = 0; clayX = CX; clayY = CY; clayT = 0;
  private wave: number = WAVE.first;
  private seed: number;
  /** Totals for the report of a match. */
  readonly tally = { drinks: 0, sinks: 0, dives: 0 };

  constructor(seed: number, readonly picks: readonly number[]) {
    this.seed = seed >>> 0 || 1;
    for (let i = 0; i < UNITS; i++) this.units[i].id = i;
    for (let i = 0; i < HEROES; i++) this.enlist(this.units[i], i < SIDE ? 0 : 1, picks[i]);
    for (let i = 0; i < TEAMS * CROWD; i++) { const u = this.units[MINION0 + i]; u.team = i < CROWD ? 0 : 1; u.kind = KIND.blade; }
    for (let i = 0; i < 6; i++) {
      const u = this.units[STONE0 + i], team = i < 3 ? 0 : 1, n = i % 3, at = stoneAt(team, n);
      u.team = team; u.kind = n === 0 ? KIND.core : KIND.tower; u.live = true; u.x = u.px = at.x; u.y = u.py = at.y; u.r = at.r;
      u.hp = u.max = TOWER.hp[n]; u.armor = 34; u.hit = TOWER.hit; u.reach = TOWER.reach; u.every = TOWER.every; u.shot = 560;
    }
  }

  private enlist(u: Unit, team: number, who: number): void {
    u.kind = KIND.hero; u.team = team; u.who = who; u.r = ROSTER[who].role === 'vanguard' ? 17 : 15; u.live = true;
    this.measure(u); u.hp = u.max;
    this.station(u);
  }
  private station(u: Unit): void { u.x = homeX(u.team); u.y = CY + ((u.id % SIDE) - 1) * 58; u.face = u.team === 0 ? 0 : Math.PI; u.reset(); u.energy = 100; }

  /** 0 up to 1. */
  roll(): number { let a = (this.seed = (this.seed + 0x6d2b79f5) | 0); a = Math.imul(a ^ (a >>> 15), a | 1); a ^= a + Math.imul(a ^ (a >>> 7), a | 61); return ((a ^ (a >>> 14)) >>> 0) / 4294967296; }

  private has(u: Unit, id: CommonId): number { return u.cards[4 + COMMON.indexOf(id)]; }
  /** Sums up level and cards of a hero. */
  measure(u: Unit): void {
    const h = ROSTER[u.who], up = u.level - 1, before = u.max;
    u.max = h.hp * (1 + 0.095 * up) * (1 + 0.12 * this.has(u, 'storage'));
    if (before > 1 && u.live) u.hp = Math.max(1, u.hp + Math.max(0, u.max - before));
    u.armor = h.armor + 2.2 * up + 15 * this.has(u, 'confine');
    u.hit = h.hit * (1 + 0.075 * up); u.reach = h.reach; u.shot = h.shot;
    u.speed = h.speed * (1 + 0.07 * this.has(u, 'conduct'));
    u.every = h.every; u.rate = 1 + 0.02 * up + 0.18 * this.has(u, 'pump');
    u.power = grown(u.level) * (1 + 0.1 * this.has(u, 'gradient'));
    u.quick = 1 - 0.08 * this.has(u, 'recharge'); u.flow = 1 + 0.3 * this.has(u, 'recharge');
    u.leech = 0.08 * this.has(u, 'yield'); u.mend = 1 + 0.2 * this.has(u, 'relief');
  }

  // ---- questions ---------------------------------------------------------------------------

  /** Whether that side can see and aim at it. */
  shown(u: Unit, team: number): boolean { return u.live && u.away <= 0 && (u.team === team || u.veil <= 0 || u.seen > 0); }
  /** Towers and cores fall in their order. */
  open(u: Unit): boolean {
    if (u.kind < KIND.tower) return true;
    return (u.id - STONE0) % 3 === 2 || !this.units[u.id + 1].live;
  }
  /** Heroes of a side that are on the field. */
  standing(team: number): number { let n = 0; for (let i = 0; i < HEROES; i++) if (this.units[i].team === team && this.units[i].live) n++; return n; }
  /** The one farthest from home that still stands. */
  front(team: number): Unit { const b = STONE0 + team * 3; return this.units[b + 2].live ? this.units[b + 2] : this.units[b + 1].live ? this.units[b + 1] : this.units[b]; }
  unable(u: Unit): boolean { return u.stun > 0 || u.air > 0; }
  /** Tower or core of the other side in whose reach this place lies; -1 none. */
  under(x: number, y: number, team: number, more = 0): number {
    const b = STONE0 + (1 - team) * 3;
    for (let i = b; i < b + 3; i++) { const s = this.units[i]; if (s.live && (s.x - x) ** 2 + (s.y - y) ** 2 < (s.reach + more) ** 2) return i; }
    return -1;
  }
  gap(u: Unit, p: Unit): number { return len(p.x - u.x, p.y - u.y) - p.r; }

  // ---- what skills may ask for -------------------------------------------------------------

  shoot(x: number, y: number, a: number, speed: number, far: number, r: number, pierce = 0, fade = 1): Shot | null {
    const s = this.freeShot(); if (!s) return null;
    s.fx.copy(this.fx); s.x = s.px = x; s.y = s.py = y; s.vx = Math.cos(a) * speed; s.vy = Math.sin(a) * speed; s.r = r; s.left = far / speed; s.to = -1; s.pierce = pierce; s.fade = fade;
    this.news.add(NEWS.shoot, x, y, a, s.fx.skill, s.fx.owner);
    return s;
  }
  private chase(x: number, y: number, to: Unit, speed: number): void {
    const s = this.freeShot(); if (!s) return;
    const a = Math.atan2(to.y - y, to.x - x);
    s.fx.copy(this.fx); s.x = s.px = x; s.y = s.py = y; s.vx = Math.cos(a) * speed; s.vy = Math.sin(a) * speed; s.r = 5; s.left = 2.5; s.to = to.id; s.pierce = 0; s.fade = 1;
    this.news.add(NEWS.shoot, x, y, a, s.fx.skill, s.fx.owner);
  }
  private freeShot(): Shot | null {
    const { shots } = this;
    for (let i = 0; i < shots.length; i++) { const s = shots[i]; if (!s.live) { s.live = true; s.met = 0; s.age = 0; s.turn = false; return s; } }
    return null;
  }

  /** A place that takes effect after `delay` and stays for `life`: every `every` seconds on all inside, or with 0 once on each who touches it. */
  place(form: number, x: number, y: number, r: number, delay: number, life = 0, every = 0): Zone {
    const { zones } = this;
    let z = zones[0], old = Infinity;
    for (let i = 0; i < zones.length; i++) { const q = zones[i]; if (!q.live) { z = q; break; } const left = q.delay + q.life; if (left < old) { old = left; z = q; } }
    z.live = true; z.fx.copy(this.fx); z.form = form; z.trait = TRAIT.none; z.x = x; z.y = y; z.r = r; z.r2 = 0; z.turn = 0;
    z.delay = z.first = delay; z.life = z.whole = life; z.every = every; z.beat = 0; z.fired = false; z.met = 0; z.tied = false; z.open = true;
    return z;
  }
  later(t: number, who: Unit, code: number, x = 0, y = 0, a = 0): void {
    const { queue } = this;
    for (let i = 0; i < queue.length; i++) { const q = queue[i]; if (!q.live) { q.live = true; q.t = t; q.who = who.id; q.code = code; q.x = x; q.y = y; q.a = a; return; } }
  }

  /** Carries a unit along: `far` px in `time` seconds. */
  carry(u: Unit, a: number, far: number, time: number, own: boolean): void { u.vx = (Math.cos(a) * far) / time; u.vy = (Math.sin(a) * far) / time; u.push = u.pushAll = time; u.dash = own; }

  give(u: Unit, shield: number, time: number): void { if (!u.live) return; u.shield = Math.max(u.shield, 0) + shield * u.mend; u.shieldT = Math.max(u.shieldT, time); }
  heal(u: Unit, amount: number, by: Unit | null = null): void {
    if (!u.live || u.kind !== KIND.hero || amount <= 0) return;
    const real = Math.min(u.max - u.hp, amount * u.mend); if (real < 0.5) return;
    u.hp += real; if (by && by.kind === KIND.hero) by.healed += real;
    this.news.add(NEWS.heal, u.x, u.y, real, u.id);
  }

  /** How long an effect really lasts on this one: half when it has just been unable to act. */
  private brunt(u: Unit, time: number): number {
    if (u.kind !== KIND.hero) return time;
    const t = u.guard > 0 ? time * 0.5 : time;
    if (u.guard <= 0) u.guard = HOLD + time;
    return t;
  }
  /** Stops a skill that is still being prepared; it may be tried again soon, and costs nothing. */
  private spoil(u: Unit): void { u.swing = u.act = u.after = 0; if (u.slot >= 0) { if (u.wind > 0.03) u.energy = Math.min(100, u.energy + ROSTER[u.who].skills[u.slot].cost); u.cd[u.slot] = Math.min(u.cd[u.slot], 2.5); u.slot = -1; } }
  private halt(u: Unit): void { if (u.dash) { u.push = 0; u.dash = false; } }

  /** The Fx reaches a unit from (x, y); `k` is what is left of its strength; `way` lets pushes go along that angle. */
  strike(f: Fx, u: Unit, x: number, y: number, k = 1, way = NaN): void {
    if (!u.live || u.away > 0) return;
    const by = f.owner >= 0 ? this.units[f.owner] : null;
    if (u.team === f.team) {
      if (u.kind !== KIND.hero) return;
      if (f.heal > 0) this.heal(u, f.heal, by);
      if (f.shield > 0) this.give(u, f.shield, f.shieldT);
      if (f.hasteT > 0) { u.haste = Math.max(u.haste, f.hasteT); u.hasteBy = Math.max(u.hasteBy, f.haste); }
      return;
    }
    if (u.kind >= KIND.tower) { if (f.damage > 0) this.hurt(u, by, f.damage * k * (f.skill >= 0 ? 0.45 : 1), f.skill); return; }
    let sum = f.damage * k;
    if (by && by.kind === KIND.hero && f.skill >= 0) sum *= reached(this, by, u, f);
    if (sum > 0) this.hurt(u, by, sum, f.skill);
    if (!u.live) return;
    // Only the two whom it concerns stand still, and whoever strikes only when it does so by hand.
    if (f.stop > 0) { this.still(u, f.stop); if (!this.flown && by && by.kind === KIND.hero && this.gap(by, u) < 96) this.still(by, f.stop); }
    // Whoever runs somebody over with a blow that throws comes to a stop there; whoever only slips through does not.
    if (by && by.dash && f.push > 0 && u.kind === KIND.hero) this.brake(by);
    if (u.firm > 0) return;
    if (f.slowT > 0) { if (f.slow >= u.slowBy || u.slow <= 0) u.slowBy = f.slow; u.slow = Math.max(u.slow, f.slowT); }
    if (f.root > 0) { u.root = Math.max(u.root, this.brunt(u, f.root)); this.halt(u); }
    if (f.stun > 0) { u.stun = Math.max(u.stun, this.brunt(u, f.stun)); this.spoil(u); this.halt(u); }
    if (f.air > 0) { u.air = Math.max(u.air, this.brunt(u, f.air)); this.spoil(u); this.halt(u); }
    if (f.mute > 0) { u.mute = Math.max(u.mute, f.mute); this.spoil(u); }
    if (f.push !== 0) {
      // What flies pulls all the way to its owner; a place pulls to its middle.
      const line = !Number.isNaN(way), home = line && by !== null && f.push < 0, a = home ? Math.atan2(u.y - by.y, u.x - by.x) : line ? way : Math.atan2(u.y - y, u.x - x), d = home ? len(u.x - by.x, u.y - by.y) - by.r - u.r : len(u.x - x, u.y - y);
      const far = f.push > 0 ? f.push : -Math.min(-f.push, Math.max(0, d - 8));
      if (Math.abs(far) > 4) { this.carry(u, a, far, Math.max(0.14, Math.min(0.34, Math.abs(far) / 520)), false); u.swing = 0; }
    }
  }

  /** What strikes just now has flown there: nobody's arm is in it. */
  private flown = false;
  private still(u: Unit, time: number): void {
    if (u.spare > 0) return;
    const n = Math.round((Math.max(STILL.least, Math.min(STILL.most, Math.round(time * 60))) * this.feel.still) / STILL.most); if (n <= 0) return;
    // A little less than whole steps, so that it ends with the last of them.
    u.hold = n * STEP - 0.001; u.spare = STILL.spare;
  }

  hurt(u: Unit, by: Unit | null, amount: number, skill: number): number {
    if (!u.live || u.away > 0 || !this.open(u) || this.winner >= 0) return 0;
    const hero = by !== null && by.kind === KIND.hero;
    let sum = (amount * 100) / (100 + u.armor);
    if (u.tough > 0) sum *= 1 - u.toughBy;
    if (u.bare > 0) sum *= 1 + u.bareBy;
    if (u.air > 0) sum *= 1.12;
    if (by && by.weak > 0) sum *= 0.75;
    if (hero && u.kind === KIND.hero) sum *= FIERCE;
    if (hero && u.kind >= KIND.tower && u.alone) sum *= this.standing(1 - u.team) - this.standing(u.team) >= 2 ? 0.85 : 0.3;
    if (u.kind >= KIND.tower && this.t > DRY) sum *= 1 + (this.t - DRY) / 34;
    if (u.kind === KIND.hero) sum = wounded(this, u, by, sum, skill);
    const whole = sum;
    if (u.shield > 0) { const s = Math.min(u.shield, sum); u.shield -= s; sum -= s; }
    u.hp -= sum;
    if (u.firm > 0 && u.hp < 1) u.hp = 1;
    u.flash = Math.max(u.flash, u.kind === KIND.hero ? Math.min(1, 0.35 + whole / 70) : 0.7);
    this.news.add(NEWS.hurt, u.x, u.y, whole, u.id, by ? by.id : -1, skill, sum < 0.5 ? 1 : 0);
    u.calm = 0;
    if (u.kind === KIND.hero) u.taken += whole;
    if (hero) {
      by.peace = 0;
      if (u.kind === KIND.hero) { by.dealt += whole; by.sin = 0; u.foe = by.id; u.foeT = 0; u.blame[by.id] = 0; if (u.veil > 0) u.seen = Math.max(u.seen, 1); }
      if (by.leech > 0) by.hp = Math.min(by.max, by.hp + whole * by.leech * (u.kind < KIND.tower ? 1 : 0.4));
      // The clay in the middle bears every fight between heroes.
      if (u.kind === KIND.hero && Math.abs(u.x - CX) < CLAY.wide) { this.stress += whole; const k = Math.min(1, whole / 400); this.clayX += (u.x - this.clayX) * k; this.clayY += (u.y - this.clayY) * k; }
    }
    if (u.hp <= 0) this.fall(u, by);
    return whole;
  }

  private fall(u: Unit, by: Unit | null): void {
    u.live = false; u.hp = 0; u.shield = 0; u.slot = -1;
    const other = 1 - u.team;
    if (u.kind === KIND.hero) {
      const killer = by && by.kind === KIND.hero ? by : u.foe >= 0 && u.foeT < 7 ? this.units[u.foe] : null;
      u.back = absence(u.level, this.t); u.falls++; this.score[other]++;
      if (this.under(u.x, u.y, u.team) >= 0) this.tally.dives++;
      for (let i = 0; i < HEROES; i++) {
        const h = this.units[i];
        if (h.team === u.team) continue;
        const helped = h !== killer && u.blame[i] < 7;
        if (h === killer) h.kills++; else if (helped) h.helps++;
        // Whoever is behind learns more from it.
        const gain = (34 + 9 * u.level) * Math.max(0.7, Math.min(1.7, 1 + 0.16 * (u.level - h.level)));
        this.learn(h, h === killer ? gain : helped ? gain * 0.75 : gain * 0.3);
        if ((h === killer || helped) && h.live) reached(this, h, u, null);
      }
      this.news.add(NEWS.kill, u.x, u.y, killer ? killer.id : -1, u.id, u.back, this.score[0], this.score[1]);
    } else if (u.kind < KIND.tower) {
      for (let i = 0; i < HEROES; i++) { const h = this.units[i]; if (h.team !== u.team && h.live && Math.abs(h.x - u.x) < 430) this.learn(h, h === by ? 13 : 9); }
      this.news.add(NEWS.fall, u.x, u.y, u.id, u.kind, u.team);
    } else {
      this.news.add(NEWS.ruin, u.x, u.y, u.id, u.kind, u.team);
      for (let i = 0; i < HEROES; i++) if (this.units[i].team !== u.team) this.learn(this.units[i], 70);
      if (u.kind === KIND.core) { this.winner = other; this.news.add(NEWS.end, u.x, u.y, other); }
    }
  }

  learn(h: Unit, xp: number): void {
    if (h.level >= TOP) return;
    h.xp += xp;
    while (h.level < TOP && h.xp >= needs(h.level)) {
      h.xp -= needs(h.level); h.level++; this.measure(h);
      if (cardAt(h.level)) h.due++;
      this.news.add(NEWS.level, h.x, h.y, h.id, h.level);
    }
  }

  // ---- cards -------------------------------------------------------------------------------

  /** Two of the hero's own as long as there are any, the rest for everybody. */
  private deal(h: Unit): void {
    h.due--;
    let n = 0;
    const from = Math.floor(this.roll() * 4);
    for (let i = 0; i < 4 && n < 2; i++) { const c = (from + i) % 4; if (h.cards[c] === 0) h.offer[n++] = c; }
    for (let tries = 0; n < 3 && tries < 40; tries++) {
      const c = 4 + Math.floor(this.roll() * COMMON.length);
      if (h.cards[c] >= 2 || (n > 0 && h.offer[0] === c) || (n > 1 && h.offer[1] === c)) continue;
      h.offer[n++] = c;
    }
    h.offers = n;
  }
  choose(h: Unit, i: number): boolean {
    if (i < 0 || i >= h.offers) return false;
    const c = h.offer[i]; if (c < 0 || c >= CARDS) return false;
    h.cards[c]++; h.offers = 0; this.measure(h);
    this.news.add(NEWS.card, h.x, h.y, h.id, c);
    return true;
  }

  // ---- orders ------------------------------------------------------------------------------

  /** Whether it is open, has rested, and there is energy for it. */
  ready(h: Unit, slot: number): boolean {
    if (slot === 3 && h.level < OPENS) return false;
    if (h.who === WHO.null && slot === 1 && h.c > 0) return true;
    return h.cd[slot] <= 0 && h.energy >= ROSTER[h.who].skills[slot].cost;
  }
  /** Asks for a skill. It waits for `keep` seconds if the hero is still busy, and goes off in the first step in which it can. */
  ask(h: Unit, slot: number, x: number, y: number, keep = KEEP): void { h.next = slot; h.nx = x; h.ny = y; h.nextT = keep + STEP; }

  private begin(h: Unit): void {
    const slot = h.next, k = ROSTER[h.who].skills[slot], again = h.who === WHO.null && slot === 1 && h.c > 0;
    h.next = -1;
    let dx = h.nx - h.x, dy = h.ny - h.y, d = len(dx, dy);
    if (d > 1) h.face = Math.atan2(dy, dx); else { dx = Math.cos(h.face); dy = Math.sin(h.face); d = 1; }
    // What is set down at a place lands at the edge of its reach when it is aimed farther.
    const f = k.aim === 'circle' || k.aim === 'ring' || k.aim === 'bar' || k.aim === 'dash' ? (d > k.range ? k.range / d : 1) : 100 / d;
    h.ax = h.x + dx * f; h.ay = h.y + dy * f;
    if (!again) { h.energy -= k.cost; h.cd[slot] = h.full[slot] = k.cd * h.quick; }
    h.slot = slot; h.wind = again ? 0.02 : k.wind; h.swing = 0; h.peace = 0; h.pose = POSE.cast; h.poseT = 0;
    if (h.veil > 0 && !(h.who === WHO.lurker && slot === 1)) h.seen = Math.max(h.seen, 0.6);
    h.act = h.after = 0;
    this.news.add(NEWS.cast, h.x, h.y, h.id, slot, h.ax, h.ay, h.wind);
  }

  // ---- one step ----------------------------------------------------------------------------

  step(): void {
    this.tick++; this.t += STEP;
    const { units, queue } = this;
    for (let i = 0; i < UNITS; i++) { const u = units[i]; u.px = u.x; u.py = u.y; }
    if (this.winner >= 0) { this.fly(); return; }
    this.clock();
    for (let i = 0; i < HEROES; i++) this.hero(units[i]);
    for (let i = MINION0; i < STONE0; i++) if (units[i].live) this.small(units[i]);
    for (let i = STONE0; i < UNITS; i++) if (units[i].live) this.stone(units[i]);
    this.part();
    this.fly();
    this.places();
    for (let i = 0; i < queue.length; i++) { const q = queue[i]; if (q.live && (q.t -= STEP) <= 0) { q.live = false; follow(this, units[q.who], q.code, q.x, q.y, q.a); } }
  }

  private ruined(team: number): number { let n = 0; for (let i = 1; i < 3; i++) if (!this.units[STONE0 + team * 3 + i].live) n++; return n; }
  /** What is left of a side, in walls. */
  strength(team: number): number { let s = this.score[team] * 0.001; for (let i = 0; i < HEROES; i++) if (this.units[i].team === team) s += this.units[i].dealt * 1e-8; for (let i = 0; i < 3; i++) { const u = this.units[STONE0 + team * 3 + i]; if (u.live) s += u.hp / u.max; } return s; }

  private clock(): void {
    if ((this.wave -= STEP) <= 0) { this.wave += WAVE.every; this.muster(); }
    for (let i = 0; i < 2; i++) {
      if (this.spring[i] > 0) { this.spring[i] -= STEP; if (this.spring[i] <= 0) { this.spring[i] = 0; this.news.add(NEWS.spring, ALTARS[i].x, ALTARS[i].y, i); } continue; }
      for (let j = 0; j < HEROES; j++) { const h = this.units[j]; if (h.live && h.away <= 0 && (h.x - ALTARS[i].x) ** 2 + (h.y - ALTARS[i].y) ** 2 < ALTAR_R ** 2) { this.drink(h, i); break; } }
    }
    this.stress *= 1 - CLAY.fade * STEP; this.clayT -= STEP;
    if (this.stress > CLAY.limit * (1 + this.t / 400) && this.clayT <= 0) {
      this.stress = 0; this.clayT = CLAY.rest; this.tally.sinks++;
      const f = this.fx.clear(this.units[STONE0], -3); f.owner = -1; f.team = 2; f.slow = 0.4; f.slowT = 0.35;
      this.place(FORM.circle, this.clayX, this.clayY, CLAY.r, CLAY.warn, CLAY.life, 0.2).trait = TRAIT.clay;
      this.news.add(NEWS.crack, this.clayX, this.clayY, CLAY.r, CLAY.warn);
    }
    // Nobody can hold out for ever: the core with less left around it sinks.
    if (this.t > SINK) {
      const core = this.units[STONE0 + (this.strength(0) < this.strength(1) ? 0 : 3)];
      core.hp -= core.max * 0.02 * STEP; core.calm = 0;
      if (core.hp <= 0) this.fall(core, null);
    }
  }
  private drink(h: Unit, i: number): void {
    this.spring[i] = SPRING.again; this.tally.drinks++;
    for (let j = 0; j < HEROES; j++) {
      const u = this.units[j]; if (!u.live || u.team !== h.team) continue;
      const k = u === h ? 1 : len(u.x - h.x, u.y - h.y) < 150 ? 0.5 : 0; if (!k) continue;
      this.heal(u, u.max * 0.2 * k, h); u.energy = Math.min(100, u.energy + 45 * k); u.haste = 3; u.hasteBy = 0.3;
    }
    this.news.add(NEWS.drink, ALTARS[i].x, ALTARS[i].y, i, h.id);
  }

  private muster(): void {
    const grow = 1 + (0.3 * this.t) / 60;
    // Every wall that has fallen gives the small ones of the other side more to stand on.
    for (let team = 0; team < TEAMS; team++) for (let n = 0; n < WAVE.blades + WAVE.lenses; n++) {
      const k = grow * (1 + 0.4 * this.ruined(1 - team));
      let u: Unit | null = null;
      for (let i = 0; i < CROWD; i++) { const q = this.units[MINION0 + team * CROWD + i]; if (!q.live) { u = q; break; } }
      if (!u) break;
      const lens = n >= WAVE.blades;
      u.live = true; u.kind = lens ? KIND.lens : KIND.blade; u.r = 14; u.armor = 0;
      u.x = homeX(team) + ahead(team) * (126 - n * 34); u.y = CY + ahead(team) * (n % 2 ? 1 : -1) * (18 + 12 * (n >> 1)); u.face = team === 0 ? 0 : Math.PI;
      u.hp = u.max = (lens ? 130 : 215) * k; u.hit = (lens ? 20 : 14) * k; u.reach = lens ? 122 : 20; u.every = lens ? 1.5 : 1.05; u.shot = lens ? 420 : 0; u.speed = 82; u.rate = 1;
      u.a = (n - 1.5) * 34 * ahead(team);
      u.reset();
    }
    this.news.add(NEWS.gather, CX, CY);
  }

  /** Time runs for everything that others have done to a unit. True while it is held by a blow. */
  private wear(u: Unit): boolean {
    if (u.flash > 0) u.flash = Math.max(0, u.flash - STEP * 11);
    if (u.hold > 0) { u.hold -= STEP; return true; }
    if (u.spare > 0) u.spare -= STEP;
    u.poseT += STEP; u.calm += STEP; u.peace += STEP; u.sin += STEP; u.foeT += STEP;
    if (u.stun > 0) u.stun -= STEP;
    if (u.root > 0) u.root -= STEP;
    if (u.mute > 0) u.mute -= STEP;
    if (u.air > 0) u.air -= STEP;
    if (u.guard > 0) u.guard -= STEP;
    if (u.slow > 0 && (u.slow -= STEP) <= 0) u.slowBy = 0;
    if (u.haste > 0 && (u.haste -= STEP) <= 0) u.hasteBy = 0;
    if (u.away > 0) u.away -= STEP;
    if (u.veil > 0) u.veil -= STEP;
    if (u.seen > 0) u.seen -= STEP;
    if (u.firm > 0) u.firm -= STEP;
    if (u.tough > 0) u.tough -= STEP;
    if (u.bare > 0) u.bare -= STEP;
    if (u.weak > 0) u.weak -= STEP;
    if (u.shieldT > 0 && (u.shieldT -= STEP) <= 0) u.shield = 0;
    return false;
  }

  private hero(u: Unit): void {
    for (let i = 0; i < 4; i++) if (u.cd[i] > 0) u.cd[i] = Math.max(0, u.cd[i] - STEP);
    this.learn(u, 2.1 * STEP);
    if (u.due > 0 && u.offers === 0) this.deal(u);
    if (!u.live) { u.next = -1; if ((u.back -= STEP) <= 0) { u.live = true; u.hp = u.max; this.station(u); this.news.add(NEWS.back, u.x, u.y, u.id); } return; }
    if (this.wear(u)) return;
    for (let i = 0; i < HEROES; i++) u.blame[i] += STEP;
    u.energy = Math.min(100, u.energy + 5.2 * u.flow * STEP);
    if (u.calm > 3 && u.hp < u.max) this.rest(u);
    passive(this, u);
    if (u.push > 0) this.slide(u);
    if (u.nextT > 0 && (u.nextT -= STEP) <= 0) { if (u.next >= 0) this.news.add(NEWS.lost, u.x, u.y, u.id, u.next); u.next = -1; }
    if (this.unable(u)) { u.gx = u.gy = 0; return; }
    if (u.slot >= 0) {
      if ((u.wind -= STEP) <= 0) { const { slot } = u, wind = ROSTER[u.who].skills[slot].wind; u.slot = -1; u.poseT = 0; u.act = wind > 0.06 ? BLOW.act : 0; u.after = wind > 0.06 ? AFTER[slot] : 0; this.news.add(NEWS.fire, u.x, u.y, u.id, slot, u.ax, u.ay); fire(this, u, slot); }
    } else {
      // First the blow itself, then the recovery: a step ends it, and so does a leap.
      if (u.act > 0) u.act -= STEP; else if (u.after > 0 && ((u.after -= STEP) <= 0 || u.mx * u.mx + u.my * u.my > 0.02)) { u.after = 0; if (u.pose >= POSE.strike) u.pose = POSE.idle; }
      if (u.next >= 0 && u.mute <= 0 && u.away <= 0 && !u.dash && u.act <= 0 && (u.after <= 0 || ROSTER[u.who].skills[u.next].aim === 'dash') && this.ready(u, u.next)) this.begin(u);
    }
    this.march(u, u.slot >= 0 ? 0.3 : u.swing > 0 || u.act > 0 ? 0.42 : 1);
    if (u.slot < 0 && u.away <= 0) this.brawl(u);
    if (u.pose >= POSE.strike && u.slot < 0 && u.swing <= 0 && u.act <= 0 && u.after <= 0 && u.push <= 0) u.pose = POSE.idle;
    if (u.pose < POSE.strike) u.pose = Math.abs(u.x - u.px) + Math.abs(u.y - u.py) > 0.3 ? POSE.walk : POSE.idle;
  }

  /** Near one's own walls wounds close, and at home fast. */
  private rest(u: Unit): void {
    const b = STONE0 + u.team * 3;
    let share = 0.002;
    if (Math.abs(u.x - homeX(u.team)) < 190) share = 0.15;
    else for (let i = b; i < b + 3; i++) { const s = this.units[i]; if (s.live && (s.x - u.x) ** 2 + (s.y - u.y) ** 2 < 190 ** 2) share = 0.02; }
    u.hp = Math.min(u.max, u.hp + u.max * share * STEP);
    if (share > 0.1) u.energy = Math.min(100, u.energy + 22 * STEP);
  }

  /** What is left of a leap ends within 20 px. */
  private brake(u: Unit): void {
    const rest = Math.hypot(u.vx, u.vy) * u.push * (0.5 + u.push / (2 * u.pushAll)); if (rest > 20) { u.vx *= 20 / rest; u.vy *= 20 / rest; }
  }

  private slide(u: Unit): void {
    // A leap of one's own goes off fast and runs out: from half as fast again down to half, over the same way.
    const dt = Math.min(STEP, u.push), k = u.dash ? 0.5 + (u.push - dt / 2) / u.pushAll : 1;
    u.x += u.vx * dt * k; u.y += u.vy * dt * k; u.push -= STEP; this.keep(u);
    if (u.push <= 0) { const own = u.dash; u.push = 0; u.dash = false; if (own) landed(this, u); }
  }

  /** Heroes have weight: a first step at once, full speed within five frames, a short slide when they stop, and a turn without a detour. */
  private march(u: Unit, k: number): void {
    if (u.push > 0 || u.root > 0) { u.gx = u.gy = 0; return; }
    const l = len(u.mx, u.my), go = l >= 0.05, full = this.pace(u), f = go ? (Math.min(1, l) / l) * full * k : 0, tx = u.mx * f, ty = u.my * f;
    if (!this.feel.legs) { u.gx = tx; u.gy = ty; } else {
      if (go && u.gx * u.gx + u.gy * u.gy < (full * 0.12) ** 2) { u.gx = tx * LEGS.first; u.gy = ty * LEGS.first; }
      // Against the way it is going it brakes and starts at once.
      const back = u.gx * tx + u.gy * ty < 0 ? 2 : 1, most = ((full * STEP) / ((go ? LEGS.start : LEGS.stop) * HEFT[u.who])) * back, dx = tx - u.gx, dy = ty - u.gy, d = len(dx, dy), q = d > most ? most / d : 1;
      u.gx += dx * q; u.gy += dy * q;
    }
    if (u.gx === 0 && u.gy === 0) return;
    u.x += u.gx * STEP; u.y += u.gy * STEP; u.stride += len(u.gx, u.gy) * STEP; this.keep(u);
    if (go && u.swing <= 0 && u.slot < 0 && u.act <= 0) u.face = turnTo(u.face, Math.atan2(u.my, u.mx), 42 * STEP);
  }

  private walk(u: Unit, mx: number, my: number, k: number): void {
    const l = len(mx, my);
    if (l < 0.05 || u.root > 0 || u.push > 0) return;
    const f = Math.min(1, l) / l, v = this.pace(u) * k * STEP;
    u.x += mx * f * v; u.y += my * f * v; u.stride += v; this.keep(u);
    if (u.swing <= 0) u.face = turnTo(u.face, Math.atan2(my, mx), 14 * STEP);
  }
  pace(u: Unit): number { return u.speed * (1 + (u.haste > 0 ? u.hasteBy : 0)) * (1 - (u.slow > 0 ? u.slowBy : 0)); }
  private keep(u: Unit): void {
    if (u.x < WEST) u.x = WEST; else if (u.x > EAST) u.x = EAST;
    const n = northOf(u.x) + u.r, s = southOf(u.x) - u.r;
    if (u.y < n) u.y = n; else if (u.y > s) u.y = s;
  }

  /** Plain attacks: a swing first, then the blow or the shot. */
  private brawl(u: Unit): void {
    u.wait -= STEP;
    if (u.swing > 0) {
      const p = this.units[u.prey];
      if (p.live) u.face = turnTo(u.face, Math.atan2(p.y - u.y, p.x - u.x), 20 * STEP);
      if ((u.swing -= STEP) <= 0) { u.swing = 0; if (this.shown(p, u.team) && this.gap(u, p) < u.reach + 46) this.blow(u, p); else u.wait = 0.1; }
      return;
    }
    if (u.wait > 0 || u.push > 0 || u.act > 0 || u.after > 0) return;
    const p = this.pick(u); if (!p) return;
    u.prey = p.id; u.swing = u.shot > 0 ? BLOW.far : BLOW.near; u.wait = u.every / u.rate; u.pose = POSE.strike; u.poseT = 0;
  }
  /** Whom to strike: whoever was asked for, then a hero, then the weakest of the small ones, then a wall. */
  private pick(u: Unit): Unit | null {
    const { units } = this;
    if (u.want >= 0) { const w = units[u.want]; if (w.team !== u.team && this.shown(w, u.team) && this.open(w)) { if (this.gap(u, w) <= u.reach) return w; } else u.want = -1; }
    if (!u.free) return null;
    // Under a hostile tower nobody strikes a hero without having been told to.
    const quiet = this.under(u.x, u.y, u.team) >= 0;
    let best: Unit | null = null, value = -Infinity;
    for (let i = 0; i < UNITS; i++) {
      const p = units[i];
      if (p.team === u.team || !this.shown(p, u.team) || !this.open(p)) continue;
      const g = this.gap(u, p); if (g > u.reach) continue;
      const v = p.kind === KIND.hero ? (quiet ? -5 : 5 - (4 * p.hp) / p.max) : p.kind < KIND.tower ? 2 - p.hp / p.max - g / 1000 : 0.5;
      if (v > value) { value = v; best = p; }
    }
    return value < -4 ? null : best;
  }
  private blow(u: Unit, p: Unit): void {
    const f = this.fx.clear(u, -1);
    f.damage = u.hit; u.peace = 0; u.act = BLOW.act; u.after = BLOW.after; u.poseT = 0;
    follow(this, u, -1, p.x, p.y, p.id);
    u.veil = 0;
    this.news.add(NEWS.strike, u.x, u.y, u.id, p.id);
    f.stop = Math.max(f.stop, 0.035);
    if (u.shot > 0) this.chase(u.x + Math.cos(u.face) * 14, u.y + Math.sin(u.face) * 14, p, u.shot);
    else this.strike(f, p, u.x, u.y);
  }

  private small(u: Unit): void {
    if (this.wear(u)) return;
    if (u.push > 0) this.slide(u);
    if (this.unable(u)) return;
    u.wait -= STEP;
    const { units } = this;
    if (u.swing > 0) {
      const p = units[u.prey];
      if ((u.swing -= STEP) <= 0 && p.live && p.away <= 0) { const f = this.fx.clear(u, -1); f.damage = u.hit * (p.kind >= KIND.tower ? 1.7 : p.kind === KIND.hero ? 0.8 : 1); if (u.shot > 0) this.chase(u.x, u.y, p, u.shot); else this.strike(f, p, u.x, u.y); }
      return;
    }
    // A new look around now and then is enough.
    if ((this.tick + u.id) % 12 === 0 || u.prey < 0 || !this.shown(units[u.prey], u.team) || !this.open(units[u.prey])) {
      let best = -1, near = 175;
      for (let i = 0; i < UNITS; i++) {
        const p = units[i]; if (p.team === u.team || !this.shown(p, u.team) || !this.open(p)) continue;
        const d = this.gap(u, p) + (p.kind === KIND.hero ? 60 : 0); if (d < near) { near = d; best = i; }
      }
      u.prey = best;
    }
    let tx: number, ty: number;
    if (u.prey >= 0) {
      const p = units[u.prey];
      if (this.gap(u, p) <= u.reach) { u.face = turnTo(u.face, Math.atan2(p.y - u.y, p.x - u.x), 9 * STEP); if (u.wait <= 0) { u.wait = u.every; u.swing = 0.16; u.pose = POSE.strike; u.poseT = 0; } return; }
      tx = p.x - u.x; ty = p.y - u.y;
    } else {
      const goal = this.front(1 - u.team), far = Math.abs(goal.x - u.x);
      tx = goal.x - u.x; ty = (CY + u.a - u.y) * Math.min(4, 0.5 + far / 60);
    }
    // Around the walls that still stand.
    for (let i = STONE0; i < UNITS; i++) { const s = units[i]; if (!s.live || i === u.prey) continue; const dx = s.x - u.x, dy = s.y - u.y; if (dx * tx > 0 && Math.abs(dx) < 80 && Math.abs(dy) < s.r + 18) ty = (dy > 0 ? -1 : 1) * Math.abs(tx); }
    const l = len(tx, ty) || 1; this.walk(u, tx / l, ty / l, 1);
    u.pose = POSE.walk;
  }

  private within(s: Unit, p: Unit, more = 0): boolean { return (p.x - s.x) ** 2 + (p.y - s.y) ** 2 < (s.reach + more) ** 2; }
  private stone(u: Unit): void {
    if (this.wear(u)) return;
    u.wait -= STEP;
    const { units } = this;
    if ((this.tick + u.id) % 10 === 0) { u.alone = true; for (let i = MINION0; i < STONE0; i++) { const p = units[i]; if (p.live && p.team !== u.team && this.within(u, p, 30)) { u.alone = false; break; } } }
    // Whoever strikes a hero of this side under the tower is its next target, at once.
    let guilty = -1;
    for (let i = 0; i < HEROES; i++) {
      const p = units[i]; if (p.team === u.team || p.sin > 0.4 || !this.shown(p, u.team) || !this.within(u, p)) continue;
      for (let j = 0; j < HEROES; j++) { const q = units[j]; if (q.team === u.team && q.blame[i] < 0.4 && this.within(u, q, 60)) guilty = i; }
    }
    let lock = u.lock >= 0 && this.shown(units[u.lock], u.team) && this.within(u, units[u.lock]) ? u.lock : -1;
    if (guilty >= 0 && (lock < 0 || lock >= HEROES)) lock = guilty;
    if (lock < 0) {
      let near = Infinity;
      for (let i = 0; i < STONE0; i++) { const p = units[i]; if (p.team === u.team || !this.shown(p, u.team) || !this.within(u, p)) continue; const d = (p.x - u.x) ** 2 + (p.y - u.y) ** 2 + (i < HEROES ? 1e6 : 0); if (d < near) { near = d; lock = i; } }
    }
    if (lock !== u.lock) { u.lock = lock; u.heat = 0; if (lock >= 0 && lock < HEROES) { u.wait = Math.max(u.wait, 0.3); this.news.add(NEWS.lock, u.x, u.y, u.id, lock); } }
    if (lock >= 0 && u.wait <= 0) {
      const p = units[lock], f = this.fx.clear(u, -2);
      f.damage = lock < HEROES ? (u.hit + (this.t / 60) * 5) * (1 + 0.35 * u.heat) : p.max * 0.2;
      u.heat = lock < HEROES ? Math.min(5, u.heat + 1) : 0; u.wait = u.every; u.pose = POSE.strike; u.poseT = 0;
      this.chase(u.x, u.y - 30, p, u.shot);
    }
  }

  /** Nobody stands inside another. */
  private part(): void {
    const { units } = this;
    for (let i = 0; i < STONE0; i++) {
      const a = units[i]; if (!a.live || a.away > 0) continue;
      for (let j = i + 1; j < UNITS; j++) {
        const b = units[j]; if (!b.live || b.away > 0) continue;
        const dx = b.x - a.x, dy = b.y - a.y, wall = j >= STONE0, room = (a.r + b.r) * (wall ? 1 : j < HEROES ? 1.18 : 0.84), d2 = dx * dx + dy * dy;
        if (d2 >= room * room) continue;
        const d = Math.sqrt(d2), over = room - d, ux = d > 0.1 ? dx / d : i % 2 ? 1 : -1, uy = d > 0.1 ? dy / d : 0;
        if (a.dash || b.dash) continue;
        if (wall) { a.x -= ux * over; a.y -= uy * over; this.keep(a); continue; }
        // The small ones make way for heroes.
        const k = i < HEROES && j >= HEROES ? 0.08 : 0.5, soft = 0.45 * over;
        a.x -= ux * k * soft; a.y -= uy * k * soft; b.x += ux * (1 - k) * soft; b.y += uy * (1 - k) * soft; this.keep(a); this.keep(b);
      }
    }
  }

  private fly(): void {
    const { shots } = this;
    for (let i = 0; i < shots.length; i++) if (shots[i].live) this.wing(shots[i]);
  }
  private wing(s: Shot): void {
    const { units, zones } = this;
    s.px = s.x; s.py = s.y; s.age += STEP;
    if (s.to >= 0) {
      const p = units[s.to]; if (!p.live || p.away > 0) { s.live = false; return; }
      const v = len(s.vx, s.vy), a = Math.atan2(p.y - s.y, p.x - s.x); s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v;
    }
    s.x += s.vx * STEP; s.y += s.vy * STEP; s.left -= STEP;
    if (s.left <= 0 && s.turn) { s.turn = false; s.vx = -s.vx; s.vy = -s.vy; s.left = s.age; s.met = 0; }
    if (s.left <= 0 || s.x < 20 || s.x > W - 20 || s.y < 0 || s.y > H) { s.live = false; return; }
    // Walls and domes of the other side stop it. Those of towers go through.
    if (s.fx.skill > -2) for (let j = 0; j < zones.length; j++) {
      const z = zones[j]; if (!z.live || !z.fired || z.fx.team === s.fx.team) continue;
      const stops = z.trait === TRAIT.wall ? inBar(z, s.x, s.y, s.r + 6) : z.trait === TRAIT.dome && (s.x - z.x) ** 2 + (s.y - z.y) ** 2 < z.r * z.r && (s.px - z.x) ** 2 + (s.py - z.y) ** 2 >= z.r * z.r * 0.8;
      if (stops) { s.live = false; this.news.add(NEWS.block, s.x, s.y); return; }
    }
    const a = Math.atan2(s.vy, s.vx);
    if (s.to >= 0) {
      const p = units[s.to];
      if ((p.x - s.x) ** 2 + (p.y - s.y) ** 2 < (p.r + 8) ** 2) { s.live = false; this.news.add(NEWS.land, s.x, s.y, a, s.fx.skill, s.fx.owner, p.id); this.flown = true; this.strike(s.fx, p, s.x - s.vx, s.y - s.vy); this.flown = false; }
      return;
    }
    const helps = s.fx.heal > 0 || s.fx.shield > 0;
    for (let j = 0; j < UNITS; j++) {
      const p = units[j]; if (!p.live || p.away > 0 || (s.met >> j) & 1 || (p.team === s.fx.team && (!helps || j >= HEROES || j === s.fx.owner)) || !this.open(p)) continue;
      if ((p.x - s.x) ** 2 + (p.y - s.y) ** 2 > (p.r + s.r) ** 2) continue;
      s.met |= 1 << j;
      this.news.add(NEWS.land, s.x, s.y, a, s.fx.skill, s.fx.owner, j);
      this.flown = true; this.strike(s.fx, p, s.x, s.y, 1, a); this.flown = false;
      if (p.team === s.fx.team) continue;
      s.fx.damage *= s.fade;
      if (s.pierce-- <= 0 || p.kind >= KIND.tower) { s.live = false; return; }
    }
  }

  private places(): void {
    const { zones, units } = this;
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i]; if (!z.live) continue;
      if (z.tied) { const o = units[z.fx.owner]; if (!o.live) { z.live = false; continue; } z.x = o.x; z.y = o.y; }
      if (z.delay > 0) { if ((z.delay -= STEP) > 0) continue; z.delay = 0; }
      if (!z.fired) { z.fired = true; if (z.trait === TRAIT.clay) this.news.add(NEWS.sink, z.x, z.y, z.r); else if (z.trait !== TRAIT.trap && z.fx.skill >= 0) this.news.add(NEWS.burst, z.x, z.y, z.r, z.fx.skill, z.fx.team, z.form, z.turn); }
      if (z.life <= 0) { this.gatherIn(z); z.live = false; continue; }
      z.life -= STEP;
      if (z.every <= 0) this.gatherIn(z); else if ((z.beat -= STEP) <= 0) { z.beat += z.every; z.met = 0; this.gatherIn(z); }
      if (z.life <= 0) { z.life = 0; z.live = false; }
    }
  }
  /** Reaches everybody inside who has not been reached yet. */
  private gatherIn(z: Zone): void {
    const { units } = this, still = z.life > 0;
    for (let j = 0; j < UNITS; j++) {
      const u = units[j]; if (!u.live || (z.met >> j) & 1 || u.away > 0 || !this.open(u) || (still && j >= STONE0) || !this.inside(z, u.x, u.y, u.r * 0.6)) continue;
      if (z.trait === TRAIT.trap && (u.team === z.fx.team || u.kind !== KIND.hero)) continue;
      z.met |= 1 << j;
      this.strike(z.fx, u, z.x, z.y);
      if (z.trait === TRAIT.trap) { this.news.add(NEWS.burst, z.x, z.y, z.r, z.fx.skill, z.fx.team); z.life = 0; return; }
      if (z.trait !== TRAIT.none && u.kind === KIND.hero && z.fx.owner >= 0) follow(this, units[z.fx.owner], -2 - z.trait, u.id, z.y, 0);
    }
  }
  inside(z: Zone, x: number, y: number, more: number): boolean {
    if (z.form === FORM.bar) return inBar(z, x, y, more);
    const dx = x - z.x, dy = y - z.y, d2 = dx * dx + dy * dy;
    if (d2 > (z.r + more) ** 2) return false;
    if (z.form === FORM.ring) return z.r2 <= 0 || d2 > Math.max(0, z.r2 - more) ** 2;
    if (z.form === FORM.cone) { if (d2 < 400) return true; let a = Math.atan2(dy, dx) - z.turn; a -= Math.round(a / (2 * Math.PI)) * 2 * Math.PI; return Math.abs(a) < z.r2 + more / Math.sqrt(d2); }
    return true;
  }
}

const inBar = (z: Zone, x: number, y: number, more: number): boolean => { const dx = x - z.x, dy = y - z.y, c = Math.cos(z.turn), s = Math.sin(z.turn); return Math.abs(dx * c + dy * s) < z.r + more && Math.abs(-dx * s + dy * c) < z.r2 + more; };
export function turnTo(from: number, to: number, most: number): number { let d = to - from; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; return from + Math.max(-most, Math.min(most, d)); }
