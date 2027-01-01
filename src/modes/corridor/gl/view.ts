import { LIFT } from '../../../render/stage2/atlas';
import { MAP_H, MAP_W, TILE } from '../../../engine/constants';
import { ALTAR_R, ALTARS, CX, CY, H, HEROES, MINION0, STONE0, UNITS, W, len } from '../sim/field';
import { HERO_IDS, ROSTER, WHO, type Skill } from '../sim/roster';
import { FEEL } from '../feel';
import { FORM, KIND, NEWS, POSE, RING, TRAIT, WIDTH, type Shot, type Unit, type Zone } from '../sim/units';
import { SPRING, type World } from '../sim/world';
import { Actor, GROWN } from './actor';
import { Bodies } from './bodies';
import { GLYPHS } from './glyphs';
import { rangeOf, sizeOf } from '../sim/skills';
import { Springs, Trauma } from './motion';
import type { Pack } from './pack';
import type { Id } from './rig';
import { Ribbons } from './ribbons';
import { MARK, TAG } from './shaders';
import { HUE, HUES, P, Sparks } from './sparks';
import type { Stage } from './stage';

const TAU = Math.PI * 2, TURNS = 16;
/** Px from the ground to the top of each hero: the bar of health lies above it. */
const TALL: Readonly<Record<Id, number>> = { eos: 78, zhou: 66, null: 67, mist: 64, lin: 70, shen: 62, mesh: 70, pinn: 74, lurker: 58, tide: 72 };
const NUMBERS = 44;
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

/** What the player is aiming at right now; written by the input, read here. */
export interface Aim { slot: number; x: number; y: number; cancel: boolean }

/** Turns the match into a picture: chooses the sprites, marks the ground, keeps the camera, and answers what has happened with light. */
export class View {
  readonly sparks = new Sparks(); readonly ribbons = new Ribbons(); readonly bodies = new Bodies(); readonly trauma = new Trauma();
  readonly aim: Aim = { slot: -1, x: 0, y: 0, cancel: false };
  /** Middle of the view, px of the world, and its size. */
  x = CX; y = CY; w = 980; h = 612;
  /** Px of the picture for each px of the window. */
  scale = 1;
  time = 0;
  calm = false;
  /** Called for every piece of news, once: the sounds listen here. */
  hear: ((kind: number, x: number, y: number, a: number, b: number, c: number, d: number, e: number) => void) | null = null;
  /** Where the player looks to; the camera leans a little that way. */
  leanX = 0; leanY = 0;
  private read = 0;
  /** The middle of the view, and the light part of every bar. */
  private readonly eye = new Springs(2, 2.5); private readonly past = new Springs(UNITS, 1.7);
  /** Ribbon of each shot, and how old the shot was; ribbon of each hero's leap. */
  private readonly tail = new Int16Array(96).fill(-1); private readonly tailAge = new Float32Array(96); private readonly wake = new Int16Array(HEROES).fill(-1);
  /** Which foot, how fast it went, whether it was in the air. */
  private readonly foot = new Int32Array(HEROES); private readonly gait = new Float32Array(HEROES); private readonly aloft = new Uint8Array(HEROES); private readonly hand = new Int8Array(HEROES).fill(1);
  /** The dark around a great blow: seconds since it began, until it fades, and before another may come. */
  private duskT = 9; private duskFor = 0; private duskWait = 0; private duskMuch = 0;
  /** A blow that lands after the preparation is over is still shown when it lands: seconds of it left, how many there were, and whether it was struck by hand. When each hero was last lit by a hit. */
  private readonly late = new Float32Array(HEROES); private readonly lateAll = new Float32Array(HEROES).fill(1); private readonly byHand = new Uint8Array(HEROES); private readonly lastHit = new Float32Array(HEROES); private dt = 0;
  private waveT = -1; private waveX = 0; private waveY = 0; private waveOn = 0; private waveV = 620;
  private soak = 0;
  /** The six who move. */
  readonly actors = Array.from({ length: HEROES }, () => new Actor());
  private readonly small: Int16Array; private readonly stones: Int16Array;
  private readonly shown = new Float32Array(UNITS).fill(1); private readonly fallen = new Float32Array(UNITS).fill(9);
  private readonly number = new Float32Array(NUMBERS * 8); private nextNumber = 0;
  private readonly hues = new Uint8Array(HEROES);

  constructor(private stage: Stage, private world: World, private readonly pack: Pack, public me: number) {
    const find = (name: string): number => pack.names.get(name) ?? -1;
    this.small = new Int16Array(2 * 2 * 2 * TURNS);
    for (let team = 0; team < 2; team++) for (let lens = 0; lens < 2; lens++) for (let top = 0; top < 2; top++) for (let t = 0; t < TURNS; t++) this.small[((team * 2 + lens) * 2 + top) * TURNS + t] = find(`field/${lens ? 'lens' : 'blade'}/${team}/${top ? 'top' : 'body'}/${t}`);
    this.stones = new Int16Array(2 * 2 * 16).fill(-1);
    for (let team = 0; team < 2; team++) for (let core = 0; core < 2; core++) { const name = `field/${core ? 'core' : 'tower'}/${team}`, o = (team * 2 + core) * 16; this.stones[o] = find(name); for (let i = 0; i < 12; i++) this.stones[o + 1 + i] = find(`${name}/moving/${i}`); }
    this.start(world, me);
  }

  /** The card has been lost and the stage is a new one. The pictures lie in it as before. */
  move(stage: Stage): void { this.stage = stage; stage.tableNew = true; }

  start(world: World, me: number): void {
    this.world = world; this.me = me; this.read = world.news.n; this.sparks.clear(); this.ribbons.clear(); this.bodies.clear(); this.tail.fill(-1); this.wake.fill(-1); this.trauma.power = 0; this.duskT = 9; this.shown.fill(1); for (let i = 0; i < UNITS; i++) this.past.rest(i, 1); this.fallen.fill(9); this.number.fill(0);
    for (let i = 0; i < HEROES; i++) { this.hues[i] = HUE[ROSTER[world.units[i].who].faction]; this.actors[i].wear(world.units[i].who); }
    const u = world.units[me]; this.x = u.x; this.y = CY + (u.y - CY) * 0.5; this.eye.rest(0, this.x); this.eye.rest(1, this.y); this.stage.tableNew = true;
  }

  /** The window has changed: how much of the world fits. Small windows come nearer, so that a hero never gets tiny. */
  fit(cssW: number, cssH: number, scale: number): void {
    const k = Math.max(0, Math.min(1, (cssH - 390) / 430)), area = mix(395_000, 600_000, k), aspect = Math.min(2.4, cssW / cssH);
    this.w = Math.sqrt(area * aspect); this.h = (this.w / cssW) * cssH; this.scale = scale;
  }
  /** Place of the world under a point of the window, in shares of its size. */
  worldX(u: number): number { return this.stage.view[0] + u * this.stage.view[2]; }
  worldY(v: number): number { return this.stage.view[1] + v * this.stage.view[3]; }

  /** Darkness around a place, for a great blow that the player should look at. They do not follow each other closely, or a fight would be fought at night. */
  private darken(x: number, y: number, r: number, time: number, mine: boolean): void {
    if (this.near(x, y) < 0.25 || (this.duskWait > 0 && !mine)) return; const d = this.stage.dusk; d[0] = x; d[1] = y; d[2] = r; if (this.duskT > this.duskFor) this.duskT = 0; this.duskFor = this.duskT + time; this.duskWait = time + 0.8; this.duskMuch = mine ? 0.8 : 0.5;
  }
  private near(x: number, y: number): number { const d = len(x - this.x, y - this.y); return Math.max(0, 1 - d / 620); }

