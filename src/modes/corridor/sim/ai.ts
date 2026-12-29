import { ahead, ALTARS, CY, HEROES, homeX, MINION0, northOf, SIDE, southOf, STEP, STONE0, W } from './field';
import { ROSTER, WHO, type Skill } from './roster';
import { FORM, KIND, TRAIT, type Unit, type Zone } from './units';
import type { World } from './world';

/** What a computer player is about. Kept as a number so that a test, or the debug view, can ask. */
export const MOOD = { push: 0, fight: 1, retreat: 2, drink: 3, regroup: 4 } as const;

class Mind {
  mood = 0; moodT = 0;
  /** Enemy hero it has in mind, -1 none. */
  aim = -1;
  /** Where it wants to be. */
  gx = 0; gy = 0;
  /** Until the next thought, until it may use another skill, until the next step to the side. */
  wait = 0; rest = 0; sway = 1; swayT = 0;
  /** Way out of harm, as long as it lasts. */
  dx = 0; dy = 0; dodge = 0;
  /** Which places and shots of the other side it has noticed: 1 seen, 2 missed. */
  readonly saw = new Uint8Array(96); readonly heard = new Uint8Array(96);
  readonly age = new Float32Array(96);
  /** Where it stood a while ago, to find out that it is caught somewhere. */
  ox = 0; oy = 0; oT = 0; loose = 0;
  cardT = 0;
}

/**
 * The computer players. They see what a player of their side sees, think five times a second, notice a mark on the ground only
 * after a moment and sometimes not at all, and give their hero the same orders that a player gives.
 */
export class Minds {
  readonly minds: Mind[] = Array.from({ length: HEROES }, () => new Mind());
  /** How many times one of them had to free itself. */
  stuck = 0;
  /** Enemy hero that a side goes for together. */
  private readonly focus = new Int32Array([-1, -1]);
  private readonly focusT = new Float32Array(2);
  /** How far the small ones of each side have come, as progress towards the other core. */
  private readonly line = new Float32Array(2);
  private tick = 0;

  /** `human`: who is steered by the player, -1 nobody. `wits` from 0 to 1 for each side. */
  constructor(private readonly w: World, readonly human: number, private readonly wits: readonly [number, number]) {
    for (let i = 0; i < HEROES; i++) this.minds[i].wait = i * 0.031;
  }

  step(): void {
    const { w } = this;
    if (w.winner >= 0) return;
    if (this.tick++ % 12 === 0) { this.survey(0); this.survey(1); }
    for (let i = 0; i < HEROES; i++) if (i !== this.human) this.one(w.units[i], this.minds[i]);
  }

  private survey(team: number): void {
    const { w } = this, b = MINION0 + team * 8;
    let far = 0;
    for (let i = b; i < b + 8; i++) { const u = w.units[i]; if (u.live) far = Math.max(far, prog(u.x, team)); }
    this.line[team] = far;
    // The whole side goes for whoever is weakest and near enough to most.
    if ((this.focusT[team] -= 0.2) <= 0) {
      this.focusT[team] = 1.2; let best = -1, value = 0;
      for (let i = 0; i < HEROES; i++) {
        const p = w.units[i]; if (p.team === team || !w.shown(p, team)) continue;
        let v = 1.4 - p.hp / p.max; for (let j = 0; j < HEROES; j++) { const u = w.units[j]; if (u.team === team && u.live && Math.hypot(u.x - p.x, u.y - p.y) < 330) v += 0.5; }
        if (v > value) { value = v; best = i; }
      }
      this.focus[team] = best;
    }
  }

  private one(h: Unit, m: Mind): void {
    const { w } = this;
    if (h.offers > 0) { if ((m.cardT += STEP) > 0.8) { m.cardT = 0; w.choose(h, Math.floor(w.roll() * h.offers)); } }
    if (!h.live) { h.mx = h.my = 0; m.mood = MOOD.push; m.dodge = 0; m.oT = 0; return; }
    this.notice(h, m);
    if ((m.wait -= STEP) <= 0) { m.wait = 0.17 + 0.06 * w.roll(); this.think(h, m); }
    this.steer(h, m);
  }

