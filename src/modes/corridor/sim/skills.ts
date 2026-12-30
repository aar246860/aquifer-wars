import { HEROES, STEP, len } from './field';
import { ROSTER, WHO } from './roster';
import { FORM, KIND, TRAIT, type Fx, type Unit } from './units';
import type { World } from './world';

/**
 * What the ten heroes can do. Numbers that the computer players and the pictures need as well are in roster.ts; what is written
 * here is what makes each skill its own. A hero's own card for a skill is `card(h, slot)`.
 */

const card = (h: Unit, slot: number): boolean => h.cards[slot] > 0;
const angle = (h: Unit): number => Math.atan2(h.ay - h.y, h.ax - h.x);
/** Cards that reach farther or cover more: share of the range, share of the size. */
const GAIN: Partial<Record<number, readonly [number, number]>> = {
  [WHO.eos * 4 + 2]: [1, 1.32], [WHO.zhou * 4]: [1.25, 1], [WHO.zhou * 4 + 3]: [1, 1.25], [WHO.mist * 4]: [1, 1.75], [WHO.lin * 4]: [1.15, 1], [WHO.lurker * 4 + 2]: [1, 1.6], [WHO.tide * 4 + 3]: [1, 1.25],
};
export const rangeOf = (h: Unit, slot: number): number => ROSTER[h.who].skills[slot].range * (card(h, slot) ? (GAIN[h.who * 4 + slot]?.[0] ?? 1) : 1);
export const sizeOf = (h: Unit, slot: number): number => ROSTER[h.who].skills[slot].size * (card(h, slot) ? (GAIN[h.who * 4 + slot]?.[1] ?? 1) : 1);
/** What happens later, see `follow`. */
const LATER = { lag: 0, rush: 1, echo: 2, guard: 3, repay: 4 } as const;