  /** One picture. `k`: share of the way between the last two steps of the match. */
  draw(k: number, dt: number, resting: boolean): void {
    const { stage, world: w } = this, me = w.units[this.me];
    this.time += dt; this.dt = dt; stage.begin();
    this.listen();
    this.camera(me, k, dt, resting);
    this.ground(dt);
    for (let i = 0; i < w.zones.length; i++) if (w.zones[i].live) this.zone(w.zones[i], dt);
    for (let i = STONE0; i < UNITS; i++) this.stone(w.units[i], k, dt);
    for (let i = MINION0; i < STONE0; i++) this.minion(w.units[i], k, dt);
    this.spread(k, dt);
    for (let i = 0; i < HEROES; i++) this.hero(w.units[i], k, dt);
    for (let i = 0; i < w.shots.length; i++) { const s = w.shots[i]; if (this.tail[i] >= 0 && (!s.live || s.age < this.tailAge[i])) { this.ribbons.end(this.tail[i]); this.tail[i] = -1; } if (s.live) this.shot(s, k, i); this.tailAge[i] = s.age; }
    this.pointer(me, k);
    this.sparks.draw(stage, dt); this.ribbons.draw(stage, dt);
    this.count(dt);
    stage.render(this.time);
  }

  // ---- camera ------------------------------------------------------------------------------

  /** A front that runs over the ground, in the colour of whoever sent it, about as far as it was meant to reach. */
  private surge(x: number, y: number, hue: number, on: number, far: number, clear = false): void { this.stage.clearWave = clear; const t = this.stage.tint; this.waveT = 0; this.waveX = x; this.waveY = y; this.waveOn = on; this.waveV = far / 0.75; t[0] = HUES[hue * 3] * 0.9; t[1] = HUES[hue * 3 + 1] * 0.9; t[2] = HUES[hue * 3 + 2] * 0.9; }
  private camera(me: Unit, k: number, dt: number, resting: boolean): void {
    const { stage } = this, hx = mix(me.px, me.x, k), hy = mix(me.py, me.y, k);
    // It leans towards the pointer and hangs a little behind.
    const tx = me.live ? hx + this.leanX * this.w * 0.11 : this.x + this.leanX * 9, ty = me.live ? CY + (hy - CY) * 0.5 + this.leanY * this.h * 0.08 - 18 : CY - 18, goal = Math.max(this.w * 0.42, Math.min(W - this.w * 0.42, tx)), { eye, trauma } = this;
    if (resting) { eye.rest(0, goal); eye.rest(1, ty); }
    eye.goal[0] = goal; eye.goal[1] = ty; eye.run(0, 2, dt); this.x = eye.y[0]; this.y = eye.y[1];
    trauma.step(dt, this.calm || !FEEL.shake ? 0 : FEEL.trauma); const ox = trauma.x, oy = trauma.y;
    // It comes within three pictures, stays while the blow lasts, and goes slowly.
    this.duskT += dt; this.duskWait -= dt; stage.dusk[3] = this.duskMuch * (this.duskT < this.duskFor ? Math.min(1, this.duskT / 0.066) : Math.max(0, 1 - (this.duskT - this.duskFor) / 0.25));
    const v = stage.view; v[2] = this.w; v[3] = this.h; v[0] = Math.max(0, Math.min(W - this.w, this.x + ox - this.w / 2)); v[1] = Math.max(0, Math.min(H - this.h, this.y + oy - this.h / 2));
    const wave = stage.wave;
    if (this.waveT >= 0) { this.waveT += dt; const r = 26 + this.waveT * this.waveV; wave[0] = this.waveX; wave[1] = this.waveY; wave[2] = r; wave[3] = Math.max(0, 1 - this.waveT / 0.75) * this.waveOn; if (this.waveT > 0.75) this.waveT = -1; } else wave[3] = 0;
    stage.bend = this.calm ? 0 : 1;
  }

  // ---- ground ------------------------------------------------------------------------------

  private ground(dt: number): void {
    const { stage, world: w } = this;
    for (let i = 0; i < 2; i++) {
      const a = ALTARS[i], left = w.spring[i], full = left <= 0 ? 1 : 1 - left / (w.t < SPRING.first + 1 ? SPRING.first : SPRING.again);
      stage.mark(MARK.spring, FORM.circle, a.x, a.y, ALTAR_R + 10, 0, 0, full, 0.25, 1, 0.78, 0.95);
      if (left <= 0) { stage.light(a.x, a.y, 26, 150, 0.08, 0.62, 0.44); if (Math.random() < dt * 9) this.sparks.spring(HUE.heal, a.x, a.y, ALTAR_R * 0.8, 1); }
    }
    // The ground water around the altars: it stands low after somebody has drunk, and the lines close in while it comes back.
    if ((this.soak -= dt) <= 0) {
      this.soak = 0.12; const t = stage.table;
      for (let i = 0; i < 2; i++) {
        const a = ALTARS[i], left = w.spring[i], deep = left <= 0 ? 0 : 6.5 * Math.min(1, left / SPRING.again + 0.08), cx = a.x / TILE, cy = a.y / TILE;
        for (let y = Math.max(0, Math.floor(cy - 6)); y < Math.min(MAP_H, cy + 6); y++) for (let x = Math.max(0, Math.floor(cx - 6)); x < Math.min(MAP_W, cx + 6); x++) { const r = len(x + 0.5 - cx, y + 0.5 - cy), o = (y * MAP_W + x) * 4; if (r > 6) continue; const v = deep * Math.exp(-r / 2.2) * (1 - (r / 6) ** 2); t[o] += (v - t[o]) * 0.3; t[o + 2] = 1; }
      }
      stage.tableNew = true;
    }
    // Where a tower stood the ground has given way.
    let n = 0; for (let i = STONE0; i < UNITS; i++) { const u = w.units[i]; if (u.live || n >= 8) continue; const p = stage.pits, k = Math.min(1, this.fallen[i] / 0.7); p[n * 4] = u.x; p[n * 4 + 1] = u.y; p[n * 4 + 2] = u.r * 1.25; p[n * 4 + 3] = 0.75 * k; n++; }
  }