  // ---- seeing what is about to happen ------------------------------------------------------

  private notice(h: Unit, m: Mind): void {
    const { w } = this, wit = this.wits[h.team], late = 0.34 - 0.2 * wit;
    if (m.dodge > 0) m.dodge -= STEP;
    const { zones, shots } = w;
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i]; if (!z.live || z.fx.team === h.team || z.trait === TRAIT.wall || z.trait === TRAIT.post || z.trait === TRAIT.dome) continue;
      const warned = z.first - z.delay;
      if (z.delay > 0 && warned < STEP * 1.5) m.saw[i] = w.roll() < 0.5 + 0.45 * wit ? 1 : 2;
      if (!z.open && h.team !== z.fx.team) continue;
      const lasts = z.fired && z.life > 0.4;
      if (!(z.delay > 0 && m.saw[i] === 1 && warned > late) && !lasts) continue;
      if (!w.inside(z, h.x, h.y, h.r + 10)) continue;
      // Not worth it for a scratch while chasing, but always for what stuns.
      this.leave(h, m, z);
    }
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i]; if (!s.live || s.to >= 0 || s.fx.team === h.team) continue;
      if (s.age < STEP * 1.5) m.heard[i] = w.roll() < 0.3 + 0.5 * wit ? 1 : 2;
      if (m.heard[i] !== 1 || s.age < late * 0.7) continue;
      const v = Math.hypot(s.vx, s.vy), ux = s.vx / v, uy = s.vy / v, dx = h.x - s.x, dy = h.y - s.y, along = dx * ux + dy * uy, side = dx * -uy + dy * ux;
      if (along < 0 || along > v * 0.6 || Math.abs(side) > s.r + h.r + 8) continue;
      const k = side >= 0 ? 1 : -1; m.dx = -uy * k; m.dy = ux * k; m.dodge = 0.16; this.wall(h, m);
    }
  }
  private leave(h: Unit, m: Mind, z: Zone): void {
    let ax = h.x - z.x, ay = h.y - z.y; const d = Math.hypot(ax, ay) || 1;
    if (z.form === FORM.bar || z.form === FORM.cone) {
      const c = Math.cos(z.turn), s = Math.sin(z.turn), side = -ax * s + ay * c, k = side >= 0 ? 1 : -1, square = z.form === FORM.bar && z.r2 > z.r * 0.8;
      if (!square) { ax = -s * k; ay = c * k; } else { ax /= d; ay /= d; }
    } else if (z.form === FORM.ring && z.r2 > 40 && d < (z.r + z.r2) / 2) { ax = -ax / d; ay = -ay / d; } else { ax /= d; ay /= d; }
    m.dx = ax; m.dy = ay; m.dodge = 0.12; this.wall(h, m);
    // Whoever has a leap to save itself uses it when walking is too slow.
    const need = z.r + h.r - d;
    if (z.delay > 0 && z.fx.skill % 4 === 3 && need > h.speed * z.delay) this.flee(h, h.x + m.dx * 200, h.y + m.dy * 200);
  }
  /** Does not dodge into the rock: slides along it. */
  private wall(h: Unit, m: Mind): void {
    const n = northOf(h.x) + h.r + 14, s = southOf(h.x) - h.r - 14;
    if ((h.y < n && m.dy < 0) || (h.y > s && m.dy > 0)) { m.dx = m.dx >= 0 ? 1 : -1; m.dy *= -0.3; }
  }
  private flee(h: Unit, x: number, y: number): boolean {
    const { w } = this;
    if (h.next >= 0 || h.slot >= 0) return false;
    if (h.who === WHO.lin && w.ready(h, 2)) { w.ask(h, 2, x, y); return true; }
    if (h.who === WHO.lurker && w.ready(h, 1)) { w.ask(h, 1, x, y); return true; }
    if (h.who === WHO.null && h.c > 0) { w.ask(h, 1, x, y); return true; }
    if (h.who === WHO.null && w.ready(h, 0)) { w.ask(h, 0, x, y); return true; }
    if (h.who === WHO.pinn && w.ready(h, 2)) { w.ask(h, 2, x, y); return true; }
    if (h.who === WHO.zhou && w.ready(h, 2)) { w.ask(h, 2, x, y); return true; }
    return false;
  }

  // ---- making up its mind ------------------------------------------------------------------

  private think(h: Unit, m: Mind): void {
    const { w } = this, { units } = w, t = h.team, hero = ROSTER[h.who], life = (h.hp + h.shield * 0.6) / h.max, tank = hero.role === 'vanguard', close = h.shot <= 0;
    m.moodT += 0.2;
    // How things stand around it.
    let mine = weight(h), theirs = 0, near: Unit | null = null, nearD = Infinity, mates = 0;
    for (let i = 0; i < HEROES; i++) {
      const p = units[i]; if (!p.live || p === h) continue;
      const d = Math.hypot(p.x - h.x, p.y - h.y);
      if (p.team === t) { if (d < 400) { mine += weight(p); mates++; } continue; }
      if (!w.shown(p, t)) continue;
      if (d < 420) theirs += weight(p);
      if (d < nearD) { nearD = d; near = p; }
    }
    const tower = w.under(h.x, h.y, t, 24), locked = tower >= 0 && units[tower].lock === h.id;
    const low = tank ? 0.24 : close ? 0.27 : 0.3, outdone = theirs > mine * 1.55 && theirs > 0;
    // ---- which mood
    if (m.mood === MOOD.retreat || m.mood === MOOD.drink) {
      const well = life > (w.t > 420 ? 0.55 : 0.72) || (life > 0.5 && !outdone && m.moodT > 9);
      if (well) this.turn(m, MOOD.push);
    } else if (life < low || (outdone && life < 0.62)) this.turn(m, MOOD.retreat);
    if (m.mood === MOOD.regroup && (mates > 0 || m.moodT > 6)) this.turn(m, MOOD.push);
    if (m.mood === MOOD.push || m.mood === MOOD.fight || m.mood === MOOD.regroup) {
      if (outdone && mates === 0 && this.alive(t) > 1) this.turn(m, MOOD.regroup);
    }
    // Wells: whoever needs one, and is nearer to it than everybody of the other side.
    const need = life < 0.72 || h.energy < 30;
    if (m.mood !== MOOD.drink && need) {
      for (let i = 0; i < 2; i++) {
        const a = ALTARS[i], d = Math.hypot(a.x - h.x, a.y - h.y); if (w.spring[i] > d / h.speed + 0.8 || d > 520 || w.under(a.x, a.y, t) >= 0) continue;
        let ok = true;
        for (let j = 0; j < HEROES; j++) { const p = units[j]; if (p === h || !p.live) continue; const e = Math.hypot(a.x - p.x, a.y - p.y); if (p.team === t ? e < d && p.hp / p.max < life : w.shown(p, t) && e < d * (life < 0.4 ? 1.35 : 0.95)) ok = false; }
        if (ok) { this.turn(m, MOOD.drink); m.gx = a.x; m.gy = a.y; break; }
      }
    }
    if (m.mood === MOOD.drink) { const i = m.gy < CY ? 0 : 1; if (w.spring[i] > 6 || m.moodT > 7) this.turn(m, life < low + 0.1 ? MOOD.retreat : MOOD.push); }

    // ---- whom to go for
    const dive = this.mayDive(h, life);
    let aim: Unit | null = null, best = -Infinity;
    for (let i = 0; i < HEROES; i++) {
      const p = units[i]; if (p.team === t || !w.shown(p, t)) continue;
      const d = Math.hypot(p.x - h.x, p.y - h.y); if (d > 520) continue;
      // Nobody is followed into the reach of a tower.
      const cover = w.under(p.x, p.y, t) >= 0, safe = !cover || dive || (!close && d < h.reach + 20 && tower < 0);
      const v = 1.6 - d / 300 + (1 - p.hp / p.max) * 1.3 + (i === this.focus[t] ? 0.5 : 0) + (i === m.aim ? 0.25 : 0) - (safe ? 0 : 3) - p.armor / 200;
      if (v > best) { best = v; aim = p; }
    }
    if (best < -0.6) aim = null;
    m.aim = aim ? aim.id : -1;
    if (m.mood === MOOD.push && aim && !outdone) this.turn(m, MOOD.fight);
    if (m.mood === MOOD.fight && !aim) this.turn(m, MOOD.push);

    // ---- where to go
    const f = ahead(t);
    if (m.mood === MOOD.retreat) {
      // Back to the walls. Only those who are in a bad way go all the way home.
      const wallAt = w.front(t), home = life < 0.42 || (near !== null && nearD < 260 && Math.abs(wallAt.x - h.x) < 120);
      m.gx = home ? homeX(t) : wallAt.x - f * 90; m.gy = CY + (h.id % SIDE - 1) * 40;
      if (near && nearD < 230 && life < 0.4) this.flee(h, h.x - f * 200, h.y);
    } else if (m.mood === MOOD.regroup) { const wallAt = w.front(t); m.gx = wallAt.x + f * 20; m.gy = CY + (h.id % SIDE - 1) * 50; } else if (m.mood !== MOOD.drink) this.stand(h, m, aim, dive);

    // Out of the tower's reach as soon as it looks this way, or when nobody stands in front any more.
    m.loose = Math.max(0, m.loose - 0.2);
    if (tower >= 0 && m.mood !== MOOD.drink && (locked || !dive) && !(aim && aim.hp < h.hit * 1.6 && life > 0.5)) { const s = units[tower]; m.gx = s.x - f * (s.reach + 70); m.gy = h.y + (h.y < s.y ? -20 : 20); if (locked) m.loose = 0.5; }

    // ---- plain attacks
    h.want = -1; h.free = true;
    if (aim && m.mood !== MOOD.retreat && (tower < 0 || dive === 2)) h.want = aim.id;
    else if (aim && m.mood === MOOD.retreat && nearD < h.reach && tower < 0) h.want = near ? near.id : -1;

    if (h.slot < 0 && h.next < 0 && h.mute <= 0 && (m.rest -= 0.2) <= 0 && this.use(h, m, aim, near, nearD, life, theirs / Math.max(0.1, mine), tower, dive)) m.rest = 0.12 + 0.3 * w.roll() + 0.3 * (1 - this.wits[t]);
  }
  private turn(m: Mind, mood: number): void { if (m.mood !== mood) { m.mood = mood; m.moodT = 0; } }
  private alive(team: number): number { let n = 0; for (let i = 0; i < HEROES; i++) if (this.w.units[i].team === team && this.w.units[i].live) n++; return n; }

  /** 0: keep out of the enemy tower's reach. 1: small ones stand in front, the walls may be struck. 2: heroes there may be struck as well. */
  private mayDive(h: Unit, life: number): number {
    const { w } = this, s = w.front(1 - h.team);
    let shields = 0; const b = MINION0 + h.team * 8;
    for (let i = b; i < b + 8; i++) { const u = w.units[i]; if (u.live && (u.x - s.x) ** 2 + (u.y - s.y) ** 2 < (s.reach + 10) ** 2) shields++; }
    const their = this.alive(1 - h.team), our = this.alive(h.team);
    if (shields >= 2 && life > 0.42) return life > 0.6 && our > their ? 2 : 1;
    // Late, or with nobody left to defend, a side takes its chance.
    if (their === 0 && life > 0.45 && shields >= 1) return 1;
    return 0;
  }

  /** The place for its kind in this fight, or behind its own small ones. */
  private stand(h: Unit, m: Mind, aim: Unit | null, dive: number): void {
    const { w } = this, t = h.team, f = ahead(t), hero = ROSTER[h.who], close = h.shot <= 0, foeWall = w.front(1 - t), lane = (h.id % SIDE) - 1;
    const line = this.line[t], rim = prog(foeWall.x, t) - foeWall.reach - 34;
    if (aim) {
      const d = Math.hypot(aim.x - h.x, aim.y - h.y) || 1, ux = (h.x - aim.x) / d, uy = (h.y - aim.y) / d;
      // By hand: right up to it. From afar: at the edge of the reach, and back when somebody comes close.
      const chase = aim.hp < aim.max * 0.42;
      let keep = close ? h.r + aim.r + 4 : h.reach * (chase ? 0.62 : 0.88) + aim.r;
      if (hero.role === 'support') keep += 14;
      m.gx = aim.x + ux * keep; m.gy = aim.y + uy * keep;
      if (!close && !chase) { m.gx -= f * 14; if (d < keep - 40) { m.gx = h.x - f * 90; m.gy = h.y + uy * 40; } m.gy += lane * 16; }
      // Vanguards stand between the other side and whoever is behind them.
      if (hero.role === 'vanguard') for (let i = 0; i < HEROES; i++) { const u = w.units[i]; if (u.team === t && u !== h && u.live && u.shot > 0 && u.calm < 1.2 && u.foe >= 0 && Math.hypot(u.x - h.x, u.y - h.y) < 260) { const p = w.units[u.foe]; if (w.shown(p, t) && Math.hypot(p.x - u.x, p.y - u.y) < 200) { m.gx = p.x + (u.x - p.x) * 0.2; m.gy = p.y + (u.y - p.y) * 0.2; } } }
    } else {
      // Nobody to fight: with the wave, some of it in front.
      const behind = hero.role === 'vanguard' ? -18 : close ? 6 : 70;
      let p = Math.max(line - behind, prog(w.front(t).x, t) + 40);
      // Whoever is more on the field takes the ground, so that the next wave gets through.
      const edge = this.alive(t) - this.alive(1 - t);
      if (edge > 0) p = Math.max(p, Math.min(rim - behind * 0.5, W / 2 + 90 + edge * 90 - behind)); else if (edge === 0 && line < W / 2 - 150) p = Math.max(p, W / 2 - 120 - behind);
      if (dive) { const reach = close ? foeWall.r + h.r + 4 : h.reach + foeWall.r - 8; p = Math.max(p, prog(foeWall.x, t) - reach); if (close) p = Math.min(p, prog(foeWall.x, t) - reach); }
      m.gx = at(p, t); m.gy = CY + lane * 62 + (dive && close ? (foeWall.y - CY) * 0.9 : 0);
    }
    if (!dive) { const p = prog(m.gx, t); if (p > rim) m.gx = at(rim, t); }
  }

  // ---- skills ------------------------------------------------------------------------------

  private use(h: Unit, m: Mind, aim: Unit | null, near: Unit | null, nearD: number, life: number, odds: number, tower: number, dive: number): boolean {
    const { w } = this, k = ROSTER[h.who].skills, calm = m.mood === MOOD.retreat || m.mood === MOOD.drink;
    // A checkpoint is taken back when it has paid off.
    if (h.who === WHO.null && h.c > 0) { if (h.d > h.max * 0.26 || (h.c < 0.5 && h.d > h.max * 0.1)) { w.ask(h, 1, h.x, h.y); return true; } }
    // Under a tower nobody draws its eye for nothing.
    const hush = tower >= 0 && dive < 2;
    for (let slot = 3; slot >= 0; slot--) {
      const s = k[slot];
      if (!w.ready(h, slot) || (h.who === WHO.null && slot === 1 && h.c > 0)) continue;
      if (slot < 3 && h.energy - s.cost < (h.level >= 3 && h.cd[3] < 4 ? 22 : 0) && !(aim && aim.hp < aim.max * 0.3) && !calm) continue;
      if (this.pay(h, slot, s, aim, near, nearD, life, odds, hush, calm)) return true;
    }
    return false;
  }
  private pay(h: Unit, slot: number, s: Skill, aim: Unit | null, near: Unit | null, nearD: number, life: number, odds: number, hush: boolean, calm: boolean): boolean {
    const { w } = this, { units } = w, big = slot === 3, d = aim ? Math.hypot(aim.x - h.x, aim.y - h.y) : Infinity;
    switch (s.use) {
      case 'line': case 'cone': {
        if (hush) return false;
        const p = calm ? near : aim, e = calm ? nearD : d; if (p && e < s.range * 0.94 && (!big || this.worth(h, p, 260))) return this.go(h, slot, p, s.wind + s.delay + (s.speed > 0 ? e / s.speed : 0));
        // Onto the small ones when there is plenty.
        if (!big && !calm && h.energy > 72 && !aim) return this.sweep(h, slot, s);
        return false;
      }
      case 'area':
        if (hush) return false;
        if (aim && d < s.range + s.size * 0.5 && !calm && (!big || this.worth(h, aim, s.size * 1.1))) return this.go(h, slot, aim, s.wind + s.delay);
        if (calm && near && nearD < 210 && !big) return this.go(h, slot, near, s.wind + s.delay);
        if (!big && !calm && h.energy > 78 && !aim) return this.sweep(h, slot, s);
        return false;
      case 'around': return !hush && aim !== null && this.count(h.team, h.x, h.y, s.size * 0.86) >= (aim.hp < aim.max * 0.5 || life < 0.5 ? 1 : 2) && (w.ask(h, slot, aim.x, aim.y), true);
      case 'engage': {
        if (!aim || calm || hush || odds > 1.25 || life < 0.4) return false;
        if (w.under(aim.x, aim.y, h.team, 20) >= 0) return false;
        if (h.who === WHO.null) { if (big) return d < s.range + 60 && this.worth(h, aim, s.size) && this.go(h, slot, aim, 0.3); return d > 70 && d < s.range + 90 && this.go(h, slot, aim, 0.1); }
        if (h.who === WHO.lurker) return d < s.range && (aim.hp < aim.max * 0.55 || this.count(h.team, aim.x, aim.y, s.size) > 1) && this.go(h, slot, aim, 0.3);
        if (h.who === WHO.zhou && slot === 0) return d > 110 && d < s.range * 0.95 && this.go(h, slot, aim, s.wind + d / s.speed);
        return d > 80 && d < s.range + s.size && this.go(h, slot, aim, 0.3);
      }
      case 'escape':
        if (h.who === WHO.null) return !calm && aim !== null && d < 170 && life < 0.85 && (w.ask(h, slot, h.x, h.y), true);
        if (h.who === WHO.lin) return near !== null && nearD < 120 && (w.ask(h, slot, h.x - (near.x - h.x), h.y - (near.y - h.y) * 0.6), true);
        return near !== null && !hush && ((nearD < 60 && this.count(h.team, h.x, h.y, 90) > 1) || (calm && nearD < 160)) && (w.ask(h, slot, near.x, near.y), true);
      case 'guard':
        if (h.who === WHO.pinn && !big) { for (let i = 0; i < HEROES; i++) { const u = units[i]; if (u.team === h.team && u.live && u.calm < 0.7 && u.hp < u.max * 0.75 && Math.hypot(u.x - h.x, u.y - h.y) < s.range) return w.ask(h, slot, u.x, u.y), true; } return false; }
        if (big) return near !== null && nearD < 240 && this.hurtFriends(h, 230, 0.7) >= 2 && (w.ask(h, slot, h.x, h.y), true);
        return near !== null && nearD < 190 && h.calm < 1 && (w.ask(h, slot, h.x, h.y), true);
      case 'mend': {
        let u: Unit | null = null, low = 0.76;
        for (let i = 0; i < HEROES; i++) { const p = units[i]; if (p.team === h.team && p.live && Math.hypot(p.x - h.x, p.y - h.y) < s.range + 40 && p.hp / p.max < low) { low = p.hp / p.max; u = p; } }
        return u !== null && (w.ask(h, slot, u.x, u.y), true);
      }
      case 'boost': return aim !== null && !calm && !hush && d < h.reach + 20 && (w.ask(h, slot, aim.x, aim.y), true);
      case 'field':
        if (h.who === WHO.mist) { if (calm && near && nearD < 200) return w.ask(h, slot, h.x, h.y), true; return !hush && aim !== null && d < 230 && this.count(h.team, aim.x, aim.y, 120) + (life < 0.6 ? 1 : 0) > 1 && this.go(h, slot, aim, 0.1); }
        if (h.who === WHO.eos) { const p = calm ? near : aim, e = calm ? nearD : d; return p !== null && e > 90 && e < 280 && (calm || p.shot <= 0 || p.slot >= 0) && (w.ask(h, slot, h.x + (p.x - h.x) * 0.55, h.y + (p.y - h.y) * 0.55), true); }
        if (h.who === WHO.lurker) { const p = near; return p !== null && nearD < 260 && (w.ask(h, slot, h.x + (p.x - h.x) * 0.6, h.y + (p.y - h.y) * 0.6), true); }
        if (h.who === WHO.tide) { const p = calm ? null : aim; if (calm && near && nearD < 260) return w.ask(h, slot, h.x - ahead(h.team) * 200, h.y), true; return p !== null && d > 100 && d < 250 && this.go(h, slot, p, 0.1); }
        return !hush && !calm && aim !== null && d < s.range && this.go(h, slot, aim, 0.3);
      case 'rescue': return this.hurtFriends(h, 2000, 0.3) >= 1 && (w.ask(h, slot, h.x, h.y), true);
    }
    return false;
  }
  private go(h: Unit, slot: number, p: Unit, time: number): boolean { this.lead(h, p, time); this.w.ask(h, slot, this.lx, this.ly); return true; }
  /** Whether the big one pays: two within `r` of the target, or a target that will not get away. */
  private worth(h: Unit, p: Unit, r: number): boolean { return p.hp < p.max * 0.5 || this.count(h.team, p.x, p.y, r) >= 2 || (h.level > 7 && p.hp < p.max * 0.75); }
  private count(team: number, x: number, y: number, r: number): number { let n = 0; for (let i = 0; i < HEROES; i++) { const p = this.w.units[i]; if (p.team !== team && this.w.shown(p, team) && (p.x - x) ** 2 + (p.y - y) ** 2 < r * r) n++; } return n; }
  /** Friends in a fight with less than this share left. */
  private hurtFriends(h: Unit, r: number, share: number): number { let n = 0; for (let i = 0; i < HEROES; i++) { const p = this.w.units[i]; if (p.team === h.team && p.live && p.calm < 1.2 && p.hp < p.max * share && Math.hypot(p.x - h.x, p.y - h.y) < r) n++; } return n; }
  private sweep(h: Unit, slot: number, s: Skill): boolean {
    const { w } = this, b = MINION0 + (1 - h.team) * 8; let best = -1, most = 1;
    for (let i = b; i < b + 8; i++) { const p = w.units[i]; if (!p.live || Math.hypot(p.x - h.x, p.y - h.y) > s.range) continue; let n = 0; for (let j = b; j < b + 8; j++) { const q = w.units[j]; if (q.live && Math.hypot(p.x - q.x, p.y - q.y) < 60) n++; } if (n > most) { most = n; best = i; } }
    if (best < 0) return false;
    w.ask(h, slot, w.units[best].x, w.units[best].y); return true;
  }

  private lx = 0; private ly = 0;
  /** Where somebody will be in a moment, more or less. */
  private lead(h: Unit, p: Unit, time: number): void {
    const { w } = this, wit = this.wits[h.team], k = Math.min(0.8, time) * (0.35 + 0.5 * wit) / STEP, off = 12 + 42 * (1 - wit);
    this.lx = p.x + (p.x - p.px) * k + (w.roll() - 0.5) * off; this.ly = p.y + (p.y - p.py) * k + (w.roll() - 0.5) * off;
  }

  // ---- walking -----------------------------------------------------------------------------

  private steer(h: Unit, m: Mind): void {
    const { w } = this, { units } = w;
    if (m.dodge > 0) { h.mx = m.dx; h.my = m.dy; return; }
    let dx = m.gx - h.x, dy = m.gy - h.y; const d = Math.hypot(dx, dy);
    let gain = Math.min(1, d / 26); if (d < 9) gain = 0;
    if (d > 0.1) { dx /= d; dy /= d; }
    dx *= gain; dy *= gain;
    // In a fight nobody stands still.
    if (m.mood === MOOD.fight && h.shot > 0 && m.aim >= 0 && d < 60) {
      if ((m.swayT -= STEP) <= 0) { m.swayT = 0.45 + 0.7 * w.roll(); m.sway = w.roll() < 0.5 ? -1 : 1; }
      const p = units[m.aim], e = Math.hypot(p.x - h.x, p.y - h.y) || 1; dx += (-(p.y - h.y) / e) * m.sway * 0.62; dy += ((p.x - h.x) / e) * m.sway * 0.62;
    }
    // Room for friends.
    for (let i = h.team * SIDE; i < h.team * SIDE + SIDE; i++) {
      const u = units[i]; if (u === h || !u.live) continue;
      const ex = h.x - u.x, ey = h.y - u.y, e = Math.hypot(ex, ey); if (e > 54) continue;
      const k = (1 - e / 54) * 0.8; dx += (e > 0.1 ? ex / e : 0) * k; dy += (e > 0.1 ? ey / e : h.id > u.id ? 1 : -1) * k;
    }
    // Around walls.
    for (let i = STONE0; i < units.length; i++) {
      const s = units[i]; if (!s.live) continue;
      const ex = s.x - h.x, ey = s.y - h.y, e = Math.hypot(ex, ey), room = s.r + h.r + 22; if (e > room || ex * dx + ey * dy <= 0) continue;
      const side = -ey * dx + ex * dy >= 0 ? 1 : -1, k = 1 - Math.max(0, e - s.r - h.r) / 22; dx += (-ey / e) * side * k * 1.4; dy += (ex / e) * side * k * 1.4;
    }
    // Off the rock.
    const n = northOf(h.x) + h.r, s = southOf(h.x) - h.r; if (h.y < n + 16 && dy < 0 && m.mood !== MOOD.drink) dy *= 0.3; if (h.y > s - 16 && dy > 0 && m.mood !== MOOD.drink) dy *= 0.3;
    // Caught somewhere: a few steps to the side.
    if ((m.oT += STEP) > 1.6) { if (d > 90 && Math.hypot(h.x - m.ox, h.y - m.oy) < 14 && !w.unable(h) && h.root <= 0 && h.swing <= 0 && m.mood !== MOOD.fight) { this.stuck++; m.dx = -dy; m.dy = dx; if (h.y > CY) { m.dy = -Math.abs(m.dy) - 0.4; } else m.dy = Math.abs(m.dy) + 0.4; m.dodge = 0.5; } m.ox = h.x; m.oy = h.y; m.oT = 0; }
    const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    h.mx = dx; h.my = dy;
  }
}

const weight = (u: Unit): number => (0.35 + 0.65 * (u.hp / u.max)) * (1 + 0.09 * u.level) * (u.kind === KIND.hero ? 1 : 0.1);
/** How far a place lies ahead, from the own edge. */
const prog = (x: number, team: number): number => (team === 0 ? x : W - x);
const at = (p: number, team: number): number => (team === 0 ? p : W - p);