/** The preparation is over: the skill happens. */
export function fire(w: World, h: Unit, slot: number): void {
  const k = ROSTER[h.who].skills[slot], id = h.who * 4 + slot, f = w.fx.clear(h, id), a = angle(h), x = h.x + Math.cos(a) * 16, y = h.y + Math.sin(a) * 16, more = card(h, slot), range = rangeOf(h, slot), size = sizeOf(h, slot);
  f.damage = k.damage * h.power;
  switch (id) {
    // ---- Eos: what is proven does not move
    case WHO.eos * 4: f.stop = 0.05; w.shoot(x, y, a, k.speed, k.range, k.size, more ? 9 : 1, more ? 0.9 : 0.65); break;
    case WHO.eos * 4 + 1: {
      f.slow = 0.45; f.slowT = 0.8; if (more) f.root = 0.7;
      const z = w.place(FORM.bar, h.ax, h.ay, k.size, k.delay, more ? 4 : 3); z.r2 = 10; z.turn = a + Math.PI / 2; z.trait = TRAIT.wall; break;
    }
    case WHO.eos * 4 + 2: f.root = 1.1; f.stop = 0.05; w.place(FORM.circle, h.ax, h.ay, size, k.delay); break;
    case WHO.eos * 4 + 3:
      f.stun = 1.35; f.stop = 0.09; w.place(FORM.circle, h.ax, h.ay, k.size, k.delay);
      if (more) { f.clear(h, id); f.slow = 0.4; f.slowT = 0.3; w.place(FORM.circle, h.ax, h.ay, k.size, k.delay + 0.02, 3, 0.2); }
      break;
    // ---- Korr: takes hold and does not let go
    case WHO.zhou * 4: f.stun = 0.3; f.stop = 0.06; f.push = -(range + 60); w.shoot(x, y, a, k.speed, range, k.size); break;
    case WHO.zhou * 4 + 1: h.tough = 3; h.toughBy = 0.38; h.b = 3; h.c = 0; if (more) w.give(h, h.max * 0.14, 3); w.later(3, h, LATER.guard); break;
    case WHO.zhou * 4 + 2: {
      f.push = 74; f.stop = 0.05; if (more) f.stun = 0.45;
      leap(w, h, a, k.range, 0.3); const z = w.place(FORM.circle, h.x, h.y, k.size + 12, 0, 0.3); z.tied = true; break;
    }
    case WHO.zhou * 4 + 3: {
      f.air = 0.95; f.stop = 0.1; const r = size; w.place(FORM.circle, h.x, h.y, r, k.delay);
      f.clear(h, id); f.slow = 0.35; f.slowT = 0.3; w.place(FORM.circle, h.x, h.y, r, k.delay + 0.02, 2.4, 0.2); break;
    }
    // ---- Null: the shortest way
    case WHO.null * 4: { f.stop = 0.05; leap(w, h, a, Math.min(k.range, Math.max(60, len(h.ax - h.x, h.ay - h.y))), 0.16); const z = w.place(FORM.circle, h.x, h.y, k.size + 14, 0, 0.17); z.tied = true; h.e = 3; break; }
    case WHO.null * 4 + 1:
      if (h.c > 0) {
        if (more) { f.stop = 0.04; w.place(FORM.circle, h.x, h.y, k.size, 0); w.place(FORM.circle, h.a, h.b, k.size, 0.05); }
        h.x = h.px = h.a; h.y = h.py = h.b; h.push = 0; h.dash = false; h.c = 0; w.heal(h, h.d * 0.42 + 20 * h.power, h); w.news.add(18, h.x, h.y, h.id);
      } else { h.a = h.x; h.b = h.y; h.c = 4; h.d = 0; h.haste = 1.6; h.hasteBy = 0.28; }
      break;
    case WHO.null * 4 + 2: { f.mute = 1.2; f.stop = 0.05; if (more) { f.slow = 0.4; f.slowT = 1.5; } const z = w.place(FORM.cone, h.x, h.y, k.range, k.delay); z.r2 = k.size; z.turn = a; break; }
    case WHO.null * 4 + 3: {
      const n = more ? 9 : 7; h.away = 0.25 + n * 0.16; h.x = h.px = h.ax; h.y = h.py = h.ay; h.push = 0;
      for (let i = 0; i < n; i++) w.later(0.25 + i * 0.16, h, LATER.rush, h.ax, h.ay, i); break;
    }
    // ---- The Gray Mist: never one number
    case WHO.mist * 4: { const n = more ? 5 : 3; f.stop = 0.05; for (let i = 0; i < n; i++) w.shoot(x, y, a + (i - (n - 1) / 2) * 0.15, k.speed, k.range, 9, 1, 0.7); break; }
    case WHO.mist * 4 + 1: { f.damage = 0; f.slow = 0.28; f.slowT = 0.35; if (more) f.heal = 5 * h.power; const z = w.place(FORM.circle, h.ax, h.ay, k.size, k.delay, 3.6, 0.2); z.trait = TRAIT.fog; break; }
    case WHO.mist * 4 + 2: f.stop = 0.05; if (more) f.air = 0.65; else f.push = 96; w.place(FORM.circle, h.ax, h.ay, k.size, k.delay); break;
    case WHO.mist * 4 + 3:
      // Three rings, one after the other: whoever knows the well stands where the last one was.
      f.stop = 0.05; for (let i = 0; i < 3; i++) { f.slow = 0.35; f.slowT = 0.9; f.push = more ? -70 : 0; const z = w.place(FORM.ring, h.ax, h.ay, (k.size * (i + 1)) / 3, k.delay + i * 0.62); z.r2 = (k.size * i) / 3; } break;
    // ---- Lin Che: the reading first
    case WHO.lin * 4: if (more) f.damage *= 1.3; f.stop = 0.05; w.shoot(x, y, a, k.speed, range, k.size, 9, 0.85); break;
    case WHO.lin * 4 + 1: { f.damage = more ? 13 * h.power : 0; const z = w.place(FORM.circle, h.ax, h.ay, k.size, k.delay, 6, 0.5); z.trait = TRAIT.post; break; }
    case WHO.lin * 4 + 2:
      if (more) { f.slow = 0.45; f.slowT = 0.35; w.place(FORM.circle, h.x, h.y, 70, 0, 2.2, 0.2); }
      leap(w, h, a, k.range, 0.2); h.e = 3.2; break;
    case WHO.lin * 4 + 3: f.stop = 0.07; f.slow = 0.25; f.slowT = 1; w.shoot(x, y, a, k.speed, k.range, k.size, 30, 0.94); w.later(1.15, h, LATER.lag, x, y, a); break;
    // ---- Shen Zhiwei: puts the water back
    case WHO.shen * 4: { f.heal = 32 * h.power; f.stop = 0.05; const s = w.shoot(x, y, a, k.speed, k.range, k.size, 9, 0.8); if (s && more) s.turn = true; break; }
    case WHO.shen * 4 + 1: f.damage = 0; f.heal = k.damage * h.power; if (more) { f.haste = 0.22; f.hasteT = 0.6; } w.place(FORM.circle, h.ax, h.ay, k.size, k.delay, 4, 0.5); break;
    case WHO.shen * 4 + 2: {
      f.root = 1.05; f.stop = 0.05; const z = w.place(FORM.ring, h.ax, h.ay, k.size, k.delay); z.r2 = more ? 0 : 54;
      if (!more) { f.clear(h, id); f.damage = k.damage * h.power * 0.5; f.slow = 0.4; f.slowT = 1.3; w.place(FORM.circle, h.ax, h.ay, 48, k.delay); }
      break;
    }
    case WHO.shen * 4 + 3:
      for (let i = 0; i < HEROES; i++) { const u = w.units[i]; if (u.team !== h.team || !u.live) continue; u.firm = more ? 3 : 2.2; u.stun = u.root = u.slow = u.mute = 0; w.heal(u, u.max * 0.2, h); if (more) { u.haste = 3; u.hasteBy = 0.3; } } break;
    // ---- Siege car: far away and all over the place
    case WHO.mesh * 4: f.stop = 0.05; w.place(FORM.circle, h.ax, h.ay, k.size, k.delay); if (more) { f.damage *= 0.6; w.place(FORM.circle, h.ax, h.ay, k.size * 1.2, k.delay + 0.45); } break;
    case WHO.mesh * 4 + 1: h.b = 4; break;
    case WHO.mesh * 4 + 2: { f.push = 112; f.stop = 0.05; if (more) { f.slow = 0.45; f.slowT = 1.6; } const z = w.place(FORM.cone, h.x, h.y, k.range, k.delay); z.r2 = k.size; z.turn = a; leap(w, h, a + Math.PI, 96, 0.2); h.face = a; break; }
    case WHO.mesh * 4 + 3: {
      // Nine cells: the dark ones first, then the light ones.
      const c = Math.cos(a), s = Math.sin(a), side = (k.size * 2) / 3; f.stop = 0.07;
      for (let phase = 0; phase < (more ? 3 : 2); phase++) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
        if ((i + j + 2) % 2 !== phase % 2) continue;
        const z = w.place(FORM.bar, h.ax + (c * i - s * j) * side, h.ay + (s * i + c * j) * side, side / 2 - 1, k.delay + phase * 0.6); z.r2 = side / 2 - 1; z.turn = a;
      }
      break;
    }
    // ---- Guardian: nothing is lost
    case WHO.pinn * 4: { f.stun = 0.65; f.stop = 0.06; const z = w.place(FORM.bar, h.x + Math.cos(a) * (k.range / 2 + 8), h.y + Math.sin(a) * (k.range / 2 + 8), k.range / 2, k.delay); z.r2 = k.size; z.turn = a; if (more) h.cd[0] *= 0.68; break; }
    case WHO.pinn * 4 + 1: {
      const s = 96 * h.power, u = friend(w, h, k.range); w.give(h, s, 3.2); w.news.add(24, h.x, h.y, h.id); if (u) { w.give(u, s, 3.2); w.news.add(24, u.x, u.y, u.id); }
      if (more) { w.later(3, h, LATER.repay, h.id); if (u) w.later(3, h, LATER.repay, u.id); }
      break;
    }
    case WHO.pinn * 4 + 2: leap(w, h, a, len(h.ax - h.x, h.ay - h.y), 0.34); h.b = 1; if (more) w.give(h, 80 * h.power, 2.5); break;
    case WHO.pinn * 4 + 3: { f.damage = 0; if (more) f.heal = 7 * h.power; const z = w.place(FORM.circle, h.x, h.y, k.size, 0.1, 4.6, 0.25); z.trait = TRAIT.dome; z.tied = true; break; }
    // ---- Ambusher: from below
    case WHO.lurker * 4: { if (h.veil > 0) { f.damage *= 1.4; h.veil = 0; } f.stop = 0.05; if (more) { f.slow = 0.4; f.slowT = 1.2; } const z = w.place(FORM.cone, h.x, h.y, k.range, k.delay); z.r2 = k.size; z.turn = a; break; }
    case WHO.lurker * 4 + 1: h.away = more ? 2.2 : 1.3; h.haste = h.away; h.hasteBy = 0.45; h.b = 1; break;
    case WHO.lurker * 4 + 2: { f.root = 0.95; f.stop = 0.05; const z = w.place(FORM.circle, h.ax, h.ay, size, k.delay, 18); z.trait = TRAIT.trap; z.open = false; break; }
    case WHO.lurker * 4 + 3: leap(w, h, a, len(h.ax - h.x, h.ay - h.y), 0.26); h.d = 1; break;
    // ---- Delay unit: everything comes back once more
    case WHO.tide * 4: { f.push = 76; f.stop = 0.05; const s = w.shoot(x, y, a, k.speed, k.range, k.size, 30, 0.9); if (s && more) s.turn = true; break; }
    case WHO.tide * 4 + 1: f.push = -150; f.stop = 0.05; if (more) f.stun = 0.5; w.place(FORM.circle, h.ax, h.ay, k.size, k.delay); break;
    case WHO.tide * 4 + 2: {
      f.damage = more ? 9 * h.power : 0; f.slow = 0.3; f.slowT = 0.35; f.haste = 0.3; f.hasteT = 0.4;
      const z = w.place(FORM.bar, h.x + (Math.cos(a) * k.range) / 2, h.y + (Math.sin(a) * k.range) / 2, k.range / 2, 0.1, 3.4, 0.25); z.r2 = k.size; z.turn = a; break;
    }
    case WHO.tide * 4 + 3: {
      const r = size; f.push = 70; f.stop = 0.05; w.place(FORM.circle, h.ax, h.ay, r, k.delay);
      f.push = -210; f.stun = 0.8; f.damage *= 1.5; f.stop = 0.09; w.place(FORM.circle, h.ax, h.ay, r * 1.25, k.delay + 1); break;
    }
  }
  // Whatever the delay unit sets off is felt a second time.
  if (h.who === WHO.tide && slot < 2) w.later(k.delay + (slot === 0 ? 0.9 : 1), h, LATER.echo, slot === 0 ? h.x + Math.cos(a) * k.range * 0.62 : h.ax, slot === 0 ? h.y + Math.sin(a) * k.range * 0.62 : h.ay);
}