  /** A skill that goes off around the hero or right before it, and not in flight. */
  private around(s: Skill): boolean { return (s.aim === 'cone' || (s.aim === 'self' && s.size > 0)) && s.speed === 0; }
  private warn(form: number, x: number, y: number, r: number, r2: number, turn_: number, full: number, ally: boolean, mine: boolean, hue: number): void {
    const h = (ally ? hue : HUE.foe) * 3; this.stage.mark(MARK.warn, form, x, y, r, r2, turn_, full, HUES[h], HUES[h + 1], HUES[h + 2], mine ? 0.4 : ally ? 0.16 : 0.92, mine ? 0 : ally ? -1 : 1);
  }
  private zone(z: Zone, dt: number): void {
    const { stage, world: w } = this, ally = z.fx.team === w.units[this.me].team, owner = z.fx.owner >= 0 ? w.units[z.fx.owner] : null, hue = owner && owner.kind === KIND.hero ? this.hues[owner.id] : HUE.clay;
    // What threatens the player is loud, the player's own is clear, and what the others of the team do stays in the background.
    const mine = z.fx.owner === this.me, h = z.trait === TRAIT.clay ? HUE.clay : ally ? HUE.ally : HUE.foe, r = HUES[h * 3], g = HUES[h * 3 + 1], b = HUES[h * 3 + 2];
    if (z.trait === TRAIT.clay) {
      const c = stage.cracks; let n = 0; while (n < 8 && c[n * 4 + 2] > 0) n++; if (n < 8) { c[n * 4] = z.x; c[n * 4 + 1] = z.y; c[n * 4 + 2] = z.r; c[n * 4 + 3] = z.delay > 0 ? 0.5 * (1 - z.delay / z.first) : 0.5 + 0.5 * Math.min(1, z.life); }
      stage.mark(z.delay > 0 ? MARK.warn : MARK.field, FORM.circle, z.x, z.y, z.r, 0, 0, z.delay > 0 ? 1 - z.delay / z.first : 1, r, g, b, z.delay > 0 ? 0.7 : 0.5, 1); return;
    }
    // A trap is only shown to those who set it.
    if (!z.open && !ally && (z.first - z.delay > 0.45 || z.fired)) return;
    // What goes off around a hero was announced while it was prepared; the filling goes on from there.
    if (z.delay > 0) { const s = z.fx.skill >= 0 ? ROSTER[z.fx.skill >> 2].skills[z.fx.skill & 3] : null, before = s && z.fx.skill >= 0 && this.around(s) ? s.wind : 0; if (z.first > 0.025) this.warn(z.form, z.x, z.y, z.r, z.r2, z.turn, (before + z.first - z.delay) / (before + z.first), ally, mine, hue);
      // Just before a great skill lands everything around it goes dark.
      if (z.delay < 0.17 && z.fx.damage > 0 && z.fx.skill >= 0 && z.fx.skill % 4 === 3) this.darken(z.x, z.y, Math.max(90, z.r * 0.9), z.delay + 0.15, mine); return; }
    if (z.life <= 0 || (z.whole < 0.4 && z.trait === TRAIT.none)) return;
    const fade = Math.min(1, z.life * 3) * (mine ? 0.4 : ally ? 0.5 : 0.85), hr = HUES[hue * 3], hg = HUES[hue * 3 + 1], hb = HUES[hue * 3 + 2];
    if (z.trait === TRAIT.wall) {
      stage.mark(MARK.wall, FORM.bar, z.x, z.y, z.r, z.r2 + 3, z.turn, 1, r, g, b, Math.max(0.55, fade));
      const c = Math.cos(z.turn) * z.r, s = Math.sin(z.turn) * z.r;
      for (let i = 0; i < 3; i++) stage.puff(z.x, z.y - (6 + i * 13) * LIFT, c, s, 3.4 - i * 0.6, P.beam, 0, 0, i ? hr : r, i ? hg : g, i ? hb : b, fade * (0.85 - i * 0.2));
      for (let i = -3; i <= 3; i++) stage.puff(z.x + (c * i) / 3, z.y + (s * i) / 3 - 15, 0.01, -15, 2.4, P.beam, 0, 0, HUES[hue * 3 + 3], HUES[hue * 3 + 4], HUES[hue * 3 + 5], fade * 0.7);
      stage.light(z.x, z.y, 24, z.r * 1.8, hr * 0.8, hg * 0.8, hb * 0.8); return;
    }
    // The border says whose it is, the light in it what it is.
    const own = ally ? 1 : 0.35; stage.mark(MARK.field, z.form, z.x, z.y, z.r, z.r2, z.turn, 1, mix(r, hr, own), mix(g, hg, own), mix(b, hb, own), fade, ally ? 2 : 0);
    if (z.trait === TRAIT.dome) { const d = ally ? 0.25 : 0.5; stage.puff(z.x, z.y, z.r, 0, z.r, P.ring, 0.035, 0, hr * d, hg * d, hb * d, fade * 0.7); stage.puff(z.x, z.y - 26, z.r * 0.82, 0, z.r * 0.82, P.ring, 0.02, 0, hr * d, hg * d, hb * d, fade * 0.35); }
    if (z.trait === TRAIT.fog && Math.random() < dt * 30) { const a = rnd(0, TAU), s = Math.sqrt(Math.random()) * z.r * 0.8; this.sparks.dust(z.x + Math.cos(a) * s, z.y + Math.sin(a) * s, 6, rnd(-9, 9), rnd(-9, 9), rnd(0.8, 1.4), 26, 16, 0.12, -0.7, 0.34); }
    if (z.trait === TRAIT.post) { stage.puff(z.x, z.y - 24, 0.01, -24, 4, P.beam, 0, 0, hr, hg, hb, fade); const q = (this.time * 0.7) % 1; stage.puff(z.x, z.y, z.r * q, 0, z.r * q, P.ring, 0.1, 0, hr, hg, hb, (1 - q) * 0.6); }
    if (z.fx.heal > 0 && z.trait === TRAIT.none && Math.random() < dt * 20) this.sparks.spring(HUE.heal, z.x, z.y, z.r * 0.8, 1);
  }

  // ---- bodies ------------------------------------------------------------------------------

  private stone(u: Unit, k: number, dt: number): void {
    const { stage, world: w } = this, core = u.kind === KIND.core, ally = u.team === w.units[this.me].team;
    this.fallen[u.id] = u.live ? 0 : this.fallen[u.id] + dt;
    if (!u.live) return;
    const o = (u.team * 2 + (core ? 1 : 0)) * 16, frames = core ? (u.team === 0 ? 8 : 5) : 10, f = Math.floor(this.time * 9 + u.id * 3) % frames, edge = ally ? -2.3 : -6.35, flash = u.flash * 0.12, shut = !w.open(u);
    stage.sprite(this.stones[o], u.x, u.y, u.y + u.r * 0.35, flash, shut ? 0.35 : 0.8, 0, 1, edge); stage.sprite(this.stones[o + 1 + f], u.x, u.y, u.y + u.r * 0.35 + 0.1, flash, shut ? 0.35 : u.lock >= 0 ? 1.2 : 0.6, 0, 1, 0);
    const hue = u.team === 0 ? HUE.analyticals : HUE.numerics; stage.light(u.x, u.y, 44, 150, HUES[hue * 3] * 0.32, HUES[hue * 3 + 1] * 0.32, HUES[hue * 3 + 2] * 0.32);
    // Where its reach begins, as soon as the player comes near an enemy one.
    const me = w.units[this.me], d = len(me.x - u.x, me.y - u.y);
    if (!ally && me.live && d < u.reach + 120) { const near = Math.min(1, (u.reach + 120 - d) / 90), hot = u.lock === this.me ? 1 : 0.45; stage.mark(MARK.ring, FORM.circle, u.x, u.y, u.reach, 0, 0, 1, 1, 0.16, 0.08, near, 0, hot); }
    if (u.lock >= 0 && u.lock < HEROES) { const p = w.units[u.lock], x = mix(p.px, p.x, k), y = mix(p.py, p.y, k), mine = u.lock === this.me; this.wire(u.x, u.y - 46, x, y - 14, mine ? 3.2 : 2, p.team === me.team ? 1 : 0.2, p.team === me.team ? 0.13 : 0.85, p.team === me.team ? 0.07 : 1, mine ? 1 : 0.6); stage.mark(MARK.ring, FORM.circle, x, y, 27, 0, 0, 1, 1, 0.14, 0.07, 1, 0, p.team === me.team ? 1 : 0.4); }
    this.bar(u.x, u.y - (core ? 92 : 78), core ? 52 : 40, 4.5, u, ally, 0, !shut);
  }

  private minion(u: Unit, k: number, dt: number): void {
    const { stage } = this; if (!u.live) { this.shown[u.id] = 1; return; }
    void dt;
    const x = mix(u.px, u.x, k), y = mix(u.py, u.y, k), ally = u.team === this.world.units[this.me].team, t = turn(u.face), o = (u.team * 2 + (u.kind === KIND.lens ? 1 : 0)) * 2 * TURNS, kick = u.pose === POSE.strike && u.poseT < 0.3 ? Math.sin((u.poseT / 0.3) * Math.PI) * (u.kind === KIND.lens ? -3 : 7) : 0, dx = Math.cos(u.face) * kick, dy = Math.sin(u.face) * kick, high = u.air > 0 ? Math.sin(Math.min(1, u.air) * Math.PI) * 26 : 0, edge = ally ? -2.38 : -6.42;
    stage.sprite(this.small[o + t], x + dx * 0.5, y + dy * 0.5, y, u.flash > 0.45 ? 0.55 : 0, 1, high, 1, edge); stage.sprite(this.small[o + TURNS + t], x + dx, y + dy, y + 0.1, u.flash > 0.45 ? 0.55 : 0, 1.2, high, 1, edge);
    if (u.hp < u.max) this.bar(x, y - 30, 15, 2.2, u, ally, 0, true);
  }

  /** Heroes who stand close together: the bars of those behind move up until each can be read. */
  private readonly order = new Int8Array([0, 1, 2, 3, 4, 5]); private readonly raise = new Float32Array(HEROES); private readonly barY = new Float32Array(HEROES);
  private spread(k: number, dt: number): void {
    const { units } = this.world, { order, barY, raise } = this, near = 1 - 0.8 ** (dt * 60);
    for (let i = 1; i < HEROES; i++) { const a = order[i]; let j = i - 1; while (j >= 0 && units[order[j]].y < units[a].y) { order[j + 1] = order[j]; j--; } order[j + 1] = a; }
    for (let n = 0; n < HEROES; n++) {
      const u = units[order[n]]; let y = mix(u.py, u.y, k); const from = y;
      if (u.live && this.shown[u.id] > 0.1) for (let again = 0; again < 3; again++) for (let j = 0; j < n; j++) { const p = units[order[j]]; if (p.live && this.shown[p.id] > 0.1 && Math.abs(p.x - u.x) < 74 && Math.abs(barY[p.id] - y) < 15) y = barY[p.id] - 15; }
      barY[u.id] = y; raise[u.id] += (from - y - raise[u.id]) * near;
    }
  }