function leap(w: World, h: Unit, a: number, far: number, time: number): void { h.face = far > 0 ? a : h.face; w.carry(h, a, far, time, true); w.news.add(18, h.x, h.y, h.id); }
/** The friend nearby who needs it most. */
function friend(w: World, h: Unit, far: number): Unit | null {
  let best: Unit | null = null, low = 2;
  for (let i = 0; i < HEROES; i++) { const u = w.units[i]; if (u === h || u.team !== h.team || !u.live || len(u.x - h.x, u.y - h.y) > far) continue; const v = u.hp / u.max; if (v < low) { low = v; best = u; } }
  return best;
}

/** The hero's own leap is over. */
export function landed(w: World, h: Unit): void {
  if (h.who === WHO.pinn && h.b > 0) {
    h.b = 0; const k = ROSTER[h.who].skills[2], f = w.fx.clear(h, WHO.pinn * 4 + 2); f.damage = k.damage * h.power; f.slow = 0.4; f.slowT = 1.5; f.stop = 0.06; w.place(FORM.circle, h.x, h.y, k.size, 0);
  } else if (h.who === WHO.lurker && h.d > 0) {
    h.d = 0; const k = ROSTER[h.who].skills[3], f = w.fx.clear(h, WHO.lurker * 4 + 3); f.damage = k.damage * h.power; f.stop = 0.1; w.place(FORM.circle, h.x, h.y, k.size, 0); if (card(h, 3)) { h.veil = 2; h.peace = 3; }
  }
}

/** Every step of a hero who lives. */
export function passive(w: World, h: Unit): void {
  switch (h.who) {
    // A shield that fills up again whenever nobody objects.
    case WHO.eos: if (h.calm > 4 && h.shield <= 0 && (h.a -= STEP) <= 0) { h.a = 8; w.give(h, h.max * 0.13, 8); } break;
    case WHO.zhou: if (h.b > 0) h.b -= STEP; break;
    case WHO.null: if (h.c > 0) h.c -= STEP; if (h.e > 0) h.e -= STEP; if (h.stackT > 0 && (h.stackT -= STEP) <= 0) h.stack = 0; break;
    case WHO.lin: if (h.e > 0) { h.e -= STEP; h.wait -= STEP * 0.45; } if (h.stackT > 0 && (h.stackT -= STEP) <= 0) h.stack = 0; break;
    case WHO.shen: {
      if (h.a > 0) { h.a -= STEP; break; }
      const u = friend(w, h, 290); if (u && u.hp < u.max * 0.34 && u.calm < 1) { h.a = 20; w.give(u, u.max * 0.22, 3); w.news.add(24, u.x, u.y, u.id); }
      break;
    }
    case WHO.mesh:
      h.a = h.push > 0 || h.gx * h.gx + h.gy * h.gy > 100 ? 0 : h.a + STEP; h.reach = ROSTER[h.who].reach * (h.a > 0.7 ? 1.2 : 1);
      if (h.b > 0) { h.wait -= STEP * 0.75; if ((h.b -= STEP) <= 0) { h.b = 0; if (!card(h, 1)) h.c = 1.4; } } else if (h.c > 0) { h.c -= STEP; h.wait = Math.max(h.wait, 0.1); }
      break;
    case WHO.lurker:
      if (h.b > 0 && h.away <= 0) { h.b = 0; const k = ROSTER[h.who].skills[1], f = w.fx.clear(h, WHO.lurker * 4 + 1); f.damage = k.damage * h.power; f.air = 0.5; f.stop = 0.05; w.place(FORM.circle, h.x, h.y, k.size, 0); h.e = 2.5; }
      if (h.e > 0) h.e -= STEP;
      if (h.calm > 3 && h.peace > 3 && w.under(h.x, h.y, h.team) < 0) h.veil = Math.max(h.veil, 0.2);
      break;
  }
}