  private hero(u: Unit, k: number, dt: number): void {
    const { stage, world: w } = this, me = w.units[this.me], ally = u.team === me.team, own = u.id === this.me, hue = this.hues[u.id], { bodies: b0 } = this, actor = this.actors[u.id], line = this.scale * 1.15, hr = HUES[hue * 3], hg = HUES[hue * 3 + 1], hb = HUES[hue * 3 + 2];
    const x = mix(u.px, u.x, k), y = mix(u.py, u.y, k), f = this.fallen;
    if (!u.live) {
      // Whoever has fallen breaks up like a picture that nobody receives any more.
      if (this.wake[u.id] >= 0) { this.ribbons.end(this.wake[u.id]); this.wake[u.id] = -1; } b0.reset(u.id); f[u.id] += dt; const q = f[u.id] / 1.15; if (q >= 1) return;
      actor.step(u, dt); actor.bend(0, 0, 1, 1, 0); stage.figure(u.id, actor.skin, actor.feet, actor.drift, u.x, u.y, 0, 1 - q, hr, hg, hb, this.time); stage.copy(u.id, 0, 0, u.y, q < 0.05 ? 1 : 0, 1 + q, 1, 0, 5, Math.max(0, q * 1.5 - 0.42), hue >> 1, line); return;
    }
    if (f[u.id] > 0) actor.reset(); f[u.id] = 0;
    const seen = ally || w.shown(u, me.team), want = u.away > 0 ? (ally ? 0.24 : 0) : !seen ? 0 : u.veil > 0 ? (ally ? 0.42 : 0.7) : 1; this.shown[u.id] += (want - this.shown[u.id]) * Math.min(1, dt * 14);
    b0.step(u, u.id, dt); if (u.hold <= 0) this.late[u.id] = Math.max(0, this.late[u.id] - dt);
    actor.wait = b0.due[u.id] > 0 ? Math.max(0.01, b0.near(u.id)) : 0; actor.late = this.late[u.id] / this.lateAll[u.id]; actor.byHand = this.byHand[u.id] > 0;
    actor.step(u, u.hold > 0 ? 0 : dt, x + b0.ox, y + b0.oy); const here = this.shown[u.id]; this.legs(u, x, y, hue, here); if (here < 0.04) return;
    if (u.slot >= 0) { const s = ROSTER[u.who].skills[u.slot]; if (s.wind > 0.05 && this.around(s)) this.warn(s.aim === 'cone' ? FORM.cone : FORM.circle, x, y, s.aim === 'cone' ? s.range : sizeOf(u, u.slot), s.aim === 'cone' ? s.size : 0, u.face, (s.wind - u.wind) / (s.wind + s.delay), ally, own, hue); }
    const high = u.air > 0 ? Math.sin(Math.min(1, u.air / 0.7) * Math.PI) * 34 : u.dash && (u.who === WHO.pinn || u.who === WHO.lurker) ? 22 : 0;
    const charge = u.slot >= 0 ? 1 + 1.4 * (1 - u.wind / Math.max(0.05, ROSTER[u.who].skills[u.slot].wind)) : 1, edge = ally ? (own ? -2.92 : -2.62) : -6.72, bx = x + b0.ox, by = y + b0.oy;
    if (u.slot >= 0) this.taking(u, x, y, hue, here);
    actor.bend(b0.lx * 0.55, b0.ly * 0.55, b0.tall, b0.long, high); stage.figure(u.id, actor.skin, actor.feet, actor.drift, bx, by, high, here, HUES[(ally ? HUE.ally : HUE.foe) * 3], HUES[(ally ? HUE.ally : HUE.foe) * 3 + 1], HUES[(ally ? HUE.ally : HUE.foe) * 3 + 2], this.time);
    if (u.dash && u.push > 0) for (let i = 1; i < 4; i++) stage.copy(u.id, -u.vx * i * 0.024, -u.vy * i * 0.024, y - i, 0, 1, (0.34 - i * 0.08) * here, 0, 1, hue >> 1, 0, line);
    // A shield is a skin of light on the body itself: 2 blue, 3 the golden one that nothing moves.
    stage.copy(u.id, 0, 0, y, b0.flash * 0.8, 0.9 + 0.35 * charge, here, edge, u.firm > 0 ? 3 : u.shield > 0 ? 2 : 0, 0, hue >> 1, own ? line * 1.25 : line);
    const r = HUES[(ally ? HUE.ally : HUE.foe) * 3], g = HUES[(ally ? HUE.ally : HUE.foe) * 3 + 1], b = HUES[(ally ? HUE.ally : HUE.foe) * 3 + 2];
    // The side is what must be read first, so nothing on the ground has another colour; the school shows in the pattern of the ring.
    stage.mark(MARK.halo, FORM.circle, x, y, own ? 36 : 33, 0, u.face, 1, own ? 0.62 : r, own ? 1 : g, own ? 0.6 : b, here, own ? 0.62 : 0.9, hue >> 1);
    stage.light(x, y, 34, own ? 130 : 92, r * 0.14 * here, g * 0.14 * here, b * 0.14 * here);
    // ---- what has been done to it
    const top = y - 26 - high * LIFT;
    if (u.tough > 0) this.plates(x, y, hue, 5, 27, 10, 6.5, here);
    if (u.root > 0) stage.mark(MARK.ring, FORM.circle, x, y, 30, 0, 0, 1, 0.95, 0.8, 0.4, 1, 0, 0.9);
    if (u.slow > 0 && Math.random() < dt * 16) this.sparks.add(P.streak, x + rnd(-13, 13), y + rnd(-6, 8), 3, 0, 0, 18, 0.3, 1.6, 0, 5, 0, HUE.ally, 0.7, 0.7);
    if (u.haste > 0 && Math.random() < dt * 24) this.sparks.add(P.streak, x + rnd(-10, 10), y + rnd(-10, 10), rnd(4, 26), -Math.cos(u.face) * 60, -Math.sin(u.face) * 60, 0, 0.22, 1.2, 0, 11, 0, hue + 1, 1, 0.7);
    if (u.stun > 0 || u.air > 0) for (let i = 0; i < 3; i++) { const a = this.time * 6 + (i * TAU) / 3; stage.puff(x + Math.cos(a) * 15, top - 18 + Math.sin(a) * 5, 3.4, 0, 3.4, P.point, 0, 0, 1, 0.86, 0.35, 1); }
    if (u.mute > 0) stage.puff(x, top - 20, 11, 0, 2.2, P.beam, 0, 0, 0.5, 1, 0.1, 1);
    if (u.who === WHO.null && u.c > 0) { stage.mark(MARK.ring, FORM.circle, u.a, u.b, 18, 0, this.time * 3, 1, 0.45, 1, 0.08, 0.9, 1, 0.9); stage.copy(u.id, u.a - bx, u.b - by, u.b, 0, 1, 0.5 * Math.min(1, u.c), 0, 1, 2, 0, line); }
    if (u.who === WHO.mesh && u.b > 0) { stage.light(x, y, 30, 90, 1.6, 0.5, 0.08); this.plates(x, y, hue, 3, 24, 5, 3.2, here); }
    this.bar(x, y - TALL[HERO_IDS[u.who]] * GROWN * LIFT - 13 - high * LIFT - this.raise[u.id], own ? 34 : 30, own ? 5 : 4.2, u, ally, here, true);
  }

  /** A shot that takes long to prepare gathers at the hand, and its line grows and narrows until it goes off. */
  private taking(u: Unit, x: number, y: number, hue: number, here: number): void {
    const s = ROSTER[u.who].skills[u.slot]; if (s.speed <= 0 || s.wind < 0.2) return;
    const { stage } = this, q = 1 - u.wind / s.wind, c = Math.cos(u.face), z = Math.sin(u.face), h = hue * 3, far = 20 + 65 * q, size = 3 + 8 * q, lit = (0.25 + 0.75 * q) * here;
    stage.puff(x + c * (16 + far), y - 12 + z * (16 + far), c * far, z * far, 5.5 - 4.2 * q, P.beam, 0, 0, HUES[h] * lit, HUES[h + 1] * lit, HUES[h + 2] * lit, 0.7 * lit);
    stage.puff(x + c * 18, y - 12 + z * 18, size, 0, size, P.flash, 0, 0, HUES[h + 3] * lit, HUES[h + 4] * lit, HUES[h + 5] * lit, lit);
  }

  /** What the feet and a leap leave behind: a little dust with every step, more where it starts and stops, drops where the ground is wet. */
  private legs(u: Unit, x: number, y: number, hue: number, here: number): void {
    const { sparks, ribbons } = this, i = u.id, v = u.push > 0 ? 0 : len(u.gx, u.gy), was = this.gait[i], step = Math.floor(this.actors[i].phase * 2), feet = this.actors[i].feet; this.gait[i] += (v - was) * Math.min(1, this.dt * 22);
    const leaping = u.dash && u.push > 0 && here > 0.3; if (leaping && this.wake[i] < 0) this.wake[i] = ribbons.begin(hue, 9, 0.2, 0.85); else if (!leaping && this.wake[i] >= 0) { ribbons.end(this.wake[i]); this.wake[i] = -1; }
    if (leaping) ribbons.push(this.wake[i], x, y - 12);
    const up = u.air > 0 || (u.push > 0 && u.dash) ? 1 : 0; if (this.aloft[i] && !up && here > 0.4) { this.bodies.land(i); for (let j = 0; j < 5; j++) { const a = rnd(0, TAU); sparks.dust(x, y + 2, 1, Math.cos(a) * 52, Math.sin(a) * 34, rnd(0.25, 0.4), 5, 26, 0.13, 0.4, 0.3); } } this.aloft[i] = up;
    if (here < 0.5 || u.hold > 0) return;
    const c = v > 1 ? u.gx / v : 0, s = v > 1 ? u.gy / v : 0;
    if (step !== this.foot[i]) {
      this.foot[i] = step; if (v < 40) return; const side = step & 1 ? 2 : 0, fx = x + feet[side] - c * 3, fy = y + feet[side + 1] + 2, a = ALTARS[y < CY ? 0 : 1], wet = (x - a.x) ** 2 + (y - a.y) ** 2 < (ALTAR_R * 1.7) ** 2 || (this.world.clayT > 0 && u.slow > 0);
      if (wet) for (let j = 0; j < 4; j++) sparks.add(P.streak, fx, fy, 1, -c * 20 + rnd(-34, 34), -s * 20 + rnd(-20, 20), rnd(45, 95), rnd(0.18, 0.3), 1.1, 0, 0, 380, HUE.ally + 1, 0.8, 0.8);
      else sparks.dust(fx, fy, 1, -c * 16, -s * 16 - 3, 0.34, 3.4, 17, 0.15, 0.45, 0.26);
    }
    // The first push off, and the heels against the ground.
    const go = v > 40 && was < 12, stop = v < 30 && was > 70, w = go ? -1 : 1; if (go || stop) { this.gait[i] = v; const e = Math.cos(u.face), q = Math.sin(u.face), dx = go ? c : e, dy = go ? s : q; for (let j = 0; j < 3; j++) sparks.dust(x + dx * w * 6 + rnd(-4, 4), y + dy * w * 5 + 3, 1, dx * w * rnd(34, 70) + rnd(-12, 12), dy * w * rnd(24, 46) - 4, rnd(0.24, 0.4), 4, 24, 0.15, 0.45, 0.32); }
  }

  /** Plates of light that circle around a hero while something protects or arms it. */
  private plates(x: number, y: number, hue: number, n: number, far: number, tall: number, wide: number, here: number): void {
    const h = hue * 3; for (let i = 0; i < n; i++) { const a = this.time * 2.6 + (i * TAU) / n, s = Math.sin(a), lit = 0.62 + 0.38 * s; this.stage.puff(x + Math.cos(a) * far, y - 13 + s * far * 0.42, 0.01, -tall, wide, P.beam, 0, 0, HUES[h] * lit, HUES[h + 1] * lit, HUES[h + 2] * lit, here * lit); }
  }

  /** Health above a head. What has just been lost stays white for a moment, turns red, and then runs after the rest. */
  private bar(x: number, y: number, half: number, thick: number, u: Unit, ally: boolean, hero: number, open: boolean): void {
    const { stage } = this, v = stage.view, s = this.width / v[2], px = (x - v[0]) * s, py = (y - v[1]) * s, css = this.scale, all = Math.max(u.max, u.hp + u.shield), now = u.hp / all, wait = u.calm < 0.24, heat = Math.min(1, Math.max(0, (u.calm - 0.08) / 0.16)); if (px < -80 || px > this.width + 80 || py < -40 || py > this.height + 40) return;
    let past = this.past.y[u.id]; if (past < now) { this.past.rest(u.id, now); past = now; } else if (!wait) { this.past.goal[u.id] = now; this.past.run(u.id, 1, this.dt); past = Math.max(now, this.past.y[u.id]); }
    // Bars keep a size that can be read, however small the window is.
    const grow = Math.max(css * 1.05, s * 0.86), w = half * grow, h = Math.max(1.6 * css, thick * grow * 0.86), own = u.id === this.me, a = hero > 0 ? Math.min(1, hero * 1.4) : open ? 1 : 0.4;
    stage.tag(TAG.bar, px, py, w, h, now, past, u.shield / all, hero > 0 ? all / 200 : 1, own ? 0.35 : ally ? 0.2 : 0.95, own ? 0.95 : ally ? 0.52 : 0.2, own ? 0.4 : ally ? 1 : 0.14, a, 0, heat);
    if (hero <= 0) return;
    stage.tag(TAG.plain, px - w - h * 1.7, py + h * 0.4, h * 1.75, h * 1.5, 0, 0, 0, 0, 0.02, 0.025, 0.035, a * 0.9); this.digits(u.level, px - w - h * 1.7, py + h * 0.4, h * 2.2, 0.95, 0.95, 0.9, a);
    if (own || ally) stage.tag(TAG.plain, px - w * (1 - u.energy / 100), py + h * 1.75, w * (u.energy / 100), h * 0.36, 0, 0, 0, 0, 0.35, 0.6, 1, a);
    const busy = u.stun > 0 || u.air > 0 || u.root > 0; if (busy) { const left = Math.min(1, Math.max(u.stun, u.air, u.root) / 1.4); stage.tag(TAG.plain, px - w * (1 - left), py - h * 1.8, w * left, h * 0.45, 0, 0, 0, 0, 1, 0.8, 0.3, a); }
  }
  private get width(): number { return this.stage.canvas.width; }
  private get height(): number { return this.stage.canvas.height; }

  /** A warning line above everything, from place to place of the world. */
  private wire(x0: number, y0: number, x1: number, y1: number, thick: number, r: number, g: number, b: number, a: number): void {
    const { stage } = this, v = stage.view, s = this.width / v[2], ax = (x0 - v[0]) * s, ay = (y0 - v[1]) * s, bx = (x1 - v[0]) * s, by = (y1 - v[1]) * s, l = len(bx - ax, by - ay);
    stage.tag(TAG.dash, (ax + bx) / 2, (ay + by) / 2, l / 2, thick * this.scale, 0, 0, 0, 0, r, g, b, a, Math.atan2(by - ay, bx - ax), 15 * this.scale);
  }
  private digits(value: number, x: number, y: number, size: number, r: number, g: number, b: number, a: number, plus = false): void {
    let n = 1, v = Math.round(value); while (v >= 10) { v = Math.floor(v / 10); n++; }
    const step = size * 0.6, from = x - ((n + (plus ? 1 : 0) - 1) * step) / 2; v = Math.round(value);
    for (let i = n - 1; i >= 0; i--) { this.glyph(v % 10, from + (i + (plus ? 1 : 0)) * step, y, size, r, g, b, a); v = Math.floor(v / 10); }
    if (plus) this.glyph(10, from, y, size, r, g, b, a);
  }
  private glyph(i: number, x: number, y: number, size: number, r: number, g: number, b: number, a: number): void { const u = (i % GLYPHS.cols) / GLYPHS.cols, v = Math.floor(i / GLYPHS.cols) / GLYPHS.rows; this.stage.tag(TAG.glyph, x, y, size * 0.5, size * 0.625, u, v, u + 1 / GLYPHS.cols, v + 1 / GLYPHS.rows, r, g, b, a); }