/** A skill reaches somebody of the other side, before it hurts: how much of it counts. Without `f`: whoever `by` has brought down, or helped to. */
export function reached(w: World, by: Unit, u: Unit, f: Fx | null): number {
  const hero = u.kind === KIND.hero;
  if (!f) {
    if (by.who === WHO.lurker) by.cd[3] *= 0.4;
    if (by.who === WHO.null) { by.cd[0] = 0; if (card(by, 0)) { by.haste = 2; by.hasteBy = 0.3; w.heal(by, by.max * 0.1, by); } }
    return 1;
  }
  switch (by.who) {
    case WHO.eos: if (hero && f.skill === WHO.eos * 4 && card(by, 0)) by.cd[0] *= 0.75; return 1;
    case WHO.zhou: if (hero && f.skill === WHO.zhou * 4 && card(by, 0)) by.cd[0] *= 0.6; return 1;
    // Surer with every hit, up to ninety percent.
    case WHO.null: { if (!hero) return 1; const k = 1 + 0.07 * by.stack; by.stack = Math.min(5, by.stack + 1); by.stackT = 4; return k; }
    case WHO.mist: { const r = w.roll(); if (r > 0.75 && hero) { u.slowBy = Math.max(u.slow > 0 ? u.slowBy : 0, 0.25); u.slow = Math.max(u.slow, 0.9); } return 0.8 + 0.5 * r; }
    case WHO.lurker: return f.skill === WHO.lurker * 4 + 3 ? 1 + 0.9 * (1 - u.hp / u.max) : 1;
    default: return 1;
  }
}

/** A hero is about to be hurt by so much: what is left of it. */
export function wounded(w: World, u: Unit, by: Unit | null, sum: number, skill: number): number {
  if (u.who === WHO.zhou) { u.a += sum; if (u.b > 0) u.c += sum; }
  if (u.who === WHO.null && u.c > 0) u.d += sum;
  if (skill === -9) return sum;
  // What a friend loses, the guardian beside takes on in part.
  for (let i = 0; i < HEROES; i++) {
    const g = w.units[i]; if (g === u || g.who !== WHO.pinn || g.team !== u.team || !g.live || g.hp < g.max * 0.25 || (g.x - u.x) ** 2 + (g.y - u.y) ** 2 > 210 ** 2) continue;
    w.hurt(g, by, sum * 0.13, -9); return sum * 0.83;
  }
  return sum;
}