  // ---- shots and the player's aim ----------------------------------------------------------

  private shot(s: Shot, k: number, n: number): void {
    const { stage, world: w } = this, x = mix(s.px, s.x, k), by = w.units[s.fx.owner], hero = by.kind === KIND.hero, up = hero ? 17 : 9, y = mix(s.py, s.y, k) - up, v = len(s.vx, s.vy) || 1, ux = s.vx / v, uy = s.vy / v, foe = s.fx.team !== w.units[this.me].team, tower = s.fx.skill === -2;
    const hue = tower ? (foe ? HUE.foe : HUE.ally) : hero ? this.hues[by.id] : foe ? HUE.foe : HUE.ally, r = HUES[hue * 3], g = HUES[hue * 3 + 1], b = HUES[hue * 3 + 2], r2 = HUES[hue * 3 + 3], g2 = HUES[hue * 3 + 4], b2 = HUES[hue * 3 + 5];
    if (s.fx.skill < 0) {
      // The least of all blows: a thin thread with a bright point, no ball of light.
      const l = tower ? 13 : hero ? 9 : 6, big = tower ? 4.6 : hero ? 2.7 : 1.7;
      if (this.tail[n] < 0) this.tail[n] = this.ribbons.begin(hue, tower ? 6 : hero ? 3.2 : 1.8, tower ? 0.17 : 0.09, tower ? 1 : 0.7); this.ribbons.push(this.tail[n], x, y);
      stage.puff(x - ux * l * 0.5, y - uy * l * 0.5, ux * l, uy * l, big, P.streak, 0, 0, mix(r, 1, 0.45) * 1.5, mix(g, 1, 0.45) * 1.5, mix(b, 1, 0.45) * 1.5, 1);
      if (tower) stage.light(x, y, 20, 90, r * 1.4, g * 1.4, b * 1.4); return;
    }
    // A skill in flight says whose it is with a rim in the colour of the side, and how wide it is with its true width.
    const t = foe ? HUE.foe : HUE.ally, wide = s.r, tr = HUES[t * 3], tg = HUES[t * 3 + 1], tb = HUES[t * 3 + 2];
    // On the ground below it lies the colour of its side, twice as strong for what is meant for the player.
    stage.puff(x, y + up, ux * wide * 2.4, uy * wide * 2.4, wide * 1.5, P.flash, 0, 0, tr, tg, tb, foe ? 0.95 : 0.16);
    if (wide > 30) {
      // A wave: one sharp crest as wide as what it covers, two fainter ones behind, and a broad wake.
      if (this.tail[n] < 0) this.tail[n] = this.ribbons.begin(hue, wide * 0.85, 0.22, 0.4); this.ribbons.push(this.tail[n], x - ux * wide * 0.4, y - uy * wide * 0.4);
      for (let i = 0; i < 3; i++) { const q = wide * (1.12 - i * 0.12), back = wide * 0.72 + i * 15; stage.puff(x - ux * back, y - uy * back, ux * q * 1.02, uy * q * 1.02, q * 1.02, P.crest, 0.5, 0.36 - i * 0.05, mix(r, r2, i / 3), mix(g, g2, i / 3), mix(b, b2, i / 3), 1.15 - i * 0.42); }
      if (Math.random() < 0.7) this.sparks.add(P.streak, x + rnd(-1, 1) * uy * wide, y + rnd(-1, 1) * ux * wide, 6, ux * 60, uy * 60, rnd(40, 120), 0.35, 1.6, 0, 0, 220, hue + 1, 1.2, 1);
      stage.light(x, y, 26, wide * 3.4, r * 1.5, g * 1.5, b * 1.5); return;
    }
    // A white-hot head shaped like an arrow, the glow of the faction around it, and a ribbon that narrows behind.
    const fat = Math.max(5.5, wide * 0.6); if (this.tail[n] < 0) this.tail[n] = this.ribbons.begin(hue, fat, 0.19, 0.95); this.ribbons.push(this.tail[n], x, y);
    stage.puff(x, y, ux * wide * 2.1, uy * wide * 2.1, wide * 1.25, P.flash, 0, 0, r * 0.9, g * 0.9, b * 0.9, 0.5); stage.puff(x - ux * 5, y - uy * 5, ux * 17, uy * 17, Math.max(3.4, wide * 0.36), P.streak, 0, 0, mix(r2, 1, 0.25) * 1.15, mix(g2, 1, 0.25) * 1.15, mix(b2, 1, 0.25) * 1.15, 1);
    if (FEEL.trails && Math.random() < 0.35 * FEEL.density) this.sparks.add(P.streak, x, y, 6, -ux * 40 + rnd(-24, 24), -uy * 40 + rnd(-24, 24), rnd(0, 40), 0.25, 1.4, 0, 0, 90, hue, 1.1, 0.9);
    stage.light(x, y, 20, 95, r * 1.2, g * 1.2, b * 1.2);
  }

  /** While a skill is held: how far it goes, and exactly what it will cover. */
  private pointer(me: Unit, k: number): void {
    const { aim, stage } = this; if (aim.slot < 0 || !me.live) return;
    const s = ROSTER[me.who].skills[aim.slot], range = rangeOf(me, aim.slot), size = sizeOf(me, aim.slot), x = mix(me.px, me.x, k), y = mix(me.py, me.y, k), dx = aim.x - x, dy = aim.y - y, d = len(dx, dy) || 1, a = Math.atan2(dy, dx), ready = this.world.ready(me, aim.slot) && !aim.cancel, r = ready ? 0.35 : 0.7, g = ready ? 1 : 0.72, b = ready ? 0.92 : 0.75, o = ready ? 0.95 : 0.5, f = Math.min(1, range / d);
    if (range > 0 && range < 700) stage.mark(MARK.ring, FORM.circle, x, y, range, 0, 0, 1, r, g, b, o, 0, 0.5);
    if (s.aim === 'line' || s.aim === 'dash') { const l = Math.min(700, range) / 2; stage.mark(MARK.aim, FORM.bar, x + Math.cos(a) * (l + 12), y + Math.sin(a) * (l + 12), l, Math.max(9, size), a, 1, r, g, b, o); }
    else if (s.aim === 'cone') stage.mark(MARK.aim, FORM.cone, x, y, range, Math.max(0.2, size), a, 1, r, g, b, o);
    else if (me.who === WHO.mesh && aim.slot === 3) stage.mark(MARK.aim, FORM.bar, x + dx * f, y + dy * f, size, size, a, 1, r, g, b, o);
    else if (s.aim === 'circle' || s.aim === 'ring') stage.mark(MARK.aim, FORM.circle, x + dx * f, y + dy * f, Math.max(24, size), 0, 0, 1, r, g, b, o);
    else if (s.aim === 'bar') stage.mark(MARK.aim, FORM.bar, x + dx * f, y + dy * f, size, 10, a + Math.PI / 2, 1, r, g, b, o);
    else stage.mark(MARK.aim, FORM.circle, x, y, Math.max(34, size), 0, 0, 1, r, g, b, o);
  }

  // ---- news --------------------------------------------------------------------------------

  private listen(): void {
    const { news } = this.world, d = news.data;
    if (news.n - this.read > RING) this.read = news.n - RING;
    for (; this.read < news.n; this.read++) { const i = (this.read % RING) * WIDTH; this.event(d[i], d[i + 1], d[i + 2], d[i + 3], d[i + 4], d[i + 5], d[i + 6], d[i + 7]); this.hear?.(d[i], d[i + 1], d[i + 2], d[i + 3], d[i + 4], d[i + 5], d[i + 6], d[i + 7]); }
  }
  /** The blow of a hero counts now, after its preparation: the body shows it for so long. */
  private lands(i: number, time: number, hand: boolean): void { this.late[i] = this.lateAll[i] = time; this.byHand[i] = hand ? 1 : 0; }
  private sideOf(team: number): number { return team === this.world.units[this.me].team ? HUE.ally : HUE.foe; }
  private hueOf(skill: number): number { return skill >= 0 ? HUE[ROSTER[skill >> 2].faction] : HUE.foe; }

  private event(kind: number, x: number, y: number, a: number, b: number, c: number, d: number, e: number): void {
    const { sparks, world: w, stage } = this, near = this.near(x, y);
    switch (kind) {
      case NEWS.hurt: {
        const mine = c === this.me, me = b === this.me; if (b < HEROES || mine) this.say(b, x, y, a, me ? 1 : mine ? 0 : 3, c >= 0 && x < w.units[c].x ? -1 : 1);
        if (me && a > 40) this.trauma.add(Math.min(0.5, 0.16 + a / 500)); else if (mine && b < HEROES && d >= 0 && a > 25) this.trauma.add(0.2);
        if (b < HEROES && a >= 10) { const p = c >= 0 ? w.units[c] : null, q = p ? Math.atan2(y - p.y, x - p.x) : 0; const s = d >= 0 ? ROSTER[d >> 2].skills[d & 3] : null, flown = s ? s.speed > 0 : p !== null && p.shot > 0; this.bodies.struck(b, q, Math.min(1, a / 130), d >= 0 ? (d % 4 === 3 ? 3 : 2) : flown ? 0 : 1); this.actors[b].struck(q, Math.min(1, a / 130));
          // Several pieces of one skill are one hit to the eye.
          if (c >= 0 && c < HEROES && this.time - this.lastHit[b] > 0.06) { this.lastHit[b] = this.time; sparks.hit(x, y, q, s ? this.hueOf(d) : this.hues[c], s ? Math.min(1.5, 0.5 + a / 110) : 0.3, !flown); }
          if (s && s.aim === 'dash' && c >= 0 && c < HEROES && this.late[c] <= 0) { this.bodies.strike(c, q, true, 1.1); this.lands(c, 0.14, true); } }
        else if (near > 0 && b >= MINION0) { const p = c >= 0 ? w.units[c] : null, q = p ? Math.atan2(y - p.y, x - p.x) : 0; for (let i = 0; i < 2; i++) { const s = q + rnd(-0.4, 0.4), v = rnd(140, 260); sparks.add(P.streak, x, y, 10, Math.cos(s) * v, Math.sin(s) * v, 20, 0.12, 1, 0, 0, 100, c >= 0 && c < HEROES ? this.hues[c] : HUE.clay, 1.1, 0.8); } }
        break;
      }
      case NEWS.heal: if (a > 8) { sparks.spring(HUE.heal, x, y, 16, Math.min(9, 2 + a / 25)); if (b === this.me || a > 40) this.say(b, x, y, a, 2); } break;
      case NEWS.cast: {
        const u = w.units[a], hue = this.hues[u.id], side = this.sideOf(u.team); if (e > 0.06) sparks.add(P.ring, x, y, 0, 0, 0, 0, Math.min(0.3, e), 40, -30 / Math.max(0.12, Math.min(0.3, e)), 0, 0, side, 0.8, a !== this.me && side === HUE.ally ? 0.25 : 0.8); sparks.light(x, y, 26, 110, hue, b === 3 ? 2.2 : 0.8, e + 0.12);
        // Breath drawn in: threads run to the hand while it is prepared.
        if (e > 0.09 && b < 3) for (let i = 0; i < 6; i++) { const q = rnd(0, TAU), far = rnd(26, 42), t = Math.min(0.2, e); sparks.add(P.streak, x + Math.cos(q) * far, y + Math.sin(q) * far * 0.8, 14, (-Math.cos(q) * far * 1.2) / t, (-Math.sin(q) * far) / t, 0, t, 1.1, 0, 0, 0, hue, 1.4, 0.9); }
        if (b === 3) { this.trauma.add(0.18 * near); this.darken(x, y, 105, e + 0.1, a === this.me); for (let i = 0; i < 18; i++) { const q = (i / 18) * TAU; sparks.add(P.streak, x + Math.cos(q) * 60, y + Math.sin(q) * 60, 4, -Math.cos(q) * 190, -Math.sin(q) * 190, 30, 0.3, 2, 0, 0, 0, hue, 1.7, 1); } }
        break;
      }
      case NEWS.fire: {
        // The instant between preparing and doing: the body snaps, and what leaves the hand leaves it in one direction.
        const u = w.units[a], hue = this.hues[u.id], s = ROSTER[u.who].skills[b], q = u.face, c0 = Math.cos(q), s0 = Math.sin(q), aimed = s.aim !== 'self' && s.wind > 0.02; if (s.delay > 0.05 && this.around(s)) { this.bodies.await(a, s.delay + 0.05); break; } if (!aimed) { if (b < 3) sparks.add(P.ring, x, y, 0, 0, 0, 0, 0.24, 16, 130, 0, 0, hue, 1, 0.9); break; }
        this.bodies.strike(a, q, s.aim === 'cone' || s.aim === 'dash' || u.shot <= 0, b === 3 ? 1.5 : 1.1); if (a === this.me) this.trauma.add(b === 3 ? 0.3 : 0.1);
        for (let i = 0; i < 7; i++) { const t = q + rnd(-0.28, 0.28), v = rnd(240, 460); sparks.add(P.streak, x + c0 * 18, y + s0 * 18, 24, Math.cos(t) * v, Math.sin(t) * v, rnd(0, 30), rnd(0.08, 0.16), 1.4, 0, 0, 0, hue + (i & 1), 1.8, 1); }
        sparks.add(P.streak, x + c0 * 24, y + s0 * 24, 24, c0 * 0.01, s0 * 0.01, 0, 0.06, 4, 0, 26, 0, hue + 1, 2.2, 1); break;
      }
      case NEWS.burst: {
        const hue = this.hueOf(b), big = b % 4 === 3, who = b >> 2, side = this.sideOf(c), s = ROSTER[who].skills[b % 4]; let from: Unit | null = null; for (let i = 0; i < HEROES; i++) if (w.units[i].who === who) from = w.units[i];
        const way = from && len(x - from.x, y - from.y) > 30 ? Math.atan2(y - from.y, x - from.x) : NaN;
        if (from && this.bodies.due[from.id] > 0 && this.around(s)) { this.bodies.strike(from.id, from.face, true, big ? 1.5 : 1.1); this.lands(from.id, big ? 0.3 : 0.22, false); }
        if (d === FORM.bar) { this.strip(hue, x, y, a, e); sparks.sign(MARK.cut, FORM.bar, x, y, a, Math.max(9, s.aim === 'line' ? s.size : 9), e, hue, 1.3, 0.24); }
        else if (d === FORM.cone) { sparks.sign(MARK.wedge, FORM.cone, x, y, a, s.size, e, hue, 1, 0.26); sparks.light(x + Math.cos(e) * a * 0.5, y + Math.sin(e) * a * 0.5, 22, a * 1.4, hue, 1.6, 0.2); for (let i = 0; i < 12; i++) { const q = e + rnd(-1, 1) * s.size, v = rnd(0.9, 2) * a; sparks.add(i % 4 ? P.streak : P.shard, x + Math.cos(q) * a * 0.3, y + Math.sin(q) * a * 0.3, 6, Math.cos(q) * v, Math.sin(q) * v, rnd(20, 90), rnd(0.16, 0.3), rnd(1.2, 2.2), 0, i % 4 ? 0 : 6, 260, hue, 1.6, 1); } }
        else if (s.aim === 'dash') sparks.dust(x, y, 2, 0, 0, 0.4, 12, 40, 0.1, 0.3, 0.4);
        else sparks.blast(hue, x, y, a, big ? 1.5 : 0.85, side, way);
        if (big) { this.trauma.add(0.62 * near); this.darken(x, y, Math.max(90, a), 0.15, from?.id === this.me); stage.decal(x, y, a * 0.5, 0.12); this.surge(x, y, side, 0.85, a * 1.7, true); } else this.trauma.add((from?.id === this.me ? 0.24 : 0.14) * near);
        break;
      }
      case NEWS.shoot: if (b >= 0) sparks.light(x, y, 18, 90, this.hueOf(b), 1.2, 0.1); break;
      case NEWS.land: if (b >= 0) { if (d >= HEROES) sparks.hit(x, y, a, this.hueOf(b), 0.8, false); sparks.light(x, y, 18, 110, this.hueOf(b), 1.5, 0.16); } else if (b === -2) sparks.hit(x, y, a, HUE.foe, 0.6); break;
      case NEWS.strike: { const u = w.units[a], near_ = u.shot <= 0; this.bodies.strike(a, u.face, near_, near_ ? 1 : 0.7); if (near_) { const hue = this.hues[u.id], rush = u.who === WHO.null && u.away > 0; sparks.slash(x + Math.cos(u.face) * 7, y + Math.sin(u.face) * 7, u.face, rush ? 38 : Math.min(62, u.reach * 0.7 + 18), 0.46, (this.hand[a] *= -1), hue, 1.5, 0.17); } break; }
      case NEWS.kill: { sparks.blast(b >= 0 && b < HEROES ? this.hues[b] : HUE.foe, x, y, 62, 1.6); sparks.light(x, y, 30, 240, HUE.foe, 2.5, 0.4); stage.decal(x, y, 26, 0); this.trauma.add((a === this.me || b === this.me ? 0.55 : 0.3) * near); break; }
      case NEWS.fall: { const n = 6; for (let i = 0; i < n; i++) { const q = rnd(0, TAU); sparks.add(P.shard, x, y, 8, Math.cos(q) * rnd(30, 90), Math.sin(q) * rnd(30, 90), rnd(60, 160), rnd(0.3, 0.5), rnd(1.6, 2.6), 0, 5, 420, c === 0 ? HUE.analyticals : HUE.numerics, 0.7, 1); } sparks.dust(x, y, 6, 0, -8, 0.6, 12, 22, 0.07, 0.2, 0.4); break; }
      case NEWS.level: sparks.spring(HUE.analyticals + 1, x, y, 20, 14); sparks.add(P.ring, x, y, 0, 0, 0, 0, 0.45, 12, 90, 0, 0, HUE.analyticals + 1, 0.9, 0.8); break;
      case NEWS.lock: if (b === this.me) this.trauma.add(0.2); break;
      case NEWS.ruin: { sparks.blast(HUE.numerics, x, y, 130, 2); sparks.blast(HUE.clay, x, y, 90, 1.2); for (let i = 0; i < 10; i++) sparks.dust(x + rnd(-50, 50), y + rnd(-50, 40), rnd(4, 40), rnd(-22, 22), rnd(-26, 6), rnd(1, 2.2), 30, 26, 0.07, 0.4, 0.6); stage.decal(x, y, 88, 0.2); this.trauma.add(0.75 * Math.max(0.4, near)); this.surge(x, y, HUE.clay, 0.85, a * 1.7); break; }
      case NEWS.spring: sparks.spring(HUE.heal, x, y, ALTAR_R, 26); sparks.add(P.surge, x, y, 0, 0, 0, 0, 0.7, 14, 80, 0, 0, HUE.heal, 0.3, 0.8); break;
      case NEWS.drink: sparks.spring(HUE.heal, x, y, ALTAR_R, 40); sparks.add(P.ebb, x, y, 0, 0, 0, 0, 0.6, 70, -70, 0, 0, HUE.heal, 0.35, 0.9); sparks.light(x, y, 30, 220, HUE.heal, 2, 0.5); break;
      case NEWS.crack: this.trauma.add(0.25 * near); break;
      case NEWS.sink: for (let i = 0; i < 14; i++) { const q = rnd(0, TAU), s = rnd(0.2, 1) * a; sparks.dust(x + Math.cos(q) * s, y + Math.sin(q) * s, 2, Math.cos(q) * 20, Math.sin(q) * 20 - 6, rnd(0.7, 1.4), 18, 24, 0.09, 0.5, 0.45); } stage.decal(x, y, a * 0.75, 0.16); this.trauma.add(0.45 * near); break;
      case NEWS.block: sparks.hit(x, y, Math.random() * TAU, HUE.ally, 0.7); break;
      case NEWS.leap: sparks.dust(x, y, 2, 0, 0, 0.4, 12, 40, 0.1, 0.3, 0.4); break;
      case NEWS.wall: sparks.add(P.ring, x, y, 12, 0, 0, 0, 0.3, 12, 90, 0, 0, HUE.ally + 1, 1, 0.9); break;
      case NEWS.back: sparks.spring(this.hues[a], x, y, 22, 22); break;
      case NEWS.end: this.trauma.add(0.95); break;
    }
  }
  /** A long blow: sparks all along its line. */
  private strip(hue: number, x: number, y: number, half: number, turn_: number): void {
    const c = Math.cos(turn_), s = Math.sin(turn_); this.sparks.light(x, y, 24, half * 2.6, hue, 1.8, 0.26);
    for (let i = 0; i < 16; i++) { const q = rnd(-half, half), v = rnd(-90, 90); this.sparks.add(i % 3 ? P.streak : hue === HUE.agents ? P.point : P.shard, x + c * q, y + s * q, 2, -s * v, c * v, rnd(70, 190), rnd(0.2, 0.45), rnd(1.6, 3), 0, i % 3 ? 0 : 6, 380, hue, 1.4, 1); }
  }