/** What was put off, plain attacks (-1, `a` is the number of the target), and what special places do to a hero inside (-2 minus the trait, `x` is the number). */
export function follow(w: World, h: Unit, code: number, x: number, y: number, a: number): void {
  if (code === -1) { plain(w, h, w.units[a]); return; }
  if (code < -1) {
    const u = w.units[x], friendly = u.team === h.team, trait = -2 - code;
    if (trait === TRAIT.fog && friendly) u.veil = Math.max(u.veil, 0.35);
    if (trait === TRAIT.post) { if (friendly) u.wait -= 0.1; else { u.seen = Math.max(u.seen, 0.7); u.bare = 0.7; u.bareBy = 0.12; } }
    if (trait === TRAIT.dome && friendly) { u.tough = Math.max(u.tough, 0.4); u.toughBy = 0.34; }
    return;
  }
  const f = w.fx;
  switch (code) {
    // The answer of the ground comes late, along the same way.
    case LATER.lag: { const k = ROSTER[WHO.lin].skills[3], more = card(h, 3); f.clear(h, WHO.lin * 4 + 3); f.damage = k.damage * h.power * (more ? 0.95 : 0.6); f.slow = more ? 0.5 : 0.25; f.slowT = 1.2; f.stop = 0.05; w.shoot(x, y, a, k.speed, k.range, k.size, 30, 0.94); break; }
    case LATER.rush: {
      const k = ROSTER[WHO.null].skills[3]; if (!h.live) break;
      let best: Unit | null = null, low = Infinity;
      for (let i = 0; i < w.units.length; i++) {
        const u = w.units[i]; if (u.team === h.team || !w.shown(u, h.team) || u.kind >= KIND.tower || (u.x - x) ** 2 + (u.y - y) ** 2 > (k.size + u.r) ** 2) continue;
        // One after the other, heroes before the small ones.
        const v = h.mark[i % 6] * (i < HEROES ? 1 : 0) + (i < HEROES ? 0 : 50) + w.roll() * 0.5; if (v < low) { low = v; best = u; }
      }
      if (a === 0) h.mark.fill(0);
      if (best) { if (best.id < HEROES) h.mark[best.id]++; f.clear(h, WHO.null * 4 + 3); f.damage = k.damage * h.power; f.stop = 0.03; const t = Math.atan2(best.y - y, best.x - x) + 2; h.x = best.x + Math.cos(t) * 26; h.y = best.y + Math.sin(t) * 26; w.news.add(25, h.x, h.y, h.id, best.id); w.strike(f, best, h.x, h.y); }
      break;
    }
    case LATER.echo: f.clear(h, h.who * 4 + 1); f.damage = 20 * h.power; f.slow = 0.2; f.slowT = 0.7; w.place(FORM.circle, x, y, 52, 0.12); break;
    case LATER.guard: if (h.live) { const k = ROSTER[WHO.zhou].skills[1]; f.clear(h, WHO.zhou * 4 + 1); f.damage = k.damage * h.power + h.c * 0.42; f.stop = 0.05; f.push = 40; w.place(FORM.circle, h.x, h.y, k.size, 0); } break;
    case LATER.repay: { const u = w.units[x]; if (u.live) { f.clear(h, WHO.pinn * 4 + 1); f.damage = 58 * h.power; f.stop = 0.03; w.place(FORM.circle, u.x, u.y, 80, 0); } break; }
  }
}

/** What passives add to a plain attack; the Fx is filled in already. */
function plain(w: World, h: Unit, p: Unit): void {
  const f = w.fx, hero = p.kind === KIND.hero, wall = p.kind >= KIND.tower;
  switch (h.who) {
    // Every blow taken heats the anvil. When it glows, the next stroke lands on all around.
    case WHO.zhou:
      if (h.a > h.max * 0.15) { h.a = 0; f.damage *= 1.5; f.stop = 0.07; w.heal(h, h.max * 0.045, h); w.place(FORM.circle, p.x, p.y, 58, 0).fx.skill = WHO.zhou * 4 + 1; f.damage *= 0.2; f.skill = -1; } break;
    case WHO.null: if (h.e > 0) { h.e = 0; f.damage += 34 * h.power; f.stop = 0.06; } break;
    case WHO.lin:
      if (h.stackOn !== p.id) { h.stackOn = p.id; h.stack = 0; } h.stackT = 4;
      if (++h.stack >= 3) { h.stack = 0; f.damage += (wall ? 20 : p.max * 0.045) * (hero ? 1 : 0.6); f.stop = 0.05; } break;
    case WHO.mesh: if (h.a > 0.7) f.damage *= 1.15; break;
    case WHO.lurker: if (h.veil > 0 || h.e > 0) { h.e = 0; f.damage *= 1.5; f.stop = 0.07; } break;
  }
}