  // ---- numbers -----------------------------------------------------------------------------

  /** Colour: 0 done by the player, 1 to the player, 2 healed, 3 between others. Several in a row become one. */
  private say(id: number, x: number, y: number, value: number, tone: number, way = 1): void {
    const q = this.number; if (tone === 3) return;
    for (let i = 0; i < NUMBERS; i++) { const o = i * 8; if (q[o + 4] > 0 && q[o] === id && q[o + 5] === tone && q[o + 6] < 0.34) { q[o + 3] += value; q[o + 4] = 0.8; return; } }
    const o = this.nextNumber * 8; this.nextNumber = (this.nextNumber + 1) % NUMBERS; q[o] = id; const px = x + way * rnd(30, 40); q[o + 7] = way; let py = y - 46;
    // Never on top of another number: it goes above.
    for (let again = 0; again < 4; again++) for (let i = 0; i < NUMBERS; i++) { const n = i * 8; if (q[n + 4] > 0 && n !== o && Math.abs(q[n + 1] - px) < 44 && Math.abs(q[n + 2] - py) < 19) py = q[n + 2] - 20; }
    q[o + 1] = px; q[o + 2] = py; q[o + 3] = value; q[o + 4] = 0.8; q[o + 5] = tone; q[o + 6] = 0;
  }
  private count(dt: number): void {
    const q = this.number, v = this.stage.view, s = this.width / v[2];
    for (let i = 0; i < NUMBERS; i++) {
      const o = i * 8; if (q[o + 4] <= 0) continue; q[o + 4] -= dt; q[o + 6] += dt; q[o + 2] -= dt * 30; q[o + 1] += q[o + 7] * dt * 22; if (q[o + 3] < 1) continue;
      const big = Math.min(1.7, 0.85 + q[o + 3] / 170), pop = 1 + 0.5 * Math.max(0, 1 - q[o + 6] * 9), size = 17 * this.scale * big * pop, a = Math.min(1, q[o + 4] * 4), tone = q[o + 5];
      this.digits(q[o + 3], (q[o + 1] - v[0]) * s, (q[o + 2] - v[1]) * s, size, tone === 0 ? 1 : tone === 1 ? 1 : 0.45, tone === 0 ? 0.88 : tone === 1 ? 0.3 : 1, tone === 0 ? 0.5 : tone === 1 ? 0.22 : 0.62, a, tone === 2);
    }
  }
  get sprites(): number { return this.pack.names.size; }
}

/** Heading of the bake for a way to look. */
const turn = (a: number): number => ((Math.round((a / TAU) * TURNS) % TURNS) + TURNS) % TURNS;
